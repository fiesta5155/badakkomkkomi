import {comparisonDisplayTracks,comparisonRows,selectedComparisonRows,ongoing,type SearchComparison,type SearchDisplayTrack} from './searchComparison.ts';
import {searchAreaSnapshot,requireSearchRecord} from './searchPlanRecord.ts';
import type {GpsFix,GpsFailure} from './gpsPositionRequest.ts';
import {calculateMobNavigation,validMobCoordinate} from './mobNavigation.ts';
import {SEARCH_GPS_LIMITS,requireGpsSession,gpsSegments,type SearchGpsSession,type SearchGpsSample} from './searchGpsModel.ts';
import {searchStorageError,type SearchPlanRepository} from './searchPlanRepository.ts';
import type {StoredSearchPlan} from './searchPlanRecord.ts';
export interface SearchGpsState {nextVessel:''|'101'|'103';session:SearchGpsSession|null;recovery:SearchGpsSession|null;busy:boolean;error:string;gpsError:string;savedAt:number|null;clock:number;viewed:SearchGpsSession|null;runningSince:number|null;comparison:SearchComparison|null}
export function createSearchGpsRecorder(options:{repository:SearchPlanRepository;watch:(ok:(fix:GpsFix)=>void,fail:(reason:GpsFailure)=>void)=>()=>void;now?:()=>number;id?:()=>string;isHidden?:()=>boolean;acquire?:()=>Promise<()=>void>;schedule?:(fn:()=>void,ms:number)=>()=>void}){
 const now=options.now??Date.now,id=options.id??(()=>crypto.randomUUID()),owner=id(),repo=options.repository,schedule=options.schedule??((fn,ms)=>{const t=setTimeout(fn,ms);return()=>clearTimeout(t);});
 let pendingCompletion=false;
 let releaseLock:(()=>void)|undefined;
 const release=()=>{releaseLock?.();releaseLock=undefined;};
 const acquire=async()=>{if(!releaseLock&&options.acquire){const unlock=await options.acquire();if(disposed||mob){unlock();throw Error('기록 시작이 취소됐습니다. MOB 종료 후 다시 시작하세요.');}releaseLock=unlock;}if(disposed||mob)throw Error('기록 시작이 취소됐습니다.');};
 let state:SearchGpsState={nextVessel:'',session:null,recovery:null,busy:false,error:'',gpsError:'',savedAt:null,clock:now(),viewed:null,runningSince:null,comparison:null},epoch=0,mob=false,stopWatch:(()=>void)|undefined,stopTimer:(()=>void)|undefined,activeSince:number|null=null,segment=0,anchor:SearchGpsSample|null=null,lastTime=0,lastSave=0,chain=Promise.resolve(),onFix:(fix:GpsFix)=>void=()=>{};
 let paths:ReturnType<typeof gpsSegments>=[],pathSamples:SearchGpsSample[]|null=null,disposed=false,saving=false;
 let displayCache:SearchDisplayTrack[]=[],displayComparison:SearchComparison|null|undefined,displaySession:SearchGpsSession|null|undefined,displayViewed:SearchGpsSession|null|undefined;
 const listeners=new Set<()=>void>();
 const publish=(patch:Partial<SearchGpsState>)=>{state={...state,...patch};listeners.forEach(fn=>fn());};
 const session=(patch:Partial<SearchGpsSession>)=>{if(state.session){const next={...state.session,...patch};publish({session:{...next,updatedAt:next.status==='completed'?next.endedAt!:now()}});}};
 const cut=(reason:string)=>{anchor=null;const s=state.session;if(s&&(s.gaps.at(-1)?.reason!==reason||s.gaps.at(-1)?.endedAt!==null))session({gaps:[...s.gaps.map(g=>g.endedAt===null?{...g,endedAt:now()}:g),{at:now(),endedAt:null,reason}]});};
 const stop=()=>{epoch++;stopWatch?.();stopWatch=undefined;stopTimer?.();stopTimer=undefined;};
 const pauseClock=()=>{if(activeSince!==null){const elapsed=(state.session?.elapsedMs??0)+Math.max(0,now()-activeSince);activeSince=null;publish({runningSince:null});session({elapsedMs:elapsed});}};
 const checkpoint=(claim=false)=>{
   const work=chain.then(async()=>{const source=state.session;if(!source)return;try{
     const elapsedMs=source.elapsedMs+(activeSince===null?0:Math.max(0,now()-activeSince)),snapshot={...source,updatedAt:now(),elapsedMs};if(source.status==='completed')snapshot.updatedAt=source.endedAt!;
     const saved=await repo.saveGps(snapshot,lastSave,owner,releaseLock?'exclusive':claim);lastSave=saved.revision;
     if(state.session?.id===source.id){if(source.status==='completed')pendingCompletion=false;publish({session:{...state.session,revision:saved.revision},savedAt:now(),error:''});}
   }catch(error){stop();release();if(state.session?.status!=='completed'){pauseClock();cut('storage-error');session({status:'paused',endedAt:null});}publish({error:searchStorageError(error).message});throw error;}});
   chain=work.catch(()=>{});return work;
 };
 const pause=(reason='pause')=>{if(state.session?.status!=='recording')return;stop();release();pauseClock();cut(reason);session({status:'paused'});void checkpoint().catch(()=>{});};
 const fail=(reason:GpsFailure)=>{if(state.session?.status!=='recording')return;cut('gps-'+reason);publish({gpsError:reason==='denied'?'위치 권한 거부':reason==='timeout'?'GPS 수신 지연':reason==='unsupported'?'위치 서비스 미지원':'GPS 수신 실패'});if(reason==='denied'||reason==='unsupported')pause('gps-'+reason);};
 const accept=(fix:GpsFix)=>{
   const s=state.session;if(s?.status!=='recording'||disposed)return;const receivedAt=now(),number=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:null;
   const p:SearchGpsSample={lat:number(fix?.lat),lng:number(fix?.lng),accuracy:number(fix?.accuracy),timestamp:number(fix?.timestamp),receivedAt,quality:'valid',segment:null};
   if(s.samples.length>=SEARCH_GPS_LIMITS.maxSamples){pause('sample-limit');publish({error:'이 회차의 기록 한도에 도달했습니다. 종료·저장 후 새 회차를 시작하세요.'});return;}
   if(!validMobCoordinate(p as {lat:number;lng:number})||p.accuracy===null||p.accuracy<0||p.timestamp===null||p.timestamp<=0||p.timestamp>receivedAt+1000)p.quality='invalid';
   else if(p.timestamp<s.startedAt||receivedAt-p.timestamp>=SEARCH_GPS_LIMITS.gapMs)p.quality='stale';
   else if(p.timestamp<=lastTime)p.quality='out-of-order';
   else if(p.accuracy>SEARCH_GPS_LIMITS.accuracyM)p.quality='poor-accuracy';
   else if(anchor&&p.timestamp-anchor.timestamp!>=SEARCH_GPS_LIMITS.gapMs)cut('timeout');
   if(p.quality==='valid'&&anchor){const distance=calculateMobNavigation(anchor as {lat:number;lng:number},p as {lat:number;lng:number})!.distanceNm;if(distance*1852/((p.timestamp!-anchor.timestamp!)/1000)>SEARCH_GPS_LIMITS.jumpMetersPerSecond)p.quality='jump';}
   let increment=0;
   if(p.quality==='valid'){if(!anchor)segment++;p.segment=segment;if(anchor)increment=calculateMobNavigation(anchor as {lat:number;lng:number},p as {lat:number;lng:number})!.distanceNm;anchor=p;lastTime=p.timestamp!;if(state.session!.gaps.at(-1)?.endedAt===null)session({gaps:state.session!.gaps.map(g=>g.endedAt===null?{...g,endedAt:now()}:g)});publish({gpsError:''});onFix(fix);}
   else{cut(p.quality);publish({gpsError:p.quality==='poor-accuracy'?'GPS 정확도 낮음 · 해당 점 제외':p.quality==='jump'?'위치 점프 · 해당 점 제외':'유효한 GPS 수신 대기'});}
   session({samples:[...state.session!.samples,p],distanceNm:state.session!.distanceNm+increment});
 };
 const tick=()=>{if(state.session?.status!=='recording')return;publish({clock:now()});if(anchor&&now()-anchor.timestamp!>=SEARCH_GPS_LIMITS.gapMs){cut('timeout');publish({gpsError:'GPS 갱신 지연 · 구간 분리'});}if(!saving&&now()-(state.savedAt??0)>=SEARCH_GPS_LIMITS.checkpointMs){saving=true;void checkpoint().catch(()=>{}).finally(()=>{saving=false;});}stopTimer=schedule(tick,1000);};
 const watch=()=>{if(options.isHidden?.()){pause('background');return;}stop();const token=epoch;activeSince=now();publish({runningSince:activeSince,gpsError:'GPS 수신 대기'});try{const cancel=options.watch(fix=>{if(token===epoch)accept(fix);},error=>{if(token===epoch)fail(error);});if(token===epoch)stopWatch=cancel;else cancel();}catch{fail('unavailable');}if(state.session?.status==='recording')stopTimer=schedule(tick,1000);};
 const run=async(action:()=>Promise<void>)=>{if(state.busy)return;publish({busy:true,error:''});try{await action();}catch(error){publish({error:error instanceof Error&&!(error instanceof DOMException)?error.message:searchStorageError(error).message});}finally{publish({busy:false});}};
 return{
  setNextVessel(vessel:''|'101'|'103'){if(!state.busy&&(!state.session||state.session.status==='completed')&&['','101','103'].includes(vessel))publish({nextVessel:vessel});},
  getSnapshot:()=>state,subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},
  getPaths:()=>{const selected=state.session??state.viewed;if((selected?.samples??null)!==pathSamples){pathSamples=selected?.samples??null;paths=gpsSegments(selected);}return paths;},
  getDisplayTracks:()=>{if(displayComparison!==state.comparison||displaySession?.samples!==state.session?.samples||displaySession?.status!==state.session?.status||displaySession?.id!==state.session?.id||displayViewed!==state.viewed){displayComparison=state.comparison;displaySession=state.session;displayViewed=state.viewed;if(state.comparison)displayCache=comparisonDisplayTracks(state.comparison,state.session);else{const row=state.session??state.viewed;displayCache=row?[{sessionId:row.id,label:'실제 GPS 항적',color:'#E53935',dash:null,live:ongoing(state.session),paths:gpsSegments(row)}]:[];}}return displayCache;},
  beginComparison(plan:StoredSearchPlan,rows:SearchGpsSession[],ids:string[]){const checked=requireSearchRecord(plan),valid=rows.map(requireGpsSession);if(new Set(valid.map(row=>row.id)).size!==valid.length||valid.some(row=>row.planId!==checked.id)||ids.some(id=>!valid.some(row=>row.id===id)))throw Error('계획과 비교 회차의 연결을 확인하세요.');if(ongoing(state.session)&&state.session?.planId!==checked.id)throw Error('현재 GPS 기록을 종료한 뒤 다른 계획을 비교하세요.');publish({comparison:{plan:checked,rows:valid,selected:[...new Set(ids)],showPlan:true},viewed:null});},
  toggleComparison(id:string){const c=state.comparison;if(!c||!comparisonRows(c,state.session).some(row=>row.id===id)||ongoing(state.session)&&state.session?.id===id)return;publish({comparison:{...c,selected:c.selected.includes(id)?c.selected.filter(key=>key!==id):[...c.selected,id]}});},
  selectOnlyComparison(id:string){const c=state.comparison;if(c&&comparisonRows(c,state.session).some(row=>row.id===id))publish({comparison:{...c,selected:[id]}});},
  selectComparison(all:boolean){const c=state.comparison;if(c)publish({comparison:{...c,selected:all?comparisonRows(c,state.session).map(row=>row.id):[]}});},
  setComparisonPlanVisible(visible:boolean){if(state.comparison)publish({comparison:{...state.comparison,showPlan:visible}});},
  getComparisonRows:()=>state.comparison?selectedComparisonRows(state.comparison,state.session):[],
  refreshComparisonPlan(record:StoredSearchPlan,replace=false){const c=state.comparison;if(c?.plan.id===record.id)publish({comparison:{...c,plan:requireSearchRecord(record)}});else if(c&&replace)publish({comparison:null});},
  removeComparisonSession(id:string){const c=state.comparison;if(c)publish({comparison:{...c,rows:c.rows.filter(row=>row.id!==id),selected:c.selected.filter(key=>key!==id)}});},
  clearCompletedSession(id:string){if(state.session?.id===id&&state.session.status==='completed'&&!pendingCompletion)publish({session:null});if(state.viewed?.id===id)publish({viewed:null});},
  closeComparison(){publish({comparison:null,viewed:null,...(state.session?.status==='completed'&&!pendingCompletion?{session:null}:{})});},
  reportError(error:unknown){publish({error:searchStorageError(error).message});},
  setOnFix(fn:(fix:GpsFix)=>void){onFix=fn;},
  async initialize(){try{const recovery=await repo.recoveryGps();if(!disposed&&!state.session)publish({recovery:recovery?.status==='completed'?null:recovery});}catch(error){if(!disposed)publish({error:searchStorageError(error).message});}},
  start:(record:StoredSearchPlan)=>run(async()=>{if(pendingCompletion)throw Error('종료한 기록을 먼저 저장 재시도하세요.');if(mob)throw Error('MOB 종료 후 기록을 시작하세요.');if(state.session?.status!=='completed'&&state.session)throw Error('현재 기록을 먼저 종료하세요.');if(state.recovery)throw Error('미완료 기록을 먼저 복구하거나 종료하세요.');record=requireSearchRecord(record);await acquire();const previousSave=lastSave,previous=state.session,previousView=state.viewed,previousComparison=state.comparison,sessionId=id();const at=now();segment=0;anchor=null;lastTime=0;lastSave=0;publish({session:{...(state.nextVessel?{vessel:state.nextVessel}:{}),schemaVersion:1,id:sessionId,planSnapshot:{planId:record.id,revision:record.revision,area:searchAreaSnapshot(record.plan),...(state.nextVessel?{vessel:state.nextVessel}:{})},planId:record.id,planRevision:record.revision,plannedDistanceNm:record.plan.totalDistanceNm,startedAt:at,endedAt:null,updatedAt:at,status:'recording',samples:[],gaps:[],distanceNm:0,elapsedMs:0,revision:1},viewed:null,comparison:state.comparison?.plan.id===record.id?{...state.comparison,rows:previous?.status==='completed'&&!state.comparison.rows.some(row=>row.id===previous.id)?[...state.comparison.rows,previous]:state.comparison.rows,selected:[...state.comparison.selected,sessionId]}:null});try{await checkpoint(true);}catch(error){if(lastSave===0){lastSave=previousSave;publish({session:previous,viewed:previousView,comparison:previousComparison});}throw error;}if(!disposed&&!mob&&(state.session?.status as string)==='recording')watch();}),
  pause,
  resume:()=>run(async()=>{if(mob)throw Error('MOB 종료 후 직접 재개하세요.');if(state.session?.status!=='paused'&&state.session?.status!=='interrupted')return;await chain;if(mob)throw Error('MOB 종료 후 직접 재개하세요.');await acquire();cut('resume');session({status:'recording'});await checkpoint(true);if(!disposed&&!mob&&(state.session?.status as string)==='recording')watch();}),
  finish:()=>run(async()=>{if(!state.session||state.session.status==='completed')return;stop();pauseClock();cut('end');const at=now();pendingCompletion=true;session({status:'completed',endedAt:at,gaps:state.session!.gaps.map(g=>g.endedAt===null?{...g,endedAt:at}:g)});try{await checkpoint();}finally{release();}}),
  retrySave:()=>run(async()=>{await checkpoint();}),
  recover:()=>run(async()=>{if(!state.recovery||state.session&&state.session.status!=='completed')return;await acquire();const recovery=state.recovery;lastSave=recovery.revision;segment=Math.max(0,...recovery.samples.map(p=>p.segment??0));lastTime=Math.max(0,...recovery.samples.map(p=>p.quality==='valid'?p.timestamp??0:0));anchor=null;publish({session:{...requireGpsSession(recovery),status:'interrupted',updatedAt:now()},recovery:null,viewed:null,comparison:state.comparison?.plan.id===recovery.planId?state.comparison:null});cut('recovered');try{await checkpoint(true);}finally{release();}}),
  view(record:SearchGpsSession){if(pendingCompletion)throw Error('종료한 기록을 먼저 저장 재시도하세요.');if(state.session&&state.session.status!=='completed')throw Error('기록 종료 후 이전 회차를 표시하세요.');publish({session:null,viewed:requireGpsSession(record),comparison:null});},
  setMobActive(active:boolean){mob=active;if(active)pause('MOB');},
  background(){pause('background');},
  clearView(){if(state.session?.status==='completed'&&!pendingCompletion)publish({session:null});publish({viewed:null,comparison:null});},
  dispose(){disposed=true;if(state.session?.status==='recording')pause('closed');stop();release();},
  revive(){disposed=false;},
 };
}
export type SearchGpsRecorder=ReturnType<typeof createSearchGpsRecorder>;
