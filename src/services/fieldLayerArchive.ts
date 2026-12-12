import {strFromU8,strToU8,unzipSync,zipSync} from 'fflate';
import {fieldCollection,fieldCoordinates,fieldDate,fieldId,fieldPhotoMime,fieldSymbolSvg,validFieldPhoto,validFieldSymbol,type FieldLayer,type FieldPoint} from './fieldLayers.ts';
import {safelyUnzip,SPATIAL_LIMITS} from './spatialImportSafety.ts';
import {decodePhotoImage} from './photoImage.ts';

const manifestName='bada-field-points.json';
const layerPath=(id:string)=>'layers/'+id+'.geojson';
const photoPath=(id:string,index:number,extension:string)=>'photos/'+id+'/'+(index+1)+'.'+extension;
const metadata=({id,originId,name,description,color,symbol,visible,showLabels}:FieldLayer)=>
  ({id,originId,name,description,color,symbol,visible,showLabels});

export const fieldDigest=(bytes:ArrayBuffer)=>crypto.subtle.digest('SHA-256',bytes).then(hash=>
  Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join(''));
const photoDigests=new WeakMap<Blob,Promise<string>>();
export function fieldPhotoDigest(blob:Blob) {
  let digest=photoDigests.get(blob);
  if(!digest){digest=blob.arrayBuffer().then(fieldDigest);photoDigests.set(blob,digest);}
  return digest;
}

function paths(point:FieldPoint) {
  return point.photos.map((blob,index)=>{
    const ext=fieldPhotoMime(blob);
    if(!ext||!validFieldPhoto(blob))throw Error('사진 파일을 확인해 주세요.');
    return photoPath(point.id,index,ext);
  });
}

function qgisStyle(layer:FieldLayer) {
  const svg='base64:'+btoa(fieldSymbolSvg(layer.symbol,layer.color));
  return `<!DOCTYPE qgis SYSTEM 'http://mrcc.com/qgis.dtd'>
<qgis version="3.34.0" labelsEnabled="${layer.showLabels?1:0}">
<renderer-v2 type="singleSymbol"><symbols><symbol name="0" type="marker"><layer class="SvgMarker" enabled="1">
<Option type="Map"><Option name="name" type="QString" value="${svg}"/><Option name="size" type="QString" value="4"/><Option name="size_unit" type="QString" value="MM"/>
</Option></layer></symbol></symbols></renderer-v2>
<labeling type="simple"><settings><text-style fieldName="name" isExpression="0" fontSize="10" textColor="0,51,96,255"/></settings></labeling>
</qgis>`;
}

export interface FieldExportPlan {bundleId:string;parts:FieldLayer[][];points:number;photos:number;estimatedBytes:number}
export function planFieldExport(layers:FieldLayer[], limits:{bytes:number;entries:number}={bytes:SPATIAL_LIMITS.fileBytes,entries:SPATIAL_LIMITS.archiveEntries}):FieldExportPlan {
  if(!layers.length)throw Error('반출할 현장 레이어를 선택해 주세요.');
  const parts:FieldLayer[][]=[];
  let part:FieldLayer[]=[],bytes=1024,entries=1,points=0,photos=0,estimatedBytes=0;
  const flush=()=>{if(part.length){parts.push(part);estimatedBytes+=bytes;}part=[];bytes=1024;entries=1;};
  for(const layer of layers){
    // Reserve space for both file headers, the collection envelope and the manifest row.
    const layerBytes=strToU8(JSON.stringify(metadata(layer))).length+qgisStyle(layer).length+1024;
    let segment:FieldLayer|undefined;
    for(const point of layer.points.length?layer.points:[undefined]){
      const files=point?paths(point):[];
      const pointBytes=point?strToU8(JSON.stringify(fieldCollection({...layer,points:[point]},new Map([[point.id,files]])).features[0])).length
        +point.photos.reduce((total,blob)=>total+blob.size,0)+files.length*256+1:0;
      if(bytes+pointBytes+(segment?0:layerBytes)>limits.bytes||entries+files.length+(segment?0:2)>limits.entries||
        (segment?.points.length??0)>=SPATIAL_LIMITS.features){flush();segment=undefined;}
      if(bytes+pointBytes+(segment?0:layerBytes)>limits.bytes||entries+files.length+(segment?0:2)>limits.entries)throw Error('현장 지점 한 건의 반출 크기가 너무 큽니다.');
      if(!segment){segment={...layer,points:[]};part.push(segment);entries+=2;bytes+=layerBytes;}
      if(point){segment.points.push(point);points++;photos+=files.length;entries+=files.length;bytes+=pointBytes;}
    }
  }
  flush();
  return {bundleId:crypto.randomUUID(),parts,points,photos,estimatedBytes};
}

export function fieldPartName(plan:FieldExportPlan,index:number) {
  return '바다꼼꼬미_현장기록_'+plan.bundleId+'_'+String(index+1).padStart(3,'0')+'-'+String(plan.parts.length).padStart(3,'0')+'.zip';
}

export async function exportFieldPart(plan:FieldExportPlan,index:number) {
  const layers=plan.parts[index];
  if(!layers)throw Error('반출 파일 번호를 확인해 주세요.');
  const files:Record<string,Uint8Array>={};
  for(const layer of layers){
    const photoPaths=new Map<string,string[]>();
    for(const point of layer.points){
      const names=paths(point);
      for(const [i,path] of names.entries())files[path]=new Uint8Array(await point.photos[i].arrayBuffer());
      if(names.length)photoPaths.set(point.id,names);
    }
    files[layerPath(layer.id)]=strToU8(JSON.stringify(fieldCollection(layer,photoPaths)));
    files[layerPath(layer.id).replace('.geojson','.qml')]=strToU8(qgisStyle(layer));
  }
  files[manifestName]=strToU8(JSON.stringify({version:2,crs:'EPSG:4326',bundleId:plan.bundleId,index:index+1,count:plan.parts.length,layers:layers.map(metadata)}));
  const zipped=zipSync(files,{level:0});
  if(zipped.length>SPATIAL_LIMITS.fileBytes||Object.keys(files).length>SPATIAL_LIMITS.archiveEntries)throw Error('반출 파일이 ZIP 크기 제한을 초과했습니다.');
  return new File([new Uint8Array(zipped)],fieldPartName(plan,index),{type:'application/zip'});
}

export interface FieldImportGroup {key:string;layer:FieldLayer}
interface FieldImportPart {bundleId:string;index:number;count:number;layers:FieldLayer[];expanded:number}
export const validFieldDigest=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);

function readLayer(layer:unknown,files:Record<string,Uint8Array>):FieldLayer {
  const l=layer as FieldLayer;
  if(!l||!fieldId(l.id)||(l.originId!==undefined&&!fieldId(l.originId))||!validFieldSymbol(l.symbol)
    ||typeof l.name!=='string'||!l.name.trim()||l.name.length>120||typeof l.description!=='string'||l.description.length>1000
    ||typeof l.color!=='string'||!/^#[\da-f]{6}$/i.test(l.color)||typeof l.visible!=='boolean'||typeof l.showLabels!=='boolean')throw Error('현장 레이어 설정을 확인해 주세요.');
  const collection=JSON.parse(strFromU8(files[layerPath(l.id)]));
  if(collection?.type!=='FeatureCollection'||!Array.isArray(collection.features)||collection.features.length>SPATIAL_LIMITS.features)throw Error('현장 지점 목록을 확인해 주세요.');
  const ids=new Set<string>(),origins=new Set<string>();
  const points:FieldPoint[]=collection.features.map((f:Record<string,any>)=>{
    const p=f?.properties, coordinates=f?.geometry?.coordinates;
    if(f?.type!=='Feature'||f.geometry?.type!=='Point'||!fieldId(f.id)||ids.has(f.id)||!Array.isArray(coordinates)||coordinates.length!==2
      ||!fieldCoordinates(coordinates[1],coordinates[0])||typeof p?.name!=='string'||!p.name.trim()||p.name.length>120||typeof p.memo!=='string'
      ||p.memo.length>4000||!fieldDate(p.createdAt)||!fieldDate(p.updatedAt)||Date.parse(p.updatedAt)<Date.parse(p.createdAt)
      ||(p.originId!==undefined&&!fieldId(p.originId))||(p.ancestors!==undefined&&(!Array.isArray(p.ancestors)||p.ancestors.length>12||!p.ancestors.every(validFieldDigest)))
      ||(p.photos!==undefined&&(!Array.isArray(p.photos)||p.photos.length>4)))throw Error('현장 지점 정보가 올바르지 않습니다.');
    const id=f.id,origin=p.originId??id;
    if(origins.has(origin))throw Error('현장 ZIP에 원본 지점 ID가 중복됐습니다.');
    ids.add(id);origins.add(origin);
    const photos:Blob[]=(p.photos??[]).map((path:unknown,i:number)=>{
      const jpg=path===photoPath(id,i,'jpg'), webp=path===photoPath(id,i,'webp');
      if(!jpg&&!webp)throw Error('사진 경로가 올바르지 않습니다.');
      const data=files[path as string];
      if(!data||(jpg?(data[0]!==255||data[1]!==216||data[2]!==255):(strFromU8(data.slice(0,4))!=='RIFF'||strFromU8(data.slice(8,12))!=='WEBP')))
        throw Error('ZIP의 사진이 손상됐습니다.');
      const blob=new Blob([new Uint8Array(data)],{type:jpg?'image/jpeg':'image/webp'});
      if(!validFieldPhoto(blob))throw Error('사진 파일의 크기를 확인해 주세요.');
      return blob;
    });
    return {id,name:p.name,memo:p.memo,createdAt:p.createdAt,updatedAt:p.updatedAt,lng:coordinates[0],lat:coordinates[1],photos,
      ...(p.originId?{originId:p.originId}:{}),...(p.ancestors?.length?{ancestors:p.ancestors}:{})};
  });
  return {...metadata(l),points};
}

async function readFieldPart(file:File):Promise<FieldImportPart|null> {
  const buffer=await file.arrayBuffer(), bytes=new Uint8Array(buffer);
  let field=false;
  try{unzipSync(bytes,{filter:entry=>{if(entry.name===manifestName)field=true;return false;}});}
  catch{return null;}
  if(!field)return null;
  const files=safelyUnzip(bytes),manifest=JSON.parse(strFromU8(files[manifestName]));
  if(manifest?.crs!=='EPSG:4326')throw Error('현장 ZIP 좌표계를 확인해 주세요.');
  const expanded=Object.values(files).reduce((sum,entry)=>sum+entry.length,0);
  if(manifest.version===1)return {bundleId:await fieldDigest(buffer),index:1,count:1,layers:[readLayer(manifest.layer,files)],expanded};
  if(manifest.version!==2||!fieldId(manifest.bundleId)||!Number.isSafeInteger(manifest.count)||!Number.isSafeInteger(manifest.index)||
    manifest.index<1||manifest.index>manifest.count||!Array.isArray(manifest.layers)||!manifest.layers.length)throw Error('현장 ZIP 버전이나 분할 번호를 확인해 주세요.');
  const layers:FieldLayer[]=manifest.layers.map((layer:unknown)=>readLayer(layer,files));
  if(new Set(layers.map(layer=>layer.id)).size!==layers.length)throw Error('현장 ZIP에 레이어가 중복됐습니다.');
  return {bundleId:manifest.bundleId,index:manifest.index,count:manifest.count,layers,expanded};
}

export async function splitFieldLayerFiles(files:File[]) {
  const groups=new Map<string,FieldImportGroup>(),rest:File[]=[];
  const partIds=new Map<string,string>(),counts=new Map<string,number>(),images=new Set<string>();
  let size=0,expanded=0;
  for(const file of files){
    if(!/\.zip$/i.test(file.name)||file.size>SPATIAL_LIMITS.fileBytes){rest.push(file);continue;}
    const part=await readFieldPart(file);
    if(!part){rest.push(file);continue;}
    size+=file.size;
    if(size>SPATIAL_LIMITS.batchBytes)throw Error('선택한 현장 ZIP이 너무 큽니다. 분할 파일을 나누어 불러와 주세요.');
    const partKey=part.bundleId+':'+part.index;
    if(counts.has(part.bundleId)&&counts.get(part.bundleId)!==part.count)throw Error('같은 묶음의 분할 파일 수가 일치하지 않습니다.');
    counts.set(part.bundleId,part.count);
    const digest=await fieldPhotoDigest(file);
    if(partIds.has(partKey)){
      if(partIds.get(partKey)!==digest)throw Error('같은 묶음과 번호를 가진 서로 다른 ZIP이 있습니다.');
      continue;
    }
    expanded+=part.expanded;
    if(expanded>SPATIAL_LIMITS.expandedBytes)throw Error('압축을 푼 현장 자료가 너무 큽니다. 분할 파일을 나누어 불러와 주세요.');
    partIds.set(partKey,digest);
    for(const layer of part.layers){
      for(const point of layer.points)for(const blob of point.photos){
        const hash=await fieldPhotoDigest(blob);
        if(images.has(hash))continue;
        const photo=await decodePhotoImage(blob);
        try{if(!photo.width||!photo.height||Math.max(photo.width,photo.height)>1600)throw Error('ZIP 사진의 해상도를 확인해 주세요.');}
        finally{photo.release();}
        images.add(hash);
      }
      const key=part.bundleId+':'+layer.id, found=groups.get(key);
      if(found){
        const ids=new Set(found.layer.points.map(p=>p.id));
        const origins=new Set(found.layer.points.map(p=>p.originId??p.id));
        if(JSON.stringify(metadata(found.layer))!==JSON.stringify(metadata(layer))||layer.points.some(p=>ids.has(p.id)||origins.has(p.originId??p.id)))throw Error('분할 ZIP에 중복 지점이나 서로 다른 레이어 설정이 있습니다.');
        found.layer.points.push(...layer.points);
      }else groups.set(key,{key,layer});
    }
  }
  return {groups:[...groups.values()],rest};
}
