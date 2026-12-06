import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {SearchLibraryPresentation} from './SearchPlanLibraryPanel';
import {SearchRecordCard} from './SearchRecordCard';
import {recordAction,recordMethod} from './searchRecordPresentation';
import {Trash2,X,Pentagon} from 'lucide-react';
import type {PerformedSearch} from '../../hooks/usePerformedSearch';
import {performedDate,performedGpsPaths,type PerformedAreaView} from '../../services/performedSearchArea';
import {searchPlanRepository} from '../../services/searchPlanRepository';
import type {SearchCoordinate} from '../../services/searchAreaGeometry';
const button='min-h-11 rounded-lg border border-sky-200 bg-white px-2 text-xs font-bold text-[#003360] disabled:opacity-40';
const dateLabel=(d:string)=>d.replaceAll('-','.');
export function PerformedSearchFilters({filter,onFilter,source,onSource}:{history:PerformedSearch;filter:string;onFilter:(value:string)=>void;source:string;onSource:(value:string)=>void}){
 return <div className="history-inline-filters" role="group" aria-label="수색이력 필터"><select aria-label="수색이력 선박 필터" value={filter} onChange={e=>onFilter(e.target.value)} className="history-inline-select"><option value="all">전 선박</option><option value="101">101호</option><option value="103">103호</option><option value="unspecified">미지정</option></select><select aria-label="수색이력 출처 필터" value={source} onChange={e=>onSource(e.target.value)} className="history-inline-select"><option value="all">전 출처</option><option value="local">이 기기</option><option value="shared">공용</option></select></div>;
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
function PerformedPopupBody({view,history,onEdit}:{view:PerformedAreaView;history:PerformedSearch;onEdit:(v:PerformedAreaView)=>void}){
 const [basis,setBasis]=useState(view),[memo,setMemo]=useState(view.area.memo),[paths,setPaths]=useState<SearchCoordinate[][]>([]),[gpsError,setGpsError]=useState('');const owner=history.canEdit(view);
 useEffect(()=>{if(memo===view.area.memo)setBasis(view);},[view.local?.revision,view.shared?.revision,view.area.memo]);
 useEffect(()=>{let live=true;const l=view.local;setPaths([]);if(!l||l.authorUid!==history.uid||!l.sourceSessionId)return;void searchPlanRepository.getGps(l.sourceSessionId).then(s=>{if(live&&s.planId===l.sourcePlanId)setPaths(performedGpsPaths(s));}).catch(()=>{if(live)setGpsError('이 기기의 GPS 항적을 읽지 못했습니다.');});return()=>{live=false;};},[view.local?.id,view.local?.sourceSessionId,history.uid]);
 return <>{paths.length>0&&<label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={history.tracks.some(t=>t.id===view.key)} onChange={e=>history.toggleGps(view.key,paths,e.target.checked)}/>GPS 항적 표시</label>}{gpsError&&<p role="alert">{gpsError}</p>}
  {owner?<><label className="block">메모<textarea aria-label="수색이력 메모" maxLength={500} rows={2} value={memo} disabled={history.busy} onChange={e=>setMemo(e.target.value)} className="block w-full rounded border border-sky-200 p-1 text-base"/></label>{memo!==basis.area.memo&&<button type="button" className={button+' mt-1'} disabled={history.busy} onClick={()=>void history.save(basis,{...basis.area,memo})}>메모 저장</button>}<div className="mt-1 flex gap-2"><button type="button" className={button} disabled={history.busy} onClick={()=>onEdit({...basis,area:{...basis.area,memo}})}>범위 수정</button><button type="button" className={button} aria-label="수색이력 삭제" disabled={history.busy} onClick={()=>void history.remove(basis)}><Trash2 size={15}/></button></div></>:view.area.memo&&<p className="whitespace-pre-wrap break-words py-1">{view.area.memo}</p>}
  {history.error&&<p role="alert" className="mt-1 text-rose-700">{history.error}</p>}
 </>;
}
export function PerformedAreaManager({history,onView,onCreate,active,presentation}:{history:PerformedSearch;onView:(v:PerformedAreaView)=>void;onCreate:()=>void;active:boolean;presentation:SearchLibraryPresentation}){
 const latest=useRef(history);latest.current=history;const {tab,refreshKey,plans,sharedLegacyCount,onCount}=presentation;
 const refreshSeen=useRef(refreshKey);
 const [notice,setNotice]=useState<{uid:string|null;text:string}|null>(null);
 useEffect(()=>{const manual=refreshSeen.current!==refreshKey;refreshSeen.current=refreshKey;if(active&&manual)latest.current.refresh();if(active&&tab==='shared'){if(!manual)latest.current.manageShares();}else{latest.current.stopManagement();if(active&&!manual)void latest.current.refreshLocal();}},[active,tab,refreshKey,history.uid]);
 useEffect(()=>()=>latest.current.stopManagement(),[]);
 const views=history.views.filter(v=>tab==='local'?!!v.local:!!v.shared).map(v=>({...v,area:tab==='local'?v.local!:v.shared!})).sort((a,b)=>b.area.date.localeCompare(a.area.date));
 useEffect(()=>{onCount(views.length);},[views.length,onCount]);
 return <section aria-label="수색 수행기록" className="space-y-2 text-xs">
  {tab==='local'&&presentation.actionHost&&createPortal(<button type="button" className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg border border-sky-200 bg-white px-2 text-[11px] font-bold active:bg-sky-100 disabled:opacity-40" disabled={!history.uid||history.busy||!active||presentation.disabled} onClick={onCreate}><Pentagon size={14} aria-hidden="true"/>수색범위 그리기</button>,presentation.actionHost)}
  {views.map(v=>{const plan=v.local?.authorUid===history.uid?plans.find(p=>p.id===v.local?.sourcePlanId):undefined;return <SearchRecordCard key={v.key} title={plan?.name??(v.area.vessel?v.area.vessel+'호 수색':'수색 기록')} date={<>{dateLabel(v.area.date)}{v.area.vessel&&` · ${v.area.vessel}호`}</>} method={plan?recordMethod(plan.method):'구역 기록'}>
   <div className="flex flex-wrap gap-2"><button type="button" className={recordAction} onClick={()=>onView(v)}>지도에서 보기</button>{tab==='local'&&v.local&&v.authorUid===history.uid&&<button type="button" className={recordAction} disabled={history.busy} onClick={async()=>{const uid=history.uid;setNotice(null);if(await history.publish(v)&&latest.current.uid===uid)setNotice({uid,text:'공유했습니다.'});}}>{v.shared?'공유본 갱신':'공유'}</button>}</div>
  </SearchRecordCard>;})}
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
