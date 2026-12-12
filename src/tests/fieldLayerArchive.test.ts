import assert from 'node:assert/strict';
import test from 'node:test';
import {strFromU8,unzipSync,zipSync,strToU8} from 'fflate';
import {XMLValidator} from 'fast-xml-parser';
import {appendFieldLayers,exportFieldLayer,splitFieldLayerFiles} from '../services/fieldLayerArchive.ts';
import {newFieldLayer,saveFieldPoint,fieldMapLayer,type FieldPoint} from '../services/fieldLayers.ts';

const at='2026-12-11T00:00:00.000Z';
const jpeg=new Blob([new Uint8Array([255,216,255,217])],{type:'image/jpeg'});
const point=():FieldPoint=>({id:crypto.randomUUID(),name:'현장 지점',memo:'관찰 기록',lat:34.8,lng:128.4,createdAt:at,updatedAt:at,photos:[jpeg]});
const zipFile=(bytes:Uint8Array)=>new File([new Uint8Array(bytes)],'field.zip');

test('personal point updates move one stable ID between layers and preserve its photos and dates',()=>{
 const a=newFieldLayer(),b=newFieldLayer(),row=point();
 const original=saveFieldPoint([a,b],a.id,row);
 const moved=saveFieldPoint(original,b.id,{...row,name:'변경'});
 assert.equal(original[0].points.length,1);
 assert.equal(moved[0].points.length,0);
 assert.equal(moved[1].points[0].id,row.id);
 assert.equal(moved[1].points[0].createdAt,at);
 assert.equal(moved[1].points[0].photos[0],jpeg);
 assert.throws(()=>saveFieldPoint(moved,b.id,{...row,lat:91}));
 assert.throws(()=>saveFieldPoint(moved,b.id,{...row,photos:[new Blob(['png'],{type:'image/png'})]}));
 assert.equal(fieldMapLayer(a).id,'field:'+a.id);
});

test('field ZIP preserves WGS84 axis order, photo path, metadata and QGIS style; duplicates get new IDs',async t=>{
 const before=Object.getOwnPropertyDescriptor(globalThis,'createImageBitmap');
 Object.defineProperty(globalThis,'createImageBitmap',{configurable:true,value:async()=>({width:800,height:1600,close(){}})});
 t.after(()=>{if(before)Object.defineProperty(globalThis,'createImageBitmap',before);else Reflect.deleteProperty(globalThis,'createImageBitmap');});
 const row=point(),layer={...newFieldLayer(),name:'등대',description:'개인 기록',symbol:'anchor' as const,color:'#326789',visible:false,showLabels:false,points:[row]};
 const bytes=await exportFieldLayer(layer),files=unzipSync(bytes);
 const path='layers/'+layer.id+'.geojson';
 const fc=JSON.parse(strFromU8(files[path]));
 assert.deepEqual(fc.features[0].geometry.coordinates,[128.4,34.8]);
 const photoPath='photos/'+row.id+'/1.jpg';
 assert.deepEqual(fc.features[0].properties,{name:row.name,memo:row.memo,createdAt:at,updatedAt:at,photos:[photoPath]});
 assert.deepEqual([...files[photoPath]],[255,216,255,217]);
 const qml=strFromU8(files[path.replace('.geojson','.qml')]);
 assert.equal(XMLValidator.validate(qml),true);
 assert.match(qml,/class="SvgMarker"/);assert.match(qml,/labelsEnabled="0"/);
 const ordinary=zipFile(zipSync({'plain.geojson':strToU8('data')}));
 const {layers,rest}=await splitFieldLayerFiles([zipFile(bytes),ordinary]);
 assert.deepEqual(rest,[ordinary]);
 assert.deepEqual(layers,[layer]);
 const duplicates=appendFieldLayers([layer],layers);
 assert.equal(duplicates[0].id,layer.id);
 assert.notEqual(duplicates[1].id,layer.id);
 assert.notEqual(duplicates[1].points[0].id,row.id);

 fc.features[0].properties.photos=['../fake.jpg'];
 files[path]=strToU8(JSON.stringify(fc));
 await assert.rejects(splitFieldLayerFiles([zipFile(zipSync(files))]),/사진 경로/);
});
