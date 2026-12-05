import {useEffect,useState,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import type {KakaoMap,KakaoMapsNamespace} from '../../types/kakao';
import type {SearchHistoryRenderable as SearchHistoryItem} from '../../services/searchHistory';
import {SearchHistoryLabels,type HistoryLabelAdapter} from './SearchHistoryLabels';
export function KakaoHistoryLabels({items,sdk,mapRef,containerRef}:{items:readonly SearchHistoryItem[];sdk:KakaoMapsNamespace;mapRef:RefObject<KakaoMap|null>;containerRef:RefObject<HTMLDivElement|null>}){
 const [host]=useState(()=>{const d=document.createElement('div');d.dataset.searchHistoryHost='';d.style.cssText='width:0;height:0;pointer-events:none';return d;}),[adapter,setAdapter]=useState<HistoryLabelAdapter|null>(null);
 useEffect(()=>{let frame=0,stop=()=>{};const attach=()=>{const map=mapRef.current,container=containerRef.current;if(!map||!container){frame=requestAnimationFrame(attach);return;}const overlay=new sdk.CustomOverlay({map,content:host,position:map.getCenter(),zIndex:25,clickable:false,xAnchor:0,yAnchor:0});setAdapter({project:p=>map.getProjection().containerPointFromCoords(new sdk.LatLng(p.lat,p.lng)),offset:()=>({x:-container.clientWidth/2,y:-container.clientHeight/2}),size:()=>({width:container.clientWidth,height:container.clientHeight}),subscribe:fn=>{const changed=()=>{overlay.setPosition(map.getCenter());fn();};for(const key of ['bounds_changed','zoom_changed'])sdk.event.addListener(map,key,changed);return()=>{for(const key of ['bounds_changed','zoom_changed'])sdk.event.removeListener(map,key,changed);};}});stop=()=>overlay.setMap(null);};frame=requestAnimationFrame(attach);return()=>{cancelAnimationFrame(frame);stop();};},[sdk,host,mapRef,containerRef]);
 return adapter?createPortal(<SearchHistoryLabels items={items} adapter={adapter}/>,host):null;
}
