import {confirmSearchAction} from './searchConfirmation';
import {useContext,useRef,useState} from 'react';
import {FirebaseAuthContext} from '../../hooks/useFirebaseAuth';
import {getFirebaseClient} from '../../services/firebaseClient';
import {searchPlanRepository} from '../../services/searchPlanRepository';
import {prepareSharedSearch,sharedSearchId,sameSharedSearch,type SharedSearchInput,type SharedSearchHistory} from '../../services/sharedSearchHistoryModel';
import {readSearchMembership,readSharedSearch,writeSharedSearch,type SharedSearchCommand} from '../../services/sharedSearchHistoryService';
import type {StoredSearchPlan} from '../../services/searchPlanRecord';
import type {SearchGpsSession} from '../../services/searchGpsModel';
import {searchToLocal} from '../../services/searchAreaGeometry';
import {recordAction} from './searchRecordPresentation';

const button=recordAction;
const time=(at:number)=>new Date(at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
type ShareProps={planId:string;sessionId?:string|null;disabled?:boolean;inline?:boolean};
export function SearchShareControl(props:ShareProps){
 const auth=useContext(FirebaseAuthContext);
 // Visibility keeps the request owner alive; authentication defines its boundary.
 return <SearchShareSession key={auth?.status==='ready'?auth.user?.uid:'unavailable'} {...props}/>;
}
function SearchShareSession({planId,sessionId=null,disabled=false,inline=false}:ShareProps){
 const auth=useContext(FirebaseAuthContext),[preview,setPreview]=useState<{plan:StoredSearchPlan;rows:SearchGpsSession[];existing:SharedSearchHistory|null;uid:string}|null>(null),[vessel,setVessel]=useState<''|'101'|'103'>(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[retry,setRetry]=useState(false);
 const pending=useRef<SharedSearchCommand|null>(null),lock=useRef(false);
 const run=async(fn:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){const message=e instanceof Error?e.message:'공유하지 못했습니다. 다시 시도하세요.';setError(message.includes('회차별로 공유')?'GPS 기록에서 공유할 기록을 선택하세요.':message);}finally{lock.current=false;setBusy(false);}};
 const client=()=>{const c=getFirebaseClient();if(!c||!auth?.user||auth.status!=='ready'||c.auth.currentUser?.uid!==auth.user.uid)throw Error('로그인 후 다시 시도하세요.');return{...c,uid:auth.user.uid};};
 const open=()=>run(async()=>{
  const c=client();if(!await readSearchMembership(c.db,c.uid))throw Error('공유하려면 Google 로그인과 이름 등록을 완료하세요.');
  const plan=await searchPlanRepository.get(planId),rows=await searchPlanRepository.listGps(planId);
  const existing=await readSharedSearch(c.db,sharedSearchId(c.uid,{sourceType:sessionId?'gps_session':'plan_only',sourcePlanId:planId,sourceSessionId:sessionId}));
  // Validate before offering a vessel choice; only the missing-vessel error is deferred.
  prepareSharedSearch(plan,rows,sessionId,'101');pending.current=null;setRetry(false);setVessel(rows.find(r=>r.id===sessionId)?.vessel??'');setPreview({plan,rows,existing,uid:c.uid});setNotice('');
 });
 let input:SharedSearchInput|null=null,validation='';
 if(preview)try{input=prepareSharedSearch(preview.plan,preview.rows,sessionId,vessel||undefined);}catch(e){validation=(e as Error).message;}
 const validPreview=preview?.uid===auth?.user?.uid&&auth?.status==='ready';
 const submit=(action:SharedSearchCommand['action'])=>run(async()=>{
  const c=client();if(!preview||!input||!validPreview)throw Error('공유 미리보기를 다시 여세요.');
  if(!pending.current&&action!=='delete'){const latest=prepareSharedSearch(await searchPlanRepository.get(planId),await searchPlanRepository.listGps(planId),sessionId,vessel||undefined);if(!sameSharedSearch(latest,input))throw Error('로컬 기록이 변경되었습니다. 미리보기를 다시 여세요.');}
  const command=pending.current??{id:sharedSearchId(c.uid,input),uid:c.uid,operationId:crypto.randomUUID(),expected:preview.existing,input:action==='delete'?preview.existing!:input,action};
  pending.current=command;setRetry(true);
  const result=await writeSharedSearch(c.db,command);pending.current=null;setRetry(false);setPreview({...preview,existing:result});setNotice(action==='delete'?'공유본이 삭제되었습니다. 로컬 기록은 유지됩니다.':'공유됨');
 });
 const existing=preview?.existing,deleted=existing?.recordStatus==='deleted',changed=!!input&&!!existing&&!sameSharedSearch(input,existing);
 return <div className={inline?'contents':'text-xs'}><button type="button" className={inline?button+' col-start-3 row-start-1':button} disabled={disabled||busy} onClick={()=>void open()}>공유하기</button>
 {error&&<p role="alert" className="col-span-full my-1 break-words text-rose-700">{error}</p>}
 {notice&&<p role="status" className="col-span-full my-1">{notice}</p>}
 {preview&&validPreview&&<section aria-label="수색이력 공유 미리보기" className="col-span-full my-2 space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
  <h4 className="font-bold">공유 미리보기</h4>
  <label className="block">선박명 <select aria-label="공유 선박" className="min-h-11 rounded border bg-white px-2 text-base" value={vessel} disabled={busy||retry||!!preview.rows.find(r=>r.id===sessionId)?.vessel} onChange={e=>setVessel(e.target.value as typeof vessel)}><option value="">선택하세요</option><option value="101">101호</option><option value="103">103호</option></select></label>
  <p>{(input?.method??preview.plan.plan.method)==='parallel'?'평행선':'확대사각형'} · {sessionId?'수색 구역 공유 · GPS 항적 제외':'계획 공유'}</p>
  {input&&<><p>{time(sessionId?input.startedAt!:input.planSavedAt)}</p><SearchShareGeometry input={input}/></>}
  {validation&&<p role="alert">{validation}</p>}
  {existing&&<p>{deleted?'삭제된 공유본 · 재게시 불가':changed?'공유됨 · 변경사항 있음':'공유됨'}</p>}
  <div className="flex flex-wrap gap-2">
   {retry?<button type="button" className={button} disabled={busy} onClick={()=>void submit(pending.current!.action)}>동일 요청 재시도</button>:<>
    <button type="button" className={button} disabled={busy||!input||deleted||!!existing&&!changed} onClick={async()=>{if(await confirmSearchAction(existing?'이 내용으로 공유본을 바꿀까요?':'이 구역을 공용 기록에 공유할까요?',existing?'공유본 갱신':'확인 후 게시'))void submit(existing?'update':'publish');}}>{existing?'공유본 갱신':'확인 후 게시'}</button>
    {existing&&!deleted&&<button type="button" className={button} disabled={busy} onClick={async()=>{if(await confirmSearchAction('공유본을 삭제할까요? 로컬 기록은 유지됩니다. 삭제한 공유본은 재게시할 수 없습니다.','공유본 삭제'))void submit('delete');}}>공유본 삭제</button>}
   </>}
   <button type="button" className={button} disabled={busy} onClick={()=>{setPreview(null);pending.current=null;setRetry(false);}}>미리보기 닫기</button>
  </div>
 </section>}</div>;
}
export function SearchShareGeometry({input}:{input:SharedSearchInput}){
 const local=input.vertices.map(p=>searchToLocal(input.center,p)!);const x=local.map(p=>p.x),y=local.map(p=>p.y),minX=Math.min(...x),maxX=Math.max(...x),minY=Math.min(...y),maxY=Math.max(...y),scale=Math.min(180/(maxX-minX),100/(maxY-minY));
 const points=local.map(p=>`${100+(p.x-(maxX+minX)/2)*scale},${60-(p.y-(maxY+minY)/2)*scale}`).join(' ');
 return <div><svg viewBox="0 0 200 120" role="img" aria-label="공유할 수색구역 개략도 · 북쪽 위" className="h-28 w-full"><polygon points={points} fill="#dbeafe" stroke="#0369a1" strokeWidth="2"/></svg><details><summary className="flex min-h-11 cursor-pointer items-center text-xs text-slate-500">좌표 보기</summary><ol className="text-xs tabular-nums">{input.vertices.map((p,i)=><li key={i}>{'ABCD'[i]}: {p.lat.toFixed(6)}, {p.lng.toFixed(6)}</li>)}</ol></details></div>;
}
