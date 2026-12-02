import {useEffect,useLayoutEffect,useState} from 'react';
import {createSearchGpsRecorder} from '../services/searchGpsRecorder';
import {watchGpsPosition,type GpsFix} from '../services/gpsPositionRequest';
import {searchPlanRepository} from '../services/searchPlanRepository';
export function useSearchGpsRecorder(onFix:(fix:GpsFix)=>void,beforeWatch?:()=>void){
 const [controller]=useState(()=>createSearchGpsRecorder({repository:searchPlanRepository,isHidden:()=>document.visibilityState==='hidden',acquire:typeof navigator!=='undefined'&&navigator.locks?acquireGpsLock:undefined,watch:(success,failure)=>{beforeWatch?.();return watchGpsPosition({geolocation:typeof navigator==='undefined'?undefined:navigator.geolocation,success,failure});}}));
 useLayoutEffect(()=>controller.setOnFix(onFix),[controller,onFix]);
 useEffect(()=>{controller.revive();void controller.initialize();const hide=()=>{if(document.visibilityState==='hidden')controller.background();},leave=()=>controller.background();document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',leave);return()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',leave);controller.dispose();};},[controller]);
 return controller;
}

function acquireGpsLock():Promise<()=>void>{return new Promise((resolve,reject)=>{void navigator.locks.request('bada-search-gps-writer',{ifAvailable:true},lock=>{if(!lock){reject(Error('다른 탭에서 GPS 기록을 사용 중입니다.'));return;}return new Promise<void>(release=>resolve(release));}).catch(reject);});}
