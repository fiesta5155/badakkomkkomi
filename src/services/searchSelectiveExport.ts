import {zipSync,strToU8} from 'fflate';
import {searchPlansGeoJson,searchActualTracks} from './searchPlanExport.ts';
import {boundsCorners,type PerformedArea,type SharedPerformedArea} from './performedSearchArea.ts';
import type {StoredSearchPlan} from './searchPlanRecord.ts';
import type {SearchGpsSession} from './searchGpsModel.ts';
import type {SharedSearchHistory} from './sharedSearchHistoryModel.ts';
import {requireMobRecord,type MobRecord} from './mobRecord.ts';
export type ExportEntry={key:string;group:'수색계획'|'수색이력'|'MOB 이력';title:string;date:string;storage:'기기 저장'|'공용';vessel?:string}&({kind:'plan';value:StoredSearchPlan}|{kind:'gps';value:SearchGpsSession}|{kind:'area';value:PerformedArea}|{kind:'shared-area';value:SharedPerformedArea}|{kind:'shared-plan';value:SharedSearchHistory}|{kind:'mob';value:MobRecord});
export interface SearchExportCatalog {entries:ExportEntry[];plans:StoredSearchPlan[];sessions:SearchGpsSession[];actor:string|null}
const polygon=(id:string,vertices:readonly {lat:number;lng:number}[],properties:Record<string,unknown>)=>{const ring=vertices.map(p=>[p.lng,p.lat]).reverse();ring.push([...ring[0]]);return {type:'Feature',id,properties:{...properties,datum:'WGS84',coordinate_order:'longitude,latitude'},geometry:{type:'Polygon',coordinates:[ring]}};};
export function selectedSearchExport(keys:ReadonlySet<string>,catalog:SearchExportCatalog){
 if(!keys.size)throw Error('반출할 자료를 선택하세요.');
 const entries=[...keys].map(key=>{const row=catalog.entries.find(entry=>entry.key===key);if(!row)throw Error('선택 자료를 다시 조회하세요.');return row;});
 const plans=new Map<string,StoredSearchPlan>(),sessions=new Map<string,SearchGpsSession>(),areas=new Map<string,ReturnType<typeof polygon>>(),sharedPlans=new Map<string,ReturnType<typeof polygon>>(),histories=new Map<string,ReturnType<typeof polygon>>(),mobs=new Map<string,MobRecord>();
 const plan=(id:string)=>{const row=catalog.plans.find(item=>item.id===id);if(row)plans.set(row.id,row);};
 const session=(id:string,planId:string)=>{const row=catalog.sessions.find(item=>item.id===id);if(row){if(row.planId!==planId)throw Error('GPS 회차와 계획 연결을 확인하세요.');sessions.set(id,row);plan(planId);}};
 for(const entry of entries){
  if(entry.kind==='plan')plans.set(entry.value.id,entry.value);
  if(entry.kind==='gps'){sessions.set(entry.value.id,entry.value);plan(entry.value.planId);}
  if(entry.kind==='area'||entry.kind==='shared-area'){
   const row=entry.value,id=entry.kind==='area'?entry.value.id:entry.value.recordId,identity=row.authorUid+':'+id;
   const feature=polygon('area:'+identity,boundsCorners(row.bounds),{record_id:id,author_uid:row.authorUid,title:row.title??'',search_date:row.date,vessel:row.vessel,memo:row.memo,feature_role:'performed_area'});
   // A local/shared pair with different geometry remains distinct; only identical source records deduplicate.
   areas.set(identity+':'+JSON.stringify([row.bounds,row.date,row.vessel,row.memo,row.title]),feature);
   if(entry.kind==='area'&&entry.value.authorUid===catalog.actor){if(entry.value.sourcePlanId)plan(entry.value.sourcePlanId);if(entry.value.sourceSessionId&&entry.value.sourcePlanId)session(entry.value.sourceSessionId,entry.value.sourcePlanId);}
  }
  if(entry.kind==='shared-plan'){const row=entry.value,target=row.sourceType==='plan_only'?sharedPlans:histories;target.set(row.id,polygon('shared:'+row.id,row.vertices,{shared_id:row.id,source_plan_id:row.sourcePlanId,source_session_id:row.sourceSessionId,source_type:row.sourceType,plan_revision:row.sourcePlanRevision,vessel:row.vessel,search_method:row.method,plan_saved_at:row.planSavedAt,started_at:row.startedAt,ended_at:row.endedAt,feature_role:'shared_area_snapshot'}));}
  if(entry.kind==='mob'){const record=requireMobRecord(entry.value);mobs.set(record.id,record);}
 }
 const files:Record<string,Uint8Array>={},json=(name:string,data:unknown)=>{files[name]=strToU8(JSON.stringify(data,null,2));},fc=(features:unknown[])=>({type:'FeatureCollection',features});
 const planFeatures=plans.size?searchPlansGeoJson([...plans.values()]).features:[];
 if(planFeatures.length||sharedPlans.size)json('수색계획.geojson',fc([...planFeatures,...sharedPlans.values()]));
 if(sessions.size){const rows=[...sessions.values()];const tracks=searchActualTracks(rows);if(tracks.features.length)json('GPS항적.geojson',tracks);json('GPS기록.json',rows);for(const row of rows){if(row.planSnapshot)histories.set('gps:'+row.id,polygon('gps-area:'+row.id,row.planSnapshot.area.corners,{session_id:row.id,plan_id:row.planId,plan_revision:row.planRevision,started_at:row.startedAt,ended_at:row.endedAt,vessel:row.vessel??'',feature_role:'session_area_snapshot'}));}}
 if(histories.size)json('수색이력.geojson',fc([...histories.values()]));
 if(areas.size)json('수행구역.geojson',fc([...areas.values()]));
 if(mobs.size){const records=[...mobs.values()];json('MOB상세기록.json',records.map(row=>({...row,elapsedMs:(row.endedAt??Date.now())-row.startedAt})));const features=records.flatMap(row=>row.location?[{type:'Feature',id:row.id,properties:{feature_role:'mob_estimated_position',started_at:row.startedAt,ended_at:row.endedAt,source:row.location.source,memo:row.memo,datum:'WGS84'},geometry:{type:'Point',coordinates:[row.location.lng,row.location.lat]}}]:[]);if(features.length)json('MOB이력.geojson',fc(features));}
 return {files,entries,counts:{plans:plans.size+sharedPlans.size,sessions:sessions.size,areas:areas.size,mobs:mobs.size},zip:()=>zipSync(files,{level:6})};
}
export function downloadSelectiveSearchExport(bytes:Uint8Array,at=new Date()){
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(at),name='바다꼼꼬미_수색지원_'+date+'.zip',blob=new Blob([new Uint8Array(bytes)],{type:'application/zip'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
