import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {before,beforeEach,after,it} from 'node:test';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,getDocs,collection,updateDoc,deleteDoc,serverTimestamp,Timestamp} from 'firebase/firestore';
import {writePerformedShare,listPerformedShares,readPerformedAdmin,PERFORMED_SHARED_COLLECTION as col} from '../services/performedSearchSharing.ts';
import {performedSharedId} from '../services/performedSearchArea.ts';
let env;const recordId='00000000-0000-4000-8000-000000000001',input=()=>({bounds:{south:34.8,north:34.9,west:128.5,east:128.6},date:'2026-12-05',vessel:'101',memo:'부유물 발견'});
before(async()=>{assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8085');env=await initializeTestEnvironment({projectId:'demo-bada-profile',firestore:{host:'127.0.0.1',port:8085,rules:readFileSync('firestore.rules','utf8')}});});
beforeEach(async()=>{await env.clearFirestore();await env.withSecurityRulesDisabled(async c=>{for(const uid of ['owner','other','admin','disabled','unapproved','noProfile','calendarAdmin','disabledAdmin']){if(uid!=='noProfile')await setDoc(doc(c.firestore(),'users',uid),{uid,realName:'범진',createdAt:Timestamp.now(),updatedAt:Timestamp.now()});if(['admin','disabled'].includes(uid))await setDoc(doc(c.firestore(),'searchHistoryMembers',uid),{enabled:uid!=='disabled',role:uid==='admin'?'admin':'staff'});}await setDoc(doc(c.firestore(),'calendarAdmins','calendarAdmin'),{enabled:true});await setDoc(doc(c.firestore(),'calendarAdmins','disabledAdmin'),{enabled:false});});});
after(async()=>env?.cleanup());
const db=(uid,provider='google.com')=>env.authenticatedContext(uid,{firebase:{sign_in_provider:provider}}).firestore(),id=()=>performedSharedId('owner',recordId);
const command=()=>({uid:'owner',recordId,input:input(),sourceRevision:1,expected:null,operationId:crypto.randomUUID(),action:'save'});
const read=async(d,uid='owner')=>(await listPerformedShares(d,uid)).records[0];
const raw=()=>({schemaVersion:1,kind:'performed',confirmed:true,recordId,authorUid:'owner',...input(),sourceRevision:1,revision:1,recordStatus:'published',lastOperationId:crypto.randomUUID(),updatedByUid:'owner',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
it('optional title metadata is backward compatible and restricted to owner or trusted admin',async()=>{
 const d=db('owner'),c=command();await writePerformedShare(d,c);const old=await read(d);assert.equal(old.title,undefined);
 await writePerformedShare(d,{...c,expected:old,input:{...c.input,title:'남쪽 순찰',vessel:'',date:'2026-12-04'},operationId:crypto.randomUUID()});const changed=await read(d);assert.equal(changed.title,'남쪽 순찰');assert.deepEqual(changed.bounds,c.input.bounds);assert.equal(changed.recordId,c.recordId);
 const patch={title:'타인 수정',revision:3,lastOperationId:crypto.randomUUID(),updatedAt:serverTimestamp()};await assertFails(updateDoc(doc(db('other'),col,id()),{...patch,updatedByUid:'other'}));await assertSucceeds(updateDoc(doc(db('calendarAdmin'),col,id()),{...patch,updatedByUid:'calendarAdmin'}));
 for(const title of [null,42,'x'.repeat(101)])await assertFails(updateDoc(doc(d,col,id()),{title,revision:4,lastOperationId:crypto.randomUUID(),updatedByUid:'owner',updatedAt:serverTimestamp()}));
});
it('any Google user with a self-created profile can read/publish without staff approval; anonymous/non-Google/no-profile users cannot',async()=>{
 await writePerformedShare(db('owner'),command());for(const uid of ['other','disabled','unapproved','calendarAdmin']){await assertSucceeds(getDoc(doc(db(uid),col,id())));await assertSucceeds(getDocs(collection(db(uid),col)));await writePerformedShare(db(uid),{...command(),uid});}
 for(const d of [env.unauthenticatedContext().firestore(),db('noProfile'),db('owner','password')]){await assertFails(getDoc(doc(d,col,id())));await assertFails(getDocs(collection(d,col)));await assertFails(setDoc(doc(d,col,id()),raw()));}
});
it('owner edits/tombstones; ordinary users, disabled admins and legacy search admins cannot edit others',async()=>{
 const d=db('owner'),c=command();await writePerformedShare(d,c);const expected=await read(d);
 for(const actor of ['other','admin','disabledAdmin']){const patch={memo:'위조 수정',revision:2,updatedByUid:actor,lastOperationId:crypto.randomUUID(),updatedAt:serverTimestamp()};await assertFails(updateDoc(doc(db(actor),col,id()),patch));await assertFails(updateDoc(doc(db(actor),col,id()),{...patch,recordStatus:'deleted'}));await assertFails(deleteDoc(doc(db(actor),col,id())));await assert.rejects(writePerformedShare(db(actor),{...c,uid:actor,authorUid:'owner',expected,input:{...c.input,memo:'우회'},operationId:crypto.randomUUID()}));}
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
it('clients cannot self-grant admin; admin revocation blocks editing others but keeps ordinary read access',async()=>{
 const d=db('owner'),c=command();await writePerformedShare(d,c);const expected=await read(d),a=db('calendarAdmin');assert.equal(await readPerformedAdmin(a,'calendarAdmin'),true);await assertFails(setDoc(doc(d,'calendarAdmins','owner'),{enabled:true}));await assertFails(updateDoc(doc(a,'calendarAdmins','calendarAdmin'),{enabled:true}));await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),'calendarAdmins','calendarAdmin'),{enabled:false}));assert.equal(await readPerformedAdmin(a,'calendarAdmin'),false);await assertSucceeds(getDoc(doc(a,col,id())));await assert.rejects(writePerformedShare(a,{...c,uid:'calendarAdmin',authorUid:'owner',expected,operationId:crypto.randomUUID()}));await assertFails(updateDoc(doc(a,col,id()),{memo:'revoked',revision:2,updatedByUid:'calendarAdmin',lastOperationId:crypto.randomUUID(),updatedAt:serverTimestamp()}));
});
it('trusted existing admin edits another author without changing ownership, retries safely and tombstones the same document',async()=>{
 const c=command();await writePerformedShare(db('owner'),c);const expected=await read(db('owner')),a=db('calendarAdmin'),update={...c,uid:'calendarAdmin',authorUid:'owner',expected,input:{...c.input,memo:'관리자 수정',bounds:{...c.input.bounds,north:34.85}},operationId:crypto.randomUUID()};
 await writePerformedShare(a,update);await writePerformedShare(a,update);const changed=await read(a,'calendarAdmin');assert.equal(changed.authorUid,'owner');assert.equal(changed.updatedByUid,'calendarAdmin');assert.equal(changed.memo,'관리자 수정');assert.equal(changed.revision,2);assert.equal(changed.id,id());
 await assertFails(updateDoc(doc(a,col,id()),{authorUid:'calendarAdmin',revision:3,updatedByUid:'calendarAdmin',lastOperationId:crypto.randomUUID(),updatedAt:serverTimestamp()}));await assertFails(setDoc(doc(a,col,performedSharedId('owner','00000000-0000-4000-8000-000000000009')),{...raw(),recordId:'00000000-0000-4000-8000-000000000009',updatedByUid:'calendarAdmin'}));
 await writePerformedShare(a,{...update,input:changed,expected:changed,action:'delete',operationId:crypto.randomUUID()});assert.equal((await listPerformedShares(a,'calendarAdmin')).records.length,0);await assertFails(deleteDoc(doc(a,col,id())));
});
it('account switching cannot replay another actor command; both search collections use login without client admin grants',async()=>{
 const c=command();await writePerformedShare(db('owner'),c);await assert.rejects(writePerformedShare(db('other'),c));await assertSucceeds(getDocs(collection(db('other'),'sharedSearchHistories')));await assertFails(setDoc(doc(db('other'),'searchHistoryMembers','other'),{enabled:true,role:'admin'}));
 const noProfile=db('noProfile');await assertSucceeds(setDoc(doc(noProfile,'users','noProfile'),{uid:'noProfile',realName:'외부',createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));await writePerformedShare(noProfile,{...command(),uid:'noProfile'});assert.ok((await listPerformedShares(noProfile,'noProfile')).records.some(r=>r.authorUid==='noProfile'));
});
it('bad individual documents are isolated while normal records remain readable',async()=>{
 const d=db('owner');await writePerformedShare(d,command());await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),col,'bad-document'),{kind:'performed'}));const page=await listPerformedShares(d,'owner');assert.equal(page.records.length,1);assert.equal(page.invalidCount,1);
});
