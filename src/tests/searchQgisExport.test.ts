import test from 'node:test';
import assert from 'node:assert/strict';
import {strToU8,strFromU8,unzipSync} from 'fflate';
import {XMLValidator,XMLParser} from 'fast-xml-parser';
import {withSearchQgisStyles} from '../services/searchQgisExport.ts';
import {createSearchPlan} from '../services/searchAreaGeometry.ts';
import {generateSearchTrack} from '../services/searchTracks.ts';
import {makeSearchRecord} from '../services/searchPlanRecord.ts';
import {searchPlansZip,searchPlanGeoJsonLayers} from '../services/searchPlanExport.ts';
import {localSearchExportCatalog,selectedSearchExport} from '../services/searchSelectiveExport.ts';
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
