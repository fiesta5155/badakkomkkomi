import {useEffect} from 'react';
import {useMap} from 'react-leaflet';
import L from 'leaflet';
import type {MapLayerConfig} from '../../types/config';
import type {SpatialFeatureCollection} from '../../types/spatialLayer';
import {bindVtsMap} from '../../services/vtsMapRenderer';
export function VtsLayerOverlay({layer,data,order}:{layer:MapLayerConfig;data:SpatialFeatureCollection;order:number}){
 const map=useMap();
 useEffect(()=>bindVtsMap({
  view:()=>{const b=map.getBounds(),size=map.getSize();return{zoom:map.getZoom(),bounds:[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],width:size.x,height:size.y};},
  project:p=>map.latLngToContainerPoint([p.lat,p.lng]),
  polygon:(feature,config)=>{const style=config.style!,pane='vts-'+config.id;if(!map.getPane(pane)){map.createPane(pane).style.pointerEvents='none';}map.getPane(pane)!.style.zIndex=String(400+(style.zIndex??15));const polygon=L.geoJSON(feature as GeoJSON.Feature,{pane,interactive:false,style:{color:style.strokeColor,weight:style.strokeWidth,opacity:style.strokeOpacity,fillColor:style.fillColor,fillOpacity:style.fillOpacity,dashArray:style.strokeDash==='shortdash'?'8 5':style.strokeDash==='shortdot'?'3 5':undefined}}).addTo(map);return()=>polygon.remove();},
  label:(point,element,zIndex)=>{const pane='vts-label-'+layer.id;if(!map.getPane(pane))map.createPane(pane).style.pointerEvents='none';map.getPane(pane)!.style.zIndex=String(400+zIndex);const marker=L.marker([point.lat,point.lng],{pane,interactive:false,keyboard:false,icon:L.divIcon({className:'vts-map-label',html:element,iconSize:[0,0],iconAnchor:[0,0]})}).addTo(map);element.style.transform='translate(-50%,-50%)';return()=>marker.remove();},
  subscribe:draw=>{map.on('moveend zoomend resize',draw);return()=>{map.off('moveend zoomend resize',draw);};},
 },{...layer,style:{...layer.style!,zIndex:order-100}},data),[map,layer,data,order]);
 return null;
}
