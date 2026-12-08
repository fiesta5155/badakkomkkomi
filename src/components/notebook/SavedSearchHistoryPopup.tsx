import {useState} from 'react';
import {X} from 'lucide-react';
import type {PerformedSearch} from '../../hooks/usePerformedSearch';
import type {PerformedAreaView} from '../../services/performedSearchArea';
import type {SearchHistoryMapRecord} from '../../services/searchHistoryMapModel';
import {PerformedPopupBody} from './PerformedSearchPanel';
import {recordMethod,recordTime} from './searchRecordPresentation';
export function SavedSearchHistoryPopup({performed,legacy,history,onClose,onEdit,onManage}:{performed:PerformedAreaView[];legacy:SearchHistoryMapRecord[];history:PerformedSearch;onClose:()=>void;onEdit:(view:PerformedAreaView)=>void;onManage:(record:SearchHistoryMapRecord)=>void}){
 const rows=[...performed.map(view=>({id:'performed:'+view.key,title:(view.area.vessel?view.area.vessel+'호':'선박 미지정')+' · '+view.area.date,view,record:null})),...legacy.map(record=>({id:record.id,title:record.name+' · '+recordTime(record.date),view:null,record}))];
 const [selected,setSelected]=useState(rows[0]?.id),row=rows.find(row=>row.id===selected)??rows[0];if(!row)return null;
 return <section aria-label="수색이력 상세" className="fixed inset-x-2 bottom-3 z-[1050] mx-auto max-h-[45dvh] max-w-xs overflow-y-auto rounded-xl border border-sky-200 bg-white p-2 text-xs text-[#003360]">
  <header className="flex items-center justify-between gap-1"><strong className="min-w-0 break-words">{row.title}</strong><button type="button" aria-label="수색이력 닫기" className="flex h-11 w-11 shrink-0 items-center justify-center" onClick={onClose}><X size={16}/></button></header>
  {rows.length>1&&<select aria-label="겹친 수색이력" value={row.id} onChange={event=>setSelected(event.target.value)} className="min-h-11 w-full min-w-0 rounded border border-sky-200 text-base">{rows.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select>}
  {row.view?<PerformedPopupBody key={row.id} view={row.view} history={history} onEdit={onEdit}/>:row.record&&<><p>{row.record.source==='local'?'기기 저장':'공용'}</p><p className="py-1">{recordMethod(row.record.method)}</p><p>{recordTime(row.record.startedAt??row.record.planSavedAt)}</p><button type="button" className="min-h-11 rounded-lg border border-sky-200 px-2 font-bold" onClick={()=>onManage(row.record!)}>수색관리함</button></>}
 </section>;
}
