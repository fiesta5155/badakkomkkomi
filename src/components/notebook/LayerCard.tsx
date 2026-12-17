import type {ReactNode} from 'react';
import {SearchRecordMore} from './SearchRecordCard';

export const layerCardAction = 'min-h-11 min-w-0 flex-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white text-xs font-bold disabled:opacity-50';

export function LayerCard({id,name,summary,symbol,visible,disabled,onToggle,menu,actions,children}:{
  id:string;name:string;summary:string;symbol:ReactNode;visible:boolean;disabled?:boolean;
  onToggle:(visible:boolean)=>void;menu:ReactNode;actions:ReactNode;children?:ReactNode;
}) {
  return <div data-layer-id={id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-2">
    <div className="flex min-w-0 items-center gap-2">
      <input type="checkbox" aria-label={name+' 표시 전환'} checked={visible} disabled={disabled}
        onChange={event=>onToggle(event.target.checked)} className="h-4 w-4 shrink-0 accent-[#00846c]"/>
      <span aria-hidden="true" className="flex w-6 shrink-0 items-center justify-center">{symbol}</span>
      <div className="min-w-0 flex-1">
        <strong className="block break-words text-sm">{name}</strong>
        <span className="block text-[11px] text-slate-500">{summary}</span>
      </div>
      <SearchRecordMore label="레이어 작업" variant="layer">{menu}</SearchRecordMore>
    </div>
    <div className="mt-1 flex gap-2">{actions}</div>
    {children}
  </div>;
}
