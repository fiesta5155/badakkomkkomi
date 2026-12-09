import type {LocalDeleteTarget} from '../../services/searchLocalDeletion';
import type {SearchGpsSession} from '../../services/searchGpsModel';
import {FirebaseAuthContext} from '../../hooks/useFirebaseAuth';
import {HistoryDisplayCheckbox,HistoryDisplayAllCheckbox,HistoryDisplayError,useHistoryDisplayList,useCheckedHistoryItems} from './SearchHistoryVisibility';
import {planDisplayKey,sessionDisplayKey} from '../../services/searchHistoryVisibility';
import type {SharedSearchHistory} from '../../services/sharedSearchHistoryModel';
import {SharedSearchHistoryManager} from './SharedSearchHistoryManager';
import {SearchShareControl} from './SearchShareControl';
import type {SearchGpsRecorder} from '../../services/searchGpsRecorder';
import {useContext,useCallback,useEffect,useId,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {RefreshCw,X,ArrowLeft,Download} from 'lucide-react';
import {SearchRecordCard,SearchRecordMore} from './SearchRecordCard';
import {recordAction,recordTime,recordMethod,recordDistance} from './searchRecordPresentation';
import type {SearchPlanSummary} from '../../services/searchPlanRecord';
import type {SearchAreaController} from '../../services/searchAreaState';
import type {SearchPlanLibrary} from '../../hooks/useSearchPlanLibrary';
type LibraryTabs={tab:'local'|'shared';kind:'plan'|'record'};
const tabKey=(uid:string|null)=>'bada_search_library_tabs_v1:'+encodeURIComponent(uid??'guest');
function readTabs(uid:string|null):LibraryTabs{try{const value=JSON.parse(localStorage.getItem(tabKey(uid))??'null');return{tab:value?.tab==='shared'?'shared':'local',kind:value?.kind==='record'?'record':'plan'};}catch{return{tab:'local',kind:'plan'};}}
const button='min-h-11 rounded-xl border border-sky-200 bg-white px-3 text-xs font-bold text-[#003360] disabled:opacity-40';
export interface SearchLibraryPresentation {tab:'local'|'shared';kind:'plan'|'record';refreshKey:number;plans:readonly SearchPlanSummary[];sharedLegacyCount:number|null;actionHost:HTMLDivElement|null;onCount:(count:number)=>void;disabled:boolean;onLocalTargets?:(targets:(LocalDeleteTarget&{displayKey:string})[])=>void}
export function SearchPlanLibraryActions({controller,library}:{controller:SearchAreaController;library:SearchPlanLibrary}){
  const track=useSyncExternalStore(controller.subscribeTrack,controller.getTrack);
  const ready=track.status==='ready'&&track.plan.confirmed&&!controller.getSnapshot().editing;
  return <div className="mt-2 border-t border-sky-100 pt-2">
    <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={!ready||library.busy||library.loading} onClick={library.openSave}>계획 저장</button><button type="button" className={button} disabled={!ready||library.busy} onClick={()=>void library.exportCurrent()}>반출</button></div>
    {library.error&&library.view==='closed'&&<p role="alert" className="mt-1 text-xs text-rose-700">{library.error}</p>}
  </div>;
}
export function SearchPlanLibraryPanel({onExport,onRefreshHistory,library,gps,hidden=false,performedManager,onPerformedRecord,onSharedPreview}:{onExport?:(key?:string)=>void;onRefreshHistory?:()=>void;library:SearchPlanLibrary;onSharedPreview?:(row:SharedSearchHistory)=>void;gps?:SearchGpsRecorder;hidden?:boolean;performedManager?:(close:()=>void,active:boolean,presentation:SearchLibraryPresentation)=>ReactNode;onPerformedRecord?:(source:{planId:string;sessionId:string|null})=>void}){
  const root=useRef<HTMLDivElement>(null),close=useRef(library.close),title=useId(),open=!hidden&&library.view!=='closed';
  const auth=useContext(FirebaseAuthContext),uid=auth?.status==='ready'?auth.user?.uid??null:null;
  const [tabs,setTabs]=useState(()=>readTabs(uid)),{tab,kind}=tabs;
  useEffect(()=>setTabs(readTabs(uid)),[uid]);
  const rememberTabs=(next:LibraryTabs)=>{setTabs(next);try{localStorage.setItem(tabKey(uid),JSON.stringify(next));}catch{}};
  const [localAreaTargets,setLocalAreaTargets]=useState<(LocalDeleteTarget&{displayKey:string})[]>([]);
  const onLocalTargets=useCallback((rows:(LocalDeleteTarget&{displayKey:string})[])=>setLocalAreaTargets(old=>JSON.stringify(old)===JSON.stringify(rows)?old:rows),[]);
  const recordGps=library.localGps??[];
  const deleteTargets=useCheckedHistoryItems(tab==='local'?(kind==='plan'?library.entries.map(row=>({kind:'plan' as const,id:row.id,revision:row.revision,displayKey:planDisplayKey(row.id),aggregate:true})):[...recordGps.filter(row=>row.status==='completed').map(row=>({kind:'gps' as const,id:row.id,revision:row.revision,displayKey:sessionDisplayKey(row.id)})),...localAreaTargets]):[]);
  const [refreshKey,setRefreshKey]=useState(0),[refreshError,setRefreshError]=useState('');
  const [sharedLegacyCount,setSharedLegacyCount]=useState<number|null>(null);
  const [actionHost,setActionHost]=useState<HTMLDivElement|null>(null),[performedCounts,setPerformedCounts]=useState<{local:number;shared:number}>({local:0,shared:0});
  const onPerformedCount=useCallback((count:number)=>setPerformedCounts(old=>old[tab]===count?old:{...old,[tab]:count}),[tab]);
  const historyRefresh=useRef(onRefreshHistory);useEffect(()=>{historyRefresh.current=onRefreshHistory;},[onRefreshHistory]);
  useEffect(()=>{if(open&&library.view==='records')historyRefresh.current?.();},[open,library.view,tab]);
  const latest=useRef(library);latest.current=library;
  const refreshLocal=useCallback(()=>{setRefreshError('');void latest.current.refresh().catch(()=>setRefreshError('기록을 불러오지 못했습니다. 다시 시도하세요.'));},[]);
  useEffect(()=>{if(open&&library.view==='records'&&tab==='local')refreshLocal();},[open,library.view,tab,refreshLocal]);
  useEffect(()=>{if(library.managementTarget)setTabs({tab:'local',kind:'plan'});},[library.managementTarget]);
  const changeTab=(next:'local'|'shared')=>{rememberTabs({tab:next,kind});if(library.showGpsView)library.backToPlans();};
  useEffect(()=>{close.current=library.close;},[library.close]);
  useEffect(()=>{root.current?.querySelectorAll<HTMLElement>('[popover]:popover-open').forEach(node=>node.hidePopover());},[tab,kind,open]);
  useEffect(()=>{
    if(!open)return;const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const key=(event:KeyboardEvent)=>{
      const native=document.activeElement?.closest('dialog:modal');if(native&&!root.current?.contains(native))return;
      if(event.key==='Escape'&&root.current?.querySelector('[popover]:popover-open'))return;
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close.current();}
      if(event.key==='Tab'){
        const nodes=[...(root.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]')??[])].filter(n=>n.getClientRects().length&&n.tabIndex>=0);
        const first=nodes[0],last=nodes.at(-1);if(!first)return;
        if(event.shiftKey&&(document.activeElement===first||!root.current?.contains(document.activeElement))){event.preventDefault();last?.focus();}else if(!event.shiftKey&&(document.activeElement===last||!root.current?.contains(document.activeElement))){event.preventDefault();first.focus();}
      }
    };
    document.addEventListener('keydown',key,true);return()=>{document.removeEventListener('keydown',key,true);previous?.focus();};
  },[open]);
  useEffect(()=>{if(open&&!library.busy)root.current?.querySelector<HTMLElement>('input[type="text"],button')?.focus();},[library.view,library.busy,open]);
  const form=library.view==='save'||library.view==='rename';
  const records=library.view==='records'&&!library.showGpsView;
  useHistoryDisplayList(recordGps.filter(row=>row.status==='completed').map(row=>sessionDisplayKey(row.id)),open&&library.view==='records'&&tab==='local'&&kind==='record');
  useHistoryDisplayList(library.entries.map(row=>planDisplayKey(row.id)),open&&records&&tab==='local'&&kind==='plan',true);
  useEffect(()=>{if(!open||!library.managementTarget)return;const target=library.managementTarget,gps=library.showGpsView&&target.sessionId,selector=gps?'[data-gps-session-id]':'[data-search-record-id]',node=[...(root.current?.querySelectorAll<HTMLElement>(selector)??[])].find(n=>gps?n.dataset.gpsSessionId===target.sessionId:n.dataset.searchRecordId===target.planId);node?.scrollIntoView({block:'nearest'});},[open,tab,library.managementTarget,library.showGpsView,library.gpsSessions]);
  // Hide presentation without destroying sharing requests, operation IDs or
  // retry state. Visibility never owns the lifetime of an already sent request.
  return createPortal(<div style={{display:open?undefined:'none'}} inert={!open} className="fixed inset-0 z-[2200] flex items-end justify-center bg-slate-900/30 p-2 pb-[max(8px,env(safe-area-inset-bottom))] sm:items-center" onPointerDown={event=>{if(event.target===event.currentTarget)library.close();}}>
    <div ref={root} role="dialog" aria-modal={open?'true':undefined} aria-labelledby={title} style={{height:library.view==='records'?'min(640px, 92dvh)':undefined}} className="search-history-library flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white text-[#003360] shadow-lg">
      <header className="flex shrink-0 items-center justify-between gap-1 px-4"><h2 id={title} className="min-w-0 text-base font-black">{library.view==='record-start'?'GPS 기록 시작':library.view==='save'?'수색계획 저장':library.view==='rename'?'계획명 변경':'수색관리함'}</h2>{library.view==='records'&&onExport&&<button type="button" className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center" aria-label="통합 자료 반출" onClick={()=>onExport()}><Download size={18}/></button>}<button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center" disabled={library.busy} aria-label={library.view==='record-start'?'GPS 기록 시작 취소':'수색관리함 닫기'} onClick={library.close}><X size={19}/></button></header>
      {library.view==='records'&&<div className="flex shrink-0 items-center gap-1.5 px-3 pb-1"><div role="tablist" aria-label="기록 위치" onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?'local':event.key==='End'?'shared':tab==='local'?'shared':'local';changeTab(next);document.getElementById(title+'-'+next)?.focus();}} className="flex min-w-0 flex-1 rounded-xl bg-slate-100 p-1">{(['local','shared'] as const).map(value=><button key={value} type="button" role="tab" id={title+'-'+value} aria-selected={tab===value} aria-controls={title+'-records'} tabIndex={tab===value?0:-1} className={'min-h-9 min-w-0 flex-1 rounded-lg border px-2 text-xs font-bold '+(tab===value?'border-sky-300 bg-sky-100 text-[var(--knps-blue-primary)]':'border-transparent text-slate-500')} onClick={()=>changeTab(value)}>{value==='local'?'이 기기':'공용 기록'}</button>)}</div><button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-sky-50" aria-label="기록 새로고침" title="새로고침" disabled={library.busy||library.loading} onClick={()=>{historyRefresh.current?.();setRefreshKey(key=>key+1);if(tab==='local')refreshLocal();}}><RefreshCw size={17}/></button></div>}
      {library.view==='records'&&<div role="tablist" aria-label="기록 유형" className="flex shrink-0 border-b border-slate-100 px-3" onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?'plan':event.key==='End'?'record':kind==='plan'?'record':'plan';rememberTabs({tab,kind:next});if(library.showGpsView)library.backToPlans();document.getElementById(title+'-'+next)?.focus();}}>{(['plan','record'] as const).map(value=><button key={value} id={title+'-'+value} role="tab" type="button" aria-selected={kind===value} aria-controls={title+'-records'} tabIndex={kind===value?0:-1} onClick={()=>{rememberTabs({tab,kind:value});if(library.showGpsView)library.backToPlans();}} className={'min-h-9 flex-1 border-b-2 px-2 text-xs font-bold '+(kind===value?'border-[#1674B8] text-[#003360]':'border-transparent text-slate-500')}>{value==='plan'?'수색계획':'수색기록'}</button>)}</div>}
      <HistoryDisplayError/>
      {records&&<div className="flex shrink-0 items-center justify-between gap-1 px-3 text-[11px]" data-history-toolbar><div className="flex items-center"><HistoryDisplayAllCheckbox/><span className="shrink-0 tabular-nums" role="status">{kind==='record'?(performedCounts[tab]+(tab==='local'?recordGps.length:0))+'건':tab==='local'?library.entries.length+'건':sharedLegacyCount===null?'—':sharedLegacyCount+'건'}</span></div><div className="flex min-w-0 items-center gap-1">{tab==='local'&&<button type="button" className="min-h-11 shrink-0 whitespace-nowrap px-1 text-xs text-rose-700 disabled:opacity-40" disabled={!deleteTargets.length||library.busy||library.loading} onClick={()=>void library.removeLocal(deleteTargets)}>삭제 {deleteTargets.length}건</button>}<div ref={setActionHost} className="flex min-w-0"/></div></div>}
      <div id={title+'-records'} role={library.view==='records'?'tabpanel':undefined} aria-labelledby={library.view==='records'?title+'-'+kind:undefined} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
        {library.error&&<p role="alert" className="mb-2 text-xs text-rose-700">{library.error}</p>}
        {library.view==='record-start'?<section aria-label="기록 전 계획 저장" className="space-y-1.5 text-xs">
          {library.recordingChoices.length===1&&<p>수색계획을 저장하고 GPS 기록을 시작할까요?</p>}
          <div className="flex flex-col gap-2">
            {library.recordingChoices.includes('update')&&<button type="button" className={button} disabled={library.busy} onClick={()=>void library.recordWith('update')}>기존 계획에 덮어쓰기</button>}
            {library.recordingChoices.includes('new')&&<button type="button" className={button} disabled={library.busy} onClick={()=>void library.recordWith('new')}>{library.recordingChoices.length===1?'저장 및 기록 시작':'새 계획으로 저장'}</button>}
            {library.recordingChoices.includes('discard')&&<button type="button" className={button} disabled={library.busy} onClick={()=>void library.recordWith('discard')}>변경 전 계획 사용</button>}
            <button type="button" className={button} disabled={library.busy} onClick={library.close}>취소</button>
          </div>
        </section>:form?<form onSubmit={event=>{event.preventDefault();void(library.view==='save'?library.save():library.saveName());}}>
          <label className="text-xs font-bold">계획명<input type="text" aria-label="계획명" maxLength={100} value={library.name} onChange={event=>library.setName(event.target.value)} disabled={library.busy} className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-sky-200 px-3 text-base font-normal"/></label>
          {library.view==='save'&&<fieldset disabled={library.busy} className="mt-2 text-xs"><legend className="sr-only">저장 방식</legend>{library.canUpdate&&<label className="flex min-h-11 items-center gap-2"><input type="radio" name="search-save-mode" checked={library.mode==='update'} onChange={()=>library.setMode('update')}/>기존 계획 갱신</label>}<label className="flex min-h-11 items-center gap-2"><input type="radio" name="search-save-mode" checked={library.mode==='new'} onChange={()=>library.setMode('new')}/>새 계획으로 저장</label></fieldset>}
          <div className="mt-3 flex gap-2"><button type="submit" className={button} disabled={library.busy||!library.name.trim()}>{library.busy?'저장 중…':'저장'}</button><button type="button" className={button} disabled={library.busy} onClick={library.back}>취소</button></div>
        </form>:null}
        <div hidden={!library.showGpsView||library.view!=='records'||tab!=='local'||kind!=='plan'}>{library.gpsPlan&&<GpsSessionList active={open&&library.showGpsView&&tab==='local'&&kind==='plan'} key={library.gpsPlan.id} library={library} gps={gps} onPerformedRecord={onPerformedRecord}/>}</div>
        <div hidden={!records}>
          <div hidden={tab!=='local'||kind!=='record'}><LocalGpsRecords rows={recordGps} library={library} onPerformedRecord={onPerformedRecord} onExport={onExport}/></div>
          <fieldset hidden={kind!=='record'} disabled={library.busy}>{performedManager?.(library.close,open&&records&&kind==='record',{tab,kind,refreshKey,plans:library.entries,sharedLegacyCount,actionHost,onCount:onPerformedCount,disabled:library.busy,onLocalTargets})}</fieldset>
          <div hidden={tab!=='local'||kind!=='plan'}>
          {library.managementNotice&&<p role="status" className="mb-2 break-words">{library.managementNotice}</p>}
          {refreshError&&<p role="alert" className="text-xs text-rose-700">{refreshError}</p>}
          {library.loading&&<p role="status" className="py-2 text-xs">기록을 불러오는 중…</p>}
          {!!library.unreadable&&<p role="alert" className="mb-2 text-xs text-amber-800">읽지 못한 기록 {library.unreadable}개가 있습니다. 원본은 삭제하지 않았습니다.</p>}
          {!performedManager&&!library.loading&&!library.entries.length&&!library.unreadable&&!library.error&&<p className="py-3 text-xs text-slate-600">아직 기록이 없습니다.</p>}
          <ul className="space-y-1.5">{library.entries.map(entry=><li key={entry.id} data-search-record-id={entry.id} aria-current={library.managementTarget?.planId===entry.id?'true':undefined}>
            <SearchRecordCard mapVisibility={<HistoryDisplayCheckbox aggregate id={planDisplayKey(entry.id)} name={entry.name}/>} title={entry.name} date={recordTime(entry.createdAt)} method={recordMethod(entry.method)} distance={recordDistance(entry.totalDistanceNm)} highlight={library.managementTarget?.planId===entry.id} >
            <div className="search-record-actions grid grid-cols-[repeat(3,minmax(0,1fr))_44px] items-start gap-1.5"><button type="button" className={recordAction} disabled={library.busy||library.loading} onClick={()=>void library.load(entry)}>불러오기</button><button type="button" className={recordAction} disabled={library.busy} onClick={()=>void library.showGps(entry)}>GPS 기록</button><SearchShareControl inline planId={entry.id} disabled={library.busy||library.loading}/><SearchRecordMore>{onExport&&<button type="button" className={recordAction} onClick={()=>onExport('plan:'+entry.id)}>반출</button>}<button type="button" className={recordAction} disabled={library.busy||library.loading} onClick={()=>library.rename(entry)}>이름 변경</button><button type="button" className={recordAction} disabled={library.busy||library.loading} onClick={()=>void library.duplicate(entry)}>복제</button><button type="button" className={recordAction+' text-rose-700'} disabled={library.busy||library.loading} onClick={()=>library.remove(entry)}>삭제</button></SearchRecordMore></div>
            </SearchRecordCard>
          </li>)}</ul>
          </div>
          <div hidden={tab!=='shared'||kind!=='plan'}><SharedSearchHistoryManager onExport={onExport} onPreview={row=>{library.close();onSharedPreview?.(row);}} active={open&&records&&tab==='shared'&&kind==='plan'} refreshKey={refreshKey} embedded onCount={setSharedLegacyCount} names={Object.fromEntries(library.entries.map(entry=>[entry.id,entry.name]))}/></div>
        </div>
      </div>
    </div>
  </div>,document.body);
}
function GpsSessionList({library,gps,onPerformedRecord,active}:{active:boolean;library:SearchPlanLibrary;gps?:SearchGpsRecorder;onPerformedRecord?:(source:{planId:string;sessionId:string|null})=>void}){
 const [selected,setSelected]=useState<Set<string>>(()=>{const c=gps?.getSnapshot().comparison;return new Set(c&&c.plan.id===library.gpsPlan?.id?c.selected:[]);});
 useHistoryDisplayList(library.gpsSessions.filter(row=>row.status==='completed').map(row=>sessionDisplayKey(row.id)),active);
 return <section aria-label="GPS 기록 회차">
  <HistoryDisplayAllCheckbox/>
  <button type="button" className={recordAction+' inline-flex items-center gap-1'} onClick={library.backToPlans}><ArrowLeft size={15}/>계획 목록</button>
  <h3 className="my-3 break-words text-sm font-bold">{library.gpsPlan?.name}</h3>
  {!library.gpsSessions.length&&<p className="py-3 text-xs text-slate-500">저장된 GPS 기록이 없습니다.</p>}
  {!!library.gpsSessions.length&&<div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs"><label className="flex min-h-11 items-center gap-2"><input type="checkbox" aria-label="전체 GPS 회차 선택" checked={selected.size===library.gpsSessions.length} onChange={e=>setSelected(new Set(e.target.checked?library.gpsSessions.map(row=>row.id):[]))}/>전체 선택</label>{!!selected.size&&<button type="button" className={recordAction} disabled={library.busy} onClick={()=>void library.compareGps([...selected])}>선택 회차 비교</button>}</div>}
  <ul className="space-y-1.5">{library.gpsSessions.map((row,i)=><li key={row.id} data-gps-session-id={row.id} aria-current={library.managementTarget?.sessionId===row.id?'true':undefined}>
   <SearchRecordCard mapVisibility={row.status==='completed'?<HistoryDisplayCheckbox id={sessionDisplayKey(row.id)} name={String(i+1)+'차 수색'}/>:undefined} title={String(i+1)+'차 수색'} date={recordTime(row.startedAt)} method={<>{library.gpsPlan&&recordMethod(library.gpsPlan.method)} · {row.status==='completed'?'종료':'미완료'}</>} distance={recordDistance(row.distanceNm)} highlight={library.managementTarget?.sessionId===row.id} selection={<input type="checkbox" aria-label={'회차 '+(i+1)+' 선택'} checked={selected.has(row.id)} onChange={()=>setSelected(old=>{const next=new Set(old);if(next.has(row.id))next.delete(row.id);else next.add(row.id);return next;})}/>}>
    <div className="search-gps-actions flex flex-wrap items-start gap-1.5"><button type="button" className={recordAction} disabled={library.busy} onClick={()=>void library.viewGps(row)}>지도에서 보기</button>{onPerformedRecord&&row.status==='completed'&&<button type="button" className={recordAction} disabled={library.busy} onClick={()=>{library.close();onPerformedRecord({planId:row.planId,sessionId:row.id});}}>수색범위 기록</button>}
    <SearchShareControl inline planId={row.planId} sessionId={row.id} disabled={library.busy||row.status!=='completed'}/>
    <SearchRecordMore><button type="button" className={recordAction} disabled={library.busy} onClick={()=>void library.exportGps([row.id])}>반출</button><button type="button" className={recordAction+' text-rose-700'} disabled={library.busy||row.status!=='completed'} onClick={()=>library.removeGps(row)}>삭제</button></SearchRecordMore></div>
   </SearchRecordCard>
  </li>)}</ul>
  {!!selected.size&&<button type="button" className={recordAction+' mt-3'} disabled={library.busy} onClick={()=>void library.exportGps([...selected])}>선택 회차 반출</button>}
 </section>;
}

function LocalGpsRecords({rows,library,onExport,onPerformedRecord}:{rows:SearchGpsSession[];library:SearchPlanLibrary;onExport?:(key?:string)=>void;onPerformedRecord?:(source:{planId:string;sessionId:string|null})=>void}){return <ul className="space-y-1.5 pb-1.5">{rows.map(row=>{const plan=library.gpsMetadata?.[row.planId],ordinal=rows.filter(item=>item.planId===row.planId).slice().sort((a,b)=>a.startedAt-b.startedAt).findIndex(item=>item.id===row.id)+1,name=(plan?.name??'GPS')+' · '+ordinal+'차 수색'+(row.vessel?' · '+row.vessel+'호':'');return <li key={row.id} data-local-gps-id={row.id}><SearchRecordCard kind="performed" title={name} date={recordTime(row.startedAt)} method={plan?recordMethod(plan.plan.method):'GPS 기록'} distance={recordDistance(row.distanceNm)} mapVisibility={row.status==='completed'?<HistoryDisplayCheckbox id={sessionDisplayKey(row.id)} name={name}/>:undefined}><div className="grid grid-cols-[repeat(2,minmax(0,1fr))_44px] gap-1.5"><button className={recordAction} disabled={library.busy||row.status!=='completed'} onClick={()=>void library.viewGps(row)}>지도에서 보기</button><button className={recordAction} disabled={library.busy} onClick={()=>onExport?onExport('gps:'+row.id):void library.exportGps([row.id])}>반출</button><div className="col-start-3 row-start-1"><SearchRecordMore>{onPerformedRecord&&<button className={recordAction} disabled={row.status!=='completed'} onClick={()=>{library.close();onPerformedRecord({planId:row.planId,sessionId:row.id});}}>수색범위 기록</button>}<button className={recordAction+' text-rose-700'} disabled={library.busy||row.status!=='completed'} onClick={()=>void library.removeGps(row)}>삭제</button></SearchRecordMore></div></div></SearchRecordCard></li>;})}</ul>;}
