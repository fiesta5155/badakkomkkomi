import {historyDate,historyVesselName,type SearchHistoryEntry,type SearchHistoryFilter,type SearchHistoryVessel} from './searchHistory.ts';
import type {SearchCoordinate,SearchMethod} from './searchAreaGeometry.ts';
import type {SharedSearchHistory} from './sharedSearchHistoryModel.ts';
export type SearchHistorySourceFilter='all'|'local'|'shared';
export interface SearchHistoryMapRecord {
 authorUid?:string;id:string;source:'local'|'shared'|'local-shared';name:string;vessel:SearchHistoryVessel;sharedVessel?:SearchHistoryVessel;method:SearchMethod;
 vertices:SearchCoordinate[];center:SearchCoordinate;date:number;startedAt:number|null;endedAt:number|null;planSavedAt:number;
 gpsRecorded:boolean;planOnly:boolean;planId:string;sessionId:string|null;sharedId:string|null;sharedFetchedAt:number|null;
 geometryWarning:boolean;geometrySource:'session_snapshot'|'current_plan'|'saved_plan';planRevision:number;currentPlanRevision:number|null;
 sharedSnapshot?:Pick<SharedSearchHistory,'vessel'|'method'|'startedAt'|'endedAt'|'planSavedAt'|'sourcePlanRevision'>;
}
export interface SearchHistoryMapItem {id:string;vertices:SearchCoordinate[];center:SearchCoordinate;label:string;date:number;planOnly:boolean;records:SearchHistoryMapRecord[]}
export const EMPTY_MAP_HISTORY:readonly SearchHistoryMapItem[]=[];
// Exact coordinates only: ring rotation/reversal does not change the same area.
// Never round or use a distance tolerance to identify different records.
export function historyGeometryKey(vertices:readonly SearchCoordinate[]){
 const pairs=vertices.map(p=>JSON.stringify([p.lng,p.lat]));const variants:string[]=[];
 for(const ring of [pairs,[...pairs].reverse()])for(let i=0;i<ring.length;i++)variants.push(JSON.stringify([...ring.slice(i),...ring.slice(0,i)]));
 return variants.sort()[0]??'';
}
const sourceKey=(r:SearchHistoryMapRecord)=>JSON.stringify([r.planOnly?'plan_only':'gps_session',r.planId,r.sessionId]);
export function buildSearchHistoryMap(local:readonly SearchHistoryEntry[],shared:readonly SharedSearchHistory[],fetchedAt:number|null,ship:SearchHistoryFilter='all',source:SearchHistorySourceFilter='all',includePlans=false,options:{allSavedPlans?:boolean}={}):SearchHistoryMapItem[]{
 const records:SearchHistoryMapRecord[]=[];
 for(const entry of local){
  const ended=entry.sessions.filter(s=>s.status==='completed'&&s.endedAt!==null);
  for(const session of ended){const area=session.area??entry.area;records.push({id:'local:'+session.id,source:'local',name:entry.name,vessel:session.vessel,method:area.method,vertices:area.corners,center:area.center,date:session.startedAt,startedAt:session.startedAt,endedAt:session.endedAt,planSavedAt:Date.parse(entry.updatedAt),gpsRecorded:true,planOnly:false,planId:entry.id,sessionId:session.id,sharedId:null,sharedFetchedAt:null,geometryWarning:false,geometrySource:session.area?'session_snapshot':'current_plan',planRevision:session.planRevision,currentPlanRevision:entry.revision});}
  if(!entry.archivedPlan&&(options.allSavedPlans||!entry.sessions.length&&!entry.unreadableSessions))records.push({id:'local-plan:'+entry.id,source:'local',name:entry.name,vessel:'',method:entry.area.method,vertices:entry.area.corners,center:entry.area.center,date:Date.parse(entry.createdAt),startedAt:null,endedAt:null,planSavedAt:Date.parse(entry.updatedAt),gpsRecorded:false,planOnly:true,planId:entry.id,sessionId:null,sharedId:null,sharedFetchedAt:null,geometryWarning:false,geometrySource:'saved_plan',planRevision:entry.revision,currentPlanRevision:entry.revision});
 }
 for(const row of shared){if(row.recordStatus!=='published')continue;
  const r:SearchHistoryMapRecord={authorUid:row.authorUid,id:'shared:'+row.id,source:'shared',name:row.sourceType==='gps_session'?'공용 GPS 회차':'공용 계획',vessel:row.vessel,method:row.method,vertices:row.vertices,center:row.center,date:row.startedAt??row.planSavedAt,startedAt:row.startedAt,endedAt:row.endedAt,planSavedAt:row.planSavedAt,gpsRecorded:row.sourceType==='gps_session',planOnly:row.sourceType==='plan_only',planId:row.sourcePlanId,sessionId:row.sourceSessionId,sharedId:row.id,sharedFetchedAt:fetchedAt,geometryWarning:false,geometrySource:row.geometrySource,planRevision:row.sourcePlanRevision,currentPlanRevision:null};
  const same=records.find(p=>p.source==='local'&&sourceKey(p)===sourceKey(r)&&historyGeometryKey(p.vertices)===historyGeometryKey(r.vertices));
  if(same){same.source='local-shared';same.sharedId=r.sharedId;same.sharedFetchedAt=fetchedAt;same.sharedSnapshot={vessel:row.vessel,method:row.method,startedAt:row.startedAt,endedAt:row.endedAt,planSavedAt:row.planSavedAt,sourcePlanRevision:row.sourcePlanRevision};
   // Preserve local vs publication vessel differences in details, rather than inventing agreement.
   if(same.vessel!==r.vessel)same.sharedVessel=r.vessel;
  }else records.push(r);
 }
 const geometries=new Map<string,Set<string>>();for(const r of records){const key=sourceKey(r);if(!geometries.has(key))geometries.set(key,new Set());geometries.get(key)!.add(historyGeometryKey(r.vertices));}
 for(const r of records)r.geometryWarning=geometries.get(sourceKey(r))!.size>1;
 const groups=new Map<string,SearchHistoryMapRecord[]>();
 for(const r of records){if(r.planOnly&&!includePlans)continue;const vessels=source==='local'?[r.vessel]:source==='shared'?[r.sharedVessel??r.vessel]:[r.vessel,...(r.sharedVessel?[r.sharedVessel]:[])];if(ship!=='all'&&!vessels.some(v=>ship==='unspecified'?v==='':v===ship))continue;if(source==='local'&&r.source==='shared'||source==='shared'&&r.source==='local')continue;
  // One local plan area may contain many rounds; unrelated origins remain selectable polygons.
  const geometry=historyGeometryKey(r.vertices),localMatch=r.source==='shared'?records.find(p=>p.source!=='shared'&&sourceKey(p)===sourceKey(r)&&historyGeometryKey(p.vertices)===geometry):r;
  const key=localMatch?'local:'+localMatch.planId+':'+geometry:'shared:'+sourceKey(r)+':'+geometry;if(!groups.has(key))groups.set(key,[]);groups.get(key)!.push(r);
 }
 return[...groups].map(([id,rows])=>{const sorted=[...rows].sort((a,b)=>b.date-a.date||a.id.localeCompare(b.id)),latest=sorted[0],labelVessel=ship==='101'||ship==='103'?ship:source==='shared'?latest.sharedVessel??latest.vessel:latest.vessel;return{id,vertices:latest.vertices,center:latest.center,label:historyVesselName(labelVessel)+' · '+historyDate(latest.date),date:latest.date,planOnly:rows.every(r=>r.planOnly),records:sorted};}).sort((a,b)=>b.date-a.date||a.id.localeCompare(b.id));
}
export const historySourceName=(source:SearchHistoryMapRecord['source'])=>source==='local-shared'?'이 기기 + 공유됨':source==='local'?'이 기기':'공용 공유';
