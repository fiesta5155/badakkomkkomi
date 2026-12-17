import {Bytes,DocumentReference,GeoPoint,Timestamp,VectorValue,collection,doc,documentId,getDocFromServer,getDocsFromServer,limit,orderBy,query,runTransaction,serverTimestamp,startAfter,type Firestore} from 'firebase/firestore';
import {parseSharedSearch,sharedSearchId,sharedSearchPayload,sameSharedSearch,type SharedSearchInput,type SharedSearchHistory} from './sharedSearchHistoryModel.ts';
import {isSearchPlanId} from './searchPlanRecord.ts';
import {loadUserProfile} from './userProfileService.ts';
const online=()=>{if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('오프라인에서는 공용 기록을 조회·게시·갱신·삭제할 수 없습니다.');};
const sharedChangeListeners=new Set<()=>void>();
const sharedDeniedListeners=new Set<(uid:string)=>void>();
export function subscribeSharedSearchDenials(listener:(uid:string)=>void){sharedDeniedListeners.add(listener);return()=>{sharedDeniedListeners.delete(listener);};}
function sharedSearchDenied(uid:string){for(const listener of sharedDeniedListeners)try{listener(uid);}catch{/* A read-side observer never changes the permission result. */}}
export function subscribeSharedSearchChanges(listener:()=>void){sharedChangeListeners.add(listener);return()=>{sharedChangeListeners.delete(listener);};}
function sharedSearchChanged(){for(const listener of sharedChangeListeners)try{listener();}catch{/* A view cannot fail a committed mutation. */}}
export async function readSearchMembership(db:Firestore,uid:string):Promise<'staff'|'admin'|null>{
 // Keep the existing role API; "staff" now means an authenticated profile,
 // not a separate approval document. Administration uses the trusted existing UID registry.
 online();try{if(!await loadUserProfile(db,uid)){sharedSearchDenied(uid);return null;}
 const snap=await getDocFromServer(doc(db,'calendarAdmins',uid));return snap.exists()&&snap.data().enabled===true?'admin':'staff';
 }catch(error){if(isSharedSearchAccessError(error))sharedSearchDenied(uid);throw error;}
}
export async function readSharedSearch(db:Firestore,id:string){online();const snap=await getDocFromServer(doc(db,'sharedSearchHistories',id));return snap.exists()?parseSharedSearch(id,snap.data()):null;}
export interface SharedSearchPage {records:SharedSearchHistory[];validCount:number;invalidCount:number;scannedCount:number;nextCursor:string|null}
const sharedQuery=(db:Firestore,afterId?:string)=>query(collection(db,'sharedSearchHistories'),orderBy(documentId()),...(afterId?[startAfter(afterId)]:[]),limit(100));
export function sharedValidationReason(error:unknown){
 const message=error instanceof Error?error.message:'';
 if(message.includes('형상'))return '구역 좌표와 중심·크기·회전 정보가 일치하지 않습니다.';
 if(message.includes('GPS 회차'))return 'GPS 회차의 식별자·시각·스냅샷 정보를 검증할 수 없습니다.';
 if(message.includes('계획 공유'))return '계획 공유 유형과 GPS 시각 정보가 일치하지 않습니다.';
 return '필수 필드, 자료형, 식별자 또는 생성·수정 정보를 검증할 수 없습니다.';
}
export function isolateSharedSearchDocuments(documents:{id:string;value:unknown}[]){
 const records:SharedSearchHistory[]=[],invalid:{id:string;reason:string;value:unknown}[]=[];
 for(const d of documents){try{records.push(parseSharedSearch(d.id,d.value));}catch(error){invalid.push({id:d.id,reason:sharedValidationReason(error),value:d.value});}}
 return{records,invalid};
}
export async function listSharedSearchPage(db:Firestore,afterId?:string):Promise<SharedSearchPage>{
 online();const snap=await getDocsFromServer(sharedQuery(db,afterId));
 const result=isolateSharedSearchDocuments(snap.docs.map(d=>({id:d.id,value:d.data()})));
 // Validation results expose counts only, never invalid entries or raw diagnostics.
 // The raw query cursor is navigation-only and must not be rendered as a failure ID.
 return{records:result.records,validCount:result.records.length,invalidCount:result.invalid.length,scannedCount:snap.size,nextCursor:snap.size===100?snap.docs.at(-1)!.id:null};
}
export async function listSharedSearch(db:Firestore,afterId?:string){return(await listSharedSearchPage(db,afterId)).records;}
export async function readSharedSearchForMap(db:Firestore,uid:string,current:()=>boolean=()=>true){
 const check=()=>{if(!current())throw Object.assign(Error('지도 조회가 취소되었습니다.'),{code:'cancelled'});};
 check();online();if(!await readSearchMembership(db,uid))throw new SharedSearchAccessError();check();
 const records=new Map<string,SharedSearchHistory>(),seen=new Set<string>();let cursor:string|undefined,invalidCount=0;
 do{check();const page=await listSharedSearchPage(db,cursor);check();invalidCount+=page.invalidCount;for(const record of page.records)if(record.recordStatus==='published')records.set(record.id,record);
  if(!page.nextCursor)break;if(seen.has(page.nextCursor))throw Error('공용 목록 페이지가 변경되었습니다. 다시 조회하세요.');seen.add(page.nextCursor);cursor=page.nextCursor;
 }while(cursor!==undefined);
 check();if(!await readSearchMembership(db,uid))throw new SharedSearchAccessError();check();return{records:[...records.values()],invalidCount};
}

// A typed canonical encoding prevents collisions between maps, arrays and SDK values.
// Unknown values fail closed: do not offer deletion without a safe change token.
export function canonicalSharedDocument(value:unknown):string{
 const encode=(v:unknown):unknown=>{
  if(v===null)return['null'];if(typeof v==='string'||typeof v==='boolean')return[typeof v,v];
  if(typeof v==='number'){if(Number.isInteger(v)&&!Number.isSafeInteger(v))throw Error('정수 값의 정밀도를 안전하게 확인할 수 없습니다.');return['number',Number.isNaN(v)?'NaN':v===Infinity?'Infinity':v===-Infinity?'-Infinity':Object.is(v,-0)?'-0':String(v)];}
  if(typeof v==='bigint')return['bigint',v.toString()];
  if(v instanceof Timestamp)return['timestamp',v.seconds,v.nanoseconds];
  if(v instanceof GeoPoint)return['geopoint',v.latitude,v.longitude];
  if(v instanceof Bytes)return['bytes',v.toBase64()];
  if(v instanceof DocumentReference)return['reference',encode(v.toJSON())];
  if(v instanceof VectorValue)return['vector',v.toArray().map(encode)];
  if(Array.isArray(v))return['array',v.map(encode)];
  if(v&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null))return['map',Object.keys(v).sort().map(k=>[k,encode((v as Record<string,unknown>)[k])])];
  throw Error('문서 값의 변경 여부를 안전하게 확인할 수 없습니다.');
 };
 return JSON.stringify(encode(value));
}
export async function sharedDocumentFingerprint(value:unknown){const bytes=new TextEncoder().encode(canonicalSharedDocument(value)),hash=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');}
export interface InvalidSharedSearch {id:string;reason:string;authorUid:string|null;createdAt:{seconds:number;nanoseconds:number}|null;revision:number|null;fingerprint:string|null;recoverable:boolean;unavailableReason:string|null}
export interface InvalidSharedSearchPage {documents:InvalidSharedSearch[];validCount:number;invalidCount:number;scannedCount:number;nextCursor:string|null}
export class SharedSearchAccessError extends Error {readonly code='permission-denied';constructor(message='공용 수색이력 접근 권한을 확인하세요. Google 로그인·계정 정보를 확인하세요.'){super(message);}}
async function requireSearchAdmin(db:Firestore,uid:string){if(await readSearchMembership(db,uid)!=='admin')throw new SharedSearchAccessError('관리자 권한이 필요합니다. 계정 권한을 다시 확인하세요.');}
export function isSharedSearchAccessError(error:unknown){const code=error&&typeof error==='object'&&'code'in error?String(error.code):'';return code==='permission-denied'||code==='unauthenticated';}
export async function listInvalidSharedSearch(db:Firestore,uid:string,afterId?:string):Promise<InvalidSharedSearchPage>{
 online();await requireSearchAdmin(db,uid);const snap=await getDocsFromServer(sharedQuery(db,afterId));
 const result=isolateSharedSearchDocuments(snap.docs.map(d=>({id:d.id,value:d.data()}))),documents:InvalidSharedSearch[]=[];
 for(const row of result.invalid){const p=row.value as Record<string,unknown>,stamp=p?.createdAt as Timestamp|undefined;
  const authorUid=typeof p?.authorUid==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(p.authorUid)?p.authorUid:null;
  const createdAt=stamp&&Number.isSafeInteger(stamp.seconds)&&Number.isInteger(stamp.nanoseconds)&&stamp.nanoseconds>=0&&stamp.nanoseconds<1e9&&Number.isFinite(new Date(stamp.seconds*1000).getTime())?{seconds:stamp.seconds,nanoseconds:stamp.nanoseconds}:null;
  let fingerprint:string|null=null;try{fingerprint=await sharedDocumentFingerprint(row.value);}catch{/* Identifiable by ID, but unsafe to delete from this client. */}
  documents.push({id:row.id,reason:row.reason,authorUid,createdAt,revision:Number.isSafeInteger(p?.revision)&&Number(p.revision)>0?Number(p.revision):null,fingerprint,recoverable:fingerprint!==null,unavailableReason:fingerprint===null?'문서 변경 여부를 안전하게 확인할 수 없어 앱에서 삭제할 수 없습니다. 신뢰할 수 있는 관리자 환경에서 원본을 확인하세요.':null});
 }
 // Check authority again after parsing/hashing; do not return stale admin results.
 await requireSearchAdmin(db,uid);
 return{documents,validCount:result.records.length,invalidCount:documents.length,scannedCount:snap.size,nextCursor:snap.size===100?snap.docs.at(-1)!.id:null};
}
export interface SharedSearchRecoveryCommand {id:string;uid:string;fingerprint:string;operationId:string}
export async function recoverInvalidSharedSearch(db:Firestore,command:SharedSearchRecoveryCommand){
 online();const {id,uid,fingerprint,operationId}=command;
 if(!id||id.includes('/')||id.length>1500||!/^[a-f0-9]{64}$/.test(fingerprint)||!isSearchPlanId(operationId))throw Error('복구 요청 식별자를 다시 확인하세요.');
 await requireSearchAdmin(db,uid);
 const ref=doc(db,'sharedSearchHistories',id),marker=doc(db,'sharedSearchHistoryDeletions',id),member=doc(db,'calendarAdmins',uid);
 await runTransaction(db,async tx=>{
  online();const [approval,snap,deleted]=await Promise.all([tx.get(member),tx.get(ref),tx.get(marker)]);
  if(approval.data()?.enabled!==true)throw new SharedSearchAccessError('관리자 권한이 필요합니다. 계정 권한을 다시 확인하세요.');
  if(deleted.exists()){const d=deleted.data();if(!snap.exists()&&d.operationId===operationId&&d.deletedByUid===uid&&d.sourceFingerprint===fingerprint)return;throw Error('다른 복구 요청이 반영되었습니다. 목록을 다시 조회하세요.');}
  if(!snap.exists())throw Error('이미 삭제되었거나 없는 문서입니다. 목록을 다시 조회하세요.');
  if(await sharedDocumentFingerprint(snap.data())!==fingerprint)throw Error('문서가 변경되었습니다. 다시 조회하고 삭제 대상을 확인하세요.');
  let invalid=false;try{parseSharedSearch(id,snap.data());}catch{invalid=true;}
  if(!invalid)throw Error('정상 문서입니다. 일반 공유본 관리에서 삭제하세요.');
  tx.set(marker,{schemaVersion:1,recordId:id,deletedByUid:uid,deletedAt:serverTimestamp(),operationId,sourceFingerprint:fingerprint});
  tx.delete(ref);
 });
 sharedSearchChanged();return{id,deleted:true as const};
}
export interface SharedSearchCommand {id:string;uid:string;operationId:string;expected:SharedSearchHistory|null;input:SharedSearchInput;action:'publish'|'update'|'delete'}
// Caller retains a command after failure; retries use the same operation ID.
export async function writeSharedSearch(db:Firestore,command:SharedSearchCommand){
 online();const {id,uid,operationId,expected,action}=command,input=sharedSearchPayload(command.input);
 if(!['publish','update','delete'].includes(action)||!isSearchPlanId(operationId)||sharedSearchId(expected?.authorUid??uid,input)!==id||action==='publish'&&expected||action!=='publish'&&(!expected||expected.id!==id)||action==='delete'&&expected&&!sameSharedSearch(expected,input))throw Error('공유 요청을 다시 확인하세요.');
 const role=await readSearchMembership(db,uid);if(!role)throw new SharedSearchAccessError();if(expected&&expected.authorUid!==uid&&role!=='admin')throw new SharedSearchAccessError('작성자 또는 관리자만 수정·삭제할 수 있습니다.');
 const profile = action === 'publish' ? await loadUserProfile(db,uid) : null;
 const ref=doc(db,'sharedSearchHistories',id);
 await runTransaction(db,async tx=>{
  online();const snap=await tx.get(ref),current=snap.exists()?parseSharedSearch(id,snap.data()):null;
  if(current?.lastOperationId===operationId){if(current.updatedByUid!==uid||current.recordStatus!==(action==='delete'?'deleted':'published')||!sameSharedSearch(current,input))throw Error('공유 요청 식별자가 충돌했습니다.');return;}
  if(action==='publish'){
   if(current){if(current.recordStatus==='published'&&sameSharedSearch(current,input))return;throw Error(current.recordStatus==='deleted'?'삭제된 공유본은 다시 게시할 수 없습니다.':'이미 공유된 기록입니다. 새로 조회한 뒤 갱신하세요.');}
   tx.set(ref,{...input,authorUid:uid,...(profile ? {authorName:profile.realName} : {}),...(profile?.officeId ? {authorOfficeId:profile.officeId} : {}),updatedByUid:uid,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),revision:1,recordStatus:'published',lastOperationId:operationId});
  }else{
   if(!current||current.recordStatus==='deleted'||current.revision!==expected!.revision||current.authorUid!==expected!.authorUid||current.createdAt.seconds!==expected!.createdAt.seconds||current.createdAt.nanoseconds!==expected!.createdAt.nanoseconds)throw Error('공유본이 변경되거나 삭제되었습니다. 다시 조회하고 확인하세요.');
   tx.update(ref,{...(action==='update'?input:{}),updatedByUid:uid,updatedAt:serverTimestamp(),revision:current.revision+1,recordStatus:action==='delete'?'deleted':'published',lastOperationId:operationId});
  }
 });
 sharedSearchChanged();return readSharedSearch(db,id);
}
