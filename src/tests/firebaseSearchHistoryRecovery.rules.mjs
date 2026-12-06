import assert from 'node:assert/strict';import fs from 'node:fs';import {before,beforeEach,after,it} from 'node:test';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,updateDoc,deleteDoc,writeBatch,Timestamp,serverTimestamp,disableNetwork,enableNetwork,GeoPoint,Bytes} from 'firebase/firestore';
import {plan} from './sharedSearchFixtures.mjs';import {prepareSharedSearch,sharedSearchId} from '../services/sharedSearchHistoryModel.ts';
import {listSharedSearchPage,listInvalidSharedSearch,recoverInvalidSharedSearch,sharedDocumentFingerprint,writeSharedSearch} from '../services/sharedSearchHistoryService.ts';
let env;before(async()=>{assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8085');env=await initializeTestEnvironment({projectId:'demo-bada-profile',firestore:{host:'127.0.0.1',port:8085,rules:fs.readFileSync('firestore.rules','utf8')}});});
beforeEach(async()=>{await env.clearFirestore();await env.withSecurityRulesDisabled(async c=>{for(const uid of ['owner','other','admin','calendarAdmin','legacyAdmin']){await setDoc(doc(c.firestore(),'users',uid),{uid,realName:'범진'});await setDoc(doc(c.firestore(),'searchHistoryMembers',uid),{enabled:true,role:['admin','legacyAdmin'].includes(uid)?'admin':'staff'});}await setDoc(doc(c.firestore(),'calendarAdmins','calendarAdmin'),{enabled:true});await setDoc(doc(c.firestore(),'calendarAdmins','admin'),{enabled:true});});});after(async()=>env?.cleanup());
const dbFor=uid=>env.authenticatedContext(uid,{firebase:{sign_in_provider:'google.com'}}).firestore();
const input=()=>prepareSharedSearch(plan(),[],null,'101');
async function seedGood(n=1){const rows=[];await env.withSecurityRulesDisabled(async c=>{for(let i=1;i<=n;i++){const p={...input(),sourcePlanId:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`},id=sharedSearchId('owner',p),value={...p,authorUid:'owner',updatedByUid:'owner',revision:1,recordStatus:'published',lastOperationId:crypto.randomUUID(),createdAt:Timestamp.now(),updatedAt:Timestamp.now()};await setDoc(doc(c.firestore(),'sharedSearchHistories',id),value);rows.push({id,value});}});return rows;}
async function seedBad(id='corrupt',value={vertices:[]}){await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'sharedSearchHistories',id),value));return id;}
async function recoveryCommand(db,id,uid='admin'){const row=(await listInvalidSharedSearch(db,uid)).documents.find(p=>p.id===id);assert.ok(row?.recoverable);return{id,uid,fingerprint:row.fingerprint,operationId:crypto.randomUUID()};}
const marker=c=>({schemaVersion:1,recordId:c.id,deletedByUid:c.uid,deletedAt:serverTimestamp(),operationId:c.operationId,sourceFingerprint:c.fingerprint});
it('normal documents remain available and preserve the existing management path',async()=>{
 await seedGood(10);const db=dbFor('owner'),page=await listSharedSearchPage(db);assert.equal(page.validCount,10);assert.equal(page.invalidCount,0);assert.equal(page.records.length,10);
 const row=page.records[0];await writeSharedSearch(db,{id:row.id,uid:'owner',input:{...row,vessel:'103'},expected:row,operationId:crypto.randomUUID(),action:'update'});assert.equal((await listSharedSearchPage(db)).records.find(p=>p.id===row.id).vessel,'103');
});
it('ten normal documents plus one corrupt document isolate the corrupt original without staff diagnostics',async()=>{
 await seedGood(10);await seedBad('hidden-corrupt-id');const db=dbFor('owner'),page=await listSharedSearchPage(db);assert.equal(page.validCount,10);assert.equal(page.invalidCount,1);assert.equal(page.scannedCount,11);assert.equal(JSON.stringify(page).includes('hidden-corrupt-id'),false);assert.equal((await getDoc(doc(db,'sharedSearchHistories','hidden-corrupt-id'))).exists(),true);
 const row=page.records[0];await writeSharedSearch(db,{id:row.id,uid:'owner',input:row,expected:row,operationId:crypto.randomUUID(),action:'delete'});assert.equal((await listSharedSearchPage(db)).records.find(p=>p.id===row.id).recordStatus,'deleted');
});
it('several corrupt records, including missing metadata and out-of-range coordinates, each remain identifiable',async()=>{
 await seedGood();await seedBad('missing');await seedBad('wrong-coordinates',{...input(),vertices:[{lat:999,lng:128}]});await seedBad('empty',{});
 const db=dbFor('admin'),page=await listInvalidSharedSearch(db,'admin');assert.equal(page.validCount,1);assert.equal(page.invalidCount,3);assert.ok(page.documents.every(p=>p.reason&&p.recoverable));assert.equal(page.documents.find(p=>p.id==='empty').authorUid,null);
 for(const id of ['empty','missing','wrong-coordinates'])await recoverInvalidSharedSearch(db,await recoveryCommand(db,id));assert.equal((await listSharedSearchPage(db)).invalidCount,0);
});
it('rule-accepted geometry mismatch can be recovered by an admin without parsing or changing coordinates',async()=>{
 const [good]=await seedGood(),p={...good.value,sourcePlanId:crypto.randomUUID(),vertices:good.value.vertices.map(v=>({...v,lat:v.lat+.001}))},id=sharedSearchId('owner',p);
 await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'sharedSearchHistories',id),p));const db=dbFor('admin'),row=(await listInvalidSharedSearch(db,'admin')).documents[0];assert.match(row.reason,/중심/);assert.equal(row.authorUid,'owner');assert.ok(row.createdAt);
 await recoverInvalidSharedSearch(db,await recoveryCommand(db,id));const page=await listSharedSearchPage(db);assert.equal(page.validCount,1);assert.equal(page.invalidCount,0);assert.equal((await getDoc(doc(db,'sharedSearchHistories',id))).exists(),false);assert.equal((await getDoc(doc(db,'sharedSearchHistoryDeletions',id))).data().recordId,id);
});
it('ordinary users and legacy-only search admins cannot list recovery diagnostics, delete corrupt records, or forge recovery receipts',async()=>{
 await seedBad();const admin=dbFor('admin'),cmd=await recoveryCommand(admin,'corrupt');
 for(const uid of ['owner','other','legacyAdmin']){const db=dbFor(uid);await assert.rejects(listInvalidSharedSearch(db,uid),/관리자/);await assert.rejects(recoverInvalidSharedSearch(db,{...cmd,uid}),/관리자/);await assertFails(getDoc(doc(db,'sharedSearchHistoryDeletions','corrupt')));
  const batch=writeBatch(db);batch.set(doc(db,'sharedSearchHistoryDeletions','corrupt'),marker({...cmd,uid}));batch.delete(doc(db,'sharedSearchHistories','corrupt'));await assertFails(batch.commit());}
 assert.equal((await getDoc(doc(admin,'sharedSearchHistories','corrupt'))).exists(),true);
});
it('admin deletion requires an atomic immutable receipt and blocks recreation of the same document ID',async()=>{
 await seedBad();const db=dbFor('admin'),cmd=await recoveryCommand(db,'corrupt');await assertFails(deleteDoc(doc(db,'sharedSearchHistories','corrupt')));await assertFails(setDoc(doc(db,'sharedSearchHistoryDeletions','corrupt'),marker(cmd)));
 await recoverInvalidSharedSearch(db,cmd);await recoverInvalidSharedSearch(db,cmd);
 await assertFails(updateDoc(doc(db,'sharedSearchHistoryDeletions','corrupt'),{sourceFingerprint:'a'.repeat(64)}));await assertFails(deleteDoc(doc(db,'sharedSearchHistoryDeletions','corrupt')));
 const [g]=await seedGood();await seedBad(g.id,{});const c=await recoveryCommand(db,g.id);await recoverInvalidSharedSearch(db,c);await assertFails(setDoc(doc(dbFor('owner'),'sharedSearchHistories',g.id),{...g.value,createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));
});
it('a network outage during a deletion request reports failure, keeps the source, and supports retry',async()=>{
 await seedBad();const db=dbFor('admin'),cmd=await recoveryCommand(db,'corrupt');const request=recoverInvalidSharedSearch(db,cmd);await disableNetwork(db);await assert.rejects(request);await enableNetwork(db);
 assert.equal((await getDoc(doc(db,'sharedSearchHistories','corrupt'))).exists(),true);await recoverInvalidSharedSearch(db,cmd);assert.equal((await listSharedSearchPage(db)).invalidCount,0);
});
it('lost acknowledgement retries use the same receipt without deleting or recreating anything twice',async()=>{
 await seedBad();const db=dbFor('admin'),cmd=await recoveryCommand(db,'corrupt');await recoverInvalidSharedSearch(db,cmd);await recoverInvalidSharedSearch(db,cmd);await assert.rejects(recoverInvalidSharedSearch(db,{...cmd,operationId:crypto.randomUUID()}),/다른 복구/);
 assert.equal((await listSharedSearchPage(db)).scannedCount,0);
});
it('account switching cannot reuse another administrators command or deletion identity',async()=>{
 await seedBad();const cmd=await recoveryCommand(dbFor('admin'),'corrupt');await assertFails(recoverInvalidSharedSearch(dbFor('other'),cmd));assert.equal((await listSharedSearchPage(dbFor('admin'))).invalidCount,1);
});
it('revoked administrator authority blocks recovery but preserves ordinary login-based listing',async()=>{
 await seedBad();const db=dbFor('admin'),cmd=await recoveryCommand(db,'corrupt'),batch=writeBatch(db);batch.set(doc(db,'sharedSearchHistoryDeletions','corrupt'),marker(cmd));batch.delete(doc(db,'sharedSearchHistories','corrupt'));await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),'calendarAdmins','admin'),{enabled:false}));
 await assertFails(batch.commit());
 await assert.rejects(recoverInvalidSharedSearch(db,cmd),/관리자/);await assert.rejects(listInvalidSharedSearch(db,'admin'),/관리자/);assert.equal((await listSharedSearchPage(db)).invalidCount,1);
});
it('changed corrupt documents and documents that became valid are never deleted with stale confirmation',async()=>{
 const [good]=await seedGood();await seedBad('corrupt');const db=dbFor('admin'),cmd=await recoveryCommand(db,'corrupt');await env.withSecurityRulesDisabled(c=>updateDoc(doc(c.firestore(),'sharedSearchHistories','corrupt'),{newValue:1}));await assert.rejects(recoverInvalidSharedSearch(db,cmd),/변경/);
 await seedBad(good.id,{});const stale=await recoveryCommand(db,good.id);await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'sharedSearchHistories',good.id),good.value));await assert.rejects(recoverInvalidSharedSearch(db,stale),/변경/);
 const fingerprint=await sharedDocumentFingerprint(good.value);await assert.rejects(recoverInvalidSharedSearch(db,{...stale,fingerprint}),/정상 문서/);
});
it('raw query pagination advances across a page containing only invalid documents',async()=>{
 await env.withSecurityRulesDisabled(async c=>{for(let i=0;i<101;i++)await setDoc(doc(c.firestore(),'sharedSearchHistories','broken-'+String(i).padStart(3,'0')),{});});
 const db=dbFor('admin'),first=await listSharedSearchPage(db),second=await listSharedSearchPage(db,first.nextCursor);assert.equal(first.validCount,0);assert.equal(first.invalidCount,100);assert.equal(first.nextCursor,'broken-099');assert.equal(second.invalidCount,1);
 const recovery=await listInvalidSharedSearch(db,'admin');assert.equal(recovery.nextCursor,first.nextCursor);
});
it('SDK values retain safe fingerprints and unsafe integer precision is explicitly unrecoverable',async()=>{
 await seedBad('sdk',{where:new GeoPoint(34,128),bytes:Bytes.fromUint8Array(new Uint8Array([1,2])),ref:doc(dbFor('admin'),'users','owner')});await seedBad('unsafe',{revision:Number.MAX_SAFE_INTEGER+1});
 const page=await listInvalidSharedSearch(dbFor('admin'),'admin');assert.equal(page.documents.find(p=>p.id==='sdk').recoverable,true);assert.equal(page.documents.find(p=>p.id==='unsafe').recoverable,false);assert.ok(page.documents.find(p=>p.id==='unsafe').unavailableReason);
});
it('even an admin cannot forge the deletion actor, timestamp, fields or fingerprint format',async()=>{
 await seedBad();const db=dbFor('admin'),cmd=await recoveryCommand(db,'corrupt');
 for(const patch of [{deletedByUid:'owner'},{deletedAt:Timestamp.fromMillis(1)},{email:'private'},{sourceFingerprint:'unsafe'},{operationId:'bad'}]){const batch=writeBatch(db);batch.set(doc(db,'sharedSearchHistoryDeletions','corrupt'),{...marker(cmd),...patch});batch.delete(doc(db,'sharedSearchHistories','corrupt'));await assertFails(batch.commit());}
 assert.equal((await getDoc(doc(db,'sharedSearchHistories','corrupt'))).exists(),true);
});
