import {cancelSearchConfirmation,confirmSearchAction} from './searchConfirmation';
import {gpsActiveDuration,gpsDurationLabel} from '../../services/searchGpsTime';
import {searchPlanRepository} from '../../services/searchPlanRepository';
import {useSyncExternalStore,useState,useRef,useContext,useEffect} from 'react';
import {FirebaseAuthContext} from '../../hooks/useFirebaseAuth';
import {loadSearchVessel,saveSearchVessel,type SearchVesselPreference} from '../../services/searchSettingPreferences';
import {SearchGpsDock} from './SearchGpsDock';
import type {SearchGpsRecorder} from '../../services/searchGpsRecorder';
import type {SearchAreaController} from '../../services/searchAreaState';
import type {SearchPlanLibrary} from '../../hooks/useSearchPlanLibrary';
const button='touch-manipulation select-none min-h-11 shrink-0 whitespace-nowrap rounded-xl border border-sky-200 bg-white px-2 text-xs font-bold text-[#003360] disabled:opacity-40';
export function SearchGpsControls({gps,controller,library,mobActive=false,uiVisible=true,onPerformedRecord}:{gps:SearchGpsRecorder;controller:SearchAreaController;library:SearchPlanLibrary;mobActive?:boolean;uiVisible?:boolean;onPerformedRecord?:(source:{planId:string;sessionId:string|null})=>void}){
 const state=useSyncExternalStore(gps.subscribe,gps.getSnapshot),track=useSyncExternalStore(controller.subscribeTrack,controller.getTrack),s=state.session;
 const area=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
 const auth=useContext(FirebaseAuthContext),uid=auth?.status==='ready'?auth.user?.uid:null;
 const planId=area.draft?.id??area.confirmed?.id;
 const comparison=state.comparison;
 const compared=comparison&&comparison.plan.id===planId&&comparison.selected.length===1?comparison.rows.find(row=>row.id===comparison.selected[0]):null;
 const linked=[state.session,state.viewed,state.recovery,compared].find(row=>row&&row.planId===planId),linkedId=linked?.id,linkedVessel=linked?.vessel;
 const sessionStatus=state.session?.status;
 useEffect(()=>{gps.setNextVessel(loadSearchVessel(uid,linkedVessel));},[gps,uid,planId,linkedId,linkedVessel,sessionStatus]);
 const [starting,setStarting]=useState(false),[error,setError]=useState(''),startingLock=useRef(false),finishing=useRef(false);
 const start=async()=>{if(startingLock.current)return;startingLock.current=true;setStarting(true);setError('');try{if(!navigator.geolocation?.watchPosition)throw Error('이 기기에서 위치 서비스를 사용할 수 없습니다.');try{if(navigator.permissions&&(await navigator.permissions.query({name:'geolocation'})).state==='denied')throw Error('위치 권한이 거부됐습니다. 브라우저 설정에서 허용하세요.');}catch(e){if(e instanceof Error&&e.message.includes('거부'))throw e;}const record=await library.ensureForRecording();if(record)await gps.start(record);}catch(e){setError(e instanceof Error?e.message:'기록을 시작하지 못했습니다.');}finally{startingLock.current=false;setStarting(false);}};
 const finish=async()=>{if(finishing.current||gps.getSnapshot().busy)return;finishing.current=true;const id=gps.getSnapshot().session?.id;try{cancelSearchConfirmation();if(await confirmSearchAction('GPS 항적 기록을 종료하고 저장할까요?','종료하고 저장','계속 기록')){if(gps.getSnapshot().session?.id===id)await gps.finish();}}finally{finishing.current=false;}};
 const elapsed=s?gpsActiveDuration(s.elapsedMs,s.status,state.clock,state.runningSince):null;
 return <SearchGpsDock visible={uiVisible}>
  {state.recovery&&!s&&<div className="text-xs"><p>중단된 GPS 기록이 있습니다. 복구 후 직접 재개하세요.</p><button type="button" className={button} disabled={state.busy||mobActive} onClick={()=>void recoverGps(gps,controller)}>기록 복구</button></div>}
  {s&&track.status==='ready'&&s.planId!==track.plan.id&&<p className="text-xs text-amber-800">다른 계획에 연결된 GPS 회차입니다.</p>}
  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
  {s&&<p role="status" className={'min-w-0 text-[11px] font-bold tabular-nums '+(s.status==='completed'?'basis-full':'flex-1 basis-24')}>{s.status==='recording'?'기록 중':s.status==='completed'?'기록 종료':'일시정지'} · {gpsDurationLabel(elapsed)} · {s.distanceNm.toFixed(2)} NM</p>}
  {(!s||s.status==='completed')&&!state.recovery&&<label className="flex min-h-11 min-w-0 flex-1 items-center gap-1 text-xs">선박<select aria-label="GPS 기록 선박" value={state.nextVessel??''} disabled={starting||state.busy||mobActive} onChange={e=>{const value=e.target.value as SearchVesselPreference;gps.setNextVessel(value);saveSearchVessel(uid,value);}} className="h-11 min-w-0 flex-1 rounded-xl border border-sky-200 bg-white px-2 text-base"><option value="">선박 미지정</option><option value="101">101호</option><option value="103">103호</option></select></label>}
   {(!s||s.status==='completed')&&!state.recovery&&<button type="button" className={button} disabled={starting||state.busy||mobActive||track.status!=='ready'||area.editing||!!state.error} onClick={()=>void start()}>항적 기록 시작</button>}
   {s?.status==='recording'&&<button type="button" className={button} disabled={state.busy} onClick={()=>gps.pause()}>일시정지</button>}
   {s&&(s.status==='paused'||s.status==='interrupted')&&<button type="button" className={button} disabled={state.busy||mobActive} onClick={()=>void gps.resume()}>기록 재개</button>}
   {s&&s.status!=='completed'&&<button type="button" className={button+' text-rose-700'} disabled={state.busy||mobActive} onClick={()=>void finish()}>기록 종료</button>}
   {state.error&&s&&<button type="button" className={button} disabled={state.busy} onClick={()=>void gps.retrySave()}>저장 재시도</button>}
   {state.error&&!s&&!state.recovery&&<button type="button" className={button} disabled={state.busy} onClick={()=>void gps.retrySave().then(()=>gps.initialize())}>기록 다시 읽기</button>}
   {s?.status==='completed'&&onPerformedRecord&&!state.error&&<button type="button" className={button} disabled={state.busy||mobActive} onClick={()=>onPerformedRecord({planId:s.planId,sessionId:s.id})}>수색범위 기록</button>}
  </div>
  {(state.error||error)&&<p role="alert" className="mt-1 break-words text-xs text-rose-700">{state.error||error}</p>}
  {state.gpsError&&s?.status!=='completed'&&<p role="status" className="mt-1 text-xs text-amber-800">{state.gpsError}</p>}
  {s?.status==='completed'&&state.savedAt&&!state.error&&!state.busy&&<p className="mt-1 text-[10px] text-slate-600">기기에 저장했습니다.</p>}
  {state.busy&&<p role="status" className="text-xs">GPS 기록 저장 중…</p>}
  {mobActive&&<p className="mt-1 text-xs">MOB 대응 중 · 기록 일시정지 · 종료 후 직접 재개</p>}
 </SearchGpsDock>;
}
export function SearchGpsRecovery({gps,controller}:{gps:SearchGpsRecorder;controller:SearchAreaController}){const state=useSyncExternalStore(gps.subscribe,gps.getSnapshot);return (state.recovery||state.error)&&!state.session?<div className="rounded-xl border border-sky-200 bg-white p-2 text-xs">{state.recovery?'중단된 GPS 기록이 있습니다.':'GPS 기록을 읽지 못했습니다.'} {state.recovery&&<button type="button" className={button} disabled={state.busy} onClick={()=>void recoverGps(gps,controller)}>기록 복구</button>}{state.error&&<p role="alert">{state.error}</p>}</div>:null;}

async function recoverGps(gps:SearchGpsRecorder,controller:SearchAreaController){const recovery=gps.getSnapshot().recovery;if(!recovery)return;const basis=controller.getSnapshot();if((basis.editing||basis.confirmed)&&!await confirmSearchAction('중단된 기록의 계획을 불러와 복구할까요?','계획 불러와 복구'))return;if(controller.getSnapshot()!==basis)return;try{const record=await searchPlanRepository.get(recovery.planId);if(controller.getSnapshot()!==basis)return;controller.restore(record.plan);await gps.recover();}catch(error){gps.reportError(error);}}
