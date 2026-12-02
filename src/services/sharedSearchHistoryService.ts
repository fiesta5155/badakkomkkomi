import {collection,doc,documentId,getDocFromServer,getDocsFromServer,limit,orderBy,query,runTransaction,serverTimestamp,startAfter,type Firestore} from 'firebase/firestore';
import {parseSharedSearch,sharedSearchId,sharedSearchPayload,sameSharedSearch,type SharedSearchInput,type SharedSearchHistory} from './sharedSearchHistoryModel.ts';
import {isSearchPlanId} from './searchPlanRecord.ts';
const online=()=>{if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('오프라인에서는 공용 기록을 조회·게시·갱신·삭제할 수 없습니다.');};
export async function readSearchMembership(db:Firestore,uid:string):Promise<'staff'|'admin'|null>{
 online();const snap=await getDocFromServer(doc(db,'searchHistoryMembers',uid)),p=snap.data();
 return p?.enabled===true&&(p.role==='staff'||p.role==='admin')?p.role:null;
}
export async function readSharedSearch(db:Firestore,id:string){online();const snap=await getDocFromServer(doc(db,'sharedSearchHistories',id));return snap.exists()?parseSharedSearch(id,snap.data()):null;}
export async function listSharedSearch(db:Firestore,afterId?:string){online();const snap=await getDocsFromServer(query(collection(db,'sharedSearchHistories'),orderBy(documentId()),...(afterId?[startAfter(afterId)]:[]),limit(100)));return snap.docs.map(d=>parseSharedSearch(d.id,d.data()));}
export interface SharedSearchCommand {id:string;uid:string;operationId:string;expected:SharedSearchHistory|null;input:SharedSearchInput;action:'publish'|'update'|'delete'}
// Caller retains a command after failure; retries use the same operation ID.
export async function writeSharedSearch(db:Firestore,command:SharedSearchCommand){
 online();const {id,uid,operationId,expected,action}=command,input=sharedSearchPayload(command.input);
 if(!['publish','update','delete'].includes(action)||!isSearchPlanId(operationId)||sharedSearchId(expected?.authorUid??uid,input)!==id||action==='publish'&&expected||action!=='publish'&&(!expected||expected.id!==id)||action==='delete'&&expected&&!sameSharedSearch(expected,input))throw Error('공유 요청을 다시 확인하세요.');
 const ref=doc(db,'sharedSearchHistories',id);
 await runTransaction(db,async tx=>{
  online();const snap=await tx.get(ref),current=snap.exists()?parseSharedSearch(id,snap.data()):null;
  if(current?.lastOperationId===operationId){if(current.updatedByUid!==uid||current.recordStatus!==(action==='delete'?'deleted':'published')||!sameSharedSearch(current,input))throw Error('공유 요청 식별자가 충돌했습니다.');return;}
  if(action==='publish'){
   if(current){if(current.recordStatus==='published'&&sameSharedSearch(current,input))return;throw Error(current.recordStatus==='deleted'?'삭제된 공유본은 다시 게시할 수 없습니다.':'이미 공유된 기록입니다. 새로 조회한 뒤 갱신하세요.');}
   tx.set(ref,{...input,authorUid:uid,updatedByUid:uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),revision:1,recordStatus:'published',lastOperationId:operationId});
  }else{
   if(!current||current.recordStatus==='deleted'||current.revision!==expected!.revision||current.authorUid!==expected!.authorUid||current.createdAt.seconds!==expected!.createdAt.seconds||current.createdAt.nanoseconds!==expected!.createdAt.nanoseconds)throw Error('공유본이 변경되거나 삭제되었습니다. 다시 조회하고 확인하세요.');
   tx.update(ref,{...(action==='update'?input:{}),updatedByUid:uid,updatedAt:serverTimestamp(),revision:current.revision+1,recordStatus:action==='delete'?'deleted':'published',lastOperationId:operationId});
  }
 });
 return readSharedSearch(db,id);
}
