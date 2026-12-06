import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {before,beforeEach,after,it} from 'node:test';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,getDocs,collection,updateDoc,deleteDoc,serverTimestamp,Timestamp} from 'firebase/firestore';
import {plan,session} from './sharedSearchFixtures.mjs';
import {prepareSharedSearch,sharedSearchId} from '../services/sharedSearchHistoryModel.ts';
import {listSharedSearch,readSharedSearch,writeSharedSearch,readSearchMembership} from '../services/sharedSearchHistoryService.ts';
let env;
before(async()=>{assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8085');env=await initializeTestEnvironment({projectId:'demo-bada-profile',firestore:{host:'127.0.0.1',port:8085,rules:readFileSync('firestore.rules','utf8')}});});
beforeEach(async()=>{await env.clearFirestore();await env.withSecurityRulesDisabled(async c=>{for(const uid of ['owner','other','admin','unapproved','disabled','calendarAdmin','malformed']){
 await setDoc(doc(c.firestore(),'users',uid),{uid,realName:uid==='malformed'?'invalid':'범진',createdAt:Timestamp.now(),updatedAt:Timestamp.now()});
 if(!['unapproved','calendarAdmin'].includes(uid))await setDoc(doc(c.firestore(),'searchHistoryMembers',uid),{enabled:uid!=='disabled',role:uid==='admin'?'admin':'staff'});
 }await setDoc(doc(c.firestore(),'searchHistoryMembers','noProfile'),{enabled:true,role:'staff'});await setDoc(doc(c.firestore(),'calendarAdmins','calendarAdmin'),{enabled:true});await setDoc(doc(c.firestore(),'calendarAdmins','admin'),{enabled:true});});});
after(async()=>env?.cleanup());
const dbFor=(uid,provider='google.com')=>env.authenticatedContext(uid,{firebase:{sign_in_provider:provider}}).firestore();
const input=()=>prepareSharedSearch(plan(),[],null,'101');
const command=(uid='owner',p=input())=>({uid,id:sharedSearchId(uid,p),operationId:crypto.randomUUID(),input:p,expected:null,action:'publish'});
const raw=(c)=>({...c.input,authorUid:c.uid,updatedByUid:c.uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),revision:1,recordStatus:'published',lastOperationId:c.operationId});
it('denies anonymous, non-Google and missing/malformed profiles while valid Google users need no staff approval',async()=>{
 const c=command();await writeSharedSearch(dbFor('owner'),c);
 for(const db of [env.unauthenticatedContext().firestore(),dbFor('noProfile'),dbFor('malformed'),dbFor('owner','password')]){
 await assertFails(getDoc(doc(db,'sharedSearchHistories',c.id)));await assertFails(getDocs(collection(db,'sharedSearchHistories')));await assertFails(setDoc(doc(db,'sharedSearchHistories',c.id),raw(c)));
 }
 assert.equal(await readSearchMembership(dbFor('owner'),'owner'),'staff');
 assert.equal((await listSharedSearch(dbFor('other'))).length,1);
 assert.equal((await listSharedSearch(dbFor('other'),c.id)).length,0);
 for(const uid of ['unapproved','disabled','calendarAdmin']){await assertSucceeds(getDocs(collection(dbFor(uid),'sharedSearchHistories')));await writeSharedSearch(dbFor(uid),command(uid));}assert.equal(await readSearchMembership(dbFor('calendarAdmin'),'calendarAdmin'),'admin');
});
it('ordinary users read/publish, only authors and trusted existing admins edit/tombstone others',async()=>{
 const c=command(),db=dbFor('owner');let row=await writeSharedSearch(db,c);await assertSucceeds(getDoc(doc(dbFor('other'),'sharedSearchHistories',c.id)));
 const update={...c,action:'update',expected:row,input:{...c.input,vessel:'103'},operationId:crypto.randomUUID()};
 await assertFails(writeSharedSearch(dbFor('other'),{...update,uid:'other'}));
 await assertFails(writeSharedSearch(dbFor('other'),{...update,uid:'other',action:'delete',input:row}));
 const forged={vessel:'103',updatedByUid:'other',updatedAt:serverTimestamp(),revision:2,lastOperationId:crypto.randomUUID()};await assertFails(updateDoc(doc(dbFor('other'),'sharedSearchHistories',c.id),forged));await assertFails(updateDoc(doc(dbFor('other'),'sharedSearchHistories',c.id),{...forged,recordStatus:'deleted'}));
 row=await assertSucceeds(writeSharedSearch(dbFor('admin'),{...update,uid:'admin'}));assert.equal(row.updatedByUid,'admin');
 await assert.rejects(writeSharedSearch(db,{...update,operationId:crypto.randomUUID()}),/변경/);
 await assertSucceeds(writeSharedSearch(dbFor('admin'),{...update,uid:'admin',expected:row,input:row,action:'delete',operationId:crypto.randomUUID()}));
 await assertFails(deleteDoc(doc(db,'sharedSearchHistories',c.id)));
});
it('membership creation/update/deletion/listing is never client-authorized',async()=>{
 for(const uid of ['owner','admin']){const db=dbFor(uid);await assertFails(setDoc(doc(db,'searchHistoryMembers','new'),{enabled:true,role:'admin'}));await assertFails(updateDoc(doc(db,'searchHistoryMembers',uid),{role:'admin'}));await assertFails(deleteDoc(doc(db,'searchHistoryMembers',uid)));await assertFails(getDocs(collection(db,'searchHistoryMembers')));}
});
it('rejects forged authors, private fields, invalid types/ships/coordinates/degenerate quads/times',async()=>{
 const c=command(),db=dbFor('owner'),v=c.input.vertices;
 for(const patch of [{authorUid:'other'},{updatedByUid:'other'},{email:'private'},{samples:[]},{vessel:'102'},{schemaVersion:'1'},{revision:2},{createdAt:Timestamp.fromMillis(1)},{updatedAt:Timestamp.fromMillis(1)},{vertices:[{lat:91,lng:128},...v.slice(1)]},{vertices:[v[0],v[0],v[2],v[3]]},{vertices:[v[0],v[2],v[1],v[3]]},{vertices:v.map((_,i)=>({lat:34+i,lng:128+i}))},{vertices:v.slice(1)},{startedAt:1},{planSavedAt:Date.now()+1e9},{center:{lat:NaN,lng:128}},{geometrySource:'legacy'}])await assertFails(setDoc(doc(db,'sharedSearchHistories',c.id),{...raw(c),...patch}));
 await writeSharedSearch(db,c);for(const patch of [{authorUid:'other'},{revision:1},{createdAt:serverTimestamp()},{sourcePlanRevision:'bad'},{lastOperationId:c.operationId}])await assertFails(updateDoc(doc(db,'sharedSearchHistories',c.id),{...patch,updatedAt:serverTimestamp()}));
});
it('same session publish/retry yields one document, stale update conflicts and tombstones cannot revive',async()=>{
 const p=plan(),s=session(),c=command('owner',prepareSharedSearch(p,[s],s.id)),db=dbFor('owner');let row=await writeSharedSearch(db,c);
 await writeSharedSearch(db,c);await writeSharedSearch(db,{...c,operationId:crypto.randomUUID()});assert.equal((await getDocs(collection(db,'sharedSearchHistories'))).size,1);
 const update={...c,expected:row,action:'update',input:{...c.input,vessel:'103'},operationId:crypto.randomUUID()};row=await writeSharedSearch(db,update);await writeSharedSearch(db,update);assert.equal((await readSharedSearch(db,c.id)).revision,2);
 await assert.rejects(writeSharedSearch(db,{...update,operationId:crypto.randomUUID()}),/변경/);
 const del={...c,expected:row,input:row,action:'delete',operationId:crypto.randomUUID()};await writeSharedSearch(db,del);await writeSharedSearch(db,del);
 await assert.rejects(writeSharedSearch(db,c),/삭제/);await assertFails(setDoc(doc(db,'sharedSearchHistories',c.id),raw(c)));
 assert.equal(s.status,'completed');assert.equal(p.revision,1);
});
it('failed publish retry succeeds with identical command after a missing profile is registered, without approval documents',async()=>{
 const db=dbFor('noProfile'),c=command('noProfile');await assertFails(writeSharedSearch(db,c));
 await setDoc(doc(db,'users','noProfile'),{uid:'noProfile',realName:'외부',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
 await writeSharedSearch(db,c);assert.equal((await readSharedSearch(db,c.id)).revision,1);
});
it('legacy approval documents never grant administrator rights; admin revocation removes only elevated rights',async()=>{
 const c=command(),row=await writeSharedSearch(dbFor('owner'),c);await env.withSecurityRulesDisabled(ctx=>setDoc(doc(ctx.firestore(),'searchHistoryMembers','other'),{enabled:true,role:'admin'}));assert.equal(await readSearchMembership(dbFor('other'),'other'),'staff');
 const patch={vessel:'103',revision:2,updatedByUid:'other',updatedAt:serverTimestamp(),lastOperationId:crypto.randomUUID()};await assertFails(updateDoc(doc(dbFor('other'),'sharedSearchHistories',c.id),patch));
 await env.withSecurityRulesDisabled(ctx=>updateDoc(doc(ctx.firestore(),'calendarAdmins','admin'),{enabled:false}));assert.equal(await readSearchMembership(dbFor('admin'),'admin'),'staff');await assertSucceeds(getDoc(doc(dbFor('admin'),'sharedSearchHistories',c.id)));await assertFails(writeSharedSearch(dbFor('admin'),{...c,uid:'admin',expected:row,action:'delete',input:row,operationId:crypto.randomUUID()}));
 await assertFails(setDoc(doc(dbFor('other'),'calendarAdmins','other'),{enabled:true}));
});
it('GPS snapshot geometry/time/revision cannot be changed even by admin',async()=>{
 const s=session(),c=command('owner',prepareSharedSearch(plan(),[s],s.id)),db=dbFor('owner');await writeSharedSearch(db,c);
 for(const patch of [{vertices:c.input.vertices.map(p=>({...p,lat:p.lat+.001}))},{startedAt:c.input.startedAt+1},{sourcePlanRevision:2,sessionPlanRevision:2},{method:'parallel'}])await assertFails(updateDoc(doc(dbFor('admin'),'sharedSearchHistories',c.id),{...patch,updatedByUid:'admin',updatedAt:serverTimestamp(),revision:2,lastOperationId:crypto.randomUUID()}));
});
it('offline client guard prevents mutations before any transaction starts',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:false}});
 try{for(const action of ['publish','update','delete'])await assert.rejects(writeSharedSearch(dbFor('owner'),{...command(),action}),/오프라인/);}finally{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator;}
});
it('simultaneous first publish deduplicates and simultaneous distinct updates detect revision conflict',async()=>{
 const c=command(),db=dbFor('owner');await Promise.all([writeSharedSearch(db,c),writeSharedSearch(dbFor('owner'),{...c,operationId:crypto.randomUUID()})]);
 assert.equal((await listSharedSearch(db)).length,1);const row=await readSharedSearch(db,c.id),update={...c,action:'update',expected:row,input:{...c.input,vessel:'103'}};
 const result=await Promise.allSettled([writeSharedSearch(db,{...update,operationId:crypto.randomUUID()}),writeSharedSearch(dbFor('owner'),{...update,operationId:crypto.randomUUID()})]);
 assert.equal(result.filter(r=>r.status==='fulfilled').length,1);assert.equal((await readSharedSearch(db,c.id)).revision,2);
});
