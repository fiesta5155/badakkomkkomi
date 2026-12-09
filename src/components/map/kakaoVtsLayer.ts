import type {KakaoMap,KakaoMapsNamespace} from '../../types/kakao';
import type {MapLayerConfig} from '../../types/config';
import type {SpatialFeatureCollection} from '../../types/spatialLayer';
import {kakaoLevelToLeafletZoom} from '../../services/kakaoMapLoader';
import {bindVtsMap} from '../../services/vtsMapRenderer';
export function bindKakaoVts(map:KakaoMap,maps:KakaoMapsNamespace,container:HTMLElement,layer:MapLayerConfig,data:SpatialFeatureCollection){return bindVtsMap({
 view:()=>{const projection=map.getProjection(),sw=projection.coordsFromContainerPoint(new maps.Point(0,container.clientHeight)),ne=projection.coordsFromContainerPoint(new maps.Point(container.clientWidth,0));return{zoom:kakaoLevelToLeafletZoom(map.getLevel()),bounds:[sw.getLng(),sw.getLat(),ne.getLng(),ne.getLat()],width:container.clientWidth,height:container.clientHeight};},
 project:p=>map.getProjection().containerPointFromCoords(new maps.LatLng(p.lat,p.lng)),
 polygon:(feature,config)=>{const s=config.style!,parts=feature.geometry.type==='MultiPolygon'?feature.geometry.coordinates:[feature.geometry.coordinates];const shapes:import('../../types/kakao').KakaoPolygon[]=parts.map((rings:number[][][])=>new maps.Polygon({map,path:rings.map(ring=>ring.map(p=>new maps.LatLng(p[1],p[0]))),strokeColor:s.strokeColor,strokeWeight:s.strokeWidth,strokeOpacity:s.strokeOpacity,strokeStyle:s.strokeDash,fillColor:s.fillColor,fillOpacity:s.fillOpacity,zIndex:s.zIndex??15}));return()=>shapes.forEach(shape=>shape.setMap(null));},
 label:(point,element,zIndex)=>{const label=new maps.CustomOverlay({map,position:new maps.LatLng(point.lat,point.lng),content:element,xAnchor:.5,yAnchor:.5,zIndex,clickable:false});return()=>label.setMap(null);},
 subscribe:draw=>{const events=['idle','zoom_changed','dragend'];events.forEach(event=>maps.event.addListener(map,event,draw));return()=>events.forEach(event=>maps.event.removeListener(map,event,draw));},
 },layer,data);}
