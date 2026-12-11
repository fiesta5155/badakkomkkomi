import type {SharedSearchHistory} from '../../services/sharedSearchHistoryModel';
import {useEffect} from 'react';
import {X,List} from 'lucide-react';
import type {SearchRecordManagementRequest} from '../../services/searchRecordManagement';
import {SearchComparisonPanel} from './SearchComparisonPanel';
import type {SearchGpsRecorder} from '../../services/searchGpsRecorder';
import {SearchGpsControls} from './SearchGpsControls';
import {useLayoutEffect,useRef,useState,useSyncExternalStore,type Dispatch,type SetStateAction,type ReactNode} from 'react';
import {readSearchCornerFields,validSearchPlan,type SearchCornerFields,type SearchMethod,type SearchPlan} from '../../services/searchAreaGeometry';
import {formatSearchAreaSize,formatSearchCoordinate} from '../../services/searchPlanPresentation';
import type {SearchAreaController} from '../../services/searchAreaState';
import {SearchTrackSettings} from './SearchTrackSettings';
import {useSearchPlanLibrary} from '../../hooks/useSearchPlanLibrary';
import {useSearchKeyboardInset} from '../../hooks/useSearchKeyboardInset';
import {SearchPlanLibraryActions,SearchPlanLibraryPanel,type SearchLibraryPresentation} from './SearchPlanLibraryPanel';
export function SearchPatternIcon({method}:{method:SearchMethod}){
  return <svg viewBox="0 0 64 48" aria-hidden="true" className="h-7 w-9 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    {method==='parallel'?<path d="M8 40V8h12v32h12V8h12v32h12V8m-4 4 4-4 4 4"/>:<path d="M28 25v-7h8v15H20V10h24v31H12V3m-4 4 4-4 4 4"/>}
  </svg>;
}
type CoordinateDraft={entry:{basis:SearchPlan;values:SearchCornerFields[]}|null;error:string};
function SearchSettingsScroller({children}:{children:ReactNode}){
 const root=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{const element=root.current;if(!element)return;const reveal=()=>{const focused=document.activeElement;if(!(focused instanceof HTMLElement)||!element.contains(focused)||!focused.getClientRects().length||!element.getClientRects().length)return;const field=focused.getBoundingClientRect(),box=element.getBoundingClientRect();if(field.bottom>box.bottom-8)element.scrollTop+=field.bottom-box.bottom+8;else if(field.top<box.top+8)element.scrollTop+=field.top-box.top-8;};const observer=new ResizeObserver(reveal);observer.observe(element);element.addEventListener('focusin',reveal);return()=>{observer.disconnect();element.removeEventListener('focusin',reveal);};},[]);
 return <div ref={root} data-search-settings-body className="overflow-y-auto overscroll-contain border-t border-sky-100 px-3 pb-2" style={{maxHeight:'max(88px, calc(100dvh - max(var(--search-gps-dock-height, 0px), var(--search-keyboard-inset, 0px)) - 266px))',scrollPaddingBlock:'12px'}}>{children}</div>;
}
function SearchCoordinates({controller,memory,onMemoryChange,onReset}:{controller:SearchAreaController;memory:CoordinateDraft;onMemoryChange:Dispatch<SetStateAction<CoordinateDraft>>;onReset?:()=>void}){
  const plan=useSyncExternalStore(controller.subscribePreview,controller.getPreview);
  const dragging=useSyncExternalStore(controller.subscribePreview,controller.isPreviewing);
  const entry=controller.getSnapshot().coordinateInputOpen?memory.entry:null,error=entry?memory.error:'';
  const setEntry=(next:CoordinateDraft['entry']|((old:CoordinateDraft['entry'])=>CoordinateDraft['entry']))=>{const value=typeof next==='function'?next(memory.entry):next;onMemoryChange(old=>({...old,entry:value}));controller.setCoordinateInputOpen(value!==null);};
  const setError=(value:string)=>onMemoryChange(old=>({...old,error:value}));
  if(!plan)return null;
  const button='min-h-10 rounded-xl border border-sky-200 bg-white px-2 text-xs font-bold text-[#003360] disabled:opacity-40';
  const start=()=>{const basis=controller.getPreview();if(!basis||controller.isPreviewing())return;setError('');setEntry({basis,values:basis.corners.map(p=>({lat:String(p.lat),lng:String(p.lng)}))});};
  const apply=()=>{if(!entry)return;const parsed=readSearchCornerFields(entry.values);if(!parsed.ok){setError(parsed.error);return;}const result=controller.applyCoordinates(entry.basis,parsed.corners);if(!result.ok){setError(result.error);return;}setEntry(null);setError('');};
  return <details className="text-[10px] text-slate-600"><summary className="min-h-10 cursor-pointer py-2">좌표 · 구역 정보</summary>
    <p>구역 크기: {formatSearchAreaSize(plan)}</p>
    <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 tabular-nums"><span>기준점</span><span>{formatSearchCoordinate(plan.referencePoint)}</span></div>
    {entry?<div aria-label="꼭지점 좌표 입력" className="mt-2 space-y-2">
      {entry.values.map((row,i)=><fieldset key={i} className="min-w-0"><legend className="font-bold">{'ABCD'[i]}</legend><div className="grid grid-cols-2 gap-2">{(['lat','lng'] as const).map(key=><label key={key} className="min-w-0">{key==='lat'?'위도':'경도'}<input type="text" inputMode="decimal" autoComplete="off" spellCheck={false} aria-label={`${'ABCD'[i]} ${key==='lat'?'위도':'경도'}`} maxLength={64} value={row[key]} onChange={event=>{const value=event.target.value;setEntry(old=>old?{...old,values:old.values.map((point,index)=>index===i?{...point,[key]:value}:point)}:old);setError('');}} className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-sky-200 bg-white px-2 text-base text-[#003360]"/></label>)}</div></fieldset>)}
      {error&&<p role="alert" className="text-xs text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={dragging} onClick={apply}>좌표 적용</button><button type="button" className={button} onClick={()=>{setEntry(null);setError('');}}>취소</button></div>
    </div>:<><dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 tabular-nums">{plan.corners.map((p,i)=><div key={i} className="contents"><dt className="min-w-7">{'ABCD'[i]}</dt><dd>{formatSearchCoordinate(p)}</dd></div>)}</dl><button type="button" className={button+' mt-1'} disabled={dragging} onClick={start}>좌표 입력</button></>}
    {onReset&&<button type="button" className={button+' ml-2 mt-1'} disabled={dragging} onClick={onReset}>다시 지정</button>}
  </details>;
}
export function SearchAreaPanel({mobReference,onExport,onMobHistory,onRefreshHistory,controller,onChoose,onClose,managementRequest,onActivateRecord,hidden=false,suspended=false,mobPreparing=false,gps,workspaceVisible=true,controlsVisible=true,modalOpen=false,performedManager,onPerformedRecord,onSharedPreview}:{mobReference?:{lat:number;lng:number}|null;onExport?:(key?:string)=>void;onMobHistory?:()=>void;onRefreshHistory?:()=>void;controller:SearchAreaController;onSharedPreview?:(row:SharedSearchHistory)=>void;onChoose:(method:SearchMethod)=>void;onClose:()=>void;managementRequest?:SearchRecordManagementRequest|null;onActivateRecord?:()=>void;hidden?:boolean;suspended?:boolean;mobPreparing?:boolean;gps?:SearchGpsRecorder;workspaceVisible?:boolean;controlsVisible?:boolean;modalOpen?:boolean;performedManager?:(close:()=>void,active:boolean,presentation:SearchLibraryPresentation)=>ReactNode;onPerformedRecord?:(source:{planId:string;sessionId:string|null})=>void}){
  const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  const dragging=useSyncExternalStore(controller.subscribePreview,controller.isPreviewing);
  const library=useSearchPlanLibrary(controller,!hidden,gps,onActivateRecord);
  const managementOpener=useRef(library.openManagement);
  useLayoutEffect(()=>{managementOpener.current=library.openManagement;});
  useEffect(()=>{if(managementRequest)managementOpener.current(managementRequest.target,managementRequest.shared);},[managementRequest]);
  useSearchKeyboardInset();
  const [coordinateMemory,setCoordinateMemory]=useState<CoordinateDraft>({entry:null,error:''});
  const button='min-h-10 shrink-0 whitespace-nowrap rounded-xl border border-sky-200 bg-white px-2 text-xs font-bold text-[#003360] disabled:opacity-40';
  const plan=state.draft??state.confirmed;
  const settings=useRef<HTMLDetailsElement>(null);
  const [confirmationError,setConfirmationError]=useState('');
  const collapse=()=>{if(settings.current)settings.current.open=false;};
  const confirm=()=>{const track=controller.getTrack();if(track.status!=='ready'){setConfirmationError(track.status==='invalid'?track.message:'간격·방향·속력을 확인하세요.');return;}controller.confirm();if(!controller.getSnapshot().editing){setConfirmationError('');collapse();}};
  const focus=()=>{collapse();controller.focus();};
  return <>
    {gps&&<SearchGpsControls onPerformedRecord={onPerformedRecord} gps={gps} controller={controller} library={library} mobActive={suspended} uiVisible={workspaceVisible&&controlsVisible}/>}
    <div hidden={hidden||!workspaceVisible||modalOpen}><section id="search-support-panel" aria-label="수색지원" className="pointer-events-auto mx-auto w-full max-w-xl rounded-xl border border-sky-200 bg-white px-2 text-[#003360]">
      <div className="flex items-center justify-between"><span className="text-xs font-bold">수색지원</span><div className="flex"><button type="button" className="flex h-11 w-11 items-center justify-center" aria-label="MOB 이력함" onClick={onMobHistory}><List size={18}/></button><button type="button" onClick={onClose} aria-label="수색지원 닫기" title="수색지원 닫기" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-sky-50"><X className="h-5 w-5" aria-hidden="true"/></button></div></div>
      {state.menuOpen&&!state.mobDraftPending&&!suspended&&<div role="region" aria-label="수색 방식 선택" className="grid grid-cols-2 gap-2 pb-2">{(['parallel','expanding-square'] as const).map(method=><button type="button" key={method} onClick={()=>onChoose(method)} className="flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-xl border border-sky-200 bg-white px-1 py-1 text-[11px] font-bold text-[#003360]"><SearchPatternIcon method={method}/><span className="min-w-0 break-keep">{method==='parallel'?'평행선 수색':'확대사각형 수색'}</span></button>)}</div>}
    </section></div>
    <div hidden={hidden||suspended||!workspaceVisible||modalOpen}>
    {state.mobDraftPending&&!suspended&&!mobPreparing&&<section aria-label="MOB 후 수색 편집 복원" style={{bottom:'calc(var(--search-gps-dock-height, 0px) + 12px)'}} className="pointer-events-auto fixed inset-x-2 z-[1100] mx-auto max-w-xl rounded-xl border border-sky-200 bg-white p-3 text-xs text-[#003360]">
      <p>미확정 구역·좌표 입력을 이 화면의 메모리에 보존했습니다. 자동 적용하거나 저장하지 않았습니다.</p>
      <div className="mt-2 flex flex-wrap gap-2"><button type="button" className={button} onClick={()=>controller.resolveMobDraft(true)}>편집 복원</button><button type="button" className={button} onClick={()=>{setCoordinateMemory({entry:null,error:''});controller.resolveMobDraft(false);}}>임시값 버리기</button></div>
    </section>}
    {(state.editing||state.confirmed)&&!state.mobDraftPending&&<section aria-label="수색구역 설정" style={{bottom:'calc(max(var(--search-gps-dock-height, 0px), var(--search-keyboard-inset, 0px)) + max(12px, env(safe-area-inset-bottom)))'}} className="pointer-events-auto fixed inset-x-2 z-[1100] mx-auto max-w-xl overflow-hidden rounded-xl border border-sky-200 bg-white text-[#003360]">
      <details ref={settings} data-search-settings-panel className="group/settings">
      <summary className="min-h-11 cursor-pointer list-none px-3 py-2 text-xs"><span className="flex min-h-7 items-center justify-between gap-3"><span className="min-w-0 font-bold">수색 설정 · {(state.method??plan?.method)==='parallel'?'평행선':'확대사각형'}</span><span className="shrink-0 font-bold text-sky-800"><span className="group-open/settings:hidden">펼치기 ＋</span><span className="hidden group-open/settings:inline">접기 −</span></span></span>
      {state.editing&&!state.draft&&<span role="status" className="block pt-1">지도를 눌러 수색 중심을 선택하세요</span>}
      {state.error&&<span role="alert" className="block text-rose-700">{state.error}</span>}
      </summary>
      <SearchSettingsScroller>
      <div className="py-1">
      <button type="button" className={button} onClick={controller.openMenu}>{(state.method??plan?.method)==='parallel'?'평행선 수색':'확대사각형 수색'} ▾</button>
      {state.error&&<p role="alert" className="text-xs text-rose-700">{state.error}</p>}
      {mobReference&&state.editing&&!state.draft&&<button type="button" className={button} onClick={()=>controller.select(mobReference.lat,mobReference.lng)}>MOB 위치</button>}
      <SearchTrackSettings controller={controller}/>
      <SearchCoordinates key={plan?.id??'empty'} controller={controller} memory={coordinateMemory} onMemoryChange={setCoordinateMemory} onReset={state.editing?()=>{setConfirmationError('');controller.reset();}:undefined}/>
      {confirmationError&&<p role="alert" className="text-xs text-rose-700">{confirmationError}</p>}
      <div className="mt-1 flex items-center gap-2">{state.editing?<>
        <button type="button" className={button.replace('border-sky-200 bg-white','border-[#00846c] bg-[#00846c]').replace('text-[#003360]','text-white')} disabled={dragging||!validSearchPlan(state.draft)} onClick={confirm}>구역 확정</button>
        <button type="button" className={button} disabled={!plan||dragging} onClick={focus}>지도 확인</button>
        <button type="button" className={button} onClick={()=>{setConfirmationError('');controller.cancel();}}>편집 취소</button>
      </>:<><button type="button" className={button} onClick={()=>{setConfirmationError('');controller.edit();}}>수정</button><button type="button" className={button} disabled={!plan||dragging} onClick={focus}>지도 확인</button></>}</div>
      {gps&&<SearchComparisonPanel gps={gps} controller={controller} library={library}/>}
      </div>
      <details data-search-settings-section="records" className="border-t border-sky-100">
      <summary className="min-h-11 cursor-pointer py-3 text-xs font-bold">계획 저장·반출</summary>
      <SearchPlanLibraryActions controller={controller} library={library}/>
      </details>
      </SearchSettingsScroller>
      </details>
    </section>}
    {!state.confirmed&&!state.editing&&library.error&&library.view==='closed'&&<p role="alert" className="rounded-xl bg-white p-2 text-xs text-rose-700">{library.error}</p>}
    </div>
    <SearchPlanLibraryPanel onExport={onExport} onRefreshHistory={onRefreshHistory} onSharedPreview={onSharedPreview} performedManager={performedManager} onPerformedRecord={onPerformedRecord} library={library} gps={gps} hidden={!workspaceVisible||suspended||hidden&&!library.external}/>
  </>;
}
