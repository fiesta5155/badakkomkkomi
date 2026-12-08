import type {KakaoCustomOverlay,KakaoMap,KakaoMapsNamespace} from '../../types/kakao';
import type {SearchAreaController} from '../../services/searchAreaState';
import type {SearchCoordinate,SearchPlan} from '../../services/searchAreaGeometry';
import {bindSearchMapLayers,KAKAO_SEARCH_MAP_LAYERS,SEARCH_TRACK_STYLE} from './searchMapLayers';

// Native CustomOverlay hosts put geographic SVG paint BELOW native GPS/MOB
// overlays. All content is pointer-transparent, preserving underlying warning,
// permit and marker hit tests; editing hit targets remain in SearchAreaOverlay.
export function bindKakaoSearchLayers(sdk:KakaoMapsNamespace,map:KakaoMap,controller:SearchAreaController,container:HTMLElement|null,gps?:import('../../services/searchGpsRecorder').SearchGpsRecorder|null){
  const ns='http://www.w3.org/2000/svg';
  const host=(layer:'area'|'planned')=>{const div=document.createElement('div');div.dataset.searchLayer=layer;div.style.cssText='pointer-events:none;position:relative;width:0;height:0';const svg=document.createElementNS(ns,'svg');svg.setAttribute('width','1');svg.setAttribute('height','1');svg.setAttribute('aria-hidden','true');svg.style.cssText='pointer-events:none;overflow:visible;position:absolute;left:0;top:0';div.append(svg);return{div,svg};};
  const areaHost=host('area'),pathHost=host('planned');
  const polygon=document.createElementNS(ns,'polygon');polygon.setAttribute('stroke','#2563eb');polygon.setAttribute('stroke-width','2');polygon.setAttribute('fill','#2563eb');areaHost.svg.append(polygon);
  const basis=document.createElementNS(ns,'path');basis.setAttribute('d','M-6 0h12M0-6v12');basis.setAttribute('stroke','#2563eb');basis.setAttribute('stroke-width','2');areaHost.svg.append(basis);
  for(const [name,color,width]of [['outline',SEARCH_TRACK_STYLE.outline,SEARCH_TRACK_STYLE.outlineWidth],['track',SEARCH_TRACK_STYLE.color,SEARCH_TRACK_STYLE.width]] as const){const line=document.createElementNS(ns,'polyline');line.dataset.searchPlanned=name;line.setAttribute('fill','none');line.setAttribute('stroke',color);line.setAttribute('stroke-width',String(width));line.setAttribute('stroke-dasharray',SEARCH_TRACK_STYLE.dash);line.setAttribute('stroke-linecap','round');line.setAttribute('stroke-linejoin','round');pathHost.svg.append(line);}
  let areaOverlay:KakaoCustomOverlay|null=null,pathOverlay:KakaoCustomOverlay|null=null,area:SearchPlan|null=null,path:readonly SearchCoordinate[]=[],frame=0;
  const attribute=(element:Element,key:string,value:string)=>{if(element.getAttribute(key)!==value)element.setAttribute(key,value);};
  const draw=()=>{
    frame=0;if(!area)return;
    // Keep the zero-size host in the viewport so an off-screen AREA centre
    // cannot cause an SDK overlay to cull a track still crossing the screen.
    const position=map.getCenter();areaOverlay?.setPosition(position);pathOverlay?.setPosition(position);
    const projection=map.getProjection(),anchor=projection.containerPointFromCoords(position);
    const project=(points:readonly SearchCoordinate[])=>points.map(p=>{const q=projection.containerPointFromCoords(new sdk.LatLng(p.lat,p.lng));return`${q.x-anchor.x},${q.y-anchor.y}`;}).join(' ');
    attribute(polygon,'points',project(area.corners));
    const reference=projection.containerPointFromCoords(new sdk.LatLng(area.referencePoint.lat,area.referencePoint.lng));
    attribute(basis,'transform',`translate(${reference.x-anchor.x} ${reference.y-anchor.y})`);
    const points=project(path);pathHost.svg.querySelectorAll('polyline').forEach(line=>attribute(line,'points',points));
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(draw);};
  const unsubscribe=bindSearchMapLayers(controller,(plan,editing)=>{
    area=plan;
    if(!plan){areaOverlay?.setMap(null);areaOverlay=null;schedule();return;}
    const position=map.getCenter();
    if(areaOverlay)areaOverlay.setPosition(position);else areaOverlay=new sdk.CustomOverlay({map,position,content:areaHost.div,xAnchor:0,yAnchor:0,zIndex:KAKAO_SEARCH_MAP_LAYERS.area,clickable:false});
    attribute(polygon,'fill-opacity',String(editing ? .12 : .06));attribute(polygon,'stroke-dasharray',editing?'6 4':'none');
    pathOverlay?.setPosition(position);schedule();
  },(points,color)=>{
    pathHost.svg.querySelector('[data-search-planned="track"]')?.setAttribute('stroke',color);
    path=points;
    if(!area||path.length<2){pathOverlay?.setMap(null);pathOverlay=null;return;}
    const position=map.getCenter();
    if(pathOverlay)pathOverlay.setPosition(position);else pathOverlay=new sdk.CustomOverlay({map,position,content:pathHost.div,xAnchor:0,yAnchor:0,zIndex:KAKAO_SEARCH_MAP_LAYERS.planned,clickable:false});schedule();
  },gps);
  const events=['bounds_changed','zoom_changed','idle'];events.forEach(name=>sdk.event.addListener(map,name,schedule));
  const observer=new ResizeObserver(schedule);if(container)observer.observe(container);
  return()=>{unsubscribe();if(frame)cancelAnimationFrame(frame);observer.disconnect();events.forEach(name=>sdk.event.removeListener(map,name,schedule));areaOverlay?.setMap(null);pathOverlay?.setMap(null);};
}

export function bindKakaoGpsLayers(sdk:KakaoMapsNamespace,map:KakaoMap,controller:import('../../services/searchGpsRecorder').SearchGpsRecorder){
 const ns='http://www.w3.org/2000/svg',host=document.createElement('div'),svg=document.createElementNS(ns,'svg');host.dataset.searchLayer='actual-gps';host.style.cssText='pointer-events:none;position:relative;width:0;height:0';svg.style.cssText='pointer-events:none;overflow:visible;position:absolute';svg.setAttribute('width','1');svg.setAttribute('height','1');host.append(svg);
 let overlay:KakaoCustomOverlay|null=null,paths:{sessionId:string;label:string;color:string;dash:string|null;points:{lat:number;lng:number}[]}[]|null=null,previous:ReturnType<typeof controller.getDisplayTracks>|null=null,frame=0;
 const draw=()=>{frame=0;if(!overlay||!paths)return;const position=map.getCenter();overlay.setPosition(position);const projection=map.getProjection(),anchor=projection.containerPointFromCoords(position);svg.querySelectorAll('polyline').forEach((line,i)=>line.setAttribute('points',paths![i].points.map(p=>{const q=projection.containerPointFromCoords(new sdk.LatLng(p.lat,p.lng));return(q.x-anchor.x)+','+(q.y-anchor.y);}).join(' ')));};
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(draw);};
 const update=()=>{const next=controller.getDisplayTracks();if(previous===next)return;previous=next;paths=next.flatMap(track=>track.paths.map(points=>({sessionId:track.sessionId,label:track.label,color:track.color,dash:track.dash,points})));while(svg.childElementCount>paths.length)svg.lastElementChild?.remove();while(svg.childElementCount<paths.length){const line=document.createElementNS(ns,'polyline');line.setAttribute('fill','none');line.setAttribute('stroke','#E53935');line.setAttribute('stroke-width','2');svg.append(line);}svg.querySelectorAll('polyline').forEach((line,i)=>{line.setAttribute('stroke',paths![i].color);if(paths![i].dash)line.setAttribute('stroke-dasharray',paths![i].dash!);else line.removeAttribute('stroke-dasharray');line.dataset.sessionId=paths![i].sessionId;line.dataset.sessionLabel=paths![i].label;});if(paths.length){overlay??=new sdk.CustomOverlay({map,position:map.getCenter(),content:host,xAnchor:0,yAnchor:0,zIndex:KAKAO_SEARCH_MAP_LAYERS.actualGps,clickable:false});schedule();}else{overlay?.setMap(null);overlay=null;}};
 const unsubscribe=controller.subscribe(update);update();const events=['bounds_changed','zoom_changed','idle'];events.forEach(name=>sdk.event.addListener(map,name,schedule));return()=>{unsubscribe();if(frame)cancelAnimationFrame(frame);events.forEach(name=>sdk.event.removeListener(map,name,schedule));overlay?.setMap(null);};
}
