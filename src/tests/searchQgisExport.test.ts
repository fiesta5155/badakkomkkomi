import test from 'node:test';
import assert from 'node:assert/strict';
import {strToU8,strFromU8,unzipSync} from 'fflate';
import {XMLValidator,XMLParser} from 'fast-xml-parser';
import {withSearchQgisStyles} from '../services/searchQgisExport.ts';
import {createSearchPlan} from '../services/searchAreaGeometry.ts';
import {formatSearchAreaSize,formatSearchCoordinate,formatSearchDistance} from '../services/searchPlanPresentation.ts';
import {formatSearchDuration,generateSearchTrack} from '../services/searchTracks.ts';
import {makeSearchRecord} from '../services/searchPlanRecord.ts';
import {searchPlansZip,searchPlanGeoJsonLayers} from '../services/searchPlanExport.ts';
import type {SearchGpsSession} from '../services/searchGpsModel.ts';
import {prepareSharedSearch} from '../services/sharedSearchHistoryModel.ts';
import {localSearchExportCatalog,selectedSearchExport,type ExportEntry} from '../services/searchSelectiveExport.ts';
import {parseSpatialFiles} from '../services/spatialFileParser.ts';

export function qgisFixture(){
 const feature=(role:string,type:string,coordinates:unknown,extra={})=>({type:'Feature',properties:{feature_role:role,vessel:'101',search_date:'2026-12-08',memo:'좌표 그대로 & <현장>',...extra},geometry:{type,coordinates}});
 const polygon=[[[128,34],[128.02,34],[128.02,34.02],[128,34.02],[128,34]]];
 const fc=(features:unknown[])=>strToU8(JSON.stringify({type:'FeatureCollection',features}));
 return {'수색계획/한글 & 계획/수색계획.geojson':fc([feature('search_area','Polygon',polygon),feature('planned_track','LineString',[[128,34],[128.01,34.01]],{search_method:'expanding-square'}),feature('planned_track','LineString',[[128,34.01],[128.02,34.01]],{search_method:'parallel'}),feature('search_reference','Point',[128,34])]),'수색기록/수행구역.geojson':fc([feature('performed_area','Polygon',polygon)]),'수색기록/GPS항적.geojson':fc([feature('actual_track','MultiLineString',[[[128,34],[128.01,34.01]],[[128.01,34.02],[128.02,34.02]]])]),'MOB기록/MOB이력.geojson':fc([feature('mob_estimated_position','Point',[128.01,34.01])]),'수색기록/GPS기록.json':strToU8('[{"samples":[{"lat":34,"lng":128}],"memo":"보존"}]')};
}
test('QGIS companions preserve exact data, pair QML basenames and refer to original files relatively',()=>{
 const input=qgisFixture(),before=structuredClone(input),files=withSearchQgisStyles(input);
 assert.deepEqual(input,before);for(const [name,data]of Object.entries(input))assert.deepEqual(files[name],data);
 const geo=Object.keys(input).filter(n=>n.endsWith('.geojson'));assert.equal(Object.keys(files).length,Object.keys(input).length+geo.length+1);
 for(const name of geo){const qml=strFromU8(files[name.slice(0,-8)+'.qml']);assert.equal(XMLValidator.validate(qml),true);}
 const qgs=strFromU8(files['수색자료.qgs']);assert.equal(XMLValidator.validate(qgs),true);assert.match(qgs,/Absolute type="bool">false/);assert.match(qgs,/\.\/수색계획\/한글 &amp; 계획\/수색계획.geojson\|geometrytype=LineString/);
 assert.match(qgs,/232,229,213,255/);assert.match(qgs,/229,57,53,255/);assert.match(qgs,/100,116,139,45/);assert.match(qgs,/outline_width" value=".5"/);assert.match(qgs,/line_style" value="solid"/);assert.match(qgs,/base64:/);assert.match(qgs,/PreventOverlap/);
 const tree=new XMLParser().parse(qgs).qgis;assert.equal(tree.projectlayers.maplayer.length,6);assert.equal(tree.projectlayers.maplayer.filter((l:{datasource:string})=>l.datasource.includes('수색계획.geojson')).length,3);
});
test('single and multiple plan ZIPs retain every homogeneous GeoJSON and per-method route styling',()=>{
 const plans=['parallel','expanding-square'].map((method,i)=>{const id=`00000000-0000-4000-8000-00000000000${i+1}`,area=createSearchPlan(method as 'parallel'|'expanding-square',{lat:34.8,lng:128.5},null,id,'2026-12-08T00:00:00Z')!;const result=generateSearchTrack({...area,confirmed:true},{spacingNm:'.1',directionDeg:'0',speedKn:'5'});if(result.status!=='ready')throw Error();return makeSearchRecord(result.plan,'계획 & '+i,id,'2026-12-08T00:00:00Z');});
 for(const selected of [[plans[0]],plans]){const files=unzipSync(searchPlansZip(selected)),expected=searchPlanGeoJsonLayers(selected);for(const [name,fc]of [['search_areas',expected.areas],['planned_tracks',expected.tracks],['search_points',expected.points]] as const){assert.deepEqual(JSON.parse(strFromU8(files[name+'.geojson'])),fc);assert.ok(files[name+'.qml']);}assert.ok(files['수색자료.qgs']);}
 const catalog=localSearchExportCatalog(plans,[]),files=selectedSearchExport(new Set([catalog.entries[0].key]),catalog).files;
 assert.equal(Object.keys(files).filter(n=>n.endsWith('.geojson')).length,1);assert.ok(files['수색자료.qgs']);
 assert.equal(strFromU8(Object.values(files).find((_,i)=>Object.keys(files)[i].endsWith('.geojson'))!).includes(plans[1].id),false);
});
test('QGIS companions do not interfere with Bada ZIP reimport or duplicate original GPS metadata',async()=>{
 const {zipSync}=await import('fflate');const source=qgisFixture(),styled=withSearchQgisStyles(source);
 const result=await parseSpatialFiles([new File([zipSync(styled)],'수색자료.zip')]);assert.deepEqual(result.errors,[]);assert.equal(result.candidates.length,4);assert.equal(Object.keys(styled).filter(n=>n.endsWith('GPS기록.json')).length,1);
});

test('plan ZIP summary preserves displayed values, the coordinate order and Windows encoding for both methods',()=>{
 const at='2026-12-08T16:10:00Z';
 const plans=(['parallel','expanding-square'] as const).map((method,i)=>{
  const id=`00000000-0000-4000-8000-00000000010${i}`;
  const area=createSearchPlan(method,{lat:34.8234567+i/10,lng:128.5142398},null,id,at)!;
  const result=generateSearchTrack({...area,confirmed:true},{spacingNm:'.12',directionDeg:'23',speedKn:'6.5'});
  assert.equal(result.status,'ready');
  if(result.status!=='ready')throw Error('fixture track');
  return makeSearchRecord(result.plan,'해상 수색 '+(i+1),id,at);
 });
 const start=Date.parse(at);
 const session=(index:number,planRevision:number,vessel:'101'|'103'):SearchGpsSession=>({
  id:`00000000-0000-4000-8000-00000000020${index}`,schemaVersion:1,planId:plans[0].id,
  vessel,planRevision,plannedDistanceNm:plans[0].plan.totalDistanceNm,startedAt:start,endedAt:start,
  updatedAt:start,status:'completed',samples:[],gaps:[],distanceNm:0,elapsedMs:0,revision:1,
 });
 const sessions=[session(0,1,'101'),session(1,2,'103')];
 const catalog=localSearchExportCatalog(plans,sessions);
 const selected=new Set([catalog.entries[0].key,catalog.entries[1].key,catalog.entries[2].key]);
 for(const zip of [searchPlansZip(plans,sessions),selectedSearchExport(selected,catalog).zip()]){
  const files=unzipSync(zip),bytes=files['수색계획 요약.txt'];
  assert.deepEqual([...bytes.slice(0,3)],[0xef,0xbb,0xbf]);
  const summary=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  const [header,...sections]=summary.trimEnd().split('\r\n\r\n');
  assert.match(header,/WGS84 .*위도, 경도 .*소수점 5자리/);
  assert.equal(sections.length,2);
  assert.doesNotMatch(summary,/103호/);
  assert.match(sections[0],/선박명: 101호/);
  assert.doesNotMatch(sections[1],/선박명/);
  for(const [i,record] of plans.entries()){
   const section=sections[i].split('\r\n'),p=record.plan;
   assert.equal(section[0],`[${i+1}] ${record.name}`);
   assert.ok(section.includes('계획 ID: '+record.id));
   assert.ok(section.some(line=>line.endsWith('01:10 KST')&&line.includes('09.')));
   assert.ok(section.includes('수색 유형: '+(i===0?'평행선 수색':'확대사각형 수색')));
   for(const line of ['수색 간격: 0.12 NM','수색 방향: 23 °T','수색 속력: 6.5 kn',
    '수색 거리: '+formatSearchDistance(p.totalDistanceNm),'예상 소요시간: '+formatSearchDuration(p.estimatedHours),
    '수색 구간: '+p.searchLegCount+'개','구역 크기: '+formatSearchAreaSize(p),
    `기준점: ${p.referencePoint.lat.toFixed(5)}, ${p.referencePoint.lng.toFixed(5)}`,
    ...p.corners.map(({lat,lng},index)=>`${'ABCD'[index]}: ${lat.toFixed(5)}, ${lng.toFixed(5)}`),
   ])assert.ok(section.includes(line),line);
  }
  assert.ok(files['수색자료.qgs']);
 }
 const shared=prepareSharedSearch(plans[0],[],null,'103');
 const entry:ExportEntry={key:'shared:current',kind:'shared-plan',title:'103호 평행선',date:at,vessel:'103',
  group:'수색계획',storage:'공용',value:{...shared,id:'current',authorUid:'owner',updatedByUid:'owner',
  lastOperationId:plans[0].id,createdAt:{seconds:0,nanoseconds:0},updatedAt:{seconds:0,nanoseconds:0},revision:1,recordStatus:'published'}};
 const sharedZip=unzipSync(selectedSearchExport(new Set([entry.key]),{entries:[entry],plans:[],sessions:[],actor:null}).zip());
 const sharedText=strFromU8(sharedZip['수색계획 요약.txt']);
 assert.match(sharedText,/선박명: 103호/);
 assert.ok(sharedText.includes('A: '+formatSearchCoordinate(shared.vertices[0])));
 assert.doesNotMatch(sharedText,/기준점|수색 간격|수색 거리|예상 소요시간/);
 assert.ok(sharedZip['수색자료.qgs']);

 const gpsOnly={...catalog,plans:[],entries:[catalog.entries[2]]};
 const gpsZip=unzipSync(selectedSearchExport(new Set([gpsOnly.entries[0].key]),gpsOnly).zip());
 assert.equal(gpsZip['수색계획 요약.txt'],undefined);
 assert.ok(Object.keys(gpsZip).some(name=>name.endsWith('GPS기록.json')));
});
