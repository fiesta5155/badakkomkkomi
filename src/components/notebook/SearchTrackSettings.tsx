import {useSyncExternalStore} from 'react';
import type {SearchAreaController} from '../../services/searchAreaState';
import {formatSearchDuration} from '../../services/searchTracks';
export function SearchTrackSettings({controller}:{controller:SearchAreaController}){
  const inputs=useSyncExternalStore(controller.subscribeTrack,controller.getInputs);
  const result=useSyncExternalStore(controller.subscribeTrack,controller.getTrack);
  const area=useSyncExternalStore(controller.subscribePreview,controller.getPreview);
  const fields=[['spacingNm','수색 간격','NM','any'],['directionDeg','수색 방향','°T','any'],['speedKn','수색 속력','kn','any']] as const;
  return <div className="mt-2 border-t border-sky-100 pt-2" aria-label="수색항적 설정">
    <div className="grid grid-cols-3 gap-2">{fields.map(([key,label,unit,step])=><label key={key} className="min-w-0 text-[11px] font-bold text-slate-600">{label} <span className="font-normal">{unit}</span>
      <input aria-label={`${label} ${unit}`} aria-required="true" type="number" inputMode="decimal" min="0" max={key==='directionDeg'?360:undefined} step={step} value={inputs[key]} onChange={e=>controller.updateInputs({[key]:e.target.value})} className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-sky-200 bg-white px-2 text-base font-normal text-[#003360]"/>
    </label>)}</div>
    {area&&<p className="mt-1 text-[10px] text-slate-600">구역 회전 {area.rotationDeg.toFixed(1)}° · 방향 입력은 항적만 변경</p>}
    {result.status==='ready'?<div aria-label="계획 항적 요약" className="mt-2 rounded-lg bg-sky-50 p-2 text-xs tabular-nums">
      <p><strong>{result.plan.totalDistanceNm<.01?'<0.01':result.plan.totalDistanceNm.toFixed(2)} NM</strong> · 수색 구간 {result.plan.searchLegCount}개</p>
      <p>예상 {formatSearchDuration(result.plan.estimatedHours)} · {result.plan.settings.speedKn} kn</p>
      {result.plan.partialFinalLeg&&<p className="text-[10px] text-amber-800">마지막 구간은 구역 경계에서 중단했습니다.</p>}
    </div>:<p role={result.status==='invalid'?'alert':'status'} className={'mt-1 text-[10px] '+(result.status==='invalid'?'text-rose-700':'text-slate-600')}>{result.message}</p>}
    <p className="mt-1 text-[10px] leading-snug text-slate-500">간격·방향·속력은 필수입니다. 속력은 예상시간 계산에 사용합니다.<br/>선회반경·항행 가능성을 보장하지 않습니다. 선회·가감속·기상·조류는 반영하지 않습니다.</p>
  </div>;
}
