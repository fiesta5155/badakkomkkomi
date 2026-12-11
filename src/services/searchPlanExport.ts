import {SEARCH_PLAN_SUMMARY_FILENAME,savedSearchPlanTextEntry,searchPlanSummaryText} from './searchPlanSummaryText.ts';
import {withSearchQgisStyles} from './searchQgisExport.ts';
import {gpsTrackSegments,requireGpsSession,type SearchGpsSession} from './searchGpsModel.ts';
import {strToU8,zipSync} from 'fflate';
import type {Feature,FeatureCollection,Polygon,LineString,Point} from 'geojson';
import {requireSearchRecord,SearchRecordError,type StoredSearchPlan} from './searchPlanRecord.ts';
type Properties={plan_id:string;plan_name:string;search_method:string;schema_version:number;generator_version:number;created_at:string;updated_at:string;spacing_nm:number;direction_deg:number;speed_kn:number;total_distance_nm:number;estimated_hours:number;search_leg_count:number;area_rotation_deg:number;area_width_m:number;area_height_m:number;partial_final_leg:boolean;datum:string;coordinate_order:string;feature_role:string};
function records(values:readonly StoredSearchPlan[]){
  if(!values.length)throw new SearchRecordError('corrupt','반출할 수색계획을 선택하세요.');
  const result=values.map(requireSearchRecord),ids=new Set(result.map(r=>r.id));if(ids.size!==result.length)throw new SearchRecordError('duplicate','같은 계획 ID를 중복 반출할 수 없습니다.');
  for(const {plan}of result)for(const points of [plan.corners,plan.waypoints])for(let i=1;i<points.length;i++)if(Math.abs(points[i].lng-points[i-1].lng)>180)throw new SearchRecordError('corrupt','날짜변경선을 지나는 계획은 현재 반출할 수 없습니다.');
  return result;
}
const collection=<G extends Polygon|LineString|Point>(features:Feature<G,Properties>[]):FeatureCollection<G,Properties>=>({type:'FeatureCollection',features});
export function searchPlanGeoJsonLayers(values:readonly StoredSearchPlan[]){
  const areas:Feature<Polygon,Properties>[]=[],tracks:Feature<LineString,Properties>[]=[],points:Feature<Point,Properties>[]=[];
  for(const record of records(values)){
    const p=record.plan,properties:Properties={plan_id:record.id,plan_name:record.name,search_method:p.method,schema_version:record.schemaVersion,generator_version:record.generatorVersion,created_at:record.createdAt,updated_at:record.updatedAt,spacing_nm:p.settings.spacingNm,direction_deg:p.settings.directionDeg,speed_kn:p.settings.speedKn,total_distance_nm:p.totalDistanceNm,estimated_hours:p.estimatedHours,search_leg_count:p.searchLegCount,area_rotation_deg:p.rotationDeg,area_width_m:p.widthM,area_height_m:p.heightM,partial_final_leg:p.partialFinalLeg,datum:'WGS84',coordinate_order:'longitude,latitude',feature_role:''};
    // RFC 7946 exterior rings use counterclockwise winding. Canonical editor
    // corners are clockwise; reverse a COPY, then explicitly close the ring.
    const ring=p.corners.map(v=>[v.lng,v.lat]).reverse();ring.push([...ring[0]]);
    areas.push({type:'Feature',id:`${p.id}:area`,properties:{...properties,feature_role:'search_area'},geometry:{type:'Polygon',coordinates:[ring]}});
    tracks.push({type:'Feature',id:`${p.id}:track`,properties:{...properties,feature_role:'planned_track'},geometry:{type:'LineString',coordinates:p.waypoints.map(v=>[v.lng,v.lat])}});
    points.push({type:'Feature',id:`${p.id}:reference`,properties:{...properties,feature_role:'search_reference'},geometry:{type:'Point',coordinates:[p.referencePoint.lng,p.referencePoint.lat]}});
  }
  return{areas:collection(areas),tracks:collection(tracks),points:collection(points)};
}
export function searchPlansGeoJson(values:readonly StoredSearchPlan[]):FeatureCollection<Polygon|LineString|Point,Properties>{const layers=searchPlanGeoJsonLayers(values);return{type:'FeatureCollection',features:[...layers.areas.features,...layers.tracks.features,...layers.points.features]};}
export function searchPlansZip(values:readonly StoredSearchPlan[],sessions:readonly SearchGpsSession[]=[]){const layers=searchPlanGeoJsonLayers(values),ids=new Set(values.map(p=>p.id));if(sessions.some(s=>!ids.has(s.planId)))throw new SearchRecordError('corrupt','계획과 GPS 기록 연결이 일치하지 않습니다.');return zipSync(withSearchQgisStyles({[SEARCH_PLAN_SUMMARY_FILENAME]:searchPlanSummaryText(values.map(plan=>savedSearchPlanTextEntry(plan,sessions))),...(sessions.length?{'actual_tracks.geojson':strToU8(JSON.stringify(searchActualTracks(sessions),null,2))}:{}),'search_areas.geojson':strToU8(JSON.stringify(layers.areas,null,2)),'planned_tracks.geojson':strToU8(JSON.stringify(layers.tracks,null,2)),'search_points.geojson':strToU8(JSON.stringify(layers.points,null,2))}),{level:6});}
export function downloadSearchFile(data:string|Uint8Array,name:'search_plan.geojson'|'search_plans.zip'|'actual_tracks.geojson'){
  const type=name.endsWith('.zip')?'application/zip':'application/geo+json;charset=utf-8';
  const blob=new Blob([typeof data==='string'?data:new Uint8Array(data)],{type}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;
  document.body.append(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60_000);
}
export function searchActualTracks(values:readonly SearchGpsSession[],requirePath=false){
 const seen=new Set<string>();const features=values.flatMap(value=>{const s=requireGpsSession(value);if(seen.has(s.id))throw new SearchRecordError('duplicate','같은 GPS 회차를 중복 반출할 수 없습니다.');seen.add(s.id);const segments=gpsTrackSegments(s),paths=segments.map(group=>group.points);if(!paths.length)return[];
 for(const path of paths)for(let i=1;i<path.length;i++)if(Math.abs(path[i].lng-path[i-1].lng)>180)throw new SearchRecordError('corrupt','날짜변경선을 지나는 GPS 기록은 현재 반출할 수 없습니다.');
 const coordinates=paths.map(path=>path.map(p=>[p.lng,p.lat]));return[{type:'Feature' as const,id:s.id,properties:{plan_id:s.planId,session_id:s.id,...(s.vessel?{vessel:s.vessel}:{}),plan_revision:s.planRevision,planned_distance_nm:s.plannedDistanceNm,excluded_sample_count:s.samples.filter(p=>p.quality!=='valid').length,started_at:new Date(s.startedAt).toISOString(),ended_at:s.endedAt?new Date(s.endedAt).toISOString():null,status:s.status,total_distance_nm:s.distanceNm,elapsed_ms:s.elapsedMs,coordinate_count:paths.reduce((n,path)=>n+path.length,0),valid_sample_count:s.samples.filter(p=>p.quality==='valid').length,segment_count:coordinates.length,segment_ids:segments.map(group=>group.id).join(','),gap_count:s.gaps.length,schema_version:s.schemaVersion,datum:'WGS84',feature_role:'actual_track'},geometry:coordinates.length===1?{type:'LineString' as const,coordinates:coordinates[0]}:{type:'MultiLineString' as const,coordinates}}];});
 if(requirePath&&!features.length)throw new SearchRecordError('corrupt','반출할 연속 GPS 구간이 없습니다.');return{type:'FeatureCollection' as const,features};
}
