import { AuthorLabel } from '../auth/AuthorLabel';
import {HistoryDisplayCheckbox,useHistoryDisplayList} from './SearchHistoryVisibility';
import {sharedDisplayKey} from '../../services/searchHistoryVisibility';
import {confirmSearchAction} from './searchConfirmation';
import {useContext,useEffect,useRef,useState} from 'react';
import {FirebaseAuthContext} from '../../hooks/useFirebaseAuth';
import {getFirebaseClient} from '../../services/firebaseClient';
import {isSharedSearchAccessError,listInvalidSharedSearch,listSharedSearchPage,readSearchMembership,recoverInvalidSharedSearch,writeSharedSearch,type InvalidSharedSearchPage,type SharedSearchCommand,type SharedSearchPage,type SharedSearchRecoveryCommand} from '../../services/sharedSearchHistoryService';
import type {SharedSearchHistory} from '../../services/sharedSearchHistoryModel';
import {RefreshCw} from 'lucide-react';
import {SearchRecordCard,SearchRecordMore} from './SearchRecordCard';
import {recordAction,recordTime,recordMethod} from './searchRecordPresentation';
const button='min-h-11 rounded-xl border border-sky-200 bg-white px-3 text-xs font-bold disabled:opacity-40';
interface ManagerPresentation {onExport?:(key?:string)=>void;onPreview?:(row:SharedSearchHistory)=>void;active?:boolean;refreshKey?:number;embedded?:boolean;names?:Record<string,string>;onCount?:(count:number|null)=>void}
export function SharedSearchHistoryManager(props:ManagerPresentation){
 const auth=useContext(FirebaseAuthContext);
 return <SharedManagerSession key={auth?.status==='ready'?auth.user?.uid:'unavailable'} auth={auth} {...props}/>;
}
function SharedManagerSession({onExport,auth,active:visible=true,refreshKey=0,embedded=false,names={},onCount,onPreview}:{auth:React.ContextType<typeof FirebaseAuthContext>}&ManagerPresentation){
 const [page,setPage]=useState<SharedSearchPage|null>(null),[role,setRole]=useState<'staff'|'admin'|null>(null),[cursor,setCursor]=useState<string|undefined>(),[recovery,setRecovery]=useState<InvalidSharedSearchPage|null>(null),[recoveryCursor,setRecoveryCursor]=useState<string|undefined>();
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[retry,setRetry]=useState<SharedSearchCommand|null>(null),[recoveryRetry,setRecoveryRetry]=useState<SharedSearchRecoveryCommand|null>(null);
 const lock=useRef(false),live=useRef(true),uid=auth?.user?.uid;
 useHistoryDisplayList(page?.records.filter(row=>row.recordStatus==='published').map(row=>sharedDisplayKey(row))??[],visible);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const client=()=>{const c=getFirebaseClient();if(!c||auth?.status!=='ready'||!uid||c.auth.currentUser?.uid!==uid)throw Error('로그인 후 다시 시도하세요.');return{...c,uid};};
 const active=()=>live.current&&!!uid&&getFirebaseClient()?.auth.currentUser?.uid===uid;
 const clear=()=>{setPage(null);setRole(null);setRecovery(null);setRetry(null);setRecoveryRetry(null);};
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');try{await fn();}catch(e){if(live.current){if(isSharedSearchAccessError(e)){setPage(null);setRole(null);setRecovery(null);setError('로그인 상태나 수정 권한을 확인하세요.');}else setError(e instanceof Error&&!('code'in e)?e.message:'처리하지 못했습니다. 연결을 확인하고 다시 시도하세요.');}}finally{lock.current=false;if(live.current)setBusy(false);}};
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
 useEffect(()=>{if(visible&&!lock.current&&!pending)void load();},[visible,refreshKey]);
 useEffect(()=>{onCount?.(page?.records.filter(row=>row.recordStatus==='published').length??null);},[page,onCount]);
 return <section className="space-y-1.5 text-xs" aria-label="공용 수색이력 관리">
  {!embedded&&<div className="flex justify-end"><button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg bg-sky-50" aria-label="공용 기록 새로고침" title="새로고침" disabled={busy||pending} onClick={()=>void load()}><RefreshCw size={17}/></button></div>}
  {busy&&<p role="status" className="text-slate-500">처리 중…</p>}
  {error&&<p role="alert" className="text-rose-700">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {retry&&<button className={button} disabled={busy} onClick={()=>void send(retry)}>실패한 동일 요청 재시도</button>}
  {recoveryRetry&&<div>{role==='admin'&&<p className="break-all">삭제 결과 확인 필요: {recoveryRetry.id}</p>}<button className={button} disabled={busy} onClick={()=>void removeInvalid(recoveryRetry)}>동일 삭제 요청 재시도</button></div>}
  {page&&auth?.status==='ready'&&<>
   {!!page.invalidCount&&<p role="status">일부 기록을 표시하지 못했습니다. 정상 기록은 계속 이용할 수 있습니다.</p>}
   {!embedded&&!page.scannedCount&&<p className="py-4 text-center text-slate-500">공용 기록이 없습니다.</p>}
   <ul className="space-y-1.5">{page.records.filter(row=>row.recordStatus==='published').map(row=><SharedRow onExport={onExport} onPreview={onPreview} key={row.id} row={row} name={row.authorUid===uid?names[row.sourcePlanId]:undefined} editable={role==='admin'||row.authorUid===uid} busy={busy||pending} onSend={(action,vessel)=>void send({id:row.id,uid:uid!,input:action==='delete'?row:{...row,vessel},expected:row,action,operationId:crypto.randomUUID()})}/>)}</ul>
   {page.records.some(row=>row.recordStatus==='deleted')&&<details><summary className="flex min-h-11 cursor-pointer items-center text-slate-500">삭제된 기록</summary><ul className="space-y-2">{page.records.filter(row=>row.recordStatus==='deleted').map(row=><SharedRow key={row.id} row={row} editable={false} busy={busy} onSend={()=>{}}/>)}</ul></details>}
   {page.nextCursor&&<button className={recordAction} disabled={busy||pending} onClick={()=>void load(page.nextCursor!)}>더 보기</button>}
   {role==='admin'&&<details><summary className="flex min-h-11 cursor-pointer items-center text-slate-500">불러오지 못한 기록 관리</summary><button className={button} disabled={busy||pending} onClick={()=>void loadRecovery(cursor)}>불량 공유본 관리자 복구</button>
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
   </section>}</details>}
  </>}
 </section>;
}
function SharedRow({onExport,row,name,editable,busy,onSend,onPreview}:{onExport?:(key?:string)=>void;row:SharedSearchHistory;onPreview?:(row:SharedSearchHistory)=>void;name?:string;editable:boolean;busy:boolean;onSend:(action:'update'|'delete',vessel:'101'|'103')=>void}){
 const [vessel,setVessel]=useState(row.vessel);
 useEffect(()=>setVessel(row.vessel),[row.vessel]);
 return <li><SearchRecordCard mapVisibility={row.recordStatus==='published'?<HistoryDisplayCheckbox id={sharedDisplayKey(row)} name={name??row.vessel+'호 공유본'}/>:undefined} title={name??`${row.vessel}호 ${recordMethod(row.method)}`} date={recordTime(row.sourceType==='gps_session'?row.startedAt!:row.planSavedAt)} method={<>{recordMethod(row.method)} · {row.vessel}호{row.recordStatus==='deleted'?' · 삭제됨':''}</>}><div className="search-record-actions grid grid-cols-[repeat(3,minmax(0,1fr))_44px] items-start gap-1">{onPreview&&row.recordStatus==='published'&&<button type="button" className={recordAction} disabled={busy} onClick={()=>onPreview(row)}>지도에서 보기</button>}{onExport&&row.recordStatus==='published'&&<button type="button" className={recordAction} disabled={busy} onClick={()=>onExport('shared:'+row.id)}>반출</button>}{editable&&row.recordStatus==='published'&&<SearchRecordMore><button className={button} disabled={busy||vessel===row.vessel} onClick={async()=>{if(await confirmSearchAction(`공유본의 선박을 ${vessel}호로 갱신할까요? 구역과 기록 시각은 위 미리보기를 확인하세요.`,'공유본 갱신'))onSend('update',vessel);}}>공유본 갱신</button><button className={button+' text-rose-700'} disabled={busy} onClick={async()=>{if(await confirmSearchAction('공유본을 삭제할까요? 로컬 기록은 유지되며 같은 기록의 재게시는 차단됩니다.','공유본 삭제'))onSend('delete',row.vessel);}}>공유본 삭제</button></SearchRecordMore>}</div><details><summary className="flex min-h-11 cursor-pointer items-center text-xs text-slate-500">좌표 보기</summary><ol className="text-xs tabular-nums">{row.vertices.map((p,i)=><li key={i}>{'ABCD'[i]}: {p.lat.toFixed(6)}, {p.lng.toFixed(6)}</li>)}</ol></details>
 {editable&&row.recordStatus==='published'&&<><label>공유본 선박 <select aria-label="관리할 공유본 선박" className="min-h-11 text-base" value={vessel} disabled={busy} onChange={e=>setVessel(e.target.value as typeof vessel)}><option value="101">101호</option><option value="103">103호</option></select></label></>}
 {row.authorName && <p className="text-xs"><AuthorLabel uid={row.authorUid} name={row.authorName} officeId={row.authorOfficeId}/></p>}
 </SearchRecordCard></li>;
}
