import {collection,doc,getDocFromServer,getDocsFromServer,orderBy,documentId,limit,query,startAfter,runTransaction,serverTimestamp,type Firestore} from 'firebase/firestore';
import {readSearchMembership,SharedSearchAccessError} from './sharedSearchHistoryService.ts';
import {performedData,performedSharedId,parseSharedPerformed,type PerformedAreaData,type SharedPerformedArea} from './performedSearchArea.ts';
import {isSearchPlanId} from './searchPlanRecord.ts';
export const PERFORMED_SHARED_COLLECTION='sharedPerformedSearchAreas';
const listeners=new Set<()=>void>();
export const subscribePerformedShares=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
const online=()=>{if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('오프라인에서는 공유할 수 없습니다.');};
async function approved(db:Firestore,uid:string){online();if(!await readSearchMembership(db,uid))throw new SharedSearchAccessError();}
export async function listPerformedShares(db:Firestore,uid:string,current=()=>true){
 await approved(db,uid);const records:SharedPerformedArea[]=[];let invalidCount=0,after:string|undefined;
 for(let page=0;page<100;page++){
  if(!current())throw Error('조회 계정이 변경되었습니다.');
  const snap=await getDocsFromServer(query(collection(db,PERFORMED_SHARED_COLLECTION),orderBy(documentId()),...(after?[startAfter(after)]:[]),limit(100)));
  for(const d of snap.docs)try{const record=parseSharedPerformed(d.id,d.data());if(record.recordStatus==='published')records.push(record);}catch{invalidCount++;}
  if(snap.size<100)return{records,invalidCount};after=snap.docs.at(-1)!.id;
 }
 throw Error('조회 범위를 초과했습니다.');
}
export async function readPerformedShare(db:Firestore,uid:string,recordId:string){await approved(db,uid);const id=performedSharedId(uid,recordId),snap=await getDocFromServer(doc(db,PERFORMED_SHARED_COLLECTION,id));return snap.exists()?parseSharedPerformed(id,snap.data()):null;}
export interface PerformedShareCommand {uid:string;recordId:string;input:PerformedAreaData;sourceRevision:number;expected:SharedPerformedArea|null;operationId:string;action:'save'|'delete'}
export function performedSharePayload(c:PerformedShareCommand){
 if(!isSearchPlanId(c.operationId)||!Number.isSafeInteger(c.sourceRevision)||c.sourceRevision<1||!['save','delete'].includes(c.action)||c.expected&&(c.expected.authorUid!==c.uid||c.expected.recordId!==c.recordId)||c.action==='delete'&&!c.expected)throw Error('공유 요청의 작성자·버전을 확인하세요.');
 return{schemaVersion:1 as const,kind:'performed' as const,confirmed:true as const,recordId:c.recordId,authorUid:c.uid,sourceRevision:c.sourceRevision,...performedData(c.input)};
}
export async function writePerformedShare(db:Firestore,c:PerformedShareCommand,current=()=>true){
 const input=performedSharePayload(c),id=performedSharedId(c.uid,c.recordId);await approved(db,c.uid);if(!current())throw new SharedSearchAccessError();
 const ref=doc(db,PERFORMED_SHARED_COLLECTION,id);
 await runTransaction(db,async tx=>{
  if(!current())throw new SharedSearchAccessError();online();const snap=await tx.get(ref),old=snap.exists()?parseSharedPerformed(id,snap.data()):null;
  if(old?.lastOperationId===c.operationId){if(old.authorUid!==c.uid||old.recordStatus!==(c.action==='delete'?'deleted':'published')||JSON.stringify(performedData(old))!==JSON.stringify(performedData(input))||old.sourceRevision!==c.sourceRevision)throw Error('공유 요청 ID 충돌');return;}
  if(old?.recordStatus==='deleted')throw Error('삭제된 공유본은 다시 게시할 수 없습니다.');
  if((old?.revision??0)!==(c.expected?.revision??0)||old&&old.authorUid!==c.uid)throw Error('공유 기록이 변경되었습니다. 다시 조회하세요.');
  if(!current())throw new SharedSearchAccessError();
  tx.set(ref,{...input,recordStatus:c.action==='delete'?'deleted':'published',revision:(old?.revision??0)+1,lastOperationId:c.operationId,updatedByUid:c.uid,createdAt:old?.createdAt??serverTimestamp(),updatedAt:serverTimestamp()});
 });
 for(const fn of listeners)try{fn();}catch{/* A view cannot fail an acknowledged transaction. */}
 return{id};
}
