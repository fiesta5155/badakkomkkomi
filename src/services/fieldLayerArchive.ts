import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { fieldCollection, fieldCoordinates, fieldDate, fieldId, fieldPhotoMime, fieldSymbolSvg, validFieldPhoto, validFieldSymbol, type FieldLayer, type FieldPoint } from './fieldLayers.ts';
import { safelyUnzip, SPATIAL_LIMITS } from './spatialImportSafety.ts';
import { decodePhotoImage } from './photoImage.ts';

const manifestName='bada-field-points.json';
const layerPath=(id:string)=>'layers/'+id+'.geojson';
const photoPath=(id:string,index:number,extension:string)=>'photos/'+id+'/'+(index+1)+'.'+extension;

export async function exportFieldLayer(layer: FieldLayer) {
  const files: Record<string,Uint8Array>={};
  const photoPaths=new Map<string,string[]>();
  const {points,...metadata}=layer;
  let bytes=0, entries=3;
  for (const point of points) {
    const paths=[];
    for (const [i,blob] of point.photos.entries()) {
      const extension=fieldPhotoMime(blob);
      if (!extension || !validFieldPhoto(blob)) throw Error('사진 파일을 확인해 주세요.');
      const path=photoPath(point.id,i,extension);
      bytes+=blob.size;
      if (++entries>SPATIAL_LIMITS.archiveEntries || bytes>SPATIAL_LIMITS.fileBytes) throw Error('레이어 ZIP이 너무 큽니다. 큰 레이어는 지점을 나누어 반출해 주세요.');
      files[path]=new Uint8Array(await blob.arrayBuffer());
      paths.push(path);
    }
    if(paths.length) photoPaths.set(point.id,paths);
  }
  const path=layerPath(layer.id);
  files[path]=strToU8(JSON.stringify(fieldCollection(layer,photoPaths)));
  files[manifestName]=strToU8(JSON.stringify({version:1,crs:'EPSG:4326',layer:metadata}));
  const svg='base64:'+btoa(fieldSymbolSvg(layer.symbol,layer.color));
  files[path.replace('.geojson','.qml')]=strToU8(`<!DOCTYPE qgis SYSTEM 'http://mrcc.com/qgis.dtd'>
<qgis version="3.34.0" labelsEnabled="${layer.showLabels?1:0}">
<renderer-v2 type="singleSymbol"><symbols><symbol name="0" type="marker"><layer class="SvgMarker" enabled="1">
<Option type="Map"><Option name="name" type="QString" value="${svg}"/><Option name="size" type="QString" value="4"/><Option name="size_unit" type="QString" value="MM"/></Option>
</layer></symbol></symbols></renderer-v2>
<labeling type="simple"><settings><text-style fieldName="name" isExpression="0" fontSize="10" textColor="0,51,96,255"/></settings></labeling>
</qgis>`);
  if (files[path].length>SPATIAL_LIMITS.fileBytes) throw Error('레이어 ZIP이 너무 큽니다.');
  const zipped=zipSync(files,{level:0});
  if (zipped.length>SPATIAL_LIMITS.fileBytes) throw Error('레이어 ZIP이 너무 큽니다. 큰 레이어는 지점을 나누어 반출해 주세요.');
  return zipped;
}

function readFieldZip(bytes: Uint8Array): FieldLayer | null {
  let field=false;
  try { unzipSync(bytes,{filter:file=>{ if(file.name===manifestName)field=true;return false; }}); }
  catch { return null; }
  if(!field)return null;
  const files=safelyUnzip(bytes);
  const read=(path:string)=>JSON.parse(strFromU8(files[path]));
  const manifest=read(manifestName), layer=manifest?.layer;
  if(manifest?.version!==1||manifest?.crs!=='EPSG:4326'||!layer||!fieldId(layer.id)||!validFieldSymbol(layer.symbol)
    ||typeof layer.name!=='string'||!layer.name.trim()||layer.name.length>120||typeof layer.description!=='string'||layer.description.length>1000
    ||!/^#[\da-f]{6}$/i.test(layer.color)||typeof layer.visible!=='boolean'||typeof layer.showLabels!=='boolean')throw Error('현장 레이어 설정을 확인해 주세요.');
  const collection=read(layerPath(layer.id));
  if(collection?.type!=='FeatureCollection'||!Array.isArray(collection.features)||collection.features.length>SPATIAL_LIMITS.features)throw Error('현장 지점 목록을 확인해 주세요.');
  const ids=new Set<string>();
  const points:FieldPoint[]=collection.features.map((f:Record<string,any>)=>{
    const p=f?.properties, coordinates=f?.geometry?.coordinates;
    if(f?.type!=='Feature'||f.geometry?.type!=='Point'||!fieldId(f.id)||ids.has(f.id)||!Array.isArray(coordinates)||coordinates.length!==2
      ||!fieldCoordinates(coordinates[1],coordinates[0])||typeof p?.name!=='string'||!p.name.trim()||p.name.length>120||typeof p.memo!=='string'
      ||p.memo.length>4000||!fieldDate(p.createdAt)||!fieldDate(p.updatedAt)||Date.parse(p.updatedAt)<Date.parse(p.createdAt)
      ||(p.photos!==undefined&&(!Array.isArray(p.photos)||p.photos.length>4)))throw Error('현장 지점 정보가 올바르지 않습니다.');
    const id=f.id;
    ids.add(id);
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
    return {id,name:p.name,memo:p.memo,createdAt:p.createdAt,updatedAt:p.updatedAt,lng:coordinates[0],lat:coordinates[1],photos};
  });
  return {id:layer.id,name:layer.name,description:layer.description,color:layer.color,symbol:layer.symbol,visible:layer.visible,showLabels:layer.showLabels,points};
}

export async function splitFieldLayerFiles(files: File[]) {
  const layers:FieldLayer[]=[], rest:File[]=[];
  for (const file of files) {
    if(!/\.zip$/i.test(file.name)||file.size>SPATIAL_LIMITS.fileBytes){rest.push(file);continue;}
    const layer=readFieldZip(new Uint8Array(await file.arrayBuffer()));
    if(!layer){rest.push(file);continue;}
    for(const point of layer.points)for(const blob of point.photos){
      const photo=await decodePhotoImage(blob);
      try { if(!photo.width||!photo.height||Math.max(photo.width,photo.height)>1600)throw Error('ZIP 사진의 해상도를 확인해 주세요.'); }
      finally { photo.release(); }
    }
    layers.push(layer);
  }
  return {layers,rest};
}

export function appendFieldLayers(current: FieldLayer[], incoming: FieldLayer[]) {
  const layerIds=new Set(current.map(l=>l.id)), pointIds=new Set(current.flatMap(l=>l.points.map(p=>p.id)));
  return [...current,...incoming.map(layer=>{
    const id=layerIds.has(layer.id)?crypto.randomUUID():layer.id;
    layerIds.add(id);
    const points=layer.points.map(point=>{
      const id=pointIds.has(point.id)?crypto.randomUUID():point.id;
      pointIds.add(id);
      return {...point,id};
    });
    const suffix=' (사본)';
    return {...layer,id,points,name:id===layer.id?layer.name:layer.name.slice(0,120-suffix.length)+suffix};
  })];
}
