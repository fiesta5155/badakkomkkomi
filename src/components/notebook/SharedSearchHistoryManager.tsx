import {useContext,useRef,useState} from 'react';
import {FirebaseAuthContext} from '../../hooks/useFirebaseAuth';
import {getFirebaseClient} from '../../services/firebaseClient';
import {listSharedSearch,readSearchMembership,writeSharedSearch,type SharedSearchCommand} from '../../services/sharedSearchHistoryService';
import type {SharedSearchHistory} from '../../services/sharedSearchHistoryModel';
import {SearchShareGeometry} from './SearchShareControl';
const button='min-h-11 rounded-xl border border-sky-200 bg-white px-3 text-xs font-bold disabled:opacity-40';
export function SharedSearchHistoryManager(){
 const auth=useContext(FirebaseAuthContext),[rows,setRows]=useState<SharedSearchHistory[]|null>(null),[owner,setOwner]=useState(''),[role,setRole]=useState<'staff'|'admin'|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState<SharedSearchCommand|null>(null),lock=useRef(false);
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'공유 요청 실패');}finally{lock.current=false;setBusy(false);}};
 const client=()=>{const c=getFirebaseClient();if(!c||auth?.status!=='ready'||!auth.user||c.auth.currentUser?.uid!==auth.user.uid)throw Error('Google 로그인과 직원 프로필이 필요합니다.');return{...c,uid:auth.user.uid};};
 const load=(afterId?:string)=>run(async()=>{const c=client(),member=await readSearchMembership(c.db,c.uid);if(!member)throw Error('수색이력 직원 승인이 필요합니다.');const next=await listSharedSearch(c.db,afterId);setRows(next);setOwner(c.uid);setRole(member);setRetry(null);});
 const send=(cmd:SharedSearchCommand)=>run(async()=>{const c=client();if(c.uid!==cmd.uid)throw Error('계정이 변경되었습니다. 다시 조회하세요.');setRetry(cmd);const row=await writeSharedSearch(c.db,cmd);setRetry(null);setRows(old=>old?.map(p=>p.id===cmd.id?row!:p)??null);});
 return <section className="my-2 space-y-2 text-xs" aria-label="공용 수색이력 관리"><button className={button} disabled={busy} onClick={()=>void load()}>공용 공유본 조회·관리</button>
 {error&&<p role="alert" className="text-rose-700">{error}</p>}
 {retry&&retry.uid===auth?.user?.uid&&<button className={button} disabled={busy} onClick={()=>void send(retry)}>실패한 동일 요청 재시도</button>}
 {rows&&owner===auth?.user?.uid&&auth.status==='ready'&&<><p>페이지당 최대 100건 · 로컬 기록 삭제와 독립적으로 보존됩니다.</p>{!rows.length&&<p>공유본이 없습니다.</p>}<ul className="space-y-2">{rows.map(row=><SharedRow key={row.id+'-'+row.revision} row={row} editable={role==='admin'||row.authorUid===owner} busy={busy||!!retry} onSend={(action,vessel)=>{const cmd:SharedSearchCommand={id:row.id,uid:owner,input:action==='delete'?row:{...row,vessel},expected:row,action,operationId:crypto.randomUUID()};void send(cmd);}}/>)}</ul>{rows.length===100&&<button className={button} disabled={busy||!!retry} onClick={()=>void load(rows.at(-1)!.id)}>다음 100건</button>}<button className={button} disabled={busy} onClick={()=>{setRows(null);setRetry(null);}}>공유본 목록 닫기</button></>}
 </section>;
}
function SharedRow({row,editable,busy,onSend}:{row:SharedSearchHistory;editable:boolean;busy:boolean;onSend:(action:'update'|'delete',vessel:'101'|'103')=>void}){
 const [vessel,setVessel]=useState(row.vessel);
 return <li className="rounded-xl border border-sky-200 p-2"><details><summary className="min-h-11 break-words">{row.vessel}호 · {row.sourceType==='gps_session'?'GPS 회차':'계획만 공유 · GPS 없음'} · {row.recordStatus==='deleted'?'삭제됨':'공유됨'} · {row.sourcePlanId}</summary>
 <p>{row.sourceType==='gps_session'?'기록 시작 '+new Date(row.startedAt!).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' ~ '+new Date(row.endedAt!).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'계획 저장·수정 '+new Date(row.planSavedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · 수색 수행 시각 아님'} · {row.method==='parallel'?'평행선':'확대사각형'}</p><SearchShareGeometry input={row}/>
 {editable&&row.recordStatus==='published'&&<><label>공유본 선박 <select aria-label="관리할 공유본 선박" className="min-h-11 text-base" value={vessel} disabled={busy} onChange={e=>setVessel(e.target.value as typeof vessel)}><option value="101">101호</option><option value="103">103호</option></select></label><div className="flex flex-wrap gap-2"><button className={button} disabled={busy||vessel===row.vessel} onClick={()=>{if(window.confirm(`공유본의 선박을 ${vessel}호로 갱신할까요? 구역과 기록 시각은 위 미리보기를 확인하세요.`))onSend('update',vessel);}}>공유본 갱신</button><button className={button} disabled={busy} onClick={()=>{if(window.confirm('공유본을 삭제할까요? 로컬 기록은 유지되며 같은 기록의 재게시는 차단됩니다.'))onSend('delete',row.vessel);}}>공유본 삭제</button></div></>}
 </details></li>;
}
