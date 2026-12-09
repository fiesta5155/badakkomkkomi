import {deleteLocalSearchRecords} from '../components/notebook/localSearchDeletion';
import {useCallback,useContext,useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {FirebaseAuthContext} from './useFirebaseAuth';
import {getFirebaseClient} from '../services/firebaseClient';
import {searchPlanRepository,subscribeSearchPlanChanges} from '../services/searchPlanRepository';
import {createSharedSearchMapStore} from '../services/sharedSearchMapStore';
import {isSharedSearchAccessError} from '../services/sharedSearchHistoryService';
import {subscribeCalendarAdmin} from '../services/calendarFirestoreService';
import {listPerformedShares,readPerformedShare,subscribePerformedShares,writePerformedShare,PerformedSearchAccessError,type PerformedShareCommand} from '../services/performedSearchSharing';
import {boundsFromGps,boundsBetween,performedData,performedDate,performedViews,type PerformedArea,type PerformedAreaData,type PerformedAreaView,type SharedPerformedArea,type SearchBounds} from '../services/performedSearchArea';
import {isSearchCoordinate,type SearchCoordinate} from '../services/searchAreaGeometry';
import {confirmSearchAction} from '../components/notebook/searchConfirmation';
export interface PerformedEditor {uid:string;bounds:SearchBounds|null;anchor:SearchCoordinate|null;date:string;vessel:PerformedAreaData['vessel'];memo:string;sourcePlanId:string|null;sourceSessionId:string|null;basis:PerformedAreaView|null;id:string}
export interface HistoryGpsTrack {id:string;paths:SearchCoordinate[][]}
const EMPTY_TRACKS:HistoryGpsTrack[]=[],EMPTY_SHARED:SharedPerformedArea[]=[];
export function usePerformedSearch(enabled:boolean){
 const auth=useContext(FirebaseAuthContext),uid=auth?.status==='ready'?auth.user?.uid??null:null,identity=useRef(uid);identity.current=uid;
 const [local,setLocal]=useState<PerformedArea[]>([]),[localError,setLocalError]=useState(''),[unreadable,setUnreadable]=useState(0),[localLoaded,setLocalLoaded]=useState(false);
 const [editor,setEditor]=useState<PerformedEditor|null>(null),[operation,setOperation]=useState({uid,error:'',busy:false}),[tracks,setTracks]=useState<{uid:string|null;items:HistoryGpsTrack[]}>({uid,items:[]}),[management,setManagement]=useState(false);
 const [admin,setAdmin]=useState({uid,enabled:false});
 const isAdmin=!!uid&&admin.uid===uid&&admin.enabled;
 const canEdit=(view:PerformedAreaView)=>!!uid&&(view.authorUid===uid||isAdmin&&!!view.shared);
 const lock=useRef(false),pending=useRef(new Map<string,PerformedShareCommand>()),activeKeys=useRef(new Set<string>()),generation=useRef(0);
 const [store]=useState(()=>createSharedSearchMapStore<SharedPerformedArea>(async(actor,current)=>{const client=getFirebaseClient();if(!client||client.auth.currentUser?.uid!==actor)throw new PerformedSearchAccessError();return listPerformedShares(client.db,actor,current);},{permissionMessage:'공용 수행구역 접근 권한을 확인하세요. Google 로그인·계정 정보를 확인한 뒤 새로고침하세요.',loginMessage:'공용 수행구역을 조회하려면 Google 로그인이 필요합니다.'}));
 const sharedState=useSyncExternalStore(store.subscribe,store.getSnapshot);
 const refreshLocal=useCallback(async()=>{try{const result=await searchPlanRepository.listPerformed();setLocal(result.records);setUnreadable(result.unreadable);setLocalError('');setLocalLoaded(true);}catch(error){setLocalError(error instanceof Error?error.message:'이 기기 기록 조회 실패');}},[]);
 useEffect(()=>{void refreshLocal();return subscribeSearchPlanChanges(()=>{void refreshLocal();});},[refreshLocal]);
 useEffect(()=>{store.setContext(enabled||management,uid);return()=>store.setContext(false,uid);},[store,enabled,management,uid]);
 useEffect(()=>subscribePerformedShares(store.invalidate),[store]);
 useEffect(()=>{setAdmin({uid,enabled:false});const client=getFirebaseClient();if(!uid||!client||client.auth.currentUser?.uid!==uid)return;let live=true;const stop=subscribeCalendarAdmin(client.db,uid,enabled=>{if(live&&identity.current===uid)setAdmin({uid,enabled});},()=>{if(live&&identity.current===uid)setAdmin({uid,enabled:false});});return()=>{live=false;stop();};},[uid]);
 useEffect(()=>{generation.current++;setEditor(null);setTracks({uid,items:[]});setOperation({uid,error:'',busy:false});pending.current.clear();setManagement(false);},[uid]);
 useEffect(()=>{if(!enabled)setTracks({uid:identity.current,items:[]});const offline=()=>store.connectivityChanged();window.addEventListener('offline',offline);return()=>window.removeEventListener('offline',offline);},[enabled,store]);
 const shared={...sharedState,records:(enabled||management)&&uid&&sharedState.uid===uid?sharedState.records:EMPTY_SHARED,refresh:store.refresh};
 const views=useMemo(()=>performedViews(local,shared.records),[local,shared.records]);
 const visibleTracks=useMemo(()=>tracks.items.filter(track=>views.some(view=>view.key===track.id&&!!view.local?.sourceSessionId)),[tracks.items,views]);
 const run=async(action:(actor:string)=>Promise<void>)=>{
  if(lock.current)return false;const actor=uid;if(!actor){setOperation({uid,error:'Google 로그인이 필요합니다.',busy:false});return false;}
  lock.current=true;activeKeys.current.clear();setOperation({uid:actor,error:'',busy:true});
  try{await action(actor);if(identity.current!==actor)return false;await refreshLocal();for(const key of activeKeys.current)pending.current.delete(key);return true;}catch(error){if(identity.current===actor){if(isSharedSearchAccessError(error))store.denyAccess(actor);setOperation({uid:actor,error:error instanceof Error?error.message:'저장 실패 · 입력을 보존했습니다.',busy:false});}return false;}
  finally{lock.current=false;if(identity.current===actor)setOperation(old=>({...old,busy:false}));}
 };
 const cloud=async(actor:string,view:PerformedAreaView,data:PerformedAreaData,action:'save'|'delete')=>{
  const client=getFirebaseClient();if(!client||client.auth.currentUser?.uid!==actor)throw new PerformedSearchAccessError();
  const recordId=view.local?.id??view.shared!.recordId,key=JSON.stringify([actor,view.authorUid,recordId,action,performedData(data)]);
  let command=pending.current.get(key);
  if(!command){const expected=view.shared??await readPerformedShare(client.db,actor,recordId,view.authorUid);if(identity.current!==actor)throw new PerformedSearchAccessError();command={uid:actor,authorUid:view.authorUid,recordId,input:performedData(action==='delete'&&expected?expected:data),sourceRevision:action==='delete'?(expected?.sourceRevision??view.local!.revision):view.authorUid===actor&&view.local?view.local.revision:expected!.sourceRevision,expected,operationId:crypto.randomUUID(),action};pending.current.set(key,command);}
  activeKeys.current.add(key);await writePerformedShare(client.db,command,()=>identity.current===actor&&client.auth.currentUser?.uid===actor);
 };
 const save=(view:PerformedAreaView,data:PerformedAreaData)=>run(async actor=>{
  if(!canEdit(view))throw Error('작성자 또는 관리자만 수정할 수 있습니다.');const input=performedData(data);
  if(view.shared)await cloud(actor,view,input,'save');
  if(identity.current!==actor)throw new PerformedSearchAccessError();
  if(view.local&&view.authorUid===actor)await searchPlanRepository.savePerformed({...view.local,...input},view.local.revision,actor);
 });
 const publish=(view:PerformedAreaView)=>run(async actor=>{if(view.authorUid!==actor||!view.local)throw Error('작성자만 공유할 수 있습니다.');await cloud(actor,view,view.local,'save');});
 const remove=async(view:PerformedAreaView)=>{if(view.local){if(lock.current)return false;const actor=uid;lock.current=true;setOperation({uid:actor,error:'',busy:true});try{const result=await deleteLocalSearchRecords([{kind:'area',id:view.local.id,revision:view.local.revision}]);if(!result)return false;setTracks(old=>({...old,items:old.items.filter(row=>row.id!==view.key)}));await refreshLocal();return true;}catch(error){setOperation({uid:actor,error:error instanceof Error?error.message:'삭제 실패',busy:false});return false;}finally{lock.current=false;setOperation(old=>({...old,busy:false}));}}if(!await confirmSearchAction('이 수색이력을 삭제할까요? 원본 계획과 GPS 항적은 보존합니다.','수색이력 삭제'))return false;return run(async actor=>{if(!canEdit(view))throw Error('작성자 또는 관리자만 삭제할 수 있습니다.');if(view.shared)await cloud(actor,view,view.area,'delete');if(identity.current!==actor)throw new PerformedSearchAccessError();if(view.local&&view.authorUid===actor)await searchPlanRepository.removePerformed(view.local.id,view.local.revision,actor);});};
 const begin=async(source?:{planId:string;sessionId:string|null},basis:PerformedAreaView|null=null)=>{
  const actor=uid,token=++generation.current;if(!actor||basis&&!canEdit(basis)){setOperation({uid,error:'작성자 또는 관리자 계정을 확인하세요.',busy:false});return;}
  let bounds=basis?.area.bounds??null,date=basis?.area.date??performedDate(),vessel:PerformedAreaData['vessel']=basis?.area.vessel??'',sourcePlanId=basis?.local?.sourcePlanId??source?.planId??null,sourceSessionId=basis?.local?.sourceSessionId??source?.sessionId??null;
  try{if(!basis&&source?.sessionId){const s=await searchPlanRepository.getGps(source.sessionId);if(s.planId!==source.planId||s.status!=='completed')throw Error('종료된 GPS 회차를 확인하세요.');bounds=boundsFromGps(s);date=performedDate(s.endedAt??s.startedAt);vessel=s.vessel??'';}if(identity.current!==actor||generation.current!==token)return;setOperation({uid:actor,error:'',busy:false});setEditor({uid:actor,bounds,anchor:null,date,vessel,memo:basis?.area.memo??'',sourcePlanId,sourceSessionId,basis,id:basis?.local?.id??basis?.shared?.recordId??crypto.randomUUID()});}catch(error){if(identity.current===actor)setOperation({uid:actor,error:error instanceof Error?error.message:'GPS 기록 조회 실패',busy:false});}
 };
 const commit=async()=>{const draft=editor;if(!draft||draft.uid!==uid||!draft.bounds)return false;const data={bounds:draft.bounds,date:draft.date,vessel:draft.vessel,memo:draft.memo};let ok:boolean;
  if(draft.basis)ok=await save(draft.basis,data);
  else ok=await run(async actor=>{const now=Date.now();await searchPlanRepository.savePerformed({...data,id:draft.id,schemaVersion:1,kind:'performed',confirmed:true,authorUid:actor,sourcePlanId:draft.sourcePlanId,sourceSessionId:draft.sourceSessionId,createdAt:now,updatedAt:now,revision:1},0,actor);});
  if(ok&&identity.current===draft.uid)setEditor(null);return ok;
 };
 const pick=(point:SearchCoordinate)=>setEditor(old=>{if(!isSearchCoordinate(point)||!old||old.uid!==identity.current||old.bounds)return old;if(!old.anchor)return{...old,anchor:point};const bounds=boundsBetween(old.anchor,point);return bounds?{...old,bounds,anchor:null}:old;});
 const toggleGps=(key:string,paths:SearchCoordinate[][],on:boolean)=>setTracks(old=>({uid,items:[...(old.uid===uid?old.items:[]).filter(t=>t.id!==key),...(on?[{id:key,paths}]:[])]}));
 return{uid,isAdmin,canEdit,local,views,localError,localLoaded,unreadable,shared,editor:editor?.uid===uid?editor:null,setEditor,begin,pick,commit,save,publish,remove,toggleGps,refreshLocal,manageShares:()=>{setManagement(true);if(management)store.refresh();},stopManagement:()=>setManagement(false),tracks:enabled&&tracks.uid===uid?visibleTracks:EMPTY_TRACKS,busy:operation.uid===uid&&operation.busy,error:operation.uid===uid?operation.error:'',refresh:()=>{void refreshLocal();store.refresh();}};
}
export type PerformedSearch=ReturnType<typeof usePerformedSearch>;
