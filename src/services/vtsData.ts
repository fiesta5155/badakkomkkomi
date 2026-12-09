import type {SpatialFeatureCollection} from '../types/spatialLayer';
const requests=new Map<string,Promise<SpatialFeatureCollection>>();
/** Build-time converted data; runtime never imports SHP, DBF, XLSX or CRS parsers. */
export function loadVtsData(resolution:'full'|'display'){
 const url=import.meta.env.BASE_URL+'data/vts/vts.'+resolution+'.geojson';let request=requests.get(url);
 if(!request){request=fetch(url,{cache:'no-cache'}).then(async response=>{if(!response.ok)throw Error('VTS 관제구역을 불러오지 못했습니다.');const data=await response.json() as SpatialFeatureCollection;if(data.type!=='FeatureCollection'||data.features.length!==40)throw Error('VTS 관제구역 자료를 확인하세요.');return data;}).catch(error=>{requests.delete(url);throw error;});requests.set(url,request);}
 return request;
}
