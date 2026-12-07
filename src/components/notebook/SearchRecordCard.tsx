import {ChevronDown,Route,Ellipsis} from 'lucide-react';
import {useId,useState,type ReactNode} from 'react';

export function SearchRecordMore({children}:{children:ReactNode}){
 const [open,setOpen]=useState(false),id=useId();
 return <><button type="button" aria-label="더 보기" title="더 보기" aria-expanded={open} aria-controls={id} className="col-start-4 row-start-1 flex h-11 w-11 items-center justify-center rounded-lg bg-sky-50 text-[#003360] active:bg-sky-100" onClick={()=>setOpen(value=>!value)}><Ellipsis aria-hidden="true" size={18}/></button>{open&&<div id={id} className="col-span-full flex flex-wrap gap-1.5">{children}</div>}</>;
}

export function SearchRecordCard({title,meta,date,method,distance,selection,mapVisibility,children,highlight=false,kind='plan'}:{title:string;meta?:ReactNode;date?:ReactNode;method?:ReactNode;distance?:ReactNode;selection?:ReactNode;mapVisibility?:ReactNode;children:ReactNode;highlight?:boolean;kind?:'plan'|'performed'}){
 return <div data-search-record-kind={kind} className={'flex min-w-0 gap-1 rounded-xl border '+(kind==='performed'?'border-slate-300 bg-slate-50':'border-sky-200 bg-sky-50')+(highlight?' ring-1 ring-sky-400':'')}>
  {mapVisibility&&<label className="flex min-h-11 w-8 shrink-0 items-start justify-center pt-3">{mapVisibility}</label>}
  {selection&&!mapVisibility&&<label className="flex min-h-11 w-11 shrink-0 items-start justify-center pt-4">{selection}</label>}
  <details className="group min-w-0 flex-1">
   <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-0.5 px-3 py-2 [&::-webkit-details-marker]:hidden">
    <span className="min-w-0 break-words text-sm font-bold">{title}</span><span className="flex items-center gap-2" onClick={event=>{if((event.target as HTMLElement).closest('input'))event.stopPropagation();}}>{mapVisibility&&selection}<ChevronDown aria-hidden="true" size={16} className="mt-0.5 shrink-0 group-open:rotate-180"/></span>
    {date&&<span className="col-span-2 text-xs text-slate-500">{date}</span>}
    {method&&<span className="col-span-2 flex min-w-0 items-center justify-between gap-2 text-xs"><span className="flex min-w-0 items-center gap-1 text-slate-600"><Route aria-hidden="true" size={14} className="shrink-0"/>{method}</span>{distance&&<strong className="shrink-0 text-[#003360]">{distance}</strong>}</span>}
    {meta&&<span className="col-span-2 min-w-0 break-words text-xs leading-relaxed text-slate-600">{meta}</span>}
   </summary>
   <div className="min-w-0 space-y-1.5 px-3 pb-3">{children}</div>
  </details>
 </div>;
}
