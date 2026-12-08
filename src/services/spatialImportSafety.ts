import {unzipSync} from 'fflate';
import type {SpatialFeatureCollection} from '../types/spatialLayer.ts';
export const SPATIAL_LIMITS={fileBytes:16*1024*1024,batchBytes:32*1024*1024,expandedBytes:48*1024*1024,archiveEntries:256,features:12000,coordinates:300000,partCoordinates:120000,parts:30000,timeoutMs:45000,batchCoordinates:300000} as const;
export function inspectSpatialCollection(fc:SpatialFeatureCollection,geographic=false){
 if(!fc||fc.type!=='FeatureCollection'||!Array.isArray(fc.features)||!fc.features.length)throw Error('유효한 공간정보가 없습니다.');
 if(fc.features.length>SPATIAL_LIMITS.features)throw Error('데이터가 너무 큽니다.');let coordinates=0,parts=0;
 const depths:Record<string,number>={Point:0,MultiPoint:1,LineString:1,MultiLineString:2,Polygon:2,MultiPolygon:3};
 const visit=(value:unknown,depth:number,type:string)=>{if(!Array.isArray(value)||!value.length)throw Error('도형을 확인할 수 없습니다.');if(depth===0){if(value.length<2||value.some(n=>typeof n!=='number'||!Number.isFinite(n)))throw Error('좌표를 확인할 수 없습니다.');if(geographic&&(Math.abs(value[0])>180||Math.abs(value[1])>90))throw Error('좌표계 확인이 필요합니다.');if(++coordinates>SPATIAL_LIMITS.coordinates)throw Error('좌표가 너무 많습니다.');return;}if(depth===1){if(++parts>SPATIAL_LIMITS.parts||value.length>SPATIAL_LIMITS.partCoordinates)throw Error('도형이 너무 복잡합니다.');if((type.includes('LineString')&&value.length<2)||(type.includes('Polygon')&&value.length<3))throw Error('도형을 확인할 수 없습니다.');}for(const child of value)visit(child,depth-1,type);};
 let propertyBytes=0;const properties=(value:unknown,depth=0)=>{if(depth>12)throw Error('속성이 너무 복잡합니다.');if(typeof value==='string'){if(value.length>16384)throw Error('속성 데이터가 너무 큽니다.');propertyBytes+=value.length*2;}else if(value&&typeof value==='object'){if(Object.keys(value).length>1000)throw Error('속성 데이터가 너무 큽니다.');for(const [key,child]of Object.entries(value)){if(['__proto__','constructor','prototype'].includes(key))throw Error('지원하지 않는 속성이 있습니다.');propertyBytes+=key.length*2;properties(child,depth+1);}}if(propertyBytes>8*1024*1024)throw Error('속성 데이터가 너무 큽니다.');};
 for(const feature of fc.features){properties(feature.properties);const geometry=feature?.geometry;if(!geometry||!(geometry.type in depths))throw Error('지원하지 않는 도형이 있습니다.');visit(geometry.coordinates,depths[geometry.type],geometry.type);}
 if(coordinates*192+propertyBytes+fc.features.length*1024>64*1024*1024)throw Error('데이터가 너무 큽니다.');
 return{features:fc.features.length,coordinates,parts,propertyBytes};
}
export function safelyUnzip(bytes:Uint8Array){
 let total=0,count=0;const seen=new Set<string>();
 unzipSync(bytes,{filter:file=>{const name=file.name.normalize('NFC');if(++count>SPATIAL_LIMITS.archiveEntries||file.originalSize>SPATIAL_LIMITS.fileBytes||(total+=file.originalSize)>SPATIAL_LIMITS.expandedBytes)throw Error('압축 해제할 데이터가 너무 큽니다.');if(name.includes('\\')||name.startsWith('/')||name.split('/').some(p=>p==='..')||seen.has(name.toLowerCase()))throw Error('압축 파일 구성을 확인하세요.');seen.add(name.toLowerCase());return false;}});
 return unzipSync(bytes);
}
