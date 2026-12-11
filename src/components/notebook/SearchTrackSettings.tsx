import {useSyncExternalStore} from 'react';
import type {SearchAreaController} from '../../services/searchAreaState';
import {formatSearchDistance} from '../../services/searchPlanPresentation';
import {formatSearchDuration} from '../../services/searchTracks';
import {ChevronUp,ChevronDown} from 'lucide-react';
import {stepSearchSetting} from '../../services/searchSettingPreferences';
export function SearchTrackSettings({controller}:{controller:SearchAreaController}){
  const inputs=useSyncExternalStore(controller.subscribeTrack,controller.getInputs);
  const result=useSyncExternalStore(controller.subscribeTrack,controller.getTrack);
  const fields=[['spacingNm','수색 간격','NM','any'],['directionDeg','수색 방향','°T','any'],['speedKn','수색 속력','kn','any']] as const;
  return <div className="mt-1" aria-label="수색항적 설정">
    <div className="grid grid-cols-3 gap-2">{fields.map(([key,label,unit,step])=><label key={key} className="min-w-0 text-[11px] font-bold text-slate-600">{label.replace('수색 ','')} <span className="font-normal">({unit})</span>
      <span className="relative mt-0.5 block"><input aria-label={`${label} ${unit}`} aria-required="true" type="number" inputMode="decimal" min="0" max={key==='directionDeg'?360:undefined} step={step} value={inputs[key]} onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();controller.updateInputs({[key]:stepSearchSetting(key,inputs[key],e.key==='ArrowUp'?1:-1)});}}} onChange={e=>controller.updateInputs({[key]:e.target.value})} className="search-setting-number block min-h-10 w-full min-w-0 rounded-lg border border-sky-200 bg-white pl-2 pr-7 text-base font-normal text-[#003360]"/>
      <span className="absolute inset-y-px right-px grid w-7 grid-rows-2 overflow-hidden rounded-r-lg">{([1,-1] as const).map(direction=><button key={direction} type="button" aria-label={`${label} ${direction===1?'늘리기':'줄이기'}`} onClick={()=>controller.updateInputs({[key]:stepSearchSetting(key,inputs[key],direction)})} className="flex items-center justify-center text-[#003360] hover:bg-sky-100 active:bg-sky-200">{direction===1?<ChevronUp className="h-4 w-4"/>:<ChevronDown className="h-4 w-4"/>}</button>)}</span></span>
    </label>)}</div>
    {result.status==='ready'?<div aria-label="계획 항적 요약" className="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-sky-50 px-2 py-1 text-xs tabular-nums">
      <p><span className="block text-[10px] text-slate-500">수색 거리</span><strong className="whitespace-nowrap">{formatSearchDistance(result.plan.totalDistanceNm)}</strong></p>
      <p><span className="block text-[10px] text-slate-500">예상 소요시간</span><strong>{formatSearchDuration(result.plan.estimatedHours)}</strong></p>
      <p className="text-right"><span className="block text-[10px] text-slate-500">수색 구간</span><strong>{result.plan.searchLegCount}개</strong></p>
      {result.plan.partialFinalLeg&&<p className="col-span-3 text-[10px] text-amber-800">마지막 구간은 구역 경계에서 중단했습니다.</p>}
    </div>:result.status==='invalid'?<p role="alert" className="mt-1 text-[10px] text-rose-700">{result.message}</p>:null}
  </div>;
}
