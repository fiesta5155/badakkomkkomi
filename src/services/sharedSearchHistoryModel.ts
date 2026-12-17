import {isSearchPlanId,requireSearchRecord,type StoredSearchPlan} from './searchPlanRecord.ts';
import {requireGpsSession,type SearchGpsSession} from './searchGpsModel.ts';
import {validSearchPlan,type SearchPlan,type SearchCoordinate} from './searchAreaGeometry.ts';
import {validSimplePolygon} from './activityPermitModel.ts';

export interface SharedSearchInput {
 schemaVersion:1;sourceType:'gps_session'|'plan_only';sourcePlanId:string;sourcePlanRevision:number;
 sourceSessionId:string|null;sessionPlanRevision:number|null;vessel:'101'|'103';method:SearchPlan['method'];crs:'EPSG:4326';
 vertices:SearchCoordinate[];center:SearchCoordinate;widthM:number;heightM:number;rotationDeg:number;
 geometrySource:'session_snapshot'|'saved_plan';planSavedAt:number;startedAt:number|null;endedAt:number|null;
}
export interface SharedSearchHistory extends SharedSearchInput {
 id:string;authorUid:string;authorName?:string;authorOfficeId?:string;updatedByUid:string;revision:number;recordStatus:'published'|'deleted';lastOperationId:string;
 createdAt:{seconds:number;nanoseconds:number};updatedAt:{seconds:number;nanoseconds:number};
}
export function sharedSearchId(uid:string,p:Pick<SharedSearchInput,'sourceType'|'sourcePlanId'|'sourceSessionId'>){
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid)||!isSearchPlanId(p.sourcePlanId)||(p.sourceType==='gps_session'&&!isSearchPlanId(p.sourceSessionId)))throw Error('공유 식별자가 올바르지 않습니다.');
 return `${p.sourceType==='gps_session'?'gps':'plan'}_${uid}_${p.sourcePlanId}${p.sourceType==='gps_session'?'_'+p.sourceSessionId:''}`;
}
const fields=['schemaVersion','sourceType','sourcePlanId','sourcePlanRevision','sourceSessionId','sessionPlanRevision','vessel','method','crs','vertices','center','widthM','heightM','rotationDeg','geometrySource','planSavedAt','startedAt','endedAt'] as const;
export function sharedSearchPayload(value:SharedSearchInput):SharedSearchInput {
 const p=Object.fromEntries(fields.map(key=>[key,value[key]])) as unknown as SharedSearchInput;
 const integer=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>0;
 if(p.schemaVersion!==1||!isSearchPlanId(p.sourcePlanId)||!integer(p.sourcePlanRevision)||!['101','103'].includes(p.vessel)||p.crs!=='EPSG:4326'||!integer(p.planSavedAt))throw Error('공유 자료의 계획·선박·시각을 확인하세요.');
 if(p.sourceType==='gps_session'){
  if(!isSearchPlanId(p.sourceSessionId)||!integer(p.sessionPlanRevision)||p.sessionPlanRevision!==p.sourcePlanRevision||p.geometrySource!=='session_snapshot'||!integer(p.startedAt)||!integer(p.endedAt)||p.endedAt!<p.startedAt!||p.planSavedAt>p.startedAt!)throw Error('종료한 GPS 회차의 시각과 스냅샷을 확인하세요.');
 }else if(p.sourceType!=='plan_only'||p.sourceSessionId!==null||p.sessionPlanRevision!==null||p.startedAt!==null||p.endedAt!==null||p.geometrySource!=='saved_plan')throw Error('계획 공유에 GPS 수행 시각을 사용할 수 없습니다.');
 const at=new Date(p.planSavedAt).toISOString();
 if(!Number.isFinite(p.rotationDeg)||p.rotationDeg<0||p.rotationDeg>=360||!Array.isArray(p.vertices)||!validSimplePolygon(p.vertices)||!validSearchPlan({id:p.sourcePlanId,method:p.method,crs:p.crs,datum:'WGS84',geoJsonCoordinateOrder:'longitude-latitude',center:p.center,referencePoint:p.center,corners:p.vertices as SearchPlan['corners'],widthM:p.widthM,heightM:p.heightM,rotationDeg:p.rotationDeg,createdAt:at,updatedAt:at,confirmed:true}))throw Error('공유할 수색구역의 형상을 확인하세요.');
 return {...p,vertices:p.vertices.map(v=>({lat:v.lat,lng:v.lng})),center:{lat:p.center.lat,lng:p.center.lng}};
}
// Legacy sessions cannot prove their historical geometry, even at the same revision.
export function prepareSharedSearch(plan:StoredSearchPlan,sessions:SearchGpsSession[],sessionId:string|null,vessel?:'101'|'103'):SharedSearchInput {
 const record=requireSearchRecord(plan);let area:SearchPlan=record.plan,s:SearchGpsSession|undefined;
 if(sessionId){s=requireGpsSession(sessions.find(row=>row.id===sessionId));if(s.planId!==record.id||s.status!=='completed'||s.revision<1)throw Error('종료·저장된 GPS 회차만 공유할 수 있습니다.');
  if(!s.planSnapshot)throw Error(s.planRevision!==record.revision?'과거 계획 버전이 달라 공유할 수 없습니다.':'당시 구역 스냅샷이 없어 현재 계획과 동일한 구역인지 확인할 수 없습니다. 이 과거 회차는 공유할 수 없습니다.');
  area=s.planSnapshot.area;
 }else if(sessions.length)throw Error('GPS 기록이 연결된 계획은 회차별로 공유하세요.');
 const selected=s?.vessel??vessel;if(!selected)throw Error('공유할 선박 101호 또는 103호를 선택하세요. 로컬 원본은 변경되지 않습니다.');
 return sharedSearchPayload({schemaVersion:1,sourceType:s?'gps_session':'plan_only',sourcePlanId:record.id,sourcePlanRevision:s?.planRevision??record.revision,sourceSessionId:s?.id??null,sessionPlanRevision:s?.planRevision??null,vessel:selected,method:area.method,crs:'EPSG:4326',vertices:area.corners,center:area.center,widthM:area.widthM,heightM:area.heightM,rotationDeg:area.rotationDeg,geometrySource:s?'session_snapshot':'saved_plan',planSavedAt:s?Date.parse(area.updatedAt):Date.parse(record.updatedAt),startedAt:s?.startedAt??null,endedAt:s?.endedAt??null});
}
export const sameSharedSearch=(a:SharedSearchInput,b:SharedSearchInput)=>JSON.stringify(sharedSearchPayload(a))===JSON.stringify(sharedSearchPayload(b));
export function parseSharedSearch(id:string,value:unknown):SharedSearchHistory {
 const p=value as SharedSearchHistory;sharedSearchPayload(p);
 const allowed=[...fields,'authorName','authorOfficeId','authorUid','updatedByUid','revision','recordStatus','lastOperationId','createdAt','updatedAt'];
 if(Object.keys(p).some(key=>!allowed.includes(key as typeof allowed[number]))||typeof p.updatedByUid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(p.updatedByUid))throw Error('공유 기록 필드 검증 실패');
 const stamp=(t:SharedSearchHistory['createdAt'])=>t&&Number.isInteger(t.seconds)&&Number.isInteger(t.nanoseconds)&&t.nanoseconds>=0&&t.nanoseconds<1e9;
 if(sharedSearchId(p.authorUid,p)!==id||!p.updatedByUid||!Number.isSafeInteger(p.revision)||p.revision<1||!['published','deleted'].includes(p.recordStatus)||!isSearchPlanId(p.lastOperationId)||!stamp(p.createdAt)||!stamp(p.updatedAt))throw Error('공유 기록 검증 실패');
 return {...sharedSearchPayload(p),id,authorUid:p.authorUid,...(typeof p.authorName==='string'?{authorName:p.authorName}:{}),...(typeof p.authorOfficeId==='string'?{authorOfficeId:p.authorOfficeId}:{}),updatedByUid:p.updatedByUid,revision:p.revision,recordStatus:p.recordStatus,lastOperationId:p.lastOperationId,createdAt:p.createdAt,updatedAt:p.updatedAt};
}
