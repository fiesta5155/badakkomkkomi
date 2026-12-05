import {SharedSearchHistoryManager} from './SharedSearchHistoryManager';
import {SearchShareControl} from './SearchShareControl';
import type {SearchGpsRecorder} from '../../services/searchGpsRecorder';
import {useEffect,useId,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import type {SearchAreaController} from '../../services/searchAreaState';
import type {SearchPlanLibrary} from '../../hooks/useSearchPlanLibrary';
const button='min-h-11 rounded-xl border border-sky-200 bg-white px-3 text-xs font-bold text-[#003360] disabled:opacity-40';
export function SearchPlanLibraryActions({controller,library}:{controller:SearchAreaController;library:SearchPlanLibrary}){
  const track=useSyncExternalStore(controller.subscribeTrack,controller.getTrack);
  const ready=track.status==='ready'&&track.plan.confirmed&&!controller.getSnapshot().editing;
  return <div className="mt-2 border-t border-sky-100 pt-2">
    <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={!ready||library.busy||library.loading} onClick={library.openSave}>계획 저장</button><button type="button" className={button} disabled={!ready||library.busy} onClick={()=>void library.exportCurrent()}>GeoJSON</button></div>
    {library.error&&library.view==='closed'&&<p role="alert" className="mt-1 text-xs text-rose-700">{library.error}</p>}
  </div>;
}
export function SearchPlanLibraryPanel({library,gps,hidden=false,performedManager,onPerformedRecord}:{library:SearchPlanLibrary;gps?:SearchGpsRecorder;hidden?:boolean;performedManager?:(close:()=>void,active:boolean)=>ReactNode;onPerformedRecord?:(source:{planId:string;sessionId:string|null})=>void}){
  const root=useRef<HTMLDivElement>(null),close=useRef(library.close),title=useId(),open=!hidden&&library.view!=='closed';
  useEffect(()=>{close.current=library.close;},[library.close]);
  useEffect(()=>{
    if(!open)return;const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const key=(event:KeyboardEvent)=>{
      const native=document.activeElement?.closest('dialog:modal');if(native&&!root.current?.contains(native))return;
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close.current();}
      if(event.key==='Tab'){
        const nodes=[...(root.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]')??[])].filter(n=>n.getClientRects().length);
        const first=nodes[0],last=nodes.at(-1);if(!first)return;
        if(event.shiftKey&&(document.activeElement===first||!root.current?.contains(document.activeElement))){event.preventDefault();last?.focus();}else if(!event.shiftKey&&(document.activeElement===last||!root.current?.contains(document.activeElement))){event.preventDefault();first.focus();}
      }
    };
    document.addEventListener('keydown',key,true);return()=>{document.removeEventListener('keydown',key,true);previous?.focus();};
  },[open]);
  useEffect(()=>{if(open&&!library.busy)root.current?.querySelector<HTMLElement>('input[type="text"],button')?.focus();},[library.view,library.busy,open]);
  const form=library.view==='save'||library.view==='rename';
  const records=library.view==='records'&&!library.showGpsView;
  useEffect(()=>{if(!open||!library.managementTarget)return;const target=library.managementTarget,gps=library.showGpsView&&target.sessionId,selector=gps?'[data-gps-session-id]':'[data-search-record-id]',node=[...(root.current?.querySelectorAll<HTMLElement>(selector)??[])].find(n=>gps?n.dataset.gpsSessionId===target.sessionId:n.dataset.searchRecordId===target.planId);node?.scrollIntoView({block:'nearest'});},[open,library.managementTarget,library.showGpsView,library.gpsSessions]);
  // Hide presentation without destroying sharing requests, operation IDs or
  // retry state. Visibility never owns the lifetime of an already sent request.
  return createPortal(<div style={{display:open?undefined:'none'}} inert={!open} className="fixed inset-0 z-[2200] flex items-end justify-center bg-slate-900/30 p-2 pb-[max(8px,env(safe-area-inset-bottom))] sm:items-center" onPointerDown={event=>{if(event.target===event.currentTarget)library.close();}}>
    <div ref={root} role="dialog" aria-modal={open?'true':undefined} aria-labelledby={title} className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-sky-200 bg-white text-[#003360] shadow-lg">
      <header className="flex shrink-0 items-center justify-between gap-1 border-b border-sky-100 px-3"><h2 id={title} className="min-w-0 text-sm font-black">{library.view==='save'?'수색계획 저장':library.view==='rename'?'계획명 변경':'수색기록함'}</h2><button type="button" className="min-h-11 shrink-0 px-3 text-xs" disabled={library.busy} aria-label="수색기록함 닫기" onClick={library.close}>닫기</button></header>
      <div className="overflow-y-auto overscroll-contain p-3">
        <p className="mb-2 text-[11px] leading-snug text-slate-600">로컬 계획·GPS 기록은 이 기기에 저장됩니다. 브라우저·iOS 정리로 삭제될 수 있으니 중요한 계획은 GeoJSON으로 백업하세요. 공용 공유본은 별도로 조회·관리합니다.</p>
        {library.error&&<p role="alert" className="mb-2 text-xs text-rose-700">{library.error}</p>}
        {library.view==='record-start'?<section aria-label="기록 전 계획 저장" className="space-y-2 text-xs">
          <p>저장하지 않은 계획 변경사항이 있습니다.</p>
          <div className="flex flex-col gap-2">
            <button type="button" className={button} disabled={library.busy||!library.canUpdate} onClick={()=>void library.recordWith('update')}>기존 계획에 변경사항 저장 후 기록</button>
            <button type="button" className={button} disabled={library.busy} onClick={()=>void library.recordWith('new')}>새로운 계획으로 저장 후 기록</button>
            <button type="button" className={button} disabled={library.busy||!library.canUpdate} onClick={()=>void library.recordWith('discard')}>변경사항 취소 후 기존 저장 계획으로 기록</button>
            <button type="button" className={button} disabled={library.busy} onClick={library.close}>기록 시작 취소</button>
          </div>
        </section>:form?<form onSubmit={event=>{event.preventDefault();void(library.view==='save'?library.save():library.saveName());}}>
          <label className="text-xs font-bold">계획명<input type="text" aria-label="계획명" maxLength={100} value={library.name} onChange={event=>library.setName(event.target.value)} disabled={library.busy} className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-sky-200 px-3 text-base font-normal"/></label>
          {library.view==='save'&&<fieldset disabled={library.busy} className="mt-2 text-xs"><legend className="sr-only">저장 방식</legend>{library.canUpdate&&<label className="flex min-h-11 items-center gap-2"><input type="radio" name="search-save-mode" checked={library.mode==='update'} onChange={()=>library.setMode('update')}/>기존 계획 갱신</label>}<label className="flex min-h-11 items-center gap-2"><input type="radio" name="search-save-mode" checked={library.mode==='new'} onChange={()=>library.setMode('new')}/>새 계획으로 저장</label></fieldset>}
          <div className="mt-3 flex gap-2"><button type="submit" className={button} disabled={library.busy||!library.name.trim()}>{library.busy?'저장 중…':'저장'}</button><button type="button" className={button} disabled={library.busy} onClick={library.back}>취소</button></div>
        </form>:null}
        <div hidden={!library.showGpsView||library.view!=='records'}>{library.gpsPlan&&<GpsSessionList key={library.gpsPlan.id} library={library} gps={gps} onPerformedRecord={onPerformedRecord}/>}</div>
        <div hidden={!records}>
          <fieldset disabled={library.busy}>{performedManager?.(library.close,open&&records)}</fieldset>
          {library.managementNotice&&<p role="status" className="mb-2 break-words">{library.managementNotice}</p>}
          <p className="text-xs">이 기기: 저장된 계획·GPS 회차 · 공용: 명시적으로 공유한 구역 스냅샷</p>
          <SharedSearchHistoryManager/><div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs"><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={!!library.entries.length&&library.selected.size===library.entries.length} disabled={!library.entries.length||library.busy} onChange={library.selectAll}/>전체 선택 · {library.selected.size}개</label><button type="button" className={button} disabled={library.busy||library.loading} onClick={()=>void library.refresh()}>새로고침</button></div>
          {library.loading&&<p role="status" className="py-2 text-xs">기록을 불러오는 중…</p>}
          {!!library.unreadable&&<p role="alert" className="mb-2 text-xs text-amber-800">읽지 못한 기록 {library.unreadable}개가 있습니다. 원본은 삭제하지 않았습니다.</p>}
          {!library.loading&&!library.entries.length&&!library.unreadable&&!library.error&&<p className="py-3 text-xs text-slate-600">저장된 수색계획이 없습니다.</p>}
          <h3 className="my-2 text-xs font-bold">이 기기 수색계획</h3><ul className="space-y-2">{library.entries.map(entry=><li key={entry.id} data-search-record-id={entry.id} aria-current={library.managementTarget?.planId===entry.id?'true':undefined} className="rounded-xl border border-sky-100 p-2">
            {library.managementTarget?.planId===entry.id&&<p className="text-xs font-bold text-sky-800">지도에서 선택한 기록</p>}<label className="flex min-h-11 items-start gap-2"><span className="flex h-11 w-8 shrink-0 items-center justify-center"><input type="checkbox" aria-label={`${entry.name} 선택`} checked={library.selected.has(entry.id)} disabled={library.busy} onChange={()=>library.toggle(entry.id)}/></span><span className="min-w-0 flex-1"><span className="block break-words text-xs font-bold">{entry.name}</span><span className="mt-1 block text-[10px] text-slate-600">{new Date(entry.createdAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})} · {entry.method==='parallel'?'평행선':'확대사각형'} · {entry.totalDistanceNm<.01?'<0.01':entry.totalDistanceNm.toFixed(2)} NM</span></span></label>
            <SearchShareControl planId={entry.id} disabled={library.busy||library.loading}/><div className="flex flex-wrap gap-1.5"><button type="button" className={button} disabled={library.busy||library.loading} onClick={()=>void library.load(entry)}>불러오기</button><button type="button" className={button} disabled={library.busy} onClick={()=>void library.showGps(entry)}>GPS 기록</button><button type="button" className={button} disabled={library.busy||library.loading} onClick={()=>library.rename(entry)}>이름 변경</button><button type="button" className={button} disabled={library.busy||library.loading} onClick={()=>void library.duplicate(entry)}>복제</button><button type="button" className={button+' text-rose-700'} disabled={library.busy||library.loading} onClick={()=>library.remove(entry)}>삭제</button></div>
          </li>)}</ul>
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" className={button} disabled={!library.selected.size||library.busy||library.loading} onClick={()=>void library.exportSelected(false)}>GeoJSON 반출</button><button type="button" className={button} disabled={!library.selected.size||library.busy||library.loading} onClick={()=>void library.exportSelected(true)}>ZIP 반출</button></div>
        </div>
      </div>
    </div>
  </div>,document.body);
}
function GpsSessionList({library,gps,onPerformedRecord}:{library:SearchPlanLibrary;gps?:SearchGpsRecorder;onPerformedRecord?:(source:{planId:string;sessionId:string|null})=>void}){
 const [selected,setSelected]=useState<Set<string>>(()=>{const c=gps?.getSnapshot().comparison;return new Set(c&&c.plan.id===library.gpsPlan?.id?c.selected:[]);});
 return <section aria-label="GPS 기록 회차"><button type="button" className={button} onClick={library.backToPlans}>계획 목록</button><h3 className="my-2 break-words text-sm font-bold">{library.gpsPlan?.name}</h3>
 {!library.gpsSessions.length&&<p className="text-xs">저장된 GPS 기록이 없습니다.</p>}
 <div className="my-2 flex flex-wrap gap-2"><button type="button" className={button} disabled={library.busy} onClick={()=>setSelected(new Set(library.gpsSessions.map(row=>row.id)))}>전체 선택</button><button type="button" className={button} disabled={library.busy} onClick={()=>setSelected(new Set())}>선택 해제</button><button type="button" className={button} disabled={library.busy||!selected.size} onClick={()=>void library.compareGps([...selected])}>선택 회차 비교</button></div>
 <ul className="space-y-2">{library.gpsSessions.map((row,i)=><li key={row.id} data-gps-session-id={row.id} aria-current={library.managementTarget?.planId===row.planId&&library.managementTarget.sessionId===row.id?'true':undefined} className="rounded-xl border border-sky-100 p-2 text-xs">{library.managementTarget?.planId===row.planId&&library.managementTarget.sessionId===row.id&&<p className="font-bold text-sky-800">지도에서 선택한 GPS 회차</p>}<label className="flex min-h-11 items-center gap-2"><input type="checkbox" aria-label={'회차 '+(i+1)+' 선택'} checked={selected.has(row.id)} onChange={()=>setSelected(old=>{const next=new Set(old);if(next.has(row.id))next.delete(row.id);else next.add(row.id);return next;})}/><span>{i+1}차 수색 · {new Date(row.startedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}<br/>{row.distanceNm.toFixed(2)} NM · {row.status==='completed'?'종료':'미완료'} · 유효 {row.samples.filter(p=>p.quality==='valid').length}점</span></label>{onPerformedRecord&&row.status==='completed'&&<button type="button" className={button} disabled={library.busy} onClick={()=>{library.close();onPerformedRecord({planId:row.planId,sessionId:row.id});}}>수색범위 기록</button>}<SearchShareControl planId={row.planId} sessionId={row.id} disabled={library.busy||row.status!=='completed'}/><div className="flex flex-wrap gap-1"><button type="button" className={button} disabled={library.busy} onClick={()=>void library.viewGps(row)}>지도에서 보기</button><button type="button" className={button} disabled={library.busy} onClick={()=>void library.exportGps([row.id])}>GeoJSON</button><button type="button" className={button+' text-rose-700'} disabled={library.busy||row.status!=='completed'} onClick={()=>library.removeGps(row)}>삭제</button></div></li>)}</ul>
 <button type="button" className={button+' mt-2'} disabled={library.busy||!selected.size} onClick={()=>void library.exportGps([...selected])}>선택 회차 반출</button>
 </section>;
}
