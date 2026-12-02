import {SearchComparisonPanel} from './SearchComparisonPanel';
import type {SearchGpsRecorder} from '../../services/searchGpsRecorder';
import {SearchGpsControls,SearchGpsRecovery} from './SearchGpsControls';
import {useState,useSyncExternalStore} from 'react';
import {readSearchCornerFields,validSearchPlan,type SearchCornerFields,type SearchMethod,type SearchPlan} from '../../services/searchAreaGeometry';
import type {SearchAreaController} from '../../services/searchAreaState';
import {SearchTrackSettings} from './SearchTrackSettings';
import {useSearchPlanLibrary} from '../../hooks/useSearchPlanLibrary';
import {SearchPlanLibraryActions,SearchPlanLibraryPanel} from './SearchPlanLibraryPanel';
export function SearchPatternIcon({method}:{method:SearchMethod}){
  return <svg viewBox="0 0 64 48" aria-hidden="true" className="h-9 w-12 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    {method==='parallel'?<path d="M8 40V8h12v32h12V8h12v32h12V8m-4 4 4-4 4 4"/>:<path d="M28 25v-7h8v15H20V10h24v31H12V3m-4 4 4-4 4 4"/>}
  </svg>;
}
function SearchCoordinates({controller}:{controller:SearchAreaController}){
  const plan=useSyncExternalStore(controller.subscribePreview,controller.getPreview);
  const dragging=useSyncExternalStore(controller.subscribePreview,controller.isPreviewing);
  const [entry,setEntry]=useState<{basis:SearchPlan;values:SearchCornerFields[]}|null>(null),[error,setError]=useState('');
  if(!plan)return null;
  const button='min-h-11 rounded-xl border border-sky-200 bg-white px-3 text-xs font-bold text-[#003360] disabled:opacity-40';
  const start=()=>{const basis=controller.getPreview();if(!basis||controller.isPreviewing())return;setError('');setEntry({basis,values:basis.corners.map(p=>({lat:String(p.lat),lng:String(p.lng)}))});};
  const apply=()=>{if(!entry)return;const parsed=readSearchCornerFields(entry.values);if(!parsed.ok){setError(parsed.error);return;}const result=controller.applyCoordinates(entry.basis,parsed.corners);if(!result.ok){setError(result.error);return;}setEntry(null);setError('');};
  return <details className="text-[10px] text-slate-600"><summary className="min-h-8 cursor-pointer py-2">좌표 · 구역 정보</summary>
    <p>{plan.widthM.toFixed(1)} × {plan.heightM.toFixed(1)}m · {plan.rotationDeg.toFixed(1)}° · EPSG:4326</p>
    <p>기준점 {plan.referencePoint.lat.toFixed(6)}, {plan.referencePoint.lng.toFixed(6)}</p>
    {entry?<div aria-label="꼭지점 좌표 입력" className="mt-2 space-y-2">
      <p>위도·경도(도) · 좌표 적용 전에는 구역에 반영되지 않습니다.</p>
      {entry.values.map((row,i)=><fieldset key={i} className="min-w-0"><legend className="font-bold">꼭지점 {i+1} ({'ABCD'[i]})</legend><div className="grid grid-cols-2 gap-2">{(['lat','lng'] as const).map(key=><label key={key} className="min-w-0">{key==='lat'?'위도':'경도'}<input type="text" inputMode="decimal" autoComplete="off" spellCheck={false} aria-label={`${'ABCD'[i]} ${key==='lat'?'위도':'경도'}`} maxLength={64} value={row[key]} onChange={event=>{const value=event.target.value;setEntry(old=>old?{...old,values:old.values.map((point,index)=>index===i?{...point,[key]:value}:point)}:old);setError('');}} className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-sky-200 bg-white px-2 text-base text-[#003360]"/></label>)}</div></fieldset>)}
      {error&&<p role="alert" className="text-xs text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={dragging} onClick={apply}>좌표 적용</button><button type="button" className={button} onClick={()=>{setEntry(null);setError('');}}>취소</button></div>
    </div>:<>{plan.corners.map((p,i)=><p key={i}>꼭지점 {i+1} ({'ABCD'[i]}) · {p.lat.toFixed(6)}, {p.lng.toFixed(6)}</p>)}<button type="button" className={button+' mt-2'} disabled={dragging} onClick={start}>좌표 입력</button></>}
  </details>;
}
export function SearchAreaPanel({controller,onChoose,onCloseMenu,hidden=false,gps,onEmergencyHostChange}:{controller:SearchAreaController;onChoose:(method:SearchMethod)=>void;onCloseMenu:()=>void;hidden?:boolean;gps?:SearchGpsRecorder;onEmergencyHostChange?:(host:HTMLDivElement|null)=>void}){
  const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const dragging=useSyncExternalStore(controller.subscribePreview,controller.isPreviewing);
  const library=useSearchPlanLibrary(controller,!hidden,gps);
  if(hidden)return null;
  const button='min-h-11 rounded-xl border border-sky-200 bg-white px-3 text-xs font-bold text-[#003360] disabled:opacity-40';
  const plan=state.draft??state.confirmed;
  const openLibrary=()=>{onCloseMenu();library.openRecords();};
  return <>
    {state.menuOpen&&<section aria-label="수색 방식 선택" className="pointer-events-auto mx-auto w-full max-w-xl rounded-xl border border-sky-200 bg-white p-2 text-[#003360]">
      <div className="flex items-center justify-between"><span className="px-1 text-xs font-bold">수색 방식</span><button type="button" className="min-h-11 px-3 text-xs" onClick={onCloseMenu}>닫기</button></div>
      <div className="grid grid-cols-2 gap-2">{(['parallel','expanding-square'] as const).map(method=><button type="button" key={method} onClick={()=>onChoose(method)} className={button+' flex flex-wrap items-center justify-center gap-1 py-1'}><SearchPatternIcon method={method}/><span>{method==='parallel'?'평행선 수색':'확대사각형 수색'}</span></button>)}</div>
      {!state.confirmed&&<button type="button" className="min-h-11 px-2 text-xs font-bold" onClick={openLibrary}>수색기록함</button>}
    </section>}
    {(state.editing||state.confirmed)&&<section aria-label="수색구역 설정" className="pointer-events-auto fixed inset-x-2 bottom-[max(12px,env(safe-area-inset-bottom))] z-[1100] mx-auto max-h-[35dvh] max-w-xl overflow-y-auto rounded-xl border border-sky-200 bg-white px-3 py-2 text-[#003360]">
      <p className="text-xs font-bold">{(state.method??plan?.method)==='parallel'?'평행선 수색':'확대사각형 수색'} · {state.editing?'구역 편집':'구역 확정'}</p>
      {state.editing&&!state.draft&&<p role="status" className="py-1 text-xs">지도를 눌러 수색 중심을 선택하세요</p>}
      {state.error&&<p role="alert" className="text-xs text-rose-700">{state.error}</p>}
      <div className="mt-1 flex flex-wrap gap-2">{state.editing?<>
        <button type="button" className={button} disabled={dragging||!validSearchPlan(state.draft)} onClick={controller.confirm}>구역 확정</button>
        <button type="button" className={button} onClick={controller.cancel}>편집 취소</button>
        <button type="button" className={button} onClick={controller.reset}>다시 지정</button>
      </>:<button type="button" className={button} onClick={controller.edit}>수정</button>}</div>
      {gps&&<SearchComparisonPanel gps={gps} controller={controller} library={library}/>}
      <SearchTrackSettings controller={controller}/>
      <SearchPlanLibraryActions controller={controller} library={library} onOpen={openLibrary}/>
      {gps&&<SearchGpsControls gps={gps} controller={controller} library={library}/>}
      <SearchCoordinates key={plan?.id??'empty'} controller={controller}/>
    </section>}
    {!state.confirmed&&gps&&<SearchGpsRecovery gps={gps} controller={controller}/>}
    {!state.confirmed&&!state.editing&&library.error&&library.view==='closed'&&<p role="alert" className="rounded-xl bg-white p-2 text-xs text-rose-700">{library.error}</p>}
    <SearchPlanLibraryPanel library={library} gps={gps} onEmergencyHostChange={onEmergencyHostChange}/>
  </>;
}
