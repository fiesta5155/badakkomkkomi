import {confirmSearchAction} from './searchConfirmation';
import {useContext,useEffect,useRef,useState} from 'react';
import {FirebaseAuthContext} from '../../hooks/useFirebaseAuth';
import {getFirebaseClient} from '../../services/firebaseClient';
import {isSharedSearchAccessError,listInvalidSharedSearch,listSharedSearchPage,readSearchMembership,recoverInvalidSharedSearch,writeSharedSearch,type InvalidSharedSearchPage,type SharedSearchCommand,type SharedSearchPage,type SharedSearchRecoveryCommand} from '../../services/sharedSearchHistoryService';
import type {SharedSearchHistory} from '../../services/sharedSearchHistoryModel';
import {SearchShareGeometry} from './SearchShareControl';
const button='min-h-11 rounded-xl border border-sky-200 bg-white px-3 text-xs font-bold disabled:opacity-40';
export function SharedSearchHistoryManager(){
 const auth=useContext(FirebaseAuthContext);
 return <SharedManagerSession key={auth?.status==='ready'?auth.user?.uid:'unavailable'} auth={auth}/>;
}
function SharedManagerSession({auth}:{auth:React.ContextType<typeof FirebaseAuthContext>}){
 const [page,setPage]=useState<SharedSearchPage|null>(null),[role,setRole]=useState<'staff'|'admin'|null>(null),[cursor,setCursor]=useState<string|undefined>(),[recovery,setRecovery]=useState<InvalidSharedSearchPage|null>(null),[recoveryCursor,setRecoveryCursor]=useState<string|undefined>();
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[retry,setRetry]=useState<SharedSearchCommand|null>(null),[recoveryRetry,setRecoveryRetry]=useState<SharedSearchRecoveryCommand|null>(null);
 const lock=useRef(false),live=useRef(true),uid=auth?.user?.uid;
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const client=()=>{const c=getFirebaseClient();if(!c||auth?.status!=='ready'||!uid||c.auth.currentUser?.uid!==uid)throw Error('Google 로그인과 직원 프로필이 필요합니다.');return{...c,uid};};
 const active=()=>live.current&&!!uid&&getFirebaseClient()?.auth.currentUser?.uid===uid;
 const clear=()=>{setPage(null);setRole(null);setRecovery(null);setRetry(null);setRecoveryRetry(null);};
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await fn();}catch(e){if(live.current){if(isSharedSearchAccessError(e)){clear();setError('Google 로그인·계정 정보 또는 해당 작업의 관리자 권한을 확인하세요.');}else setError(e instanceof Error&&!('code'in e)?e.message:'요청에 실패했습니다. 네트워크 상태를 확인하고 다시 시도하세요. 이전 조회 결과는 최신 상태가 아닐 수 있습니다.');}}finally{lock.current=false;if(live.current)setBusy(false);}};
 const load=(afterId?:string)=>run(async()=>{
  const c=client(),member=await readSearchMembership(c.db,c.uid);if(!member){clear();throw Error('공용 조회를 하려면 Google 로그인과 이름 등록을 완료하세요.');}
  const next=await listSharedSearchPage(c.db,afterId);if(!active())return;
  setPage(next);setCursor(afterId);setRole(member);setRetry(null);setNotice('');setRecovery(null);setRecoveryRetry(null);
 });
 const loadRecovery=(afterId?:string)=>run(async()=>{const c=client(),next=await listInvalidSharedSearch(c.db,c.uid,afterId);if(!active())return;setRecovery(next);setRecoveryCursor(afterId);setRecoveryRetry(null);});
 const send=(cmd:SharedSearchCommand)=>run(async()=>{const c=client();if(c.uid!==cmd.uid)throw Error('계정이 변경되었습니다. 다시 조회하세요.');setRetry(cmd);const row=await writeSharedSearch(c.db,cmd);if(!active())return;setRetry(null);setPage(old=>old?{...old,records:old.records.map(p=>p.id===cmd.id?row!:p)}:null);});
 const removeInvalid=(cmd:SharedSearchRecoveryCommand)=>run(async()=>{
  const c=client();if(c.uid!==cmd.uid)throw Error('계정이 변경되었습니다. 다시 조회하세요.');setRecoveryRetry(cmd);
  await recoverInvalidSharedSearch(c.db,cmd);if(!active())return;setRecoveryRetry(null);setNotice('불량 공유 문서를 삭제했습니다. 로컬 계획·GPS 기록은 유지됩니다.');
  try{const [normal,invalid]=await Promise.all([listSharedSearchPage(c.db,cursor),listInvalidSharedSearch(c.db,c.uid,recoveryCursor)]);if(active()){setPage(normal);setRecovery(invalid);}}
  catch(e){if(isSharedSearchAccessError(e))throw e;throw Error('삭제는 완료됐으나 목록을 갱신하지 못했습니다. 네트워크 상태를 확인하고 공용 공유본을 다시 조회하세요.');}
 });
 const pending=!!retry||!!recoveryRetry;
 return <section className="my-2 space-y-2 text-xs" aria-label="공용 수색이력 관리">
  <button className={button} disabled={busy} onClick={()=>void load()}>공용 공유본 조회·관리</button>
  {error&&<p role="alert" className="text-rose-700">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {retry&&<button className={button} disabled={busy} onClick={()=>void send(retry)}>실패한 동일 요청 재시도</button>}
  {recoveryRetry&&role==='admin'&&<div><p className="break-all">삭제 결과 확인 필요: {recoveryRetry.id}</p><button className={button} disabled={busy} onClick={()=>void removeInvalid(recoveryRetry)}>동일 삭제 요청 재시도</button></div>}
  {page&&auth?.status==='ready'&&<>
   <p>현재 페이지: 정상 {page.validCount}건{role==='admin'&&` · 검증 실패 ${page.invalidCount}건`} · 최대 100건씩 조회</p>
   {!!page.invalidCount&&<p role="status">일부 기록을 표시하지 못했습니다. 정상 기록은 계속 이용할 수 있습니다.</p>}
   {!page.scannedCount&&<p>공유본이 없습니다.</p>}
   <ul className="space-y-2">{page.records.map(row=><SharedRow key={row.id+'-'+row.revision} row={row} editable={role==='admin'||row.authorUid===uid} busy={busy||pending} onSend={(action,vessel)=>void send({id:row.id,uid:uid!,input:action==='delete'?row:{...row,vessel},expected:row,action,operationId:crypto.randomUUID()})}/>)}</ul>
   {page.nextCursor&&<button className={button} disabled={busy||pending} onClick={()=>void load(page.nextCursor!)}>다음 100건</button>}
   {role==='admin'&&<button className={button} disabled={busy||pending} onClick={()=>void loadRecovery(cursor)}>불량 공유본 관리자 복구</button>}
   {role==='admin'&&recovery&&<section aria-label="불량 공유본 관리자 복구" className="space-y-2 rounded-xl border border-amber-200 p-2">
    <h4 className="font-bold">불량 공유본 관리자 복구</h4><p>이 조회 페이지: 정상 {recovery.validCount}건 · 검증 실패 {recovery.invalidCount}건</p>
    <p>좌표는 자동 수정하지 않습니다. 삭제하면 원본 공유 문서를 제거하고 재게시 차단 원장을 보존합니다.</p>
    {!recovery.documents.length&&<p>이 페이지에 검증 실패 기록이 없습니다.</p>}
    <ul className="space-y-2">{recovery.documents.map(row=><li key={row.id} className="space-y-1 rounded border border-amber-100 p-2">
     <p className="break-all">문서 ID: {row.id}</p><p className="break-all">작성자 UID: {row.authorUid??'확인 불가'}</p>
     <p>생성 시각: {row.createdAt?new Date(row.createdAt.seconds*1000+row.createdAt.nanoseconds/1e6).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'확인 불가'} · revision: {row.revision??'확인 불가'}</p>
     <p>검증 실패 사유: {row.reason}</p><p>{row.recoverable?'관리자 삭제 가능':row.unavailableReason}</p>
     <button className={button} disabled={busy||pending||!row.recoverable} onClick={async()=>{if(row.fingerprint&&await confirmSearchAction(`불량 공유 문서 ${row.id}를 삭제할까요? 원본 공유 문서는 제거되고 같은 ID의 재게시는 차단됩니다. 로컬 계획·GPS 기록은 유지됩니다.`,'불량 문서 삭제'))void removeInvalid({id:row.id,uid:uid!,fingerprint:row.fingerprint,operationId:crypto.randomUUID()});}}>불량 문서 삭제</button>
    </li>)}</ul>
    {recovery.nextCursor&&<button className={button} disabled={busy||pending} onClick={()=>void loadRecovery(recovery.nextCursor!)}>다음 복구 페이지</button>}
    <button className={button} disabled={busy||pending} onClick={()=>setRecovery(null)}>관리자 복구 닫기</button>
   </section>}
   <button className={button} disabled={busy} onClick={clear}>공유본 목록 닫기</button>
  </>}
 </section>;
}
function SharedRow({row,editable,busy,onSend}:{row:SharedSearchHistory;editable:boolean;busy:boolean;onSend:(action:'update'|'delete',vessel:'101'|'103')=>void}){
 const [vessel,setVessel]=useState(row.vessel);
 return <li className="rounded-xl border border-sky-200 p-2"><details><summary className="min-h-11 break-words">{row.vessel}호 · {row.sourceType==='gps_session'?'GPS 회차':'계획만 공유 · GPS 없음'} · {row.recordStatus==='deleted'?'삭제됨':'공유됨'} · {row.sourcePlanId}</summary>
 <p>{row.sourceType==='gps_session'?'기록 시작 '+new Date(row.startedAt!).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' ~ '+new Date(row.endedAt!).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'계획 저장·수정 '+new Date(row.planSavedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · 수색 수행 시각 아님'} · {row.method==='parallel'?'평행선':'확대사각형'}</p><SearchShareGeometry input={row}/>
 {editable&&row.recordStatus==='published'&&<><label>공유본 선박 <select aria-label="관리할 공유본 선박" className="min-h-11 text-base" value={vessel} disabled={busy} onChange={e=>setVessel(e.target.value as typeof vessel)}><option value="101">101호</option><option value="103">103호</option></select></label><div className="flex flex-wrap gap-2"><button className={button} disabled={busy||vessel===row.vessel} onClick={async()=>{if(await confirmSearchAction(`공유본의 선박을 ${vessel}호로 갱신할까요? 구역과 기록 시각은 위 미리보기를 확인하세요.`,'공유본 갱신'))onSend('update',vessel);}}>공유본 갱신</button><button className={button} disabled={busy} onClick={async()=>{if(await confirmSearchAction('공유본을 삭제할까요? 로컬 기록은 유지되며 같은 기록의 재게시는 차단됩니다.','공유본 삭제'))onSend('delete',row.vessel);}}>공유본 삭제</button></div></>}
 </details></li>;
}
