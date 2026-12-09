import type {MapLayerConfig} from '../types/config';
import type {SpatialFeature,SpatialFeatureCollection} from '../types/spatialLayer';
import {loadVtsData} from './vtsData';
import {layoutVtsLabels,vtsInView,vtsLabelsVisible,vtsResolution,type VtsBounds} from './vtsLayer';
export interface VtsMapAdapter {
 view:()=>{zoom:number;bounds:VtsBounds;width:number;height:number};
 project:(point:{lat:number;lng:number})=>{x:number;y:number};
 polygon:(feature:SpatialFeature,layer:MapLayerConfig)=>()=>void;
 label:(point:{lat:number;lng:number},element:HTMLElement,zIndex:number)=>()=>void;
 subscribe:(draw:()=>void)=>()=>void;
}
export function bindVtsMap(adapter:VtsMapAdapter,layer:MapLayerConfig,full:SpatialFeatureCollection){
 let display:SpatialFeatureCollection|undefined,dead=false,frame=0,polygons:(()=>void)[]=[],texts:(()=>void)[]=[],lastGeometry='',lastLabels='';const anchors=new Map<string,{lat:number;lng:number}>();
 const clear=()=>{polygons.forEach(remove=>remove());texts.forEach(remove=>remove());polygons=[];texts=[];};
 const draw=()=>{frame=0;if(dead)return;const view=adapter.view(),data=layer.localDataOverride||vtsResolution(view.zoom)==='full'?full:display;if(!data)return;const features=vtsInView(data,view.bounds),labels=layer.style?.showLabels!==false&&vtsLabelsVisible(view.zoom)?layoutVtsLabels(features,adapter.project,view.width,view.height,layer.style?.labelField,view.bounds,anchors):[];const geometryKey=JSON.stringify([data===full,features.map(f=>f.id)]),labelKey=JSON.stringify(labels.map(l=>[l.id,l.point]));if(geometryKey!==lastGeometry){lastGeometry=geometryKey;polygons.forEach(remove=>remove());polygons=features.map(f=>adapter.polygon(f,layer));}if(labelKey===lastLabels)return;lastLabels=labelKey;texts.forEach(remove=>remove());texts=[];for(const label of labels){anchors.set(label.id,label.point);const el=document.createElement('div');el.dataset.vtsLabel=label.id;el.style.cssText='pointer-events:none;white-space:pre;text-align:center;font-family:inherit;font-size:12px;line-height:16px;font-weight:600;color:#003360;-webkit-text-stroke:2px rgba(255,255,255,.9);paint-order:stroke fill;background:none;border:0;box-shadow:none';el.textContent=label.text;texts.push(adapter.label(label.point,el,(layer.style?.zIndex??15)+5));}};
 const schedule=()=>{if(!dead&&!frame)frame=requestAnimationFrame(draw);};
 const stop=adapter.subscribe(schedule);window.addEventListener('resize',schedule);
 if(layer.localDataOverride){display=full;schedule();}else void loadVtsData('display').then(data=>{if(!dead){display=data;lastGeometry='';schedule();}}).catch(()=>{if(!dead){display=full;schedule();}});
 schedule();return()=>{dead=true;stop();window.removeEventListener('resize',schedule);if(frame)cancelAnimationFrame(frame);clear();};
}
