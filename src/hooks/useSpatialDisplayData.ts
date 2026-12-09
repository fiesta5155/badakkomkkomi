import {useEffect,useState,useMemo} from 'react';
import type {SpatialFeatureCollection} from '../types/spatialLayer';
import {runSpatialJob,spatialDisplayCache as cache} from '../services/spatialWorkerClient';
const empty:SpatialFeatureCollection={type:'FeatureCollection',features:[]},failed=new WeakSet<SpatialFeatureCollection>();
const official=(id:string)=>['national_park','protected_area','docking','vts'].includes(id);
export function useSpatialDisplayData(source:Record<string,SpatialFeatureCollection>){
 const [revision,update]=useState(0);
 useEffect(()=>{const controller=new AbortController();void(async()=>{for(const [id,data]of Object.entries(source)){if(controller.signal.aborted)return;if(!data||!Array.isArray(data.features)||cache.has(data)||official(id))continue;if(!data.features.length){cache.set(data,data);continue;}try{const display=await runSpatialJob<SpatialFeatureCollection>({kind:'display',data},{signal:controller.signal});cache.set(data,display);if(!controller.signal.aborted)update(n=>n+1);}catch{if(!controller.signal.aborted){cache.set(data,empty);failed.add(data);update(n=>n+1);}}}})();return()=>controller.abort();},[source]);
 return useMemo(()=>({revision,data:Object.fromEntries(Object.entries(source).map(([id,data])=>[id,!data||!Array.isArray(data.features)?empty:official(id)?data:cache.get(data)??empty])),errors:Object.entries(source).filter(([,data])=>!data||!Array.isArray(data.features)||failed.has(data)).map(([id])=>id)}),[source,revision]);
}
