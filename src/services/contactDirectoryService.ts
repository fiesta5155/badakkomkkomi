import {collection,doc,onSnapshot,runTransaction,serverTimestamp,type Firestore} from 'firebase/firestore';
import {contactPresets,validateContact,type DirectoryContact,type ContactInput,type ContactVessel} from './contactDirectoryModel.ts';
export function parseSharedContact(id:string,value:unknown,vessel:ContactVessel):DirectoryContact {
 const d=value as Record<string,unknown>,input=validateContact(d as unknown as ContactInput);
 if(input.vessel!==vessel||d.schemaVersion!==1||!Number.isSafeInteger(d.revision)||Number(d.revision)<1||!/^[a-zA-Z0-9-]{1,80}$/.test(id))throw Error('연락처 정보를 확인할 수 없습니다.');
 return {...input,id:`shared:${vessel}:${id}`,scope:'shared',revision:Number(d.revision)};
}
export function subscribeContacts(db:Firestore,vessel:ContactVessel,next:(rows:DirectoryContact[],fromCache:boolean)=>void,error:(cause:unknown)=>void){
 return onSnapshot(collection(db,'vesselContactBooks',vessel,'contacts'),{includeMetadataChanges:true},snapshot=>{if(snapshot.metadata.hasPendingWrites)return;try{next(snapshot.docs.map(row=>parseSharedContact(row.id,row.data(),vessel)),snapshot.metadata.fromCache);}catch(cause){error(cause);}},error);
}
const rawId=(row:DirectoryContact)=>{const id=row.id.slice(('shared:'+row.vessel+':').length);if(row.scope!=='shared'||!/^[a-zA-Z0-9-]{1,80}$/.test(id))throw Error('연락처를 확인하세요.');return id;};
const assertCurrent=(data:Record<string,unknown>|undefined,expected:DirectoryContact)=>{if(!data||data.revision!==expected.revision)throw Error('연락처가 변경됐습니다. 다시 열어주세요.');};
export async function saveSharedContact(db:Firestore,uid:string,input:ContactInput,expected?:DirectoryContact,newId?:string){
 const clean=validateContact(input),id=expected?rawId(expected):newId??crypto.randomUUID();if(!/^[a-zA-Z0-9-]{1,80}$/.test(id))throw Error('연락처를 확인하세요.');if(id==='emergency-119')throw Error('119는 변경할 수 없습니다.');
 const target=doc(db,'vesselContactBooks',clean.vessel,'contacts',id),source=expected?doc(db,'vesselContactBooks',expected.vessel,'contacts',id):target;
 await runTransaction(db,async tx=>{const current=await tx.get(source),moving=!!expected&&expected.vessel!==clean.vessel;const destination=moving?await tx.get(target):current;
 if(expected)assertCurrent(current.data(),expected);else if(current.exists())throw Error('이미 등록된 연락처입니다.');
 if(moving&&destination.exists())throw Error('다른 선박에 같은 연락처가 있습니다.');
 if(expected&&!moving)tx.update(target,{...clean,revision:expected.revision+1,updatedBy:uid,updatedAt:serverTimestamp()});
 else{tx.set(target,{...clean,schemaVersion:1,revision:1,createdBy:uid,updatedBy:uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});if(moving)tx.delete(source);}
 });
 return `shared:${clean.vessel}:${id}`;
}
export async function deleteSharedContact(db:Firestore,expected:DirectoryContact){const id=rawId(expected);if(id==='emergency-119')throw Error('119는 삭제할 수 없습니다.');const ref=doc(db,'vesselContactBooks',expected.vessel,'contacts',id);await runTransaction(db,async tx=>{const current=await tx.get(ref);assertCurrent(current.data(),expected);tx.delete(ref);});}
export async function seedContactBook(db:Firestore,uid:string,vessel:ContactVessel){
 const root=doc(db,'vesselContactBooks',vessel),presets=contactPresets(vessel);
 await runTransaction(db,async tx=>{const marker=await tx.get(root);if(marker.exists())return;
 const snapshots=await Promise.all(presets.map(row=>tx.get(doc(db,'vesselContactBooks',vessel,'contacts',rawId(row)))));
 presets.forEach((row,index)=>{if(!snapshots[index].exists()){const {id:_id,scope:_scope,revision,...input}=row;tx.set(doc(db,'vesselContactBooks',vessel,'contacts',rawId(row)),{...input,schemaVersion:1,revision,createdBy:uid,updatedBy:uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});}});
 tx.set(root,{seeded:true,createdAt:serverTimestamp()});});
}
