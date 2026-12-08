import test from 'node:test';import assert from 'node:assert/strict';
import {unzipSync as unzipArchive,strFromU8} from 'fflate';
// These regression assertions compare original data payloads; QGIS companions have dedicated coverage.
const unzipSync=(bytes:Uint8Array)=>Object.fromEntries(Object.entries(unzipArchive(bytes)).filter(([name])=>/\.(geojson|json)$/.test(name)));

import {createSearchPlan} from '../services/searchAreaGeometry.ts';
import {generateSearchTrack} from '../services/searchTracks.ts';
import {makeSearchRecord,validatedSearchRecord,validatedTrackSnapshot,searchPlanSummary,validSearchSummary,searchPlanName,defaultSearchPlanName,requireSearchRecord} from '../services/searchPlanRecord.ts';
import {searchPlansGeoJson,searchPlanGeoJsonLayers,searchPlansZip} from '../services/searchPlanExport.ts';
import {createSearchAreaController} from '../services/searchAreaState.ts';
import {searchStorageError,SEARCH_PLAN_DB} from '../services/searchPlanRepository.ts';
const at='2026-11-30T16:00:00.000Z',id='00000000-0000-4000-8000-000000000001',id2='00000000-0000-4000-8000-000000000002';
function record(method:'parallel'|'expanding-square'='parallel',planId=id){let area=createSearchPlan('expanding-square',{lat:34.82,lng:128.55},null,planId,at)!;area={...area,method,confirmed:true};const result=generateSearchTrack(area,{spacingNm:'.1',directionDeg:'27',speedKn:'6'});if(result.status!=='ready')throw Error(result.message);return makeSearchRecord(result.plan,'소매물도 수색 😀',planId,at);}
test('stored schema is versioned, canonical, independent, and rejects bad names/IDs',()=>{
  const r=record(),copy=JSON.parse(JSON.stringify(r));assert.deepEqual(validatedSearchRecord(copy),r);assert.equal(r.schemaVersion,1);assert.equal(r.generatorVersion,1);assert.equal(r.id,r.plan.id);assert.equal(r.createdAt,r.plan.createdAt);assert.equal(defaultSearchPlanName('parallel',at),'2026.12.01 평행선 수색');assert.equal(validSearchSummary(searchPlanSummary(r)),true);
  for(const name of ['', ' ', 'x'.repeat(101),'bad\nname','bad\u0000name','\ud800'])assert.throws(()=>searchPlanName(name));assert.equal(searchPlanName('  바다 & <수색> 😀  '),'바다 & <수색> 😀');
  assert.throws(()=>makeSearchRecord(r.plan,r.name,'invalid',at));assert.equal(validatedSearchRecord({...r,id:id.toUpperCase().replace('4000','A000')}),null);
});
test('corrupt, future, mismatched, swapped, stale-derived or incomplete data never loads/exports',()=>{
  const r=record();const cases:((v:typeof r)=>void)[]=[v=>{v.schemaVersion=2 as 1;},v=>{v.generatorVersion=2 as 1;},v=>{v.revision=0;},v=>{v.plan.id=id2;},v=>{v.plan.waypoints[0].lat=128.5;},v=>{v.plan.waypoints[0].lng=NaN;},v=>{v.plan.waypoints.pop();},v=>{delete v.plan.waypoints[0];},v=>{delete v.plan.legs[0];},v=>{v.plan.corners.reverse();},v=>{v.plan.totalDistanceNm+=1;},v=>{v.plan.estimatedHours=Infinity;},v=>{v.plan.legs[0].kind='connector';},v=>{v.plan.settings.speedKn=0;},v=>{v.plan.confirmed=false;},v=>{v.createdAt='2026-02-30T00:00:00Z';},v=>{v.plan.settings.spacingNm='.1' as unknown as number;}];
  for(const mutate of cases){const bad=structuredClone(r);mutate(bad);assert.equal(validatedSearchRecord(bad),null);assert.throws(()=>searchPlansGeoJson([bad]));assert.throws(()=>searchPlansZip([r,bad]));}
  for(const bad of [null,{},[],{schemaVersion:1,plan:null}])assert.equal(validatedSearchRecord(bad),null);
});
test('GeoJSON is closed, CCW, longitude-first, WGS84 standard with consistent join/filter attributes',()=>{
  const r=record(),before=structuredClone(r),layers=searchPlanGeoJsonLayers([r]),area=layers.areas.features[0],line=layers.tracks.features[0],point=layers.points.features[0],ring=area.geometry.coordinates[0];
  assert.equal(area.geometry.type,'Polygon');assert.equal(ring.length,5);assert.deepEqual(ring[0],ring.at(-1));let signed=0;for(let i=0;i<4;i++)signed+=ring[i][0]*ring[i+1][1]-ring[i+1][0]*ring[i][1];assert.ok(signed>0);
  assert.deepEqual(line.geometry.coordinates[0],[r.plan.waypoints[0].lng,r.plan.waypoints[0].lat]);assert.deepEqual(point.geometry.coordinates,[r.plan.referencePoint.lng,r.plan.referencePoint.lat]);assert.equal('crs'in layers.areas,false);
  for(const f of [area,line,point]){assert.equal(f.properties.plan_id,r.id);assert.equal(f.properties.plan_name,r.name);assert.equal(f.properties.search_method,r.plan.method);assert.equal(f.properties.datum,'WGS84');assert.equal(f.properties.spacing_nm,r.plan.settings.spacingNm);assert.equal(f.properties.direction_deg,27);assert.equal(f.properties.speed_kn,6);assert.equal(f.properties.estimated_hours,r.plan.estimatedHours);assert.deepEqual(Object.keys(f.properties),Object.keys(area.properties));}
  assert.deepEqual(r,before);assert.equal(new Set([area.id,line.id,point.id]).size,3);
});
test('multi-plan ZIP has exactly three homogeneous UTF-8 GeoJSON files and shared plan IDs',()=>{
  const a=record(),b=record('expanding-square',id2),zip=searchPlansZip([a,b]),files=unzipSync(zip);assert.deepEqual(Object.keys(files).sort(),['planned_tracks.geojson','search_areas.geojson','search_points.geojson']);
  for(const[name,bytes]of Object.entries(files)){const fc=JSON.parse(strFromU8(bytes));assert.equal(fc.type,'FeatureCollection');assert.equal(fc.features.length,2);assert.deepEqual(fc.features.map((f:{properties:{plan_id:string}})=>f.properties.plan_id),[id,id2]);assert.equal(fc.features[0].properties.plan_name,a.name);assert.ok(fc.features.every((f:{geometry:{type:string}})=>f.geometry.type===(name.startsWith('search_areas')?'Polygon':name.startsWith('planned')?'LineString':'Point')));}
  assert.equal(searchPlansGeoJson([a,b]).features.length,6);assert.throws(()=>searchPlansZip([]));assert.throws(()=>searchPlansGeoJson([a,a]));assert.ok(Object.keys(files).every(name=>!name.includes('gps')));
});
test('new/copy IDs and timestamps are independent while record snapshots preserve all geography',()=>{
  const a=record(),b=makeSearchRecord(a.plan,a.name+' 복사본',id2,'2026-12-01T01:00:00.000Z');assert.notEqual(a.id,b.id);assert.notEqual(a.createdAt,b.createdAt);assert.deepEqual(a.plan.corners,b.plan.corners);assert.deepEqual(a.plan.waypoints,b.plan.waypoints);assert.deepEqual(a.plan.settings,b.plan.settings);assert.equal(b.revision,1);assert.equal(requireSearchRecord(b).plan.confirmed,true);
});
test('restoration is atomic, confirmed, keeps settings, focuses only when requested, and rejects damaged data',()=>{
  const c=createSearchAreaController(),r=record();assert.equal(c.restore(r.plan),true);assert.equal(c.getSnapshot().editing,false);assert.equal(c.getSnapshot().confirmed?.id,r.id);assert.equal(c.getSnapshot().focusRevision,1);assert.deepEqual(c.getInputs(),{spacingNm:'0.1',directionDeg:'27',speedKn:'6'});const output=c.getTrack();assert.equal(output.status,'ready');if(output.status==='ready')assert.deepEqual(output.plan.waypoints,r.plan.waypoints);
  c.edit();c.updateInputs({speedKn:'12'});c.cancel();assert.equal(c.getInputs().speedKn,'6');const before=c.getSnapshot();assert.equal(c.restore({...r.plan,waypoints:[]}),false);assert.equal(c.getSnapshot(),before);assert.equal(c.restore(r.plan,{focus:false}),true);assert.equal(c.getSnapshot().focusRevision,1);assert.equal(validatedTrackSnapshot({...r.plan,confirmed:false}),null);
});
test('storage failures are classified without exposing credentials or touching existing storage namespaces',()=>{
  assert.equal(searchStorageError(new DOMException('private','QuotaExceededError')).code,'quota');assert.equal(searchStorageError(new DOMException('private','ConstraintError')).code,'duplicate');assert.equal(searchStorageError(new DOMException('private','SecurityError')).code,'unavailable');assert.ok(!searchStorageError(new Error('private')).message.includes('private'));assert.notEqual(SEARCH_PLAN_DB,'bada_kkomkkomi_spatial_db');
});
