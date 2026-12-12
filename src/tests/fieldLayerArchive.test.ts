import assert from 'node:assert/strict';
import test from 'node:test';
import {strFromU8,unzipSync,zipSync,strToU8} from 'fflate';
import {XMLValidator} from 'fast-xml-parser';
import {exportFieldPart,planFieldExport,splitFieldLayerFiles,type FieldImportGroup} from '../services/fieldLayerArchive.ts';
import {fieldMergeTargets,planFieldMerge,recordFieldEdit,resolveFieldMerge} from '../services/fieldLayerMerge.ts';
import {newFieldLayer,saveFieldPoint,fieldMapLayer,type FieldLayer,type FieldPoint} from '../services/fieldLayers.ts';

const at='2026-12-11T00:00:00.000Z';
const jpg=(marker=217)=>new Blob([new Uint8Array([255,216,255,marker])],{type:'image/jpeg'});
const jpeg=jpg();
const point=():FieldPoint=>({id:crypto.randomUUID(),name:'현장 지점',memo:'관찰 기록',lat:34.8,lng:128.4,createdAt:at,updatedAt:at,photos:[jpeg]});
const zipFile=(bytes:Uint8Array)=>new File([new Uint8Array(bytes)],'field.zip');
const row=(layer:FieldLayer,key='test'):FieldImportGroup=>({layer,key});
function mockCodec(t:import('node:test').TestContext){
 const before=Object.getOwnPropertyDescriptor(globalThis,'createImageBitmap');
 Object.defineProperty(globalThis,'createImageBitmap',{configurable:true,value:async()=>({width:800,height:1600,close(){}})});
 t.after(()=>{if(before)Object.defineProperty(globalThis,'createImageBitmap',before);else Reflect.deleteProperty(globalThis,'createImageBitmap');});
}

test('personal point updates move one stable ID between layers and preserve its photos and dates',()=>{
 const a=newFieldLayer(),b=newFieldLayer(),data=point();
 const original=saveFieldPoint([a,b],a.id,data);
 const moved=saveFieldPoint(original,b.id,{...data,name:'변경'});
 assert.equal(original[0].points.length,1);
 assert.equal(moved[0].points.length,0);
 assert.equal(moved[1].points[0].id,data.id);
 assert.equal(moved[1].points[0].createdAt,at);
 assert.equal(moved[1].points[0].photos[0],jpeg);
 assert.throws(()=>saveFieldPoint(moved,b.id,{...data,lat:91}));
 assert.throws(()=>saveFieldPoint(moved,b.id,{...data,photos:[new Blob(['png'],{type:'image/png'})]}));
 assert.equal(fieldMapLayer(a).id,'field:'+a.id);
});

test('ZIP versions 1 and 2 retain WGS84, photo linkage, QGIS marker style and old photo sizes',async t=>{
 mockCodec(t);
 const size=512000,blob=new Uint8Array(size);blob.set([255,216,255,217]);
 const data={...point(),photos:[new Blob([blob],{type:'image/jpeg'})]};
 const layer={...newFieldLayer(),name:'등대',description:'개인 기록',symbol:'anchor' as const,color:'#326789',visible:false,showLabels:false,points:[data]};
 const plan=planFieldExport([layer]), file=await exportFieldPart(plan,0), files=unzipSync(new Uint8Array(await file.arrayBuffer()));
 const path='layers/'+layer.id+'.geojson',fc=JSON.parse(strFromU8(files[path]));
 assert.deepEqual(fc.features[0].geometry.coordinates,[128.4,34.8]);
 const photoPath='photos/'+data.id+'/1.jpg';
 assert.deepEqual(fc.features[0].properties,{name:data.name,memo:data.memo,createdAt:at,updatedAt:at,photos:[photoPath]});
 assert.equal(files[photoPath].length,size);
 const qml=strFromU8(files[path.replace('.geojson','.qml')]);
 assert.equal(XMLValidator.validate(qml),true);
 assert.match(qml,/class="SvgMarker"/);assert.match(qml,/labelsEnabled="0"/);
 const manifest=JSON.parse(strFromU8(files['bada-field-points.json']));
 assert.equal(manifest.version,2);
 const legacy=zipFile(zipSync({...files,'bada-field-points.json':strToU8(JSON.stringify({version:1,crs:'EPSG:4326',layer:manifest.layers[0]}))}));
 const ordinary=zipFile(zipSync({'plain.geojson':strToU8('data')}));
 const {groups,rest}=await splitFieldLayerFiles([file,legacy,ordinary]);
 assert.deepEqual(rest,[ordinary]);
 assert.equal(groups.length,2);
 for(const group of groups){assert.equal(group.layer.name,layer.name);assert.equal(group.layer.points[0].photos[0].size,size);}
 fc.features[0].properties.photos=['../fake.jpg'];
 files[path]=strToU8(JSON.stringify(fc));
 await assert.rejects(splitFieldLayerFiles([zipFile(zipSync(files))]),/사진 경로/);
});

test('oversized selection splits by entry count and accepts distinct parts in any order or after earlier imports',async t=>{
 mockCodec(t);
 const first={...newFieldLayer(),points:Array.from({length:5},point)}, second={...newFieldLayer(),points:[point()]};
 const planned=planFieldExport([first,second],{bytes:20000,entries:5});
 assert.ok(planned.parts.length>=3);
 const all=await Promise.all(planned.parts.map((_,i)=>exportFieldPart(planned,i)));
 assert.equal(new Set(all.map(file=>file.name)).size,all.length);
 const last=all.at(-1)!;
 const partial=await splitFieldLayerFiles([last,last]);
 const choices=(groups:FieldImportGroup[])=>new Map(groups.map(group=>[group.key,{kind:'new' as const}]));
 const initial=await planFieldMerge([],partial.groups,choices(partial.groups));
 const outOfOrder=await splitFieldLayerFiles([...all].reverse());
 const merged=await planFieldMerge(initial.layers,outOfOrder.groups,choices(outOfOrder.groups));
 assert.equal(merged.layers.length,2);
 assert.equal(merged.layers.reduce((n,layer)=>n+layer.points.length,0),6);
 assert.equal(merged.counts.added,6-initial.counts.added);
 const repeated=await planFieldMerge(merged.layers,outOfOrder.groups,choices(outOfOrder.groups));
 assert.deepEqual(repeated.counts,{added:0,same:6,changed:0,conflicts:0});
 assert.equal(repeated.layers.reduce((total,layer)=>total+layer.points.length,0),6);
});

test('merge uses point ancestry, preserves unrelated points and layer style, and shows independent edits as conflicts',async()=>{
 const base=point(),extra={...point(),photos:[jpg(216)]};
 const original=newFieldLayer(),other=newFieldLayer();
 const sourceEdit=await recordFieldEdit(base,{...base,name:'송신 변경',photos:[jpeg,jpeg]});
 const localEdit=await recordFieldEdit(base,{...base,memo:'수신 변경',photos:[jpeg,jpg(213)]});
 const source={...original,color:'#111111',points:[sourceEdit,point()]};
 const group=row(source), choice=new Map([[group.key,{kind:'merge' as const,layerId:original.id}]]);
 const changed=await planFieldMerge([{...original,points:[base,extra]}],[group],choice);
 assert.deepEqual(changed.counts,{added:1,same:0,changed:1,conflicts:0});
 assert.equal(changed.layers[0].color,original.color);
 assert.ok(changed.layers[0].points.includes(extra));
 assert.equal(changed.layers[0].points[0].photos.length,1);
 const local=[{...original,points:[extra]},{...other,points:[localEdit]}];
 const conflict=await planFieldMerge(local,[group],choice);
 assert.deepEqual(conflict.counts,{added:1,same:0,changed:0,conflicts:1});
 const keep=resolveFieldMerge(conflict,new Set());
 assert.equal(keep[1].points[0].memo,'수신 변경');
 const accept=resolveFieldMerge(conflict,new Set([base.id]));
 assert.equal(accept[0].points.some(p=>p.id===base.id),false);
 assert.equal(accept[1].points[0].name,'송신 변경');
 assert.equal(accept[1].points[0].photos.length,2);
 assert.equal(local[1].points[0],localEdit);
 assert.equal(local[0].points.length,1);
});

test('copy receives later parts without duplicating a point moved out of the copied layer',async()=>{
 const base=point(),source={...newFieldLayer(),points:[base]}, group=row(source), destination=newFieldLayer();
 const copy=new Map([[group.key,{kind:'copy' as const}]]);
 const result=await planFieldMerge([source,destination],[group],copy);
 const copyLayer=result.layers[2],copyPoint=copyLayer.points[0];
 assert.notEqual(copyLayer.id,source.id);assert.equal(copyLayer.originId,source.id);
 assert.notEqual(copyPoint.id,base.id);
 assert.equal(fieldMergeTargets(result.layers,group).length,2);
 const moved=saveFieldPoint(result.layers,destination.id,copyPoint), second=point();
 const repeated=await planFieldMerge(moved,[row({...source,points:[base,second]})],copy);
 assert.equal(repeated.counts.same,1);
 assert.equal(repeated.layers[1].points[0].id,copyPoint.id);
 assert.equal(repeated.layers[2].points.length,1);
 assert.equal(repeated.layers[2].points[0].originId,second.id);
});

test('legacy photo-heavy layer is split before the real 16 MiB ZIP cap',async()=>{
 const bytes=new Uint8Array(512000);bytes.set([255,216,255,217]);
 const blob=new Blob([bytes],{type:'image/jpeg'});
 const layer={...newFieldLayer(),points:Array.from({length:38},()=>({...point(),photos:[blob]}))};
 const plan=planFieldExport([layer]);
 assert.equal(plan.parts.length,2);
 assert.equal(plan.parts.flatMap(part=>part.flatMap(l=>l.points)).length,38);
 for(let index=0;index<plan.parts.length;index++){
  const file=await exportFieldPart(plan,index);
  assert.ok(file.size<=16*1024*1024);
 }
});
