import {buildMobMarkerSpec} from '../components/map/mapMarkerTemplates.ts';
import {prepareSharedSearch,sharedSearchId} from '../services/sharedSearchHistoryModel.ts';
import test from 'node:test';import assert from 'node:assert/strict';import {unzipSync,strFromU8} from 'fflate';
import {createMobSupport} from '../services/mobSupport.ts';
import {loadMobRecords,saveMobRecord,removeMobRecord,mobGpsUsable,mobDisplayDdm,mobDetailTime,mobCoordinateFields,readMobAxis,mobCoordinateDraft,readMobCoordinateDraft,changeMobCoordinateFormat,type MobRecord} from '../services/mobRecord.ts';
import {selectedSearchExport,type SearchExportCatalog,type ExportEntry} from '../services/searchSelectiveExport.ts';
import {createSearchPlan} from '../services/searchAreaGeometry.ts';import {generateSearchTrack} from '../services/searchTracks.ts';import {makeSearchRecord} from '../services/searchPlanRecord.ts';import type {SearchGpsSession} from '../services/searchGpsModel.ts';import type {PerformedArea} from '../services/performedSearchArea.ts';
const at=Date.parse('2026-12-07T03:00:00Z'),id='00000000-0000-4000-8000-000000000001',id2='00000000-0000-4000-8000-000000000002',id3='00000000-0000-4000-8000-000000000003';
const store=()=>{const rows=new Map<string,string>();return{getItem:(k:string)=>rows.get(k)??null,setItem:(k:string,v:string)=>{rows.set(k,v);}};};
const point={lat:34.812345678901,lng:128.512345678901},fix={...point,accuracy:8,timestamp:at,isSimulated:false as const};
const record=():MobRecord=>({schemaVersion:1,id,startedAt:at,endedAt:null,initialGps:fix,initialLocation:{...point,timestamp:at,source:'지도 지정'},location:{...point,timestamp:at,source:'지도 지정'},changes:[{...point,timestamp:at,source:'지도 지정'}],memo:'메모'});
test('MOB preserves start, initial GPS and first fix through edits, cancel and restore without inventing live GPS',()=>{
 let clock=at;const c=createMobSupport({now:()=>clock,latestFix:()=>fix,requestGps:()=>()=>{}});c.press();c.press();assert.equal(c.getSnapshot().record?.startedAt,at);assert.deepEqual(c.getSnapshot().record?.initialGps,fix);
 c.startPosition();c.selectPosition(point.lat,point.lng);c.confirmPosition();const first=c.getSnapshot().record!.initialLocation;clock+=60000;c.startPosition();c.selectPosition(35,129);c.cancelPosition();assert.deepEqual(c.getSnapshot().record!.initialLocation,first);assert.equal(c.getSnapshot().location?.lat,point.lat);
 c.startPosition();c.selectPosition(35,129);c.confirmPosition('해양경찰 전달');assert.equal(c.getSnapshot().record!.changes.length,2);assert.equal(c.getSnapshot().record!.startedAt,at);assert.deepEqual(c.getSnapshot().record!.initialLocation,first);
 const saved=c.getSnapshot().record!;c.end();c.restore(saved);assert.equal(c.getSnapshot().record!.startedAt,at);assert.equal(c.getSnapshot().fix,null);assert.equal(c.getSnapshot().record!.location!.source,'해양경찰 전달');c.end();
});
test('MOB local persistence isolates accounts, deduplicates an incident, archives atomically and preserves previous data on failure',()=>{
 const storage=store(),r=record();saveMobRecord('A',r,storage);saveMobRecord('A',{...r,memo:'변경'},storage);assert.equal(loadMobRecords('A',storage).length,1);assert.equal(loadMobRecords('B',storage).length,0);assert.equal(loadMobRecords(null,storage).length,0);assert.throws(()=>removeMobRecord('A',id,storage));
 assert.throws(()=>saveMobRecord('A',{...r,endedAt:at+3000},{getItem:storage.getItem,setItem(){throw Error('quota');}}));assert.equal(loadMobRecords('A',storage)[0].endedAt,null);
 saveMobRecord('A',{...r,endedAt:at+5000},storage);removeMobRecord('A',id,storage);assert.deepEqual(loadMobRecords('A',storage),[]);
});
test('DDM, DMS, DD and historical hemispheres round-trip precisely; invalid numeric input is rejected',()=>{
 for(const format of ['DDM','DMS','DD'] as const)for(const [axis,value]of [['lat',point.lat],['lng',point.lng],['lat',-34.123456789],['lng',-128.987654321]] as const)assert.ok(Math.abs(readMobAxis(mobCoordinateFields(value,axis,format),axis,format)-value)<1e-10);
 for(const patch of [{degrees:'-34'},{degrees:'91'},{minutes:'60'},{seconds:'60'},{degrees:'34.5'}])assert.throws(()=>readMobAxis({...mobCoordinateFields(34,'lat','DMS'),...patch},'lat','DMS'));
});
test('poor, future, stale and simulated GPS cannot supply normal distance and bearing',()=>{
 assert.equal(mobGpsUsable(fix,at),true);for(const f of [{...fix,accuracy:51},{...fix,timestamp:at-30000},{...fix,timestamp:at+2000},{...fix,isSimulated:true},null])assert.equal(mobGpsUsable(f as typeof fix,at),false);
});
function catalog():SearchExportCatalog{
 const area={...createSearchPlan('expanding-square',point,null,id,new Date(at).toISOString())!,confirmed:true},track=generateSearchTrack(area,{spacingNm:'.1',directionDeg:'0',speedKn:'5'});if(track.status!=='ready')throw Error();const plan=makeSearchRecord(track.plan,'계획',id,new Date(at).toISOString());
 const sessions:SearchGpsSession[]=[id2,id3].map(sessionId=>({schemaVersion:1,id:sessionId,planId:id,planSnapshot:{planId:id,revision:1,area},planRevision:1,plannedDistanceNm:plan.plan.totalDistanceNm,startedAt:at,endedAt:at+1000,updatedAt:at+1000,status:'completed',samples:[],gaps:[],distanceNm:0,elapsedMs:0,revision:1}));
 const performed:PerformedArea={schemaVersion:1,kind:'performed',confirmed:true,id:id3,authorUid:'A',sourcePlanId:id,sourceSessionId:id2,createdAt:at,updatedAt:at,revision:1,bounds:{south:34,north:35,west:128,east:129},date:'2026-12-07',vessel:'101',memo:''};
 const entries:ExportEntry[]=[{key:'plan:'+id,kind:'plan',value:plan,group:'수색계획',title:'계획',date:plan.createdAt,storage:'기기 저장'},{key:'area:'+id3,kind:'area',value:performed,group:'수색이력',title:'범위',date:performed.date,storage:'기기 저장'},{key:'gps:'+id2,kind:'gps',value:sessions[0],group:'수색이력',title:'GPS',date:plan.createdAt,storage:'기기 저장'},{key:'mob:'+id,kind:'mob',value:{...record(),endedAt:at+10000},group:'MOB 이력',title:'MOB',date:plan.createdAt,storage:'기기 저장'}];return{entries,plans:[plan],sessions,actor:'A'};
}
test('selecting a plan never exports its unrelated or historical GPS sessions',()=>{
 const c=catalog(),before=structuredClone(c),result=selectedSearchExport(new Set(['plan:'+id]),c),files=unzipSync(result.zip());assert.deepEqual(Object.keys(files),['수색계획.geojson']);assert.equal(result.counts.sessions,0);assert.deepEqual(c,before);assert.throws(()=>selectedSearchExport(new Set(),c));assert.throws(()=>selectedSearchExport(new Set(['missing']),c));
});
test('performed selection exports only its exact linked GPS/plan, deduplicates dependencies and leaves unrelated sessions out',()=>{
 const c=catalog(),result=selectedSearchExport(new Set(['area:'+id3,'gps:'+id2,'plan:'+id]),c),files=unzipSync(result.zip());assert.deepEqual(result.counts,{plans:1,sessions:1,areas:1,mobs:0});assert.equal(JSON.parse(strFromU8(files['GPS기록.json'])).length,1);assert.equal(JSON.parse(strFromU8(files['GPS기록.json']))[0].id,id2);assert.ok(!files['MOB이력.geojson']);
 const other=selectedSearchExport(new Set(['area:'+id3]),{...c,actor:'B'});assert.equal(other.counts.sessions,0);assert.equal(other.counts.plans,0);
});
test('MOB-only ZIP has WGS84 longitude-first final Point and preserves first fix and change history without other files',()=>{
 const files=unzipSync(selectedSearchExport(new Set(['mob:'+id]),catalog()).zip());assert.deepEqual(Object.keys(files).sort(),['MOB상세기록.json','MOB이력.geojson']);const fc=JSON.parse(strFromU8(files['MOB이력.geojson']));assert.deepEqual(fc.features[0].geometry.coordinates,[point.lng,point.lat]);const detail=JSON.parse(strFromU8(files['MOB상세기록.json']))[0];assert.equal(detail.elapsedMs,10000);assert.equal(detail.changes.length,1);assert.equal(detail.initialGps.timestamp,at);
});

test('a public GPS snapshot exports geometry only and never draws in a coincident local GPS session',()=>{
 const c=catalog(),input=prepareSharedSearch(c.plans[0],c.sessions,c.sessions[0].id,'101'),shared={...input,id:sharedSearchId('other',input),authorUid:'other',updatedByUid:'other',revision:1,recordStatus:'published' as const,lastOperationId:id,createdAt:{seconds:1,nanoseconds:0},updatedAt:{seconds:1,nanoseconds:0}};
 c.entries.push({key:'shared:'+shared.id,kind:'shared-plan',value:shared,group:'수색이력',title:'공용 GPS 공유본',date:new Date(at).toISOString(),storage:'공용'});
 const result=selectedSearchExport(new Set(['shared:'+shared.id]),c);assert.equal(result.counts.sessions,0);assert.equal(result.counts.plans,0);assert.deepEqual(Object.keys(result.files),['수색이력.geojson']);
});

test('MOB buoy marker uses a centered 44px target and the same unfilled LifeBuoy silhouette',()=>{const marker=buildMobMarkerSpec();assert.equal(marker.width,44);assert.equal(marker.height,44);assert.equal(marker.anchorX,22);assert.equal(marker.anchorY,22);assert.equal(marker.xAnchorRatio,.5);assert.equal(marker.yAnchorRatio,.5);assert.match(marker.html,/width="30" height="30"/);assert.match(marker.html,/fill="none"/);assert.match(marker.html,/stroke="white"/);assert.match(marker.html,/cx="12" cy="12" r="4"/);assert.ok(!marker.html.includes('background:'));});

test('compact MOB display rounds only visible fields and retains untouched coordinates across all format changes',()=>{
 let draft=mobCoordinateDraft(point);assert.match(draft.fields.lat.minutes,/^\d+\.\d{4}$/);assert.deepEqual(readMobCoordinateDraft(draft),point);
 for(const format of ['DMS','DD','DDM','DD','DMS'] as const){draft=changeMobCoordinateFormat(draft,format);assert.deepEqual(readMobCoordinateDraft(draft),point);if(format==='DMS')assert.match(draft.fields.lng.seconds,/^\d+\.\d{2}$/);if(format==='DD')assert.match(draft.fields.lat.degrees,/^\d+\.\d{6}$/);}
});
test('editing one coordinate keeps the other exact and accepts additional user decimal precision',()=>{
 let draft=mobCoordinateDraft(point);draft={...draft,fields:{...draft.fields,lat:{...draft.fields.lat,minutes:'48.123456789'}},edited:{lat:true,lng:false}};
 const expected={lat:34+48.123456789/60,lng:point.lng};assert.deepEqual(readMobCoordinateDraft(draft),expected);
 draft=changeMobCoordinateFormat(draft,'DD');assert.deepEqual(readMobCoordinateDraft(draft),expected);draft={...draft,fields:{...draft.fields,lng:{...draft.fields.lng,degrees:'128.1234567890123'}},edited:{lat:false,lng:true}};
 assert.deepEqual(readMobCoordinateDraft(draft),{lat:expected.lat,lng:128.1234567890123});
});
test('compact MOB formatting carries rounded minutes and seconds without inventing invalid 60 values',()=>{
 for(const format of ['DDM','DMS'] as const){const original={lat:34.999999999999,lng:128.999999999999},draft=mobCoordinateDraft(original,format);assert.equal(draft.fields.lat.degrees,'35');assert.equal(Number(draft.fields.lat.minutes),0);assert.deepEqual(readMobCoordinateDraft(draft),original);if(format==='DMS')assert.equal(Number(draft.fields.lat.seconds),0);}
});
test('fixed N/E editor rejects southern, western, invalid and negative input instead of changing its direction',()=>{
 for(const point of [{lat:-34,lng:128},{lat:34,lng:-128},{lat:91,lng:128},{lat:34,lng:181},{lat:NaN,lng:128}])assert.throws(()=>mobCoordinateDraft(point));
 let draft=mobCoordinateDraft(point,'DD');draft={...draft,fields:{...draft.fields,lat:{...draft.fields.lat,degrees:'-34'}},edited:{lat:true,lng:false}};assert.throws(()=>readMobCoordinateDraft(draft));assert.throws(()=>changeMobCoordinateFormat(draft,'DDM'));
});

test('MOB detail DDM formatting is display-only, rounds minutes, carries overflow and retains historical hemispheres',()=>{
 const original=structuredClone(point);assert.equal(mobDisplayDdm(34.5,'lat'),'34° 30.0000′ N');assert.equal(mobDisplayDdm(-128.25,'lng'),'128° 15.0000′ W');assert.equal(mobDisplayDdm(34.999999999999,'lat'),'35° 0.0000′ N');assert.match(mobDisplayDdm(point.lat,'lat'),/\.\d{4}′ N$/);assert.deepEqual(point,original);
});
test('MOB detail timestamps use compact KST dates and a 00-hour midnight',()=>{
 assert.equal(mobDetailTime(Date.UTC(2026,11,7,3,4,5)),'26.12.07 12:04:05');assert.equal(mobDetailTime(Date.UTC(2026,11,6,15,0,0)),'26.12.07 00:00:00');
});
