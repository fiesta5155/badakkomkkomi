import {validSearchPlan,type SearchPlan,type SearchCoordinate} from './searchAreaGeometry.ts';
import {generateSearchTrack,SEARCH_TRACK_MAX_SEGMENTS,type SearchTrackPlan} from './searchTracks.ts';
export const SEARCH_RECORD_VERSION=1;
export interface StoredSearchPlan {schemaVersion:1;generatorVersion:1;id:string;name:string;createdAt:string;updatedAt:string;revision:number;plan:SearchTrackPlan}
export type SearchPlanSummary=Pick<StoredSearchPlan,'schemaVersion'|'id'|'name'|'createdAt'|'updatedAt'|'revision'>&{method:SearchPlan['method'];totalDistanceNm:number};
// Future sessions are independent entities linked by planId. No sessions are
// created, stored, or tracked in this stage.
export interface SearchGpsSessionLink {sessionId:string;planId:string;createdAt:string}
export class SearchRecordError extends Error {
  code:'corrupt'|'unavailable'|'quota'|'duplicate'|'conflict'|'not-found';
  constructor(code:SearchRecordError['code'],message:string){super(message);this.name='SearchRecordError';this.code=code;}
}
export const isSearchPlanId=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
export function searchPlanName(value:string){const name=value.trim();if(!name||name.length>100||Array.from(name).some(char=>{const code=char.codePointAt(0)!;return code<32||(code>=127&&code<=159)||(code>=0xd800&&code<=0xdfff);}))throw new SearchRecordError('corrupt','계획명은 제어문자 없이 1~100자로 입력하세요.');return name;}
function date(value:unknown):value is string {if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)||!Number.isFinite(Date.parse(value)))return false;return new Date(value).toISOString().slice(0,19)===value.slice(0,19);}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const near=(a:unknown,b:number)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1e-9,Math.abs(b)*1e-9);
const point=(a:SearchCoordinate,b:SearchCoordinate)=>!!a&&Number.isFinite(a.lat)&&Number.isFinite(a.lng)&&Math.abs(a.lat-b.lat)<=1e-9&&Math.abs(a.lng-b.lng)<=1e-9;
export function searchAreaSnapshot(p:SearchPlan):SearchPlan {
  return{id:p.id,method:p.method,createdAt:p.createdAt,updatedAt:p.updatedAt,crs:'EPSG:4326',datum:'WGS84',geoJsonCoordinateOrder:'longitude-latitude',center:{...p.center},referencePoint:{...p.referencePoint},corners:p.corners.map(c=>({...c})) as SearchPlan['corners'],widthM:p.widthM,heightM:p.heightM,rotationDeg:p.rotationDeg,confirmed:p.confirmed};
}
export function validatedTrackSnapshot(value:unknown):SearchTrackPlan|null {
  try{
    if(!object(value))return null;const p=value as unknown as SearchTrackPlan;
    if(!validSearchPlan(p)||p.confirmed!==true||!date(p.createdAt)||!date(p.updatedAt)||Date.parse(p.updatedAt)<Date.parse(p.createdAt)||!object(p.settings))return null;
    if(![p.settings.spacingNm,p.settings.directionDeg,p.settings.speedKn].every(value=>typeof value==='number'&&Number.isFinite(value)))return null;
    if(!Array.isArray(p.waypoints)||p.waypoints.length<2||p.waypoints.length>SEARCH_TRACK_MAX_SEGMENTS+1||!Array.isArray(p.legs)||p.legs.length>SEARCH_TRACK_MAX_SEGMENTS)return null;
    const result=generateSearchTrack(searchAreaSnapshot(p),{spacingNm:String(p.settings.spacingNm),directionDeg:String(p.settings.directionDeg),speedKn:String(p.settings.speedKn)},p.updatedAt);
    if(result.status!=='ready')return null;const expected=result.plan;
    if(p.waypoints.length!==expected.waypoints.length||p.legs.length!==expected.legs.length||p.searchLegCount!==expected.searchLegCount||p.partialFinalLeg!==expected.partialFinalLeg||p.termination!==expected.termination||p.geometryKey!==expected.geometryKey||!near(p.totalDistanceNm,expected.totalDistanceNm)||!near(p.estimatedHours,expected.estimatedHours))return null;
    if(!expected.waypoints.every((e,i)=>point(p.waypoints[i],e)))return null;
    if(!expected.legs.every((e,i)=>{const v=p.legs[i];return v&&v.fromIndex===e.fromIndex&&v.toIndex===e.toIndex&&v.kind===e.kind&&v.partial===e.partial&&near(v.distanceNm,e.distanceNm)&&(e.bearingDeg===null?v.bearingDeg===null:near(v.bearingDeg,e.bearingDeg));}))return null;
    // Return a whitelist, never unknown fields/functions from local data.
    return expected;
  }catch{return null;}
}
export function validatedSearchRecord(value:unknown):StoredSearchPlan|null {
  try{
    if(!object(value)||value.schemaVersion!==SEARCH_RECORD_VERSION||value.generatorVersion!==1||!isSearchPlanId(value.id)||typeof value.name!=='string'||searchPlanName(value.name)!==value.name||!date(value.createdAt)||!date(value.updatedAt)||Date.parse(value.updatedAt)<Date.parse(value.createdAt)||!Number.isSafeInteger(value.revision)||Number(value.revision)<1)return null;
    const plan=validatedTrackSnapshot(value.plan);if(!plan||plan.id!==value.id||plan.createdAt!==value.createdAt||plan.updatedAt!==value.updatedAt)return null;
    return{schemaVersion:1,generatorVersion:1,id:value.id,name:value.name,createdAt:value.createdAt,updatedAt:value.updatedAt,revision:Number(value.revision),plan};
  }catch{return null;}
}
export function requireSearchRecord(value:unknown){const record=validatedSearchRecord(value);if(!record)throw new SearchRecordError('corrupt','손상되었거나 지원하지 않는 수색계획입니다.');return record;}
export function searchPlanSummary(record:StoredSearchPlan):SearchPlanSummary {const{schemaVersion,id,name,createdAt,updatedAt,revision,plan}=record;return{schemaVersion,id,name,createdAt,updatedAt,revision,method:plan.method,totalDistanceNm:plan.totalDistanceNm};}
export function validSearchSummary(value:unknown):value is SearchPlanSummary {
  try{return object(value)&&value.schemaVersion===1&&isSearchPlanId(value.id)&&typeof value.name==='string'&&searchPlanName(value.name)===value.name&&date(value.createdAt)&&date(value.updatedAt)&&Date.parse(value.updatedAt)>=Date.parse(value.createdAt)&&Number.isSafeInteger(value.revision)&&Number(value.revision)>=1&&(value.method==='parallel'||value.method==='expanding-square')&&typeof value.totalDistanceNm==='number'&&Number.isFinite(value.totalDistanceNm)&&value.totalDistanceNm>0;}catch{return false;}
}
export function makeSearchRecord(plan:SearchTrackPlan,name:string,id=plan.id,at=new Date().toISOString()):StoredSearchPlan {
  const snapshot=validatedTrackSnapshot(plan);if(!snapshot||!isSearchPlanId(id)||!date(at))throw new SearchRecordError('corrupt','확정된 유효한 수색계획만 저장하거나 반출할 수 있습니다.');
  return requireSearchRecord({schemaVersion:1,generatorVersion:1,id,name:searchPlanName(name),createdAt:at,updatedAt:at,revision:1,plan:{...snapshot,id,createdAt:at,updatedAt:at}});
}
export function defaultSearchPlanName(method:SearchPlan['method'],at=new Date().toISOString()){
  const parts=new Intl.DateTimeFormat('en',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(at));const get=(key:string)=>parts.find(p=>p.type===key)?.value;
  return`${get('year')}.${get('month')}.${get('day')} ${method==='parallel'?'평행선 수색':'확대사각형 수색'}`;
}
