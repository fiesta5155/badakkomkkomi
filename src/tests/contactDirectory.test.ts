import test from 'node:test';
import assert from 'node:assert/strict';
import {contactPresets,directoryRows,emergencyContact,isEmergencyContactId,moveContact,validateContact,EMPTY_CONTACT_PREFERENCES,type DirectoryContact} from '../services/contactDirectoryModel.ts';
import {loadContactPreferences,saveContactPreferences,loadContactVessel,saveContactVessel,loadContactCache,saveContactCache} from '../services/contactDirectoryStorage.ts';
const storage=()=>{const values=new Map<string,string>();return {values,getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};};
const personal=(id:string,vessel:'101'|'103'='101'):DirectoryContact=>({id:'personal:'+id,scope:'personal',vessel,category:'비상연락망',name:id,phone:'010-1234-5678',email:'',revision:1});
test('local contacts, vessels, hidden preferences and caches remain isolated by account and vessel',()=>{
 const s=storage(),a={...EMPTY_CONTACT_PREFERENCES(),personal:[personal('A'),personal('B','103')]};saveContactPreferences('A',a,s);assert.equal(loadContactPreferences('A',s).personal.length,2);assert.equal(loadContactPreferences('B',s).personal.length,0);assert.equal(loadContactPreferences(null,s).personal.length,0);
 saveContactVessel('A','103',s);assert.equal(loadContactVessel('A',s),'103');assert.equal(loadContactVessel('B',s),'101');
 saveContactCache('A','101',{rows:contactPresets('101'),at:123},s);assert.equal(loadContactCache('A','101',s)?.rows.length,4);assert.equal(loadContactCache('B','101',s),null);assert.equal(loadContactCache('A','103',s),null);
 assert.equal(directoryRows('101',[],a).filter(row=>row.scope==='personal').length,1);assert.equal(directoryRows('103',[],a).filter(row=>row.scope==='personal').length,1);
});
test('mixed ordering persists by IDs with 119 pinned and independent hidden controls',()=>{
 const s=storage(),p={...EMPTY_CONTACT_PREFERENCES(),personal:[personal('one'),personal('two')]},shared=contactPresets('101');let rows=directoryRows('101',shared,p);
 const moved=moveContact(rows,p,'personal:two',-1);rows=directoryRows('101',shared,moved);assert.ok(rows.findIndex(row=>row.id==='personal:two')<rows.findIndex(row=>row.id==='personal:one'));assert.equal(rows[0].phone,'119');
 saveContactPreferences('A',moved,s);assert.deepEqual(directoryRows('101',shared,loadContactPreferences('A',s)).map(row=>row.id),rows.map(row=>row.id));
 const hidden={...moved,hidden:['shared:101:tongyeong-vts','shared:101:emergency-119']};assert.ok(directoryRows('101',shared,hidden).some(row=>isEmergencyContactId(row.id)));assert.ok(!directoryRows('101',shared,hidden).some(row=>row.name.includes('VTS')));assert.ok(directoryRows('103',contactPresets('103'),hidden).some(row=>row.name.includes('VTS')));
 assert.equal(moveContact(rows,moved,rows[0].id,1),moved);
});
test('invalid contact data cannot be saved and local persistence failures retain the caller draft',()=>{
 for(const patch of [{name:''},{phone:'',email:''},{phone:'javascript:alert(1)'},{email:'invalid'},{email:'x@a.com\r\nbcc:x@a.com'},{name:'x'.repeat(101)}])assert.throws(()=>validateContact({...personal('A'),...patch}));
 const p={...EMPTY_CONTACT_PREFERENCES(),personal:[personal('unchanged')]},before=structuredClone(p);assert.throws(()=>saveContactPreferences('A',p,{setItem(){throw Error('quota');}}));assert.deepEqual(p,before);
 assert.deepEqual(loadContactPreferences('A',{getItem:()=>'{broken'}),EMPTY_CONTACT_PREFERENCES());assert.equal(emergencyContact('101').phone,'119');
});
