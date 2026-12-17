import { AuthorLabel } from '../auth/AuthorLabel';
import type {LocalDeleteTarget} from '../../services/searchLocalDeletion';
import {HistoryDisplayCheckbox,useHistoryDisplayList} from './SearchHistoryVisibility';
import {performedDisplayKey} from '../../services/searchHistoryVisibility';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {SearchLibraryPresentation} from './SearchPlanLibraryPanel';
import {SearchRecordCard,SearchRecordMore} from './SearchRecordCard';
import {recordAction,recordMethod} from './searchRecordPresentation';
import {Trash2,X,Pentagon} from 'lucide-react';
import type {PerformedSearch} from '../../hooks/usePerformedSearch';
import {performedDate,performedGpsPaths,type PerformedAreaView,type PerformedAreaData} from '../../services/performedSearchArea';
import {searchPlanRepository} from '../../services/searchPlanRepository';
import type {SearchCoordinate} from '../../services/searchAreaGeometry';
const button='min-h-11 rounded-lg border border-sky-200 bg-white px-2 text-xs font-bold text-[#003360] disabled:opacity-40';
const dateLabel=(d:string)=>d.replaceAll('-','.');
function infoTarget(view:PerformedAreaView,uid:string|null,source:'local'|'shared'|'auto'='auto'):PerformedAreaView{
 const local=source==='local'||source==='auto'&&view.local?.authorUid===uid;
 return local&&view.local?{...view,area:view.local,shared:undefined}:{...view,area:view.shared??view.area,local:undefined};
}
function PerformedInfoEditor({view,history,onCancel,onSaved}:{view:PerformedAreaView;history:PerformedSearch;onCancel:()=>void;onSaved?:(data:PerformedAreaData)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [title,setTitle]=useState(view.area.title??''),[vessel,setVessel]=useState(view.area.vessel),[date,setDate]=useState(view.area.date),[memo,setMemo]=useState(view.area.memo);
 useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close();},[]);
 return createPortal(<dialog ref={dialog} aria-label="수색이력 정보 수정" onCancel={event=>{event.preventDefault();if(!history.busy)onCancel();}} className="bada-modal-dialog fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_1rem)] max-w-sm overflow-y-auto rounded-2xl border border-sky-200 bg-white p-3 text-sm text-[#003360]">
  <form onSubmit={event=>{event.preventDefault();const data={...view.area,title:title.trim(),vessel,date,memo};void history.save(view,data).then(ok=>{if(ok){onSaved?.(data);onCancel();}});}}>
   <h3 className="mb-2 font-bold">정보 수정</h3><fieldset disabled={history.busy} className="space-y-2">
    <label className="block">기록 제목<input aria-label="수행기록 제목" value={title} maxLength={100} onChange={e=>setTitle(e.target.value)} className="block min-h-11 w-full min-w-0 rounded-lg border border-sky-200 px-2 text-base"/></label>
    <div className="flex gap-2"><label className="min-w-0 flex-1">수색 날짜<input aria-label="정보 수정 날짜" type="date" required max={performedDate()} value={date} onChange={e=>setDate(e.target.value)} className="block box-border min-h-11 w-full min-w-0 max-w-full rounded-lg border border-sky-200 px-1 text-base"/></label><label>선박<select aria-label="정보 수정 선박" value={vessel} onChange={e=>setVessel(e.target.value as typeof vessel)} className="block min-h-11 rounded-lg border border-sky-200 px-2 text-base"><option value="">미지정</option><option value="101">101호</option><option value="103">103호</option></select></label></div>
    <label className="block">메모<textarea aria-label="정보 수정 메모" maxLength={500} value={memo} onChange={e=>setMemo(e.target.value)} rows={3} className="block w-full rounded-lg border border-sky-200 p-2 text-base"/></label>
   </fieldset>{history.error&&<p role="alert" className="mt-2 text-xs text-rose-700">{history.error}</p>}
   <div className="mt-2 flex gap-2"><button type="submit" className={button} disabled={history.busy||!history.canEdit(view)}>저장</button><button type="button" className={button} disabled={history.busy} onClick={onCancel}>취소</button></div>
  </form>
 </dialog>,document.body);
}
export function PerformedSearchNotices({history}:{history:PerformedSearch}){return <div className="text-[11px] text-[#003360]">{history.localError&&<p role="alert">{history.localError}</p>}{!!history.unreadable&&<p role="alert">읽지 못한 이 기기 기록 {history.unreadable}건 · 원본 보존</p>}{history.shared.loading&&<p role="status">공용 조회 중…</p>}{history.shared.error&&<p role="alert">공용: {history.shared.error}</p>}{history.shared.invalidCount>0&&<p role="status">공용 일부 기록 검증 실패</p>}{history.shared.stale&&history.shared.fetchedAt&&<p role="status">이전 공용 조회 자료 · {new Date(history.shared.fetchedAt).toLocaleString('ko-KR')}</p>}</div>;
}
export function PerformedEditorPanel({history,onCancel}:{history:PerformedSearch;onCancel:()=>void}){
 const d=history.editor;if(!d)return null;
 const patch=(p:Partial<typeof d>)=>history.setEditor(old=>old?.uid===history.uid?{...old,...p}:old);
 return <section aria-label="수색 수행구역 저장" className="fixed inset-x-2 z-[1100] mx-auto max-h-[50dvh] max-w-sm overflow-y-auto rounded-xl border border-sky-200 bg-white p-2 text-xs text-[#003360]" style={{bottom:'max(12px,env(safe-area-inset-bottom),var(--search-keyboard-inset,0px))'}}>
  <header className="flex items-center justify-between"><strong>수색 수행구역</strong><button type="button" className={button} disabled={history.busy} aria-label="수행구역 편집 취소" onClick={onCancel}><X size={16}/></button></header>
  {!d.bounds&&<p role="status" className="py-1">지도에서 {d.anchor?'반대':'첫'} 꼭짓점을 지정하세요.</p>}
  <div className="flex gap-2"><label className="min-w-0 flex-1">날짜<input aria-label="수색 수행 날짜" type="date" max={performedDate()} value={d.date} onChange={e=>patch({date:e.target.value})} disabled={history.busy} className="block min-h-11 w-full min-w-0 rounded border border-sky-200 text-base"/></label><label>선박<select aria-label="수행구역 선박" value={d.vessel} disabled={history.busy} onChange={e=>patch({vessel:e.target.value as typeof d.vessel})} className="block min-h-11 rounded border border-sky-200 text-base"><option value="">미지정</option><option value="101">101호</option><option value="103">103호</option></select></label></div>
  <label>메모<textarea aria-label="수행구역 메모" maxLength={500} rows={2} value={d.memo} disabled={history.busy} onChange={e=>patch({memo:e.target.value})} className="block w-full rounded border border-sky-200 p-1 text-base"/></label>
  {history.error&&<p role="alert" className="text-rose-700">{history.error}</p>}<button type="button" className={button+' mt-1 w-full'} disabled={!d.bounds||history.busy} onClick={()=>void history.commit()}>수색이력으로 저장</button>
 </section>;
}
export function PerformedHistoryPopup({views,history,onClose,onEdit}:{views:readonly PerformedAreaView[];history:PerformedSearch;onClose:()=>void;onEdit:(view:PerformedAreaView)=>void}){
 const [key,setKey]=useState(views[0]?.key??'');const view=views.find(v=>v.key===key)??views[0];
 if(!view)return null;
 return <section aria-label="수색이력 상세" className="fixed inset-x-2 bottom-3 z-[1050] mx-auto max-h-[45dvh] max-w-xs overflow-y-auto rounded-xl border border-sky-200 bg-white p-2 text-xs text-[#003360]">
  {views.length>1&&<select aria-label="겹친 수색이력" className="min-h-11 w-full text-base" value={view.key} onChange={e=>setKey(e.target.value)}>{views.map(v=><option key={v.key} value={v.key}>{dateLabel(v.area.date)} · {v.area.vessel?v.area.vessel+'호':'미지정'} · {v.local?'이 기기':'공용'}</option>)}</select>}
  <header className="flex items-center justify-between"><strong>{dateLabel(view.area.date)} · {view.area.vessel?view.area.vessel+'호':'선박 미지정'}</strong><button type="button" className={button} aria-label="수색이력 닫기" onClick={onClose}><X size={16}/></button></header>
  <PerformedPopupBody key={(history.uid??'')+':'+view.key} view={view} history={history} onEdit={onEdit}/>
 </section>;
}
export function PerformedPopupBody({view,history,onEdit}:{view:PerformedAreaView;history:PerformedSearch;onEdit:(v:PerformedAreaView)=>void}){
 const [basis,setBasis]=useState(view),[memo,setMemo]=useState(view.area.memo),[paths,setPaths]=useState<SearchCoordinate[][]>([]),[gpsError,setGpsError]=useState('');const owner=history.canEdit(view);const [info,setInfo]=useState<PerformedAreaView|null>(null);
 useEffect(()=>{if(memo===view.area.memo)setBasis(view);},[view.local?.revision,view.shared?.revision,view.area.memo,memo]);
 useEffect(()=>{let live=true;const l=view.local;setPaths([]);if(!l||l.authorUid!==history.uid||!l.sourceSessionId)return;void searchPlanRepository.getGps(l.sourceSessionId).then(s=>{if(live&&s.planId===l.sourcePlanId)setPaths(performedGpsPaths(s));}).catch(()=>{if(live)setGpsError('이 기기의 GPS 항적을 읽지 못했습니다.');});return()=>{live=false;};},[view.local?.id,view.local?.sourceSessionId,history.uid]);
 return <><p className="py-1 text-slate-500">{view.shared?'공용':'기기 저장'}</p>{paths.length>0&&<label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={history.tracks.some(t=>t.id===view.key)} onChange={e=>history.toggleGps(view.key,paths,e.target.checked)}/>GPS 항적 표시</label>}{gpsError&&<p role="alert">{gpsError}</p>}
  {owner?<><label className="block">메모<textarea aria-label="수색이력 메모" maxLength={500} rows={2} value={memo} disabled={history.busy} onChange={e=>setMemo(e.target.value)} className="block w-full rounded border border-sky-200 p-1 text-base"/></label>{memo!==basis.area.memo&&<button type="button" className={button+' mt-1'} disabled={history.busy} onClick={()=>void history.save(infoTarget(basis,history.uid),{...infoTarget(basis,history.uid).area,memo})}>메모 저장</button>}<div className="mt-1 flex flex-wrap gap-2"><button type="button" className={button} disabled={history.busy} onClick={()=>setInfo(infoTarget(view,history.uid))}>정보 수정</button><button type="button" className={button} disabled={history.busy} onClick={()=>onEdit({...basis,area:{...basis.area,memo}})}>범위 수정</button><button type="button" className={button} aria-label="수색이력 삭제" disabled={history.busy} onClick={()=>void history.remove(basis)}><Trash2 size={15}/></button></div></>:view.area.memo&&<p className="whitespace-pre-wrap break-words py-1">{view.area.memo}</p>}
  {info&&history.canEdit(info)&&<PerformedInfoEditor view={info} history={history} onCancel={()=>setInfo(null)} onSaved={data=>{setMemo(data.memo);setBasis({...info,area:data});}}/>}
  {history.error&&<p role="alert" className="mt-1 text-rose-700">{history.error}</p>}
 </>;
}
export function PerformedAreaManager({onExport,history,onView,onCreate,active,presentation}:{onExport?:(key?:string)=>void;history:PerformedSearch;onView:(v:PerformedAreaView)=>void;onCreate:()=>void;active:boolean;presentation:SearchLibraryPresentation}){
 const latest=useRef(history);latest.current=history;const {tab,refreshKey,plans,sharedLegacyCount,onCount}=presentation;
 const [info,setInfo]=useState<{uid:string|null;view:PerformedAreaView}|null>(null);
 useEffect(()=>setInfo(null),[history.uid]);
 const refreshSeen=useRef(refreshKey);
 const [notice,setNotice]=useState<{uid:string|null;text:string}|null>(null);
 useEffect(()=>{const manual=refreshSeen.current!==refreshKey;refreshSeen.current=refreshKey;if(active&&manual)latest.current.refresh();if(active&&tab==='shared'){if(!manual)latest.current.manageShares();}else{latest.current.stopManagement();if(active&&!manual)void latest.current.refreshLocal();}},[active,tab,refreshKey,history.uid]);
 useEffect(()=>()=>latest.current.stopManagement(),[]);
 const views=history.views.filter(v=>tab==='local'?!!v.local:!!v.shared).map(v=>({...v,area:tab==='local'?v.local!:v.shared!})).sort((a,b)=>b.area.date.localeCompare(a.area.date));
 useHistoryDisplayList(views.map(performedDisplayKey),active);
 const localTargets=(tab==='local'?views:[]).flatMap(v=>v.local?[{kind:'area' as const,id:v.local.id,revision:v.local.revision,displayKey:performedDisplayKey(v)}]:[]);const targetKey=JSON.stringify(localTargets);useEffect(()=>{presentation.onLocalTargets?.(JSON.parse(targetKey) as (LocalDeleteTarget&{displayKey:string})[]);},[presentation.onLocalTargets,targetKey]);
 useEffect(()=>{onCount(views.length);},[views.length,onCount]);
 return <section aria-label="수색 수행기록" className="space-y-1.5 text-xs">
  {tab==='local'&&presentation.kind==='record'&&presentation.actionHost&&createPortal(<button type="button" className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg border border-transparent bg-white px-2 text-[11px] font-bold active:bg-sky-100 disabled:opacity-40" disabled={!history.uid||history.busy||!active||presentation.disabled} onClick={onCreate}><Pentagon size={14} aria-hidden="true"/>수색범위 그리기</button>,presentation.actionHost)}
  {views.map(v=>{const plan=v.local?.authorUid===history.uid?plans.find(p=>p.id===v.local?.sourcePlanId):undefined;const target=infoTarget(v,history.uid,tab);return <SearchRecordCard mapVisibility={<HistoryDisplayCheckbox id={performedDisplayKey(v)} name={v.area.title||'수색 수행구역'}/>} kind="performed" key={v.key} title={v.area.title||plan?.name||(v.area.vessel?v.area.vessel+'호 수색':'수색 기록')} date={<>{dateLabel(v.area.date)}{v.area.vessel&&` · ${v.area.vessel}호`}</>} method={plan?recordMethod(plan.method):'구역 기록'}>
   {v.shared?.authorName && <p className="text-xs"><AuthorLabel uid={v.shared.authorUid} name={v.shared.authorName} officeId={v.shared.authorOfficeId}/></p>}
  <div className="search-record-actions grid grid-cols-[repeat(3,minmax(0,1fr))_44px] items-start gap-1"><button type="button" className={recordAction} onClick={()=>onView(v)}>지도에서 보기</button>{onExport&&<button type="button" className={recordAction} onClick={()=>onExport(tab==='local'&&v.local?'area:'+v.local.id:'shared-area:'+v.shared!.id)}>반출</button>}{tab==='local'&&v.local&&v.authorUid===history.uid&&<button type="button" className={recordAction} disabled={history.busy} onClick={async()=>{const uid=history.uid;setNotice(null);if(await history.publish(v)&&latest.current.uid===uid)setNotice({uid,text:'공유했습니다.'});}}>공유</button>}{(history.canEdit(target)||!!target.local)&&<SearchRecordMore>{history.canEdit(target)&&<button type="button" className={recordAction} disabled={history.busy} onClick={()=>setInfo({uid:history.uid,view:target})}>정보 수정</button>}<button type="button" className={recordAction+' text-rose-700'} disabled={history.busy} onClick={()=>void history.remove(target)}>삭제</button></SearchRecordMore>}</div>
  </SearchRecordCard>;})}
  {info&&info.uid===history.uid&&history.canEdit(info.view)&&<PerformedInfoEditor key={info.view.key} view={info.view} history={history} onCancel={()=>setInfo(old=>old===info?null:old)}/>}
  {tab==='local'&&!views.length&&!plans.length&&!history.localError&&!history.unreadable&&<p className="py-4 text-center text-slate-500">아직 기록이 없습니다.</p>}
  {tab==='local'&&notice?.uid===history.uid&&notice&&<p role="status">{notice.text}</p>}
  {tab==='local'&&history.unreadable>0&&<p role="alert" className="text-amber-800">일부 기록을 읽지 못했습니다. 원본은 보존했습니다.</p>}
  {tab==='local'&&history.localError&&<p role="alert" className="text-rose-700">{history.localError}</p>}
  {tab==='shared'&&history.shared.loading&&<p role="status" className="py-2 text-slate-500">기록 불러오는 중…</p>}
  {tab==='shared'&&history.shared.loaded&&!history.shared.loading&&!views.length&&sharedLegacyCount===0&&!history.shared.error&&<p className="py-4 text-center text-slate-500">공용 기록이 없습니다.</p>}
  {tab==='shared'&&history.shared.error&&<p role="alert" className="text-rose-700">{history.shared.error}</p>}
  {tab==='shared'&&history.shared.invalidCount>0&&<p role="status" className="text-amber-800">일부 기록을 불러오지 못했습니다.</p>}
  {history.error&&<p role="alert" className="text-rose-700">{history.error}</p>}
 </section>;
}
