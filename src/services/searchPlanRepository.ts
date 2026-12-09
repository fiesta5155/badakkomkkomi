import {prepareLocalDeletion,retainedPlanKey,type LocalDeleteTarget,type LocalDeleteReview,type LocalDeleteSnapshot} from './searchLocalDeletion.ts';
import type {SearchHistoryEntry,SearchHistorySession} from './searchHistory.ts';
import {requirePerformedArea,type PerformedArea} from './performedSearchArea.ts';
import {searchAreaSnapshot} from './searchPlanRecord.ts';
import {SearchRecordError,isSearchPlanId,requireSearchRecord,searchPlanName,searchPlanSummary,validSearchSummary,validatedTrackSnapshot,type StoredSearchPlan,type SearchPlanSummary} from './searchPlanRecord.ts';
import type {SearchTrackPlan} from './searchTracks.ts';
import {requireGpsSession,SEARCH_GPS_LIMITS,type SearchGpsSession} from './searchGpsModel.ts';
export const SEARCH_PLAN_DB='bada_search_plans_v1';
export const SEARCH_PLAN_DB_VERSION=3;
const stores=['plans','summaries','meta','gpsSessions','performedAreas'];
export function searchStorageError(error:unknown):SearchRecordError {
  if(error instanceof SearchRecordError)return error;
  const name=error&&typeof error==='object'&&'name'in error?String(error.name):'';
  if(name==='QuotaExceededError')return new SearchRecordError('quota','기기 저장 공간이 부족합니다. GeoJSON으로 별도 백업해 주세요.');
  if(name==='ConstraintError')return new SearchRecordError('duplicate','같은 ID의 계획이 있습니다. 새 계획으로 저장해 주세요.');
  return new SearchRecordError('unavailable','기기 저장소를 사용할 수 없습니다. 저장 권한과 브라우저 설정을 확인해 주세요.');
}
let contentVersion=0;const contentListeners=new Set<()=>void>();let channel:BroadcastChannel|null=null;
function notifyHistory(){for(const fn of contentListeners)try{fn();}catch{/* Read-side observers cannot fail a committed write. */}}
function historyChannel(){try{if(!channel&&typeof window!=='undefined'&&typeof BroadcastChannel!=='undefined'){channel=new BroadcastChannel('bada-search-plan-changes');channel.onmessage=()=>{contentVersion++;notifyHistory();};}return channel;}catch{return null;}}
export const searchPlanContentVersion=()=>contentVersion;
export function subscribeSearchPlanChanges(fn:()=>void){contentListeners.add(fn);historyChannel();return()=>{contentListeners.delete(fn);};}
function contentChanged(){contentVersion++;notifyHistory();try{historyChannel()?.postMessage({type:'content-changed'});}catch{/* Cache invalidation never changes write success. */}}
export function createSearchPlanRepository(options:{factory?:IDBFactory;dbName?:string;now?:()=>string}={}){
  let connection:Promise<IDBDatabase>|null=null;
  const now=options.now??(()=>new Date().toISOString());
  const open=()=>{
    if(connection)return connection;
    const opening=new Promise<IDBDatabase>((resolve,reject)=>{
      const factory=options.factory??(typeof indexedDB==='undefined'?undefined:indexedDB);
      if(!factory){reject(searchStorageError(null));return;}
      let request:IDBOpenDBRequest,finished=false;
      try{request=factory.open(options.dbName??SEARCH_PLAN_DB,SEARCH_PLAN_DB_VERSION);}catch(error){reject(searchStorageError(error));return;}
      request.onupgradeneeded=()=>{if(finished){request.transaction?.abort();return;}for(const name of stores)if(!request.result.objectStoreNames.contains(name)){const store=request.result.createObjectStore(name,{keyPath:name==='meta'?'key':'id'});if(name==='gpsSessions')store.createIndex('planId','planId');}};
      request.onerror=()=>{finished=true;reject(searchStorageError(request.error));};
      request.onblocked=()=>{finished=true;reject(new SearchRecordError('unavailable','다른 탭이 저장소를 사용 중입니다. 다른 탭을 닫고 다시 시도해 주세요.'));};
      request.onsuccess=()=>{const db=request.result;if(finished){db.close();return;}finished=true;db.onversionchange=()=>{db.close();if(connection===opening)connection=null;};resolve(db);};
    });
    connection=opening;void opening.catch(()=>{if(connection===opening)connection=null;});return opening;
  };
  async function transaction<T>(mode:IDBTransactionMode,body:(tx:IDBTransaction,watch:<V>(request:IDBRequest<V>,next:(value:V)=>void)=>void)=>void,result:()=>T,changed?:()=>boolean):Promise<T>{
    const db=await open();return new Promise((resolve,reject)=>{
      let tx:IDBTransaction,failure:unknown;
      try{tx=db.transaction(stores,mode);}catch(error){reject(searchStorageError(error));return;}
      const abort=(error:unknown)=>{failure=error;try{tx.abort();}catch{reject(searchStorageError(error));}};
      tx.oncomplete=()=>{try{const value=result();if(changed?.())contentChanged();resolve(value);}catch(error){reject(searchStorageError(error));}};
      // Only transaction completion means a write succeeded. A successful
      // request followed by abort/quota failure must never update the UI.
      tx.onabort=()=>reject(searchStorageError(failure??tx.error));tx.onerror=event=>{failure??=(event.target as IDBRequest|undefined)?.error??tx.error;};
      const watch=<V>(request:IDBRequest<V>,next:(value:V)=>void)=>{request.onsuccess=()=>{try{next(request.result);}catch(error){abort(error);}};};
      try{body(tx,watch);}catch(error){abort(error);}
    });
  }
  function read(tx:IDBTransaction,watch:<V>(request:IDBRequest<V>,next:(value:V)=>void)=>void,id:string,next:(record:StoredSearchPlan)=>void){
    if(!isSearchPlanId(id))throw new SearchRecordError('corrupt','계획 ID가 올바르지 않습니다.');
    let raw:unknown,summary:unknown,received=0;
    const ready=()=>{if(++received!==2)return;if(!raw)throw new SearchRecordError('not-found','계획이 삭제되었거나 존재하지 않습니다.');const record=requireSearchRecord(raw),expected=searchPlanSummary(record);if(!validSearchSummary(summary))throw new SearchRecordError('corrupt','계획 목록 정보가 손상되었습니다.');const checked=summary;if(!(Object.keys(expected) as (keyof SearchPlanSummary)[]).every(key=>checked[key]===expected[key]))throw new SearchRecordError('corrupt','계획 본문과 목록 정보가 일치하지 않습니다.');next(record);};
    watch(tx.objectStore('plans').get(id),value=>{raw=value;ready();});watch(tx.objectStore('summaries').get(id),value=>{summary=value;ready();});
  }
  const write=(tx:IDBTransaction,record:StoredSearchPlan,create=false,active=true)=>{
    if(create){tx.objectStore('plans').add(record);tx.objectStore('summaries').add(searchPlanSummary(record));}
    else{tx.objectStore('plans').put(record);tx.objectStore('summaries').put(searchPlanSummary(record));}
    if(active)tx.objectStore('meta').put({key:'active',planId:record.id});
  };
  function readDeletion(tx:IDBTransaction,watch:<V>(request:IDBRequest<V>,next:(value:V)=>void)=>void,next:(snapshot:LocalDeleteSnapshot)=>void){
    const snapshot:LocalDeleteSnapshot={plans:[],summaries:[],gps:[],areas:[]};let remaining=4;
    for(const [store,key]of [['plans','plans'],['summaries','summaries'],['gpsSessions','gps'],['performedAreas','areas']] as const)watch(tx.objectStore(store).getAll(),rows=>{snapshot[key]=rows;if(!--remaining)next(snapshot);});
  }
  const deleteLocal=(targets:readonly LocalDeleteTarget[],linked=false,review?:LocalDeleteReview)=>{let result:ReturnType<typeof prepareLocalDeletion>;return transaction('readwrite',(tx,watch)=>readDeletion(tx,watch,snapshot=>{
    const baseline=prepareLocalDeletion(snapshot,targets);if(review&&baseline.review.signature!==review.signature)throw new SearchRecordError('conflict','연결 기록이 변경됐습니다. 다시 확인하세요.');
    result=prepareLocalDeletion(snapshot,targets,linked);
    for(const row of result.backups)tx.objectStore('meta').put({key:retainedPlanKey(row.id),record:row});
    for(const id of result.plans){tx.objectStore('plans').delete(id);tx.objectStore('summaries').delete(id);}
    for(const id of result.gps)tx.objectStore('gpsSessions').delete(id);
    for(const id of result.areas)tx.objectStore('performedAreas').delete(id);
    for(const row of result.unlink)tx.objectStore('performedAreas').put({...row,updatedAt:Math.max(row.updatedAt,Date.parse(now()))});
    watch(tx.objectStore('meta').openCursor(),cursor=>{if(!cursor)return;const value=cursor.value;
      if(value.key==='active'&&result.plans.includes(value.planId))cursor.delete();
      if((value.key==='gps-current'||value.key==='gps-writer')&&result.gps.includes(value.sessionId))cursor.delete();
      if(String(value.key).startsWith('gps-plan:')){const id=String(value.key).slice(9);if(!snapshot.gps.some(r=>r.planId===id&&!result.gps.includes(r.id))&&!snapshot.areas.some(r=>r.sourcePlanId===id&&!result.areas.includes(r.id)))cursor.delete();}
      cursor.continue();
    });
  }),()=>result,()=>true);};
  return{
    deleteLocal,
    async previewLocalDeletion(targets:readonly LocalDeleteTarget[]){let review:LocalDeleteReview;return transaction('readonly',(tx,watch)=>readDeletion(tx,watch,snapshot=>{review=prepareLocalDeletion(snapshot,targets).review;}),()=>review);},
    async listAllGps(){let rows:unknown[]=[];return transaction('readonly',(tx,watch)=>watch(tx.objectStore('gpsSessions').getAll(),v=>{rows=v;}),()=>{const records:SearchGpsSession[]=[];let unreadable=0;for(const row of rows)try{records.push(requireGpsSession(row));}catch{unreadable++;}return{records:records.sort((a,b)=>b.startedAt-a.startedAt),unreadable};});},
    async getGpsPlan(id:string){let record:StoredSearchPlan;return transaction('readonly',(tx,watch)=>watch(tx.objectStore('plans').get(id),raw=>{if(raw)read(tx,watch,id,row=>{record=row;});else watch(tx.objectStore('meta').get(retainedPlanKey(id)),value=>{record=requireSearchRecord(value?.record);});}),()=>record);},
    async listPerformed(){let rows:unknown[]=[];return transaction('readonly',(tx,watch)=>watch(tx.objectStore('performedAreas').getAll(),v=>{rows=v;}),()=>{const records:PerformedArea[]=[];let unreadable=0;for(const row of rows)try{records.push(requirePerformedArea(row));}catch{unreadable++;}return{records,unreadable};});},
    async savePerformed(value:PerformedArea,expectedRevision:number,actorUid:string){const checked=requirePerformedArea(value);if(checked.authorUid!==actorUid)throw Error('작성자만 수정할 수 있습니다.');let saved:PerformedArea;return transaction('readwrite',(tx,watch)=>watch(tx.objectStore('performedAreas').get(checked.id),raw=>{const old=raw?requirePerformedArea(raw):null;if((old?.revision??0)!==expectedRevision||old&&old.authorUid!==actorUid)throw Error('기록이 변경되었습니다. 다시 조회하세요.');if(old&&(old.createdAt!==checked.createdAt||old.sourcePlanId!==checked.sourcePlanId||old.sourceSessionId!==checked.sourceSessionId))throw Error('원본 연결은 변경할 수 없습니다.');saved=requirePerformedArea({...checked,revision:expectedRevision+1,updatedAt:Date.parse(now())});tx.objectStore('performedAreas').put(saved);}),()=>saved,()=>true);},
    async removePerformed(id:string,expectedRevision:number,_actorUid?:string){await deleteLocal([{kind:'area',id,revision:expectedRevision}]);},
    async list(){
      let rows:unknown[]=[],keys:IDBValidKey[]=[],active:unknown;
      return transaction('readonly',(tx,watch)=>{watch(tx.objectStore('summaries').getAll(),value=>{rows=value;});watch(tx.objectStore('plans').getAllKeys(),value=>{keys=value;});watch(tx.objectStore('meta').get('active'),value=>{active=value?.planId;});},()=>{
        const ids=new Set(keys),valid=rows.filter((r):r is SearchPlanSummary=>validSearchSummary(r)&&ids.has(r.id)),visibleIds=new Set(valid.map(r=>r.id));
        const unreadable=new Set<string>();rows.forEach((row,i)=>{if(!validSearchSummary(row)||!ids.has(row.id)){const id=row&&typeof row==='object'&&'id'in row?row.id:null;unreadable.add(isSearchPlanId(id)?id:`invalid-row-${i}`);}});keys.forEach(id=>{if(!visibleIds.has(String(id)))unreadable.add(String(id));});
        return{entries:valid.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id)),unreadable:unreadable.size,activeId:isSearchPlanId(active)&&visibleIds.has(active)?active:null};
      });
    },
    async get(id:string){let value:StoredSearchPlan;return transaction('readonly',(tx,watch)=>read(tx,watch,id,record=>{value=record;}),()=>value);},
    async activate(id:string){let value:StoredSearchPlan;return transaction('readwrite',(tx,watch)=>read(tx,watch,id,record=>{value=record;tx.objectStore('meta').put({key:'active',planId:id});}),()=>value);},
    async create(value:StoredSearchPlan,active=true){const record=requireSearchRecord(value);return transaction('readwrite',tx=>write(tx,record,true,active),()=>record,()=>true);},
    async update(plan:SearchTrackPlan,name:string,expectedRevision:number){
      const checked=validatedTrackSnapshot(plan);if(!checked)throw new SearchRecordError('corrupt','유효한 확정 계획만 저장할 수 있습니다.');const title=searchPlanName(name);let value:StoredSearchPlan;
      return transaction('readwrite',(tx,watch)=>read(tx,watch,checked.id,current=>{if(current.revision!==expectedRevision)throw new SearchRecordError('conflict','다른 탭에서 계획이 변경됐습니다. 목록을 새로고침한 뒤 다시 확인해 주세요.');const at=now();value=requireSearchRecord({...current,name:title,revision:current.revision+1,updatedAt:at,plan:{...checked,createdAt:current.createdAt,updatedAt:at}});write(tx,value);}),()=>value,()=>true);
    },
    async rename(id:string,name:string,expectedRevision:number){const title=searchPlanName(name);let value:StoredSearchPlan;return transaction('readwrite',(tx,watch)=>read(tx,watch,id,current=>{if(current.revision!==expectedRevision)throw new SearchRecordError('conflict','다른 탭에서 계획이 변경됐습니다. 목록을 새로고침해 주세요.');const at=now();value=requireSearchRecord({...current,name:title,revision:current.revision+1,updatedAt:at,plan:{...current.plan,updatedAt:at}});write(tx,value,false,false);}),()=>value,()=>true);},
    async remove(id:string,expectedRevision:number){await deleteLocal([{kind:'plan',id,revision:expectedRevision}]);},
    async listGps(planId:string){let rows:unknown[]=[];return transaction('readonly',(tx,watch)=>watch(tx.objectStore('gpsSessions').index('planId').getAll(planId),v=>{rows=v;}),()=>rows.map(requireGpsSession).sort((a,b)=>a.startedAt-b.startedAt));},
    async getGps(id:string){let row:unknown;return transaction('readonly',(tx,watch)=>watch(tx.objectStore('gpsSessions').get(id),v=>{row=v;}),()=>requireGpsSession(row));},
    async recoveryGps(){let row:unknown;return transaction('readonly',(tx,watch)=>watch(tx.objectStore('meta').get('gps-current'),v=>{if(v?.sessionId)watch(tx.objectStore('gpsSessions').get(v.sessionId),s=>{row=s;});}),()=>row?requireGpsSession(row):null);},
    async saveGps(value:SearchGpsSession,expectedRevision:number,owner:string,claim:boolean|'exclusive'=false){
      const checked=requireGpsSession(value),clock=Date.parse(now());let saved:SearchGpsSession,historyChange=false;
      return transaction('readwrite',(tx,watch)=>read(tx,watch,checked.planId,currentPlan=>{
        watch(tx.objectStore('gpsSessions').get(checked.id),raw=>{
          if(raw){const old=requireGpsSession(raw);historyChange=old.status!==checked.status;if(JSON.stringify(old.planSnapshot)!==JSON.stringify(checked.planSnapshot)||old.planRevision!==checked.planRevision||old.plannedDistanceNm!==checked.plannedDistanceNm)throw new SearchRecordError('conflict','기록 시작 당시 계획 스냅샷은 변경할 수 없습니다.');if(old.vessel!==checked.vessel)throw new SearchRecordError('conflict','기록의 선박 정보는 시작 후 변경할 수 없습니다.');if(old.revision!==expectedRevision||old.planId!==checked.planId||old.startedAt!==checked.startedAt||old.status==='completed')throw new SearchRecordError('conflict','GPS 기록이 다른 탭에서 변경됐습니다. 기록함에서 다시 확인하세요.');}
          else if(expectedRevision===0){
            if(checked.planSnapshot&&(currentPlan.revision!==checked.planRevision||JSON.stringify(searchAreaSnapshot(currentPlan.plan))!==JSON.stringify(checked.planSnapshot.area)))throw new SearchRecordError('conflict','계획이 변경되었습니다. 최신 저장 계획을 확인한 뒤 기록을 시작하세요.');
            historyChange=true;
          }else throw new SearchRecordError('conflict','GPS 기록이 삭제되었습니다.');
          watch(tx.objectStore('meta').get('gps-writer'),lease=>{
            if(lease&&lease.owner!==owner&&lease.expiresAt>clock&&!(claim==='exclusive'&&lease.locked===true))throw new SearchRecordError('conflict','다른 탭에서 GPS 기록을 사용 중입니다. 해당 탭에서 종료하거나 잠시 후 복구하세요.');
            if(!claim&&checked.status==='recording'&&lease?.owner!==owner)throw new SearchRecordError('conflict','GPS 기록 권한이 다른 탭으로 바뀌었습니다.');
            watch(tx.objectStore('meta').get('gps-current'),current=>{
              if(current?.sessionId&&current.sessionId!==checked.id)throw new SearchRecordError('conflict','미완료 GPS 기록을 먼저 복구하거나 종료하세요.');
              saved={...checked,revision:expectedRevision+1};tx.objectStore('gpsSessions').put(saved);
              if(saved.status==='completed')tx.objectStore('meta').delete('gps-current');else tx.objectStore('meta').put({key:'gps-current',sessionId:saved.id});
              if(saved.status==='recording')tx.objectStore('meta').put({key:'gps-writer',owner,sessionId:saved.id,expiresAt:clock+SEARCH_GPS_LIMITS.leaseMs,locked:claim==='exclusive'||lease?.locked===true});else if(lease?.owner===owner||claim==='exclusive'&&lease?.locked===true)tx.objectStore('meta').delete('gps-writer');
            });
          });
        });
      }),()=>saved,()=>historyChange);
    },
    async removeGps(id:string,revision:number){await deleteLocal([{kind:'gps',id,revision}]);},
    async history(){
      const plans=new Map<string,SearchHistoryEntry>(),summaries=new Map<string,unknown>(),sessions:SearchHistorySession[]=[],badSessions=new Map<string,number>(),retained:StoredSearchPlan[]=[];let unreadable=0;
      return transaction('readonly',(tx,watch)=>{
        watch(tx.objectStore('meta').openCursor(),cursor=>{if(!cursor)return;if(String(cursor.key).startsWith('gps-plan:'))try{retained.push(requireSearchRecord(cursor.value.record));}catch{unreadable++;}cursor.continue();});
        watch(tx.objectStore('plans').openCursor(),cursor=>{if(!cursor)return;try{const record=requireSearchRecord(cursor.value);if(record.plan.corners.some((p,i,a)=>Math.abs(p.lng-a[(i+1)%4].lng)>180)){unreadable++;cursor.continue();return;}plans.set(record.id,{id:record.id,name:record.name,revision:record.revision,totalDistanceNm:record.plan.totalDistanceNm,createdAt:record.createdAt,updatedAt:record.updatedAt,area:searchAreaSnapshot(record.plan),sessions:[]});}catch{unreadable++;}cursor.continue();});
        watch(tx.objectStore('summaries').openCursor(),cursor=>{if(cursor){summaries.set(String(cursor.key),cursor.value);cursor.continue();}});
        watch(tx.objectStore('gpsSessions').openCursor(),cursor=>{if(!cursor)return;try{const row=requireGpsSession(cursor.value);sessions.push({id:row.id,planId:row.planId,planRevision:row.planRevision,vessel:row.vessel??'',startedAt:row.startedAt,endedAt:row.endedAt,status:row.status,validPoints:row.samples.filter(p=>p.quality==='valid').length,...(row.planSnapshot?{area:searchAreaSnapshot(row.planSnapshot.area)}:{})});}catch{unreadable++;const raw=cursor.value;if(raw&&isSearchPlanId(raw.planId))badSessions.set(raw.planId,(badSessions.get(raw.planId)??0)+1);}cursor.continue();});
      },()=>{for(const [id,count]of badSessions){const entry=plans.get(id);if(entry)entry.unreadableSessions=count;}for(const [id,entry]of plans){const summary=summaries.get(id);if(!validSearchSummary(summary)||summary.id!==entry.id||summary.method!==entry.area.method||summary.totalDistanceNm!==entry.totalDistanceNm||summary.revision!==entry.revision||summary.name!==entry.name||summary.createdAt!==entry.createdAt||summary.updatedAt!==entry.updatedAt){plans.delete(id);unreadable++;}}for(const record of retained)if(!plans.has(record.id)&&sessions.some(row=>row.planId===record.id))plans.set(record.id,{id:record.id,name:record.name,revision:record.revision,totalDistanceNm:record.plan.totalDistanceNm,createdAt:record.createdAt,updatedAt:record.updatedAt,area:searchAreaSnapshot(record.plan),sessions:[],archivedPlan:true});for(const row of sessions){const plan=plans.get(row.planId);if(plan)plan.sessions.push(row);else unreadable++;}return{entries:[...plans.values()],unreadable};});
    },
    async close(){const current=connection;connection=null;if(current)try{(await current).close();}catch{/* A failed open has no connection to close. */}},
  };
}
export type SearchPlanRepository=ReturnType<typeof createSearchPlanRepository>;
export const searchPlanRepository=createSearchPlanRepository();
