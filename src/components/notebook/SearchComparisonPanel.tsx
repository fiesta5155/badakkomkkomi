import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import type {SearchGpsRecorder} from '../../services/searchGpsRecorder';
import type {SearchAreaController} from '../../services/searchAreaState';
import type {SearchPlanLibrary} from '../../hooks/useSearchPlanLibrary';
import {comparisonRows,selectedComparisonRows,ongoing,savedSessionStyle,sessionComparison,comparisonDistance,comparisonDuration} from '../../services/searchComparison';
const button='touch-manipulation select-none min-h-11 rounded-xl border border-sky-200 bg-white px-2 text-xs font-bold text-[#003360] disabled:opacity-40';
const time=(value:number)=>Number.isFinite(value)&&Number.isFinite(new Date(value).getTime())?new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'시간 정보 없음';
export function SearchComparisonPanel({gps,controller,library}:{gps:SearchGpsRecorder;controller:SearchAreaController;library:SearchPlanLibrary}){
 const root=useRef<HTMLElement>(null),area=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
 const state=useSyncExternalStore(gps.subscribe,gps.getSnapshot),track=useSyncExternalStore(controller.subscribeTrack,controller.getTrack),[expanded,setExpanded]=useState(true),c=state.comparison,comparisonPlanId=c?.plan.id;
 useEffect(()=>{const el=root.current,scroller=el?.closest('[data-search-settings-body]');if(!comparisonPlanId||!el||!(scroller instanceof HTMLElement))return;for(let parent=el.parentElement;parent;parent=parent.parentElement){if(parent instanceof HTMLDetailsElement)parent.open=true;if(parent.matches('[aria-label="수색구역 설정"]'))break;}const frame=requestAnimationFrame(()=>{scroller.scrollTop+=el.getBoundingClientRect().top-scroller.getBoundingClientRect().top-8;});return()=>cancelAnimationFrame(frame);},[comparisonPlanId,area.focusRevision]);
 if(!c)return null;
 const rows=comparisonRows(c,state.session),chosen=selectedComparisonRows(c,state.session),distance=chosen.reduce((sum,row)=>sum+row.distanceNm,0),elapsedTotal=chosen.reduce((sum,row)=>sum+sessionComparison(c.plan,row,row.id===state.session?.id?state.clock:undefined).elapsedMs,0),different=track.status!=='ready'||track.plan.id!==c.plan.id||track.plan.geometryKey!==c.plan.plan.geometryKey||track.plan.settings.speedKn!==c.plan.plan.settings.speedKn;
 return <section ref={root} aria-label="수색 결과 비교" className="mt-2 border-t border-sky-100 pt-2 text-xs">
  <header className="flex items-center justify-between gap-2"><h3 className="font-black">수색 결과 비교</h3><button type="button" className={button} onClick={gps.closeComparison}>비교 닫기</button></header>
  <p className="break-words font-bold">{c.plan.name} · {c.plan.plan.method==='parallel'?'평행선':'확대사각형'}</p>
  {different&&<p role="status" className="mt-1 text-amber-800">현재 편집안과 다릅니다. 비교 수치는 저장된 계획 기준입니다.</p>}
  <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-sky-50 p-2"><p>계획 거리<br/><strong data-comparison="planned-distance">{comparisonDistance(c.plan.plan.totalDistanceNm)}</strong></p><p>선택 실제 거리 · {chosen.length}회<br/><strong data-comparison="actual-distance">{comparisonDistance(distance)}</strong></p><p>계획 예상시간<br/><strong>{comparisonDuration(c.plan.plan.estimatedHours*3_600_000)}</strong></p><p>회차별 경과 합계<br/><strong data-comparison="elapsed-total">{comparisonDuration(elapsedTotal)}</strong></p><p className="col-span-2 text-[10px]">{c.plan.plan.settings.spacingNm} NM · {c.plan.plan.settings.directionDeg}° T · {c.plan.plan.settings.speedKn} kn</p></div>
  <label className="flex min-h-11 items-center gap-2"><input type="checkbox" aria-label="계획 항적 표시" checked={c.showPlan} onChange={e=>gps.setComparisonPlanVisible(e.target.checked)}/><svg width="28" height="8" aria-hidden="true"><path d="M0 4H28" stroke="#172033" strokeWidth="6"/><path d="M0 4H28" stroke="#FFD600" strokeWidth="3" strokeDasharray="8 6"/></svg>계획 항적</label>
  <details open={expanded} onToggle={e=>setExpanded(e.currentTarget.open)}><summary className="min-h-11 cursor-pointer py-3 font-bold">회차 선택 · 거리·시간 차이</summary>
   <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={()=>gps.selectComparison(true)}>저장 회차 전체 표시</button><button type="button" className={button} onClick={()=>gps.selectComparison(false)}>저장 회차 전체 숨기기</button></div>
   {!rows.length&&<p className="py-2">연결된 GPS 기록이 없습니다.</p>}
   <ul className="mt-2 space-y-2">{rows.map((row,i)=>{const live=ongoing(state.session)&&row.id===state.session?.id,selected=live||c.selected.includes(row.id),style=live?{color:'#E53935',dash:null}:savedSessionStyle(i),metrics=sessionComparison(c.plan,row,row.id===state.session?.id?state.clock:undefined,row.id===state.session?.id?state.runningSince:null);return <li key={row.id} data-comparison-session={row.id} className="rounded-xl border border-sky-100 p-2">
    <div className="flex items-center justify-between gap-1"><label className="flex min-h-11 min-w-0 items-center gap-2"><input type="checkbox" aria-label={'비교 '+(i+1)+'차 표시'} checked={selected} disabled={live} onChange={()=>gps.toggleComparison(row.id)}/><svg width="24" height="8" className="shrink-0" aria-hidden="true"><path d="M0 4H24" stroke={style.color} strokeWidth="2" strokeDasharray={style.dash??undefined}/></svg><span>{i+1}차 수색 · {live?(row.status==='recording'?'현재 기록 중':'현재 일시정지'):row.status==='completed'?'종료':'미완료'}</span></label><button type="button" className={button} aria-label={(i+1)+'차만 표시'} onClick={()=>gps.selectOnlyComparison(row.id)}>단독</button></div>
    {selected&&<div className="space-y-1 break-words"><p>실제 <strong>{comparisonDistance(metrics.distanceNm)}</strong> · 차이 <span data-comparison="distance-delta">{comparisonDistance(metrics.deltaNm,true)}</span></p><p>기록 경과 <strong>{comparisonDuration(metrics.elapsedMs)}</strong> · 차이 <span data-comparison="time-delta">{comparisonDuration(metrics.deltaMs,true)}</span></p><p>연속 구간 {metrics.segments}개 · 중단 기록 {metrics.interruptions}건</p>
     {!!metrics.interruptions&&<p className="text-[11px] text-amber-800">{[['GPS',metrics.counts.gps],['일시정지',metrics.counts.pause],['MOB',metrics.counts.mob],['백그라운드',metrics.counts.background],['복구',metrics.counts.recovery],['저장 오류',metrics.counts.storage],['기타',metrics.counts.other]].filter(([,n])=>n).map(([name,n])=>name+' '+n).join(' · ')}</p>}
     {metrics.changedPlan&&<p className="text-[11px] text-amber-800">기록 시작 때와 계획 버전이 다릅니다.</p>}
     {!metrics.segments&&<p className="text-[11px] text-slate-600">표시할 연속 항적이 없습니다.</p>}
     <details className="text-[11px] text-slate-600"><summary className="min-h-11 cursor-pointer py-3">기록 시각 · 가동시간</summary><p>시작 {time(row.startedAt)} · {row.endedAt?'종료 '+time(row.endedAt):'미완료 · '+time(row.updatedAt)+' 기록 기준'}</p><p>기록 가동 {comparisonDuration(metrics.activeMs)} · 일시정지 제외, 이동시간 아님</p></details>
    </div>}
   </li>;})}</ul>
  </details>
  <p className="mt-2 text-[10px] leading-snug text-slate-600">경과시간은 일시정지를 포함하며 실제 이동·수색시간이 아닙니다. 거리 합계는 반복 통과를 포함하며 수색률을 뜻하지 않습니다.</p>
  <div className="mt-2 flex flex-wrap gap-2"><button type="button" className={button} disabled={!chosen.length||library.busy} onClick={()=>void library.exportComparison(true)}>계획·선택 회차 반출</button></div>
  <p className="mt-1 text-[10px] text-slate-500">반출은 마지막 정상 저장 자료 기준입니다.</p>
 </section>;
}
