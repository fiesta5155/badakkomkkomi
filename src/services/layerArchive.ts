import {strToU8,zipSync} from 'fflate';
import type {MapLayerConfig} from '../types/config.ts';
import type {ParsedLayerCandidate,SpatialFeatureCollection} from '../types/spatialLayer.ts';
import {inspectSpatialCollection,SPATIAL_LIMITS} from './spatialImportSafety.ts';
export const LAYER_ARCHIVE_MANIFEST='bada-layers.json';
export interface LayerArchiveEntry {path:string;order:number;layer:MapLayerConfig}
export interface LayerArchiveManifest {format:'bada-layers';version:1;crs:'EPSG:4326';layers:LayerArchiveEntry[]}
export function layerArchiveFiles(layers:readonly MapLayerConfig[],geo:Record<string,SpatialFeatureCollection>){
 if(!layers.length||layers.length>32)throw Error('반출할 레이어를 선택하세요.');const files:Record<string,Uint8Array>={},rows:LayerArchiveEntry[]=[];let total=0,coords=0;
 for(const [order,layer] of layers.entries()){const fc=geo[layer.id];if(!fc)throw Error(layer.name+': 공간정보가 없습니다.');coords+=inspectSpatialCollection(fc,true).coordinates;if(coords>SPATIAL_LIMITS.batchCoordinates)throw Error('반출할 데이터가 너무 큽니다.');const name=Array.from(layer.name.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_')).slice(0,60).join('')||'레이어';const path=String(order+1).padStart(3,'0')+'_'+name+'.geojson';const bytes=strToU8(JSON.stringify(fc));total+=bytes.length;if(bytes.length>SPATIAL_LIMITS.fileBytes||total>SPATIAL_LIMITS.batchBytes)throw Error('반출할 데이터가 너무 큽니다.');files[path]=bytes;rows.push({path,order,layer:structuredClone(layer)});}
 const manifest:LayerArchiveManifest={format:'bada-layers',version:1,crs:'EPSG:4326',layers:rows};files[LAYER_ARCHIVE_MANIFEST]=strToU8(JSON.stringify(manifest,null,2));return files;
}
export function layerArchiveZip(layers:readonly MapLayerConfig[],geo:Record<string,SpatialFeatureCollection>){return zipSync(layerArchiveFiles(layers,geo),{level:6});}
export function restoreLayerArchiveSettings(candidate:ParsedLayerCandidate,entry:LayerArchiveEntry){
 const layer=entry?.layer;if(!layer||typeof layer.name!=='string'||!layer.name.trim()||layer.name.length>200||!Number.isSafeInteger(entry.order)||entry.order<0)throw Error('레이어 설정을 확인하세요.');
 if(!/^#[0-9a-f]{6}$/i.test(layer.color))throw Error('레이어 색상을 확인하세요.');const style=layer.style;
 if(style){for(const [key,value]of Object.entries(style)){if(typeof value==='number'&&(!Number.isFinite(value)||Math.abs(value)>10000))throw Error('스타일을 확인하세요.');if((key==='strokeColor'||key==='fillColor')&&!/^#[0-9a-f]{6}$/i.test(String(value)))throw Error('스타일 색상을 확인하세요.');if(['fillOpacity','strokeOpacity'].includes(key)&&(Number(value)<0||Number(value)>1))throw Error('투명도를 확인하세요.');}}
 if(style){for(const key of ['strokeWidth','pointRadius','zIndex'])if(style[key as keyof typeof style]!==undefined&&typeof style[key as keyof typeof style]!=='number')throw Error('스타일 수치를 확인하세요.');if(style.showLabels!==undefined&&typeof style.showLabels!=='boolean'||style.labelField!==undefined&&(typeof style.labelField!=='string'||style.labelField.length>200)||!['solid','shortdash','shortdot'].includes(style.strokeDash))throw Error('라벨·선 설정을 확인하세요.');}
 const original=candidate.rawFeatureCollection??candidate.featureCollection;inspectSpatialCollection(original,true);
 return{...candidate,featureCollection:original,layerName:layer.name,archiveSettings:{name:layer.name,description:typeof layer.description==='string'?layer.description:'',color:layer.color,visible:layer.visible!==false,style:style?structuredClone(style):undefined,sourceMeta:layer.sourceMeta?structuredClone(layer.sourceMeta):undefined},archiveOrder:entry.order};
}
