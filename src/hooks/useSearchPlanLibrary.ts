import {deleteLocalSearchRecords} from '../components/notebook/localSearchDeletion';
import type {LocalDeleteTarget} from '../services/searchLocalDeletion';
import {confirmSearchAction} from '../components/notebook/searchConfirmation';
import type {SearchRecordManagementTarget} from '../services/searchRecordManagement';
import {prepareRecordingPlan,type RecordingPlanChoice} from '../services/searchRecordingPlan';
import type {SearchGpsRecorder} from '../services/searchGpsRecorder';
import type {SearchGpsSession} from '../services/searchGpsModel';
import {useEffect,useRef,useState} from 'react';
import type {SearchAreaController} from '../services/searchAreaState';
import {searchPlanRepository,searchStorageError,subscribeSearchPlanChanges} from '../services/searchPlanRepository';
import {defaultSearchPlanName,makeSearchRecord,requireSearchRecord,SearchRecordError,type StoredSearchPlan,type SearchPlanSummary} from '../services/searchPlanRecord';
async function downloadLocalSearchZip(plans:readonly StoredSearchPlan[],sessions:readonly SearchGpsSession[],keys:readonly string[]){
 const service=await import('../services/searchSelectiveExport');service.downloadSelectiveSearchExport(service.selectedSearchExport(new Set(keys),service.localSearchExportCatalog(plans,sessions)).zip());
}
// Keep the exact loaded revision through in-app navigation. Never rebase an
// unsaved editor onto a different tab's newer revision merely by listing it.
const associations=new WeakMap<SearchAreaController,StoredSearchPlan>();
export function useSearchPlanLibrary(controller:SearchAreaController,enabled:boolean,gps?:SearchGpsRecorder,onActivateRecord?:()=>void){
  const [external,setExternal]=useState(false),[showGpsView,setShowGpsView]=useState(false),[managementTarget,setManagementTarget]=useState<SearchRecordManagementTarget|null>(null),[managementNotice,setManagementNotice]=useState('');
  const [gpsPlan,setGpsPlan]=useState<SearchPlanSummary|null>(null),[gpsSessions,setGpsSessions]=useState<SearchGpsSession[]>([]);
  const [localGps,setLocalGps]=useState<SearchGpsSession[]>([]),[gpsMetadata,setGpsMetadata]=useState<Record<string,StoredSearchPlan>>({});
  const [entries,setEntries]=useState<SearchPlanSummary[]>([]),[unreadable,setUnreadable]=useState(0),[loading,setLoading]=useState(enabled),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [view,setView]=useState<'closed'|'records'|'save'|'rename'|'record-start'>('closed'),[name,setName]=useState(''),[mode,setMode]=useState<'new'|'update'>('new'),[selected,setSelected]=useState<Set<string>>(new Set()),[activeRecord,setActiveRecord]=useState<StoredSearchPlan|null>(()=>associations.get(controller)??null),[renaming,setRenaming]=useState<SearchPlanSummary|null>(null);
  const live=useRef(false),busyRef=useRef(false),enabledRef=useRef(enabled),bootState=useRef(controller.getSnapshot()),autoChecked=useRef(false),reads=useRef(0);
  const recordingIntent=useRef(0);
  const [recordingChoices,setRecordingChoices]=useState<readonly RecordingPlanChoice[]>(['new']);
  useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
  useEffect(()=>{enabledRef.current=enabled||external&&view!=='closed';},[enabled,external,view]);
  const remember=(record:StoredSearchPlan|null)=>{if(record)associations.set(controller,record);else associations.delete(controller);if(live.current)setActiveRecord(record);};
  const refresh=async()=>{
    const serial=++reads.current;if(live.current)setLoading(true);
    try{const result=await searchPlanRepository.list(),gpsRows=await searchPlanRepository.listAllGps(),contexts=await Promise.allSettled([...new Set(gpsRows.records.map(row=>row.planId))].map(id=>searchPlanRepository.getGpsPlan(id)));if(live.current&&serial===reads.current){setEntries(result.entries);setLocalGps(gpsRows.records);setGpsMetadata(Object.fromEntries(contexts.flatMap(row=>row.status==='fulfilled'?[[row.value.id,row.value]]:[])));setUnreadable(result.unreadable+gpsRows.unreadable);setSelected(old=>new Set([...old].filter(id=>result.entries.some(e=>e.id===id))));}return result;}
    finally{if(live.current&&serial===reads.current)setLoading(false);}
  };
  useEffect(()=>{
    if(!enabled)return;let valid=true;const snapshot=bootState.current;
    void searchPlanRepository.list().then(async result=>{
      if(!valid)return;setEntries(result.entries);setUnreadable(result.unreadable);
      if(autoChecked.current)return;autoChecked.current=true;
      if(!result.activeId||snapshot!==controller.getSnapshot()||snapshot.editing||snapshot.confirmed)return;
      const record=await searchPlanRepository.get(result.activeId);
      // Late DB responses never overwrite a new draft, MOB action, or navigation.
      if(valid&&enabledRef.current&&snapshot===controller.getSnapshot()&&controller.restore(record.plan,{focus:false})){associations.set(controller,record);setActiveRecord(record);}
    }).catch(reason=>{if(valid)setError(searchStorageError(reason).message);}).finally(()=>{if(valid)setLoading(false);});
    return()=>{valid=false;};
  },[controller,enabled]);
  useEffect(()=>{if(view!=='records')return;return subscribeSearchPlanChanges(()=>{void refresh().catch(()=>{});});},[view]);
  const run=async(action:()=>Promise<void>)=>{
    if(busyRef.current)return;busyRef.current=true;setBusy(true);setError('');
    try{await action();}catch(reason){if(live.current)setError(reason instanceof Error?reason.message:searchStorageError(reason).message);}
    finally{busyRef.current=false;if(live.current)setBusy(false);}
  };
  const canUpdate=!!activeRecord&&activeRecord.id===controller.getSnapshot().confirmed?.id;
  const current=()=>{const result=controller.getTrack();if(controller.getSnapshot().editing||controller.isPreviewing()||result.status!=='ready'||!result.plan.confirmed)throw new SearchRecordError('corrupt','항적이 유효한 확정 계획만 저장하거나 반출할 수 있습니다.');return result;};
  const openRecords=()=>{setExternal(false);setShowGpsView(false);setManagementTarget(null);setManagementNotice('');setView('records');setError('');void run(async()=>{await refresh();});};
  const openManagement=(target:SearchRecordManagementTarget|null,shared=false)=>{
    if(busyRef.current)return;
    setExternal(true);setShowGpsView(false);setView('records');setError('');setManagementTarget(null);setManagementNotice('');
    void run(async()=>{await refresh();let resolved:SearchRecordManagementTarget|null=null;
      if(target)try{const plan=await searchPlanRepository.get(target.planId);if(plan.id===target.planId&&(!target.sessionId||await searchPlanRepository.getGps(target.sessionId).then(row=>row.id===target.sessionId&&row.planId===plan.id)))resolved=target;}catch{/* A missing/stale link falls back to the list; never activate another record. */}
      if(live.current){setManagementTarget(resolved);setManagementNotice(resolved?`선택한 이 기기 기록${resolved.sessionId?' · GPS 기록 버튼에서 연결 회차를 확인하세요.':''}`:target?'선택 기록을 이 기기에서 확인하지 못해 전체 기록 목록을 표시합니다.':shared?'공용 기록은 공용 공유본 조회·관리에서 확인하세요. 원본 ID로 이 기기 기록을 자동 선택하지 않습니다.':'');}
    });
  };
  const openSave=()=>{try{const result=current();setShowGpsView(false);setName(activeRecord?.id===result.plan.id?activeRecord.name:defaultSearchPlanName(result.plan.method));setMode(activeRecord?.id===result.plan.id?'update':'new');setError('');setView('save');}catch(reason){setError(searchStorageError(reason).message);}};
  const save=()=>run(async()=>{
    const source=current(),snapshot=controller.getSnapshot(),intent=recordingIntent.current;let saved:StoredSearchPlan;
    if(mode==='update'){if(!activeRecord||activeRecord.id!==source.plan.id)throw new SearchRecordError('conflict','갱신할 계획을 기록함에서 먼저 불러오세요.');saved=await searchPlanRepository.update(source.plan,name,activeRecord.revision);}
    else saved=await searchPlanRepository.create(makeSearchRecord(source.plan,name,crypto.randomUUID()));
    if(!live.current)return;remember(saved);gps?.refreshComparisonPlan(saved,true);
    if(enabledRef.current&&controller.getSnapshot()===snapshot&&controller.getTrack()===source)controller.restore(saved.plan,{focus:false});
    if(intent===recordingIntent.current)setView('records');await refresh();
  });
  const load=(entry:SearchPlanSummary)=>run(async()=>{
    const record=await searchPlanRepository.get(entry.id),snapshot=controller.getSnapshot(),track=controller.getTrack(),gpsState=gps?.getSnapshot();if(gpsState?.session&&gpsState.session.status!=='completed'&&gpsState.session.planId!==record.id)throw Error('현재 GPS 기록을 종료한 뒤 다른 계획을 불러오세요.');
    // Invalid/incomplete input is still an unsaved change. Do not silently
    // replace it just because it currently has no generated track.
    const different=!!snapshot.confirmed&&(track.status!=='ready'||track.plan.id!==record.id||track.plan.geometryKey!==record.plan.geometryKey||track.plan.settings.speedKn!==record.plan.settings.speedKn);
    if((snapshot.editing||snapshot.coordinateInputOpen||different)&&!await confirmSearchAction('저장된 계획을 불러올까요? 저장하지 않은 변경사항은 사라집니다.','불러오기'))return;
    if(snapshot!==controller.getSnapshot())throw new SearchRecordError('conflict','수색 상태가 변경됐습니다. 다시 확인하세요.');
    const activated=await searchPlanRepository.activate(record.id);
    if(live.current&&enabledRef.current&&snapshot===controller.getSnapshot()){
      if(!controller.restore(activated.plan,{focus:false}))throw new SearchRecordError('corrupt','계획을 복원하지 못했습니다.');if(gpsState?.comparison||gpsState?.viewed?.planId!==record.id&&gpsState?.session?.planId!==record.id)gps?.clearView();remember(activated);onActivateRecord?.();setView('closed');
    }
  });
  const rename=(entry:SearchPlanSummary)=>{setRenaming(entry);setName(entry.name);setError('');setView('rename');};
  const saveName=()=>run(async()=>{if(!renaming)return;const intent=recordingIntent.current,record=await searchPlanRepository.rename(renaming.id,name,renaming.revision);if(!live.current)return;gps?.refreshComparisonPlan(record);if(activeRecord?.id===record.id&&activeRecord.revision===renaming.revision)remember(record);if(intent===recordingIntent.current)setView('records');await refresh();});
  const duplicate=(entry:SearchPlanSummary)=>run(async()=>{
    const source=await searchPlanRepository.get(entry.id),chars=Array.from(source.name);while(chars.join('').length>96)chars.pop();
    await searchPlanRepository.create(makeSearchRecord(source.plan,chars.join('')+' 복사본',crypto.randomUUID()),false);await refresh();
  });
  const removeLocal=(targets:readonly LocalDeleteTarget[])=>run(async()=>{const result=await deleteLocalSearchRecords(targets);if(!result)return;for(const id of result.gps){gps?.removeComparisonSession(id);gps?.clearCompletedSession(id);}if(activeRecord&&result.plans.includes(activeRecord.id))remember(null);if(gps?.getSnapshot().comparison&&result.plans.includes(gps.getSnapshot().comparison!.plan.id))gps.closeComparison();await refresh();if(gpsPlan)setGpsSessions(await searchPlanRepository.listGps(gpsPlan.id));});
  const remove=(entry:SearchPlanSummary)=>removeLocal([{kind:'plan',id:entry.id,revision:entry.revision}]);
  const exportSelected=(_zip:boolean,ids:readonly string[]=[...selected])=>run(async()=>{
    const records=await Promise.all(ids.map(id=>searchPlanRepository.get(id)));
    const sessions=(await Promise.all(ids.map(id=>searchPlanRepository.listGps(id).catch(()=>[])))).flat();
    await downloadLocalSearchZip(records,sessions,ids.map(id=>'plan:'+id));
  });
  const exportCurrent=()=>run(async()=>{
    const {plan}=current(),record=requireSearchRecord({schemaVersion:1,generatorVersion:1,id:plan.id,name:activeRecord?.id===plan.id?activeRecord.name:defaultSearchPlanName(plan.method,plan.createdAt),createdAt:plan.createdAt,updatedAt:plan.updatedAt,revision:activeRecord?.id===plan.id?activeRecord.revision:1,plan});
    const saved=activeRecord?.id===plan.id&&activeRecord.plan.updatedAt===plan.updatedAt&&
      activeRecord.plan.geometryKey===plan.geometryKey&&activeRecord.plan.settings.speedKn===plan.settings.speedKn;
    const sessions=saved?await searchPlanRepository.listGps(record.id).catch(()=>[]):[];
    await downloadLocalSearchZip([record],sessions,['plan:'+record.id]);
  });
  const ensureForRecording=async(choice?:RecordingPlanChoice)=>{
    const source=current(),snapshot=controller.getSnapshot();
    const saved=await prepareRecordingPlan(searchPlanRepository,source.plan,activeRecord,choice,setRecordingChoices);
    if(!live.current||!enabledRef.current||snapshot!==controller.getSnapshot()||controller.getTrack()!==source)throw new SearchRecordError('conflict','계획이 변경됐습니다. 다시 시작하세요.');
    if(!saved){setView('record-start');return null;}
    remember(saved);controller.restore(saved.plan,{focus:false});gps?.refreshComparisonPlan(saved,true);setView('closed');return saved;
  };
  const recordWith=(choice:RecordingPlanChoice)=>run(async()=>{const intent=recordingIntent.current,saved=await ensureForRecording(choice);if(saved&&gps&&intent===recordingIntent.current)await gps.start(saved);});
  const showGps=(entry:SearchPlanSummary)=>run(async()=>{const rows=await searchPlanRepository.listGps(entry.id);setGpsPlan(entry);setGpsSessions(rows);setShowGpsView(true);});
  const removeGps=(record:SearchGpsSession)=>removeLocal([{kind:'gps',id:record.id,revision:record.revision}]);
  const exportGps=(ids:string[])=>run(async()=>{const rows=await Promise.all(ids.map(id=>searchPlanRepository.getGps(id))),linked=await Promise.allSettled([...new Set(rows.map(row=>row.planId))].map(id=>searchPlanRepository.getGpsPlan(id)));await downloadLocalSearchZip(linked.flatMap(result=>result.status==='fulfilled'?[result.value]:[]),rows,ids.map(id=>'gps:'+id));});
  const compareGps=(ids:string[])=>run(async()=>{if(!gps||!gpsPlan)return;const snapshot=controller.getSnapshot(),source=controller.getTrack(),record=await searchPlanRepository.getGpsPlan(gpsPlan.id),rows=await searchPlanRepository.listGps(record.id),currentGps=gps.getSnapshot().session;
    if(currentGps&&currentGps.status!=='completed'&&currentGps.planId!==record.id)throw Error('현재 GPS 기록을 종료한 뒤 다른 계획을 비교하세요.');
    const different=!!snapshot.confirmed&&(source.status!=='ready'||source.plan.id!==record.id||source.plan.geometryKey!==record.plan.geometryKey||source.plan.settings.speedKn!==record.plan.settings.speedKn);
    if((snapshot.editing||snapshot.coordinateInputOpen||different)&&!await confirmSearchAction('저장된 계획을 불러와 비교할까요? 저장하지 않은 변경사항은 사라집니다.','불러와 비교'))return;
    if(snapshot!==controller.getSnapshot()||source!==controller.getTrack())throw new SearchRecordError('conflict','수색 상태가 변경됐습니다. 다시 확인하세요.');
    const activated=await searchPlanRepository.activate(record.id).catch(error=>{if(error instanceof SearchRecordError&&error.code==='not-found')return record;throw error;});if(activated.revision!==record.revision)throw Error('계획이 변경됐습니다. 기록함을 새로고침하세요.');
    if(live.current&&enabledRef.current&&snapshot===controller.getSnapshot()&&source===controller.getTrack()){gps.beginComparison(activated,rows,ids);controller.restore(activated.plan);remember(activated);onActivateRecord?.();setView('closed');}
  });
  const viewGps=(row:SearchGpsSession)=>run(async()=>{if(!gps)return;const record=await searchPlanRepository.getGpsPlan(row.planId),fresh=await searchPlanRepository.getGps(row.id),snapshot=controller.getSnapshot(),source=controller.getTrack(),currentGps=gps.getSnapshot().session;if(currentGps&&currentGps.status!=='completed'&&currentGps.planId!==record.id)throw Error('현재 GPS 기록을 종료한 뒤 다른 계획을 비교하세요.');const different=!!snapshot.confirmed&&(source.status!=='ready'||source.plan.id!==record.id||source.plan.geometryKey!==record.plan.geometryKey||source.plan.settings.speedKn!==record.plan.settings.speedKn);if((snapshot.editing||snapshot.coordinateInputOpen||different)&&!await confirmSearchAction('저장된 GPS 기록을 확인할까요? 저장하지 않은 변경사항은 사라집니다.','확인'))return;if(snapshot!==controller.getSnapshot())throw Error('수색 상태가 변경됐습니다. 다시 확인하세요.');gps.beginComparison(record,[fresh],[fresh.id]);controller.restore(record.plan);remember(null);onActivateRecord?.();setView('closed');});
  const exportComparison=(_zip:boolean)=>run(async()=>{const c=gps?.getSnapshot().comparison;if(!c||!gps)return;const selected=gps.getComparisonRows(),record=await searchPlanRepository.getGpsPlan(c.plan.id);if(record.revision!==c.plan.revision)throw Error('저장된 계획이 변경됐습니다. 기록함에서 비교를 다시 여세요.');const rows=await Promise.all(selected.map(row=>searchPlanRepository.getGps(row.id)));if(rows.some(row=>row.planId!==record.id))throw Error('계획과 GPS 회차 연결을 확인하세요.');await downloadLocalSearchZip([record],rows,['plan:'+record.id,...rows.map(row=>'gps:'+row.id)]);});
  return{external:external&&view!=='closed',showGpsView,localGps,gpsMetadata,removeLocal,managementTarget,managementNotice,openManagement,recordingChoices,recordWith,interruptForMob:()=>{recordingIntent.current++;setExternal(false);setView('closed');},compareGps,exportComparison,viewGps,gpsPlan,gpsSessions,showGps,removeGps,exportGps,ensureForRecording,backToPlans:()=>setShowGpsView(false),entries,unreadable,loading,busy,error,view:enabled||external?view:'closed',name,setName,mode,setMode,selected,canUpdate,openRecords,openSave,save,load,rename,saveName,duplicate,remove,exportSelected,exportCurrent,
    refresh:()=>run(async()=>{await refresh();}),close:()=>{if(!busyRef.current){setExternal(false);setView('closed');}},back:()=>{setError('');setView('records');},
    toggle(id:string){setSelected(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;});},
    selectAll(){setSelected(selected.size===entries.length?new Set():new Set(entries.map(e=>e.id)));},
  };
}
export type SearchPlanLibrary=ReturnType<typeof useSearchPlanLibrary>;
