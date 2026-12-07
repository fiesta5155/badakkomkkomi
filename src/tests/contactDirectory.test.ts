import test from 'node:test';
import assert from 'node:assert/strict';
import {contactPresets,contactCategories,updateCategory,deleteCategory,moveCategory,placeContact,directoryRows,emergencyContact,isEmergencyContactId,moveContact,validateContact,EMPTY_CONTACT_PREFERENCES,type DirectoryContact} from '../services/contactDirectoryModel.ts';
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


test('custom categories persist by vessel and account, with emergency immutable and duplicate names rejected',()=>{
 const store=storage();let p=updateCategory(EMPTY_CONTACT_PREFERENCES(),'101','custom:one','내 분류');
 p=updateCategory(p,'101','custom:one','바꾼 이름');saveContactPreferences('A',p,store);
 assert.equal(contactCategories(loadContactPreferences('A',store),'101').at(-1)?.name,'바꾼 이름');
 assert.equal(contactCategories(p,'103').length,5);assert.equal(contactCategories(loadContactPreferences('B',store),'101').length,5);
 assert.throws(()=>updateCategory(p,'101','emergency','변경'));assert.throws(()=>updateCategory(p,'101','new','바꾼 이름'));assert.throws(()=>updateCategory(p,'101','new',' '));
 const moved=moveCategory(p,'101','custom:one',-1);assert.equal(contactCategories(moved,'101')[4].id,'custom:one');assert.equal(moveCategory(p,'101','emergency',1),p);
});

test('category deletion relocates mixed contacts locally without mutating shared originals or losing report links',()=>{
 const original={...contactPresets('101')[1],category:'불법행위 신고' as const,email:'report@example.org'},before=structuredClone(original);
 let p={...EMPTY_CONTACT_PREFERENCES(),personal:[{...personal('one'),category:'불법행위 신고' as const}]};
 const all=directoryRows('101',[original],p,true);
 assert.throws(()=>deleteCategory(p,'101','illegal',all));assert.throws(()=>deleteCategory(p,'101','emergency',all,'other'));
 p=deleteCategory(p,'101','illegal',all,'other');
 const result=directoryRows('101',[original],p,true);assert.equal(result.length,all.length);assert.ok(result.filter(row=>row.id!==result[0].id).every(row=>row.displayCategoryId==='other'&&row.reportEnabled));
 assert.deepEqual(original,before);const store=storage();saveContactPreferences('A',p,store);p=loadContactPreferences('A',store);
 assert.ok(!contactCategories(p,'101').some(row=>row.id==='illegal'));assert.ok(directoryRows('101',[original],p).find(row=>row.id===original.id)?.reportEnabled);
});

test('renames, local placements and later shared snapshots retain stable relationships',()=>{
 let p=updateCategory(EMPTY_CONTACT_PREFERENCES(),'101','custom:team','팀');const shared=contactPresets('101')[1];
 p=placeContact(p,shared,'custom:team');p=updateCategory(p,'101','custom:team','새 팀');
 const next=directoryRows('101',[{...shared,name:'동기화된 이름',revision:2}],p).find(row=>row.id===shared.id)!;
 assert.equal(next.displayCategoryId,'custom:team');assert.equal(next.name,'동기화된 이름');assert.equal(shared.category,'비상연락망');
 assert.throws(()=>placeContact(p,emergencyContact('101'),'custom:team'));
});

test('new shared contacts never disappear when their original default category has been deleted',()=>{
 const p=deleteCategory(EMPTY_CONTACT_PREFERENCES(),'101','internal',[]);
 const row={...contactPresets('101')[1],category:'내부 연락망' as const};assert.equal(directoryRows('101',[row],p).find(item=>item.id===row.id)?.displayCategoryId,'other');
 const minimal={...p,categoryBooks:{'101':[{id:'emergency',name:'비상연락망'}]}};assert.equal(directoryRows('101',[row],minimal).length,2);
});

test('101 first-use emergency order is corrected while saved order and 103 behavior remain unchanged',()=>{
 const p=EMPTY_CONTACT_PREFERENCES(),shared=contactPresets('101');assert.deepEqual(directoryRows('101',shared,p).map(row=>row.id),shared.map(row=>row.id));
 const legacy={...p,orders:{'101:비상연락망':[shared[0].id,shared[3].id,shared[1].id,shared[2].id]}};
 assert.equal(directoryRows('101',shared,legacy)[1].id,shared[3].id);
 assert.deepEqual(directoryRows('103',contactPresets('103'),p).slice(1).map(row=>row.id),contactPresets('103').slice(1).map(row=>row.id).sort());
});

test('mixed local category ordering respects placements and survives renaming and reload',()=>{
 let p=updateCategory({...EMPTY_CONTACT_PREFERENCES(),personal:[personal('one'),personal('two')]},'101','custom:team','팀');
 for(const row of p.personal)p=placeContact(p,row,'custom:team');
 p=moveContact(directoryRows('101',[],p),p,'personal:two',-1);p=updateCategory(p,'101','custom:team','새 팀');
 const store=storage();saveContactPreferences('A',p,store);assert.deepEqual(directoryRows('101',[],loadContactPreferences('A',store)).slice(1).map(row=>row.id),['personal:two','personal:one']);
});
