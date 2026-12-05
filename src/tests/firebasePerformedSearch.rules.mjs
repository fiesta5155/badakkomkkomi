import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {before,beforeEach,after,it} from 'node:test';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,getDocs,collection,updateDoc,deleteDoc,serverTimestamp,Timestamp} from 'firebase/firestore';
import {writePerformedShare,listPerformedShares,PERFORMED_SHARED_COLLECTION as col} from '../services/performedSearchSharing.ts';
import {performedSharedId} from '../services/performedSearchArea.ts';
let env;const recordId='00000000-0000-4000-8000-000000000001',input=()=>({bounds:{south:34.8,north:34.9,west:128.5,east:128.6},date:'2026-12-05',vessel:'101',memo:'부유물 발견'});
before(async()=>{assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8085');env=await initializeTestEnvironment({projectId:'demo-bada-profile',firestore:{host:'127.0.0.1',port:8085,rules:readFileSync('firestore.rules','utf8')}});});
beforeEach(async()=>{await env.clearFirestore();await env.withSecurityRulesDisabled(async c=>{for(const uid of ['owner','other','admin','disabled','unapproved','noProfile','calendarAdmin']){if(uid!=='noProfile')await setDoc(doc(c.firestore(),'users',uid),{uid,realName:'범진',createdAt:Timestamp.now(),updatedAt:Timestamp.now()});if(!['unapproved','calendarAdmin'].includes(uid))await setDoc(doc(c.firestore(),'searchHistoryMembers',uid),{enabled:uid!=='disabled',role:uid==='admin'?'admin':'staff'});}await setDoc(doc(c.firestore(),'calendarAdmins','calendarAdmin'),{enabled:true});});});
after(async()=>env?.cleanup());
const db=(uid,provider='google.com')=>env.authenticatedContext(uid,{firebase:{sign_in_provider:provider}}).firestore(),id=()=>performedSharedId('owner',recordId);
const command=()=>({uid:'owner',recordId,input:input(),sourceRevision:1,expected:null,operationId:crypto.randomUUID(),action:'save'});
const read=async d=>(await listPerformedShares(d,'owner')).records[0];
const raw=()=>({schemaVersion:1,kind:'performed',confirmed:true,recordId,authorUid:'owner',...input(),sourceRevision:1,revision:1,recordStatus:'published',lastOperationId:crypto.randomUUID(),updatedByUid:'owner',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
it('approved staff publishes/reads; all unapproved or non-Google identities are denied',async()=>{
 await writePerformedShare(db('owner'),command());await assertSucceeds(getDoc(doc(db('other'),col,id())));
 for(const d of [env.unauthenticatedContext().firestore(),db('disabled'),db('unapproved'),db('noProfile'),db('calendarAdmin'),db('owner','password')]){await assertFails(getDoc(doc(d,col,id())));await assertFails(getDocs(collection(d,col)));await assertFails(setDoc(doc(d,col,id()),raw()));}
});
it('only UID owner edits/tombstones; other staff and admin cannot edit this new record type',async()=>{
 const d=db('owner'),c=command();await writePerformedShare(d,c);const expected=await read(d);
 for(const actor of ['other','admin']){const patch={memo:'위조 수정',revision:2,updatedByUid:actor,lastOperationId:crypto.randomUUID(),updatedAt:serverTimestamp()};await assertFails(updateDoc(doc(db(actor),col,id()),patch));await assertFails(updateDoc(doc(db(actor),col,id()),{...patch,recordStatus:'deleted'}));await assertFails(deleteDoc(doc(db(actor),col,id())));}
 await writePerformedShare(d,{...c,expected,input:{...c.input,memo:'북쪽 시계 불량',bounds:{...c.input.bounds,north:34.85}},operationId:crypto.randomUUID()});assert.equal((await read(d)).memo,'북쪽 시계 불량');
});
it('operation retries are idempotent and stale revisions conflict',async()=>{
 const d=db('owner'),c=command();await writePerformedShare(d,c);await writePerformedShare(d,c);assert.equal((await read(d)).revision,1);
 const expected=await read(d),update={...c,expected,input:{...c.input,memo:'수정'},operationId:crypto.randomUUID()};await writePerformedShare(d,update);await writePerformedShare(d,update);assert.equal((await read(d)).revision,2);
 await assert.rejects(writePerformedShare(d,{...update,operationId:crypto.randomUUID()}),/변경/);
});
it('forged authors, GPS/private fields, invalid rectangles and unconfirmed records fail server Rules',async()=>{
 const d=db('owner');for(const patch of [{authorUid:'other'},{updatedByUid:'other'},{confirmed:false},{kind:'plan_only'},{samples:[]},{gps:[]},{sourceSessionId:recordId},{email:'private'},{memo:'x'.repeat(501)},{bounds:{south:34,north:34,west:128,east:129}},{bounds:{south:34,north:91,west:128,east:129}},{bounds:{south:34,north:35,west:179,east:-179}},{bounds:{south:NaN,north:35,west:128,east:129}},{vessel:'102'},{revision:2},{date:'bad'}])await assertFails(setDoc(doc(d,col,id()),{...raw(),...patch}));
});
it('owner tombstone preserves private GPS/plan documents and prevents resurrection',async()=>{
 const d=db('owner'),c=command();await writePerformedShare(d,c);const expected=await read(d);await writePerformedShare(d,{...c,expected,action:'delete',operationId:crypto.randomUUID()});assert.equal((await listPerformedShares(d,'owner')).records.length,0);await assert.rejects(writePerformedShare(d,command()),/삭제/);await assertFails(deleteDoc(doc(d,col,id())));
});
it('client cannot approve itself; revoked approval blocks reads and writes',async()=>{
 const d=db('owner'),c=command();await writePerformedShare(d,c);const expected=await read(d);await assertFails(updateDoc(doc(d,'searchHistoryMembers','owner'),{role:'admin'}));await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),'searchHistoryMembers','owner'),{enabled:false}));await assertFails(getDoc(doc(d,col,id())));await assert.rejects(writePerformedShare(d,{...c,expected,operationId:crypto.randomUUID()}));
});
it('bad individual documents are isolated while normal records remain readable',async()=>{
 const d=db('owner');await writePerformedShare(d,command());await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),col,'bad-document'),{kind:'performed'}));const page=await listPerformedShares(d,'owner');assert.equal(page.records.length,1);assert.equal(page.invalidCount,1);
});
