import {ChevronDown,Route,Ellipsis} from 'lucide-react';
import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {recordAction} from './searchRecordPresentation';

export function SearchRecordMore({children,label='기록 추가 작업'}:{children:ReactNode;label?:string}){
 const trigger=useRef<HTMLButtonElement>(null),menu=useRef<HTMLDivElement>(null),id=useId();
 const [host,setHost]=useState<HTMLElement|null>(null),[open,setOpen]=useState(false);
 useEffect(()=>{setHost(trigger.current?.closest<HTMLElement>('.search-history-library')??trigger.current?.closest('dialog')??document.body);},[]);
 const position=()=>{const button=trigger.current,panel=menu.current;if(!button||!panel)return;const box=button.getBoundingClientRect(),height=panel.offsetHeight;panel.style.left=Math.max(8,Math.min(window.innerWidth-panel.offsetWidth-8,box.right-panel.offsetWidth))+'px';panel.style.top=Math.max(8,box.bottom+height+8<=window.innerHeight?box.bottom+4:box.top-height-4)+'px';};
 useEffect(()=>{if(!open)return;const update=()=>position();const outside=(e:PointerEvent)=>{if(!menu.current?.contains(e.target as Node)&&!trigger.current?.contains(e.target as Node))menu.current?.hidePopover();};window.addEventListener('resize',update);document.addEventListener('scroll',update,true);document.addEventListener('pointerdown',outside);return()=>{window.removeEventListener('resize',update);document.removeEventListener('scroll',update,true);document.removeEventListener('pointerdown',outside);};},[open]);
 return <><button ref={trigger} type="button" aria-label="더 보기" title="더 보기" aria-expanded={open} aria-controls={id} aria-haspopup="dialog" className={recordAction+' col-start-4 row-start-1 h-11 w-11 px-0'} onClick={()=>{const panel=menu.current;if(!panel)return;if(open)panel.hidePopover();else{panel.showPopover();position();}}}><Ellipsis aria-hidden="true" size={18}/></button>{host&&createPortal(<div ref={menu} id={id} popover="auto" role="dialog" aria-label={label} onToggle={event=>setOpen(event.newState==='open')} onClickCapture={event=>{if((event.target as HTMLElement).closest('button:not(:disabled)'))menu.current?.hidePopover();}} className="fixed m-0 w-44 max-w-[calc(100vw-16px)] overflow-y-auto rounded-lg border border-slate-300 bg-white p-1 text-xs text-[#003360] shadow-sm [&>button]:flex [&>button]:w-full [&>button]:justify-start [&>button]:border-0" style={{maxHeight:'calc(100dvh - 16px)'}}>{children}</div>,host)}</>;
}

export function SearchRecordCard({title,meta,date,method,distance,selection,mapVisibility,children,highlight=false,kind='plan'}:{title:string;meta?:ReactNode;date?:ReactNode;method?:ReactNode;distance?:ReactNode;selection?:ReactNode;mapVisibility?:ReactNode;children:ReactNode;highlight?:boolean;kind?:'plan'|'performed'}){
 return <div data-search-record-kind={kind} className={'min-w-0 rounded-xl border '+(kind==='performed'?'border-slate-300 bg-slate-50':'border-sky-200 bg-sky-50')+(highlight?' ring-1 ring-sky-400':'')}>
  <details className="group min-w-0">
   <summary className="cursor-pointer list-none px-2 py-1.5 [&::-webkit-details-marker]:hidden">
    <span className="flex min-h-9 min-w-0 items-center gap-1.5"><span className="flex shrink-0 items-center justify-center" onClick={event=>event.stopPropagation()} onKeyDown={event=>event.stopPropagation()}>{mapVisibility??selection}</span><span className="min-w-0 flex-1 break-words text-sm font-bold">{title}</span><span className="flex shrink-0 items-center gap-1" onClick={event=>{if((event.target as HTMLElement).closest('input'))event.stopPropagation();}}>{mapVisibility&&selection}<ChevronDown aria-hidden="true" size={16} className="group-open:rotate-180"/></span></span>
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">{date&&<span>{date}</span>}{method&&<span className="inline-flex items-center gap-1"><Route aria-hidden="true" size={12}/>{method}</span>}{distance&&<strong className="ml-auto text-[#003360]">{distance}</strong>}</span>
    {meta&&<span className="block min-w-0 break-words text-xs text-slate-600">{meta}</span>}
   </summary>
   <div className="min-w-0 space-y-1 px-2 pb-2">{children}</div>
  </details>
 </div>;
}
