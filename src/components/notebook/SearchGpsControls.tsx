import {gpsActiveDuration,gpsDurationLabel} from '../../services/searchGpsTime';
import {searchPlanRepository} from '../../services/searchPlanRepository';
import {useSyncExternalStore,useState} from 'react';
import type {SearchGpsRecorder} from '../../services/searchGpsRecorder';
import type {SearchAreaController} from '../../services/searchAreaState';
import type {SearchPlanLibrary} from '../../hooks/useSearchPlanLibrary';
const button='touch-manipulation select-none min-h-11 rounded-xl border border-sky-200 bg-white px-3 text-xs font-bold text-[#003360] disabled:opacity-40';
export function SearchGpsControls({gps,controller,library}:{gps:SearchGpsRecorder;controller:SearchAreaController;library:SearchPlanLibrary}){
 const state=useSyncExternalStore(gps.subscribe,gps.getSnapshot),track=useSyncExternalStore(controller.subscribeTrack,controller.getTrack),s=state.session;
 const [starting,setStarting]=useState(false),[error,setError]=useState('');
 const start=async()=>{if(starting)return;setStarting(true);setError('');try{if(!navigator.geolocation?.watchPosition)throw Error('이 기기에서 위치 서비스를 사용할 수 없습니다.');try{if(navigator.permissions&&(await navigator.permissions.query({name:'geolocation'})).state==='denied')throw Error('위치 권한이 거부됐습니다. 브라우저 설정에서 허용하세요.');}catch(e){if(e instanceof Error&&e.message.includes('거부'))throw e;}const record=await library.ensureForRecording();if(record)await gps.start(record);}catch(e){setError(e instanceof Error?e.message:'기록을 시작하지 못했습니다.');}finally{setStarting(false);}};
 const elapsed=s?gpsActiveDuration(s.elapsedMs,s.status,state.clock,state.runningSince):null,last=s?.samples.filter(p=>p.quality==='valid').at(-1);
 return <section aria-label="GPS 항적 기록" className="mt-2 border-t border-sky-100 pt-2">
  {state.recovery&&!s&&<div className="text-xs"><p>중단된 GPS 기록이 있습니다. 복구 후 직접 재개하세요.</p><button type="button" className={button} disabled={state.busy} onClick={()=>void recoverGps(gps,controller)}>기록 복구</button></div>}
  {s&&track.status==='ready'&&s.planId!==track.plan.id&&<p className="text-xs text-amber-800">다른 계획에 연결된 GPS 회차입니다.</p>}
  {s&&<p role="status" className="text-xs font-bold">{s.status==='recording'?'기록 중':s.status==='completed'?'기록 종료':'일시정지'} · {gpsDurationLabel(elapsed)} · {s.distanceNm.toFixed(2)} NM</p>}
  {s&&<p className="mt-1 text-[10px] text-slate-600">유효 {s.samples.filter(p=>p.quality==='valid').length}점 · 중단 {s.gaps.filter(g=>g.reason!=='end'&&g.reason!=='resume').length}회{last?` · ±${Math.round(last.accuracy!)}m · ${new Date(last.timestamp!).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour12:false})}`:''}</p>}
  {(!s||s.status==='completed')&&!state.recovery&&<label className="mt-1 flex min-h-11 items-center gap-2 text-xs">선박<select aria-label="GPS 기록 선박" value={state.nextVessel??''} disabled={starting||state.busy} onChange={e=>gps.setNextVessel(e.target.value as ''|'101'|'103')} className="min-h-11 rounded-xl border border-sky-200 bg-white px-2 text-base"><option value="">선박 미지정</option><option value="101">101호</option><option value="103">103호</option></select></label>}
  <div className="mt-1 flex flex-wrap gap-2">
   {(!s||s.status==='completed')&&!state.recovery&&<button type="button" className={button} disabled={starting||state.busy||track.status!=='ready'||controller.getSnapshot().editing} onClick={()=>void start()}>항적 기록 시작</button>}
   {s?.status==='recording'&&<button type="button" className={button} onClick={()=>gps.pause()}>일시정지</button>}
   {s&&(s.status==='paused'||s.status==='interrupted')&&<button type="button" className={button} disabled={state.busy} onClick={()=>void gps.resume()}>기록 재개</button>}
   {s&&s.status!=='completed'&&<button type="button" className={button+' text-rose-700'} disabled={state.busy} onClick={()=>{if(window.confirm('GPS 항적 기록을 종료하고 저장할까요?'))void gps.finish();}}>기록 종료</button>}
   {state.error&&s&&<button type="button" className={button} disabled={state.busy} onClick={()=>void gps.retrySave()}>저장 재시도</button>}
  </div>
  {(state.error||error)&&<p role="alert" className="mt-1 text-xs text-rose-700">{state.error||error}</p>}
  {state.gpsError&&s?.status!=='completed'&&<p role="status" className="mt-1 text-xs text-amber-800">{state.gpsError}</p>}
  {s?.status==='completed'&&state.savedAt&&!state.error&&!state.busy&&<p className="mt-1 text-[10px] text-slate-600">기기에 저장했습니다.</p>}
  <p className="mt-1 text-[10px] text-slate-500">15초마다 저장합니다. 화면 잠금·다른 앱 전환 시 일시정지됩니다. 복귀 후 직접 재개하세요.</p>
 </section>;
}
export function SearchGpsRecovery({gps,controller}:{gps:SearchGpsRecorder;controller:SearchAreaController}){const state=useSyncExternalStore(gps.subscribe,gps.getSnapshot);return (state.recovery||state.error)&&!state.session?<div className="rounded-xl border border-sky-200 bg-white p-2 text-xs">{state.recovery?'중단된 GPS 기록이 있습니다.':'GPS 기록을 읽지 못했습니다.'} {state.recovery&&<button type="button" className={button} disabled={state.busy} onClick={()=>void recoverGps(gps,controller)}>기록 복구</button>}{state.error&&<p role="alert">{state.error}</p>}</div>:null;}

async function recoverGps(gps:SearchGpsRecorder,controller:SearchAreaController){const recovery=gps.getSnapshot().recovery;if(!recovery)return;if((controller.getSnapshot().editing||controller.getSnapshot().confirmed)&&!window.confirm('중단된 기록의 계획을 불러와 복구할까요?'))return;try{const record=await searchPlanRepository.get(recovery.planId);controller.restore(record.plan);await gps.recover();}catch(error){gps.reportError(error);}}
