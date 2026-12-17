import {useState} from 'react';
import type {MapInformationItem} from './MapInformationCards';

const secondary='min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold';

export function MapLayerListSettings({items,order,defaultOrder,hidden,onSave,onCancel,onHistory}:{
  items:Record<string,MapInformationItem>;order:string[];defaultOrder:string[];hidden:readonly string[];
  onSave:(hidden:string[],resetOrder:boolean)=>void;onCancel:()=>void;onHistory:()=>void;
}) {
  const [excluded,setExcluded]=useState(()=>new Set(hidden));
  const [resetOrder,setResetOrder]=useState(false);
  return <section className="space-y-2 text-sm">
    <p>자주 사용하는 레이어를 선택하세요.</p>
    <p className="text-xs text-slate-600">목록에서 제외하면 지도에서도 숨겨집니다.</p>
    <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 px-2">
      {(resetOrder?defaultOrder:order).map(id=><label key={id} className="flex min-h-11 min-w-0 items-center gap-2">
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#00846c]" checked={!excluded.has(id)} onChange={event=>{
          const included=event.target.checked;
          setExcluded(previous=>{const next=new Set(previous);if(included)next.delete(id);else next.add(id);return next;});
        }}/>
        {items[id].symbol&&<span aria-hidden="true">{items[id].symbol}</span>}
        <span className="min-w-0 break-words">{items[id].name}</span>
      </label>)}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" className={secondary} onClick={()=>{setExcluded(new Set());setResetOrder(true);}}>기본값 복원</button>
      <div className="flex gap-2">
        <button type="button" className={secondary} onClick={onCancel}>취소</button>
        <button type="button" className="min-h-11 rounded-lg bg-[#00846c] px-3 text-xs font-bold text-white" onClick={()=>onSave(order.filter(id=>excluded.has(id)),resetOrder)}>저장</button>
      </div>
    </div>
    <button type="button" className="min-h-11 text-xs font-bold underline" onClick={onHistory}>버전·출처 및 보존 자료</button>
  </section>;
}
