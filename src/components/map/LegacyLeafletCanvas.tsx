import {VtsLayerOverlay} from './VtsLayerOverlay';
import {ROUTE_LINE_STYLE,createRouteLegLabelLayout} from '../../services/routeLegLabelService';
import {SavedSearchFocus} from './SavedSearchFocus';
import type {SavedSearchMapFocus} from '../../services/searchMapFocus';
import type {SharedSearchHistory} from '../../services/sharedSearchHistoryModel';
import {SharedSearchPreviewOverlay} from './SharedSearchPreviewOverlay';
import {createPortal} from 'react-dom';
import {SearchHistoryLabels,type HistoryLabelAdapter} from './SearchHistoryLabels';
import {PerformedAreaOverlay,type PerformedMapEditor} from './PerformedAreaOverlay';
import type {HistoryGpsTrack} from '../../hooks/usePerformedSearch';


import {SEARCH_HISTORY_LAYER_ID,type SearchHistoryRenderable as SearchHistoryItem} from '../../services/searchHistory';
import type {SearchGpsRecorder} from '../../services/searchGpsRecorder';
import { calculateMobNavigation } from '../../services/mobNavigation';
import type { SearchAreaController } from '../../services/searchAreaState';
import { SearchAreaOverlay, type SearchAreaMapAdapter } from './SearchAreaOverlay';
import {bindSearchMapLayers,SEARCH_MAP_LAYERS,SEARCH_TRACK_STYLE} from './searchMapLayers';
import { buildMobMarkerSpec, buildFieldPointSpec, claimFieldPointLabel } from './mapMarkerTemplates';
import { EMPTY_MOB_MAP, type MobMapState } from '../../services/mobSupport';
import { ROCK_DOCKING_MIN_ZOOM } from '../../config/rockDocking';
import { buildRockDockingMarkerSpec } from './mapMarkerTemplates';
import { EMPTY_ROCK_POINTS, type RockMapPoint } from '../../services/rockDockingModel';
import type { WarningMapFocus } from '../../services/navigationalWarningMap';
import { buildReferencePointSpec } from './mapMarkerTemplates';
import { EMPTY_REFERENCE_POINTS, referenceLabelIds, type ReferenceMapPoint } from '../notebook/mapInformationData';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ForegroundGps } from '../../services/foregroundGps';
import { isEditableMapFeature, type SelectMapFeature } from '../../services/spatialFeatureEditing';
import type { SpatialFeatureCollection } from '../../types/spatialLayer';
import L from 'leaflet';
import {
  Circle,
  GeoJSON,
  MapContainer,
  Marker,
  Pane,
  Polyline,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import type { DockingFeature, MarkerColor } from '../../types/docking';
import type { PorpoiseRecord } from '../../types/porpoise';
import { PERMIT_LAYER_ID, type PermitMapFocus } from '../../services/activityPermitModel';
import type { MarinePort } from '../../types/port';
import type { RouteLeg, RouteWaypoint } from '../../types/route';
import type { MapLayerConfig } from '../../types/config';
import type { KakaoBaseMapType, KakaoOverlayMapType } from '../../types/kakao';
import {
  buildDockingMarkerSpec,
  buildGpsPulseSpec,
  buildNavPortPinSpec,
  buildPorpoiseSpec,
  buildRouteLegBadgeSpec,
  buildRouteWaypointSpec,
  buildWeatherPinSpec,
  getDockingMarkerLeafletZOffset,
} from './mapMarkerTemplates';

// React Leaflet does not replace a GeoJSON layer's data after mounting.
const spatialCollectionKeys = new WeakMap<object, number>();
let nextSpatialCollectionKey = 0;
function spatialCollectionKey(collection: object) {
  let key = spatialCollectionKeys.get(collection);
  if (key === undefined) {
    key = nextSpatialCollectionKey++;
    spatialCollectionKeys.set(collection, key);
  }
  return key;
}

export interface LegacyLeafletCanvasProps {
  sharedSearchPreview?:SharedSearchHistory|null;
  searchGps?: SearchGpsRecorder | null;
  searchArea?: SearchAreaController | null;
  performedEditor?:PerformedMapEditor|null;
  historyGpsTracks?:readonly HistoryGpsTrack[];
  searchEditing?: boolean;
  permitFocus?: PermitMapFocus | null;
  onSelectPermit?: (id: string) => void;
  mobState?: MobMapState;
  onMapClickForMob?: (lat: number, lng: number) => void;
  rockPoints?: readonly RockMapPoint[];
  onSelectRock?: (id: string) => void;
  warningFocus?: WarningMapFocus | null;
  onSelectHistory?: (id:string,point?:{lat:number;lng:number})=>void;
  searchHistoryItems?: readonly SearchHistoryItem[];
  savedSearchFocus?:SavedSearchMapFocus|null;
  onSelectWarning?: (id: string) => void;
  onSelectMapFeature?: SelectMapFeature;
  baseMapType: KakaoBaseMapType;
  overlayMapTypes: KakaoOverlayMapType[];
  activeMainTab: 'notebook' | 'navigation';
  navSubTab: 'route' | 'weather';

  // 3.1 꼬미의 바다수첩
  hazardPoints?: readonly ReferenceMapPoint[];
  portNamePoints?: readonly ReferenceMapPoint[];
  features: DockingFeature[];
  selectedFeature: DockingFeature | null;
  onSelectFeature: (feature: DockingFeature) => void;
  layers: MapLayerConfig[];
  geoJsonLayersData: Record<string, any>;
  showPorpoiseLayer: boolean;
  isPorpoiseAddMode: boolean;
  isReportPickMode: boolean;
  fieldPicking?: boolean;
  porpoiseRecords: PorpoiseRecord[];
  onSelectPorpoise: (record: PorpoiseRecord) => void;
  onMapClickForPorpoise: (lat: number, lng: number) => void;
  onMapClickForReport: (lat: number, lng: number) => void;

  // 3.2 바닷길 콕콕 (경로 계산 & 소규모 선착장/항포구 마커)
  routeWaypoints: RouteWaypoint[];
  routeLegs: RouteLeg[];
  portsList: MarinePort[];
  showPortMarkersOnMap: boolean;
  selectedLegIndex?: number | null;
  onSelectLeg?: (legIndex: number | null) => void;
  showDirectionArrows?: boolean;
  showLegDurationOnMap?: boolean;
  showLegDistanceOnMap?: boolean;
  routeDistanceUnit?: 'NM' | 'km';
  fitRouteBoundsTrigger?: number;
  candidatePortId?: string | null;
  onSelectRoutePort?: (portId: string) => void;
  onUpdateWaypointPos: (id: string, lat: number, lng: number) => void;
  onRemoveWaypoint?: (id: string) => void;
  onMapClickForRoute: (lat: number, lng: number) => void;

  // 3.2 바닷길 콕콕 (해상기상)
  weatherCoords: { lat: number; lng: number };
  weatherGrade: 'good' | 'moderate' | 'bad' | 'unknown';
  onUpdateWeatherCoords: (lat: number, lng: number) => void;

  // 공통
  userLocation: {
    lat: number;
    lng: number;
    accuracy?: number;
    isSimulated?: boolean;
  } | null;
  foregroundGps?: ForegroundGps;
  viewport: { lat: number; lng: number; zoom: number };
  onViewportChange: (lat: number, lng: number, zoom: number) => void;
  flyTarget: { lat: number; lng: number; zoom: number; nonce: number } | null;
  zoomStepTrigger: { delta: number; nonce: number } | null;
  isMapFocused?: boolean;
}

const DEFAULT_ZOOM = 11;

/**
 * 모듈 레벨 L.DivIcon 캐시:
 * 불필요한 DOM 마커 재생성(teardown/rebuild)을 방지하여 모바일 60fps 드래그 성능을 보장합니다.
 */
const iconCache = new Map<string, L.DivIcon>();

function getCachedDivIcon(key: string, factory: () => L.DivIcon): L.DivIcon {
  const cached = iconCache.get(key);
  if (cached) return cached;
  const created = factory();
  iconCache.set(key, created);
  return created;
}

function getDockingMarkerIcon(
  color: MarkerColor,
  pointCode: string,
  isSelected: boolean,
): L.DivIcon {
  const cacheKey = `docking:${color}:${pointCode}:${isSelected ? 1 : 0}`;
  return getCachedDivIcon(cacheKey, () => {
    const spec = buildDockingMarkerSpec(color, pointCode, isSelected);
    return L.divIcon({
      className: 'bada-custom-marker',
      html: spec.html,
      iconSize: [spec.width, spec.height],
      iconAnchor: [spec.anchorX, spec.anchorY],
    });
  });
}

function getNavPortPinIcon(
  port: MarinePort,
  showLabel: boolean,
  isCandidate = false,
): L.DivIcon {
  const isSmallBerth = port.subCategory === 'small_berth' || port.category === 'docking';
  const cacheKey = `navport:${port.id}:${isSmallBerth ? 'sb' : 'pt'}:${showLabel ? 'lbl' : 'dot'}:${isCandidate ? 'cand' : 'norm'}`;
  return getCachedDivIcon(cacheKey, () => {
    const spec = buildNavPortPinSpec(port, showLabel || isCandidate, isCandidate);
    return L.divIcon({
      className: 'bada-custom-marker',
      html: spec.html,
      iconSize: [spec.width, spec.height],
      iconAnchor: [spec.anchorX, spec.anchorY],
    });
  });
}

function getPorpoiseIcon(count: number): L.DivIcon {
  const cacheKey = `porpoise:${count}`;
  return getCachedDivIcon(cacheKey, () => {
    const spec = buildPorpoiseSpec(count);
    return L.divIcon({
      className: 'bada-custom-marker',
      html: spec.html,
      iconSize: [spec.width, spec.height],
      iconAnchor: [spec.anchorX, spec.anchorY],
    });
  });
}

function getRouteWaypointIcon(
  type: 'start' | 'waypoint' | 'end',
  label: string,
  orderIdx: number,
  waypointId?: string,
): L.DivIcon {
  const shortLabel = label.length > 12 ? `${label.slice(0, 12)}…` : label;
  const cacheKey = `wp:${type}:${orderIdx}:${shortLabel}:${waypointId ?? ''}`;
  return getCachedDivIcon(cacheKey, () => {
    const spec = buildRouteWaypointSpec(type, label, orderIdx, waypointId);
    return L.divIcon({
      className: 'bada-custom-marker',
      html: spec.html,
      iconSize: [spec.width, spec.height],
      iconAnchor: [spec.anchorX, spec.anchorY],
    });
  });
}

function getRouteLegBadgeIcon(
  durationMinutes: number,
  distanceNm: number,
  bearingDeg: number,
  cardinal: string,
  legIndex: number,
  safetyLevel: 'safe' | 'caution' | 'danger' = 'safe',
  isSelected = false,
  showDuration = true,
  showDistance = true,
  distanceUnit: 'NM' | 'km' = 'NM',
): L.DivIcon {
  const mins = Math.round(durationMinutes);
  const nmStr = distanceNm.toFixed(1);
  const cacheKey = `legbadge:${mins}:${nmStr}:${bearingDeg}:${legIndex}:${safetyLevel}:${isSelected ? 1 : 0}:${showDuration ? 1 : 0}:${showDistance ? 1 : 0}:${distanceUnit}`;
  return getCachedDivIcon(cacheKey, () => {
    const spec = buildRouteLegBadgeSpec(durationMinutes, distanceNm, bearingDeg, cardinal, {
      legIndex,
      safetyLevel,
      isSelected,
      showDuration,
      showDistance,
      distanceUnit,
    });
    return L.divIcon({
      className: 'bada-custom-marker',
      html: spec.html,
      iconSize: [spec.width, spec.height],
      iconAnchor: [spec.anchorX, spec.anchorY],
    });
  });
}

function RouteLegLabels({legs,selected,onSelect,duration,distance,unit}:{legs:RouteLeg[];selected:number|null;onSelect?: (index:number|null)=>void;duration:boolean;distance:boolean;unit:'NM'|'km'}){
 const map=useMap();
 useEffect(()=>{if(!duration&&!distance)return;
  const markers:L.Marker[]=[],rows=legs.map((leg,index)=>{const center={lat:Number.isFinite(leg.midLat)?leg.midLat:(leg.from.lat+leg.to.lat)/2,lng:Number.isFinite(leg.midLng)?leg.midLng:(leg.from.lng+leg.to.lng)/2},marker=L.marker([center.lat,center.lng],{icon:getRouteLegBadgeIcon(leg.durationMinutes,leg.distanceNm,leg.bearingDeg,leg.cardinal,index,leg.safetyLevel??'safe',selected===index,duration,distance,unit),interactive:!!onSelect,zIndexOffset:selected===index?460:420}).addTo(map);marker.on('click',event=>{event.originalEvent?.stopPropagation();onSelect?.(selected===index?null:index);});markers.push(marker);return{id:leg.id,from:leg.from,to:leg.to,center,element:marker.getElement()!.querySelector<HTMLElement>('[data-route-leg-label]')!,priority:selected===index};});
  const layout=createRouteLegLabelLayout(rows,point=>map.latLngToContainerPoint([point.lat,point.lng]),map.getContainer());map.on('moveend zoomend resize',layout.update);
  return()=>{map.off('moveend zoomend resize',layout.update);layout.destroy();markers.forEach(marker=>marker.remove());};
 },[map,legs,selected,onSelect,duration,distance,unit]);return null;
}

function getWeatherPinIcon(
  grade: 'good' | 'moderate' | 'bad' | 'unknown',
): L.DivIcon {
  const cacheKey = `weather:${grade}`;
  return getCachedDivIcon(cacheKey, () => {
    const spec = buildWeatherPinSpec(grade);
    return L.divIcon({
      className: 'bada-custom-marker',
      html: spec.html,
      iconSize: [spec.width, spec.height],
      iconAnchor: [spec.anchorX, spec.anchorY],
    });
  });
}

function getGpsPulseIcon(): L.DivIcon {
  return getCachedDivIcon('gps:pulse', () => {
    const spec = buildGpsPulseSpec();
    return L.divIcon({
      className: 'bada-custom-marker',
      html: spec.html,
      iconSize: [spec.width, spec.height],
      iconAnchor: [spec.anchorX, spec.anchorY],
    });
  });
}

function MapEventsAndCameraController({
  activeMainTab,
  navSubTab,
  isPorpoiseAddMode,
  isReportPickMode,
  onMapClickForPorpoise,
  onMapClickForReport,
  onMapClickForRoute,
  onUpdateWeatherCoords,
  onZoomChange,
  onViewportChange,
  flyTarget,
  zoomStepTrigger,
  isMapFocused,
  fitRouteBoundsTrigger,
  routeBoundsPositions,
}: {
  activeMainTab: 'notebook' | 'navigation';
  navSubTab: 'route' | 'weather';
  isPorpoiseAddMode: boolean;
  isReportPickMode: boolean;
  onMapClickForPorpoise: (lat: number, lng: number) => void;
  onMapClickForReport: (lat: number, lng: number) => void;
  onMapClickForRoute: (lat: number, lng: number) => void;
  onUpdateWeatherCoords: (lat: number, lng: number) => void;
  onZoomChange: (zoom: number) => void;
  onViewportChange: (lat: number, lng: number, zoom: number) => void;
  flyTarget: { lat: number; lng: number; zoom: number; nonce: number } | null;
  zoomStepTrigger: { delta: number; nonce: number } | null;
  isMapFocused?: boolean;
  fitRouteBoundsTrigger?: number;
  routeBoundsPositions?: [number, number][];
}) {
  const map = useMap();
  useEffect(() => {
    const resize = () => {
      const center = map.getCenter();
      const zoom = map.getZoom();
      map.invalidateSize({ pan: false, animate: false });
      map.setView(center, zoom, { animate: false });
    };
    const frame = requestAnimationFrame(resize);
    const observer = new ResizeObserver(resize);
    observer.observe(map.getContainer());
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [map, isMapFocused]);

  useMapEvents({
    zoomend() {
      const z = map.getZoom();
      const c = map.getCenter();
      onZoomChange(z);
      onViewportChange(c.lat, c.lng, z);
    },
    move() {const c=map.getCenter();onViewportChange(c.lat,c.lng,map.getZoom());},
    moveend() {
      const z = map.getZoom();
      const c = map.getCenter();
      onViewportChange(c.lat, c.lng, z);
    },
    click(e) {
      if (isMapFocused) return;
      const { lat, lng } = e.latlng;
      if (isReportPickMode) {
        onMapClickForReport(lat, lng);
        return;
      }
      if (isPorpoiseAddMode) {
        onMapClickForPorpoise(lat, lng);
        return;
      }
      if (activeMainTab === 'navigation') {
        if (navSubTab === 'route') {
          onMapClickForRoute(lat, lng);
        } else if (navSubTab === 'weather') {
          onUpdateWeatherCoords(lat, lng);
        }
      }
    },
  });

  useEffect(() => {
    if (!flyTarget) return;
    // Engine switches can mount the canvas before it has a layout size.
    // Leaflet's animated flight divides by that size and can produce NaN.
    const size = map.getSize();
    if (size.x <= 0 || size.y <= 0) {
      map.setView([flyTarget.lat, flyTarget.lng], flyTarget.zoom, { animate: false });
      return;
    }
    map.flyTo([flyTarget.lat, flyTarget.lng], flyTarget.zoom, {
      animate: true,
      duration: 0.75,
    });
  }, [flyTarget, map]);

  useEffect(() => {
    if (!zoomStepTrigger) return;
    if (zoomStepTrigger.delta > 0) {
      map.zoomIn();
    } else if (zoomStepTrigger.delta < 0) {
      map.zoomOut();
    }
  }, [zoomStepTrigger, map]);

  // Only an explicit fit request may change the route viewport.
  const lastFittedTriggerRef = useRef(fitRouteBoundsTrigger ?? 0);

  useEffect(() => {
    const triggerVal = fitRouteBoundsTrigger ?? 0;
    if (triggerVal === lastFittedTriggerRef.current) return;
    lastFittedTriggerRef.current = triggerVal;

    const isRouteNav = activeMainTab === 'navigation' && navSubTab === 'route';
    if (!isRouteNav || triggerVal <= 0 || !routeBoundsPositions || routeBoundsPositions.length < 2) return;

    try {
      const bounds = L.latLngBounds(routeBoundsPositions);
      if (bounds.isValid()) {
        map.fitBounds(bounds, {
          paddingTopLeft: [44, 96],
          paddingBottomRight: [44, 320],
          maxZoom: 14,
          animate: true,
        });
      }
    } catch {
      // ignore invalid bounds
    }
  }, [activeMainTab, navSubTab, fitRouteBoundsTrigger, routeBoundsPositions, map]);

  return null;
}

function PermitBoundsEffect({ target }: { target?: PermitMapFocus | WarningMapFocus | null }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    const height = map.getSize().y;
    map.fitBounds(target.vertices.map(p => [p.lat, p.lng] as [number, number]), {
      paddingTopLeft: [24, Math.min(160, height * .2)], paddingBottomRight: [24, Math.min(260, height * .35)], maxZoom: 17, animate: false,
    });
  }, [target, map]);
  return null;
}
// Keep Leaflet's existing marker/icon instance when only the reference clock or
// selected panel height changes. Styling, click handling and touch area stay shared.
const RockDockingMarker = memo(function RockDockingMarker({ point, onSelect }: { point: RockMapPoint; onSelect?: (id: string) => void }) {
  const spec = buildRockDockingMarkerSpec(point);
  return <Marker position={[point.lat, point.lng]} icon={L.divIcon({ className: 'rock-docking-marker', html: spec.html, iconSize: [44,44], iconAnchor: [22,22] })} zIndexOffset={230}
    eventHandlers={{ click: event => { L.DomEvent.stopPropagation(event.originalEvent); onSelect?.(point.id); } }} />;
});

function LeafletSearchGps({controller}:{controller:SearchGpsRecorder}){const map=useMap();useEffect(()=>{const pane=map.getPane('bada-search-gps')??map.createPane('bada-search-gps');pane.style.zIndex=String(SEARCH_MAP_LAYERS.actualGps);pane.style.pointerEvents='none';let previous:ReturnType<typeof controller.getDisplayTracks>|null=null;const lines:L.Polyline[]=[],update=()=>{const tracks=controller.getDisplayTracks();if(previous===tracks)return;previous=tracks;const paths=tracks.flatMap(track=>track.paths.map(path=>({track,path})));while(lines.length>paths.length)lines.pop()?.remove();paths.forEach(({track,path},i)=>{const points=path.map(p=>[p.lat,p.lng] as [number,number]),style={color:track.color,weight:2,dashArray:track.dash??undefined};if(lines[i]){lines[i].setLatLngs(points);lines[i].setStyle(style);}else lines[i]=L.polyline(points,{...style,pane:'bada-search-gps',interactive:false,className:'search-actual-gps'}).addTo(map);const node=lines[i].getElement();if(node){node.setAttribute('data-session-id',track.sessionId);node.setAttribute('data-session-label',track.label);}lines[i].bringToFront();});};const stop=controller.subscribe(update);update();return()=>{stop();lines.forEach(line=>line.remove());};},[controller,map]);return null;}
function useLeafletSearchAdapter(){const map=useMap();
  const adapter=useMemo<SearchAreaMapAdapter>(()=>({
    fitRectangle:corners=>{map.invalidateSize({pan:false});map.fitBounds(corners.map(p=>[p.lat,p.lng] as [number,number]),{animate:false,paddingTopLeft:[40,180],paddingBottomRight:[40,280],maxZoom:18});},
    project:p=>map.latLngToContainerPoint([p.lat,p.lng]),
    unproject:p=>{const point=map.containerPointToLatLng([p.x,p.y]);return{lat:point.lat,lng:point.lng};},
    subscribe:draw=>{map.on('move zoom resize viewreset',draw);return()=>{map.off('move zoom resize viewreset',draw);};},
    lock:()=>{map.stop();const handlers=[map.dragging,map.touchZoom,map.doubleClickZoom,map.scrollWheelZoom,map.boxZoom,map.keyboard];const enabled=handlers.filter(h=>h.enabled());enabled.forEach(h=>h.disable());return()=>enabled.forEach(h=>h.enable());},
    fit:plan=>{map.invalidateSize({pan:false});const dock=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--search-gps-dock-height'))||0;map.fitBounds(plan.corners.map(p=>[p.lat,p.lng] as [number,number]),{animate:false,paddingTopLeft:[38,210],paddingBottomRight:[48,Math.min(window.innerHeight*.6,Math.max(dock+60,window.innerHeight-(document.querySelector<HTMLElement>('[aria-label="수색구역 설정"]')?.getBoundingClientRect().top||window.innerHeight)+12))],maxZoom:17});},
  }),[map]);
return adapter;}
function LeafletHistoryLabels({items}:{items:readonly SearchHistoryItem[]}){const map=useMap();const adapter=useMemo<HistoryLabelAdapter>(()=>({project:p=>map.latLngToContainerPoint([p.lat,p.lng]),offset:()=>map.containerPointToLayerPoint([0,0]),size:()=>{const s=map.getSize();return{width:s.x,height:s.y};},subscribe:fn=>{map.on('move zoom resize',fn);return()=>{map.off('move zoom resize',fn);};}}),[map]);return createPortal(<SearchHistoryLabels items={items} adapter={adapter}/>,map.getPanes().tooltipPane);}
function LeafletSavedSearchFocus({request}:{request:SavedSearchMapFocus}){const adapter=useLeafletSearchAdapter();return <SavedSearchFocus request={request} adapter={adapter}/>;}
function LeafletSharedPreview({preview,items}:{preview:SharedSearchHistory;items:readonly SearchHistoryItem[]}){const adapter=useLeafletSearchAdapter();return <SharedSearchPreviewOverlay preview={preview} adapter={adapter} historyItems={items}/>;}
function LeafletPerformed({editor,tracks}:{editor:PerformedMapEditor|null;tracks:readonly HistoryGpsTrack[]}){const adapter=useLeafletSearchAdapter();return <PerformedAreaOverlay adapter={adapter} editor={editor} tracks={tracks}/>;}
function LeafletSearchArea({controller,gps}:{controller:SearchAreaController;gps?:SearchGpsRecorder|null}){
  const map=useMap();
  useEffect(()=>{
    for(const [name,order]of [['bada-search-area',SEARCH_MAP_LAYERS.area],['bada-search-plan',SEARCH_MAP_LAYERS.planned]] as const){const pane=map.getPane(name)??map.createPane(name);pane.style.zIndex=String(order);pane.style.pointerEvents='none';}
    const area=L.polygon([],{pane:'bada-search-area',interactive:false,color:'#2563eb',weight:2,fillColor:'#2563eb',fillOpacity:.06}).addTo(map);
    const outline=L.polyline([],{pane:'bada-search-plan',interactive:false,color:SEARCH_TRACK_STYLE.outline,weight:SEARCH_TRACK_STYLE.outlineWidth,dashArray:SEARCH_TRACK_STYLE.dash,lineCap:'round',lineJoin:'round',className:'search-planned-outline'}).addTo(map);
    const track=L.polyline([],{pane:'bada-search-plan',interactive:false,color:SEARCH_TRACK_STYLE.color,weight:SEARCH_TRACK_STYLE.width,dashArray:SEARCH_TRACK_STYLE.dash,lineCap:'round',lineJoin:'round',className:'search-planned-track'}).addTo(map);
    let basis:L.Marker|null=null;
    const unsubscribe=bindSearchMapLayers(controller,(plan,editing)=>{
      area.setLatLngs(plan?plan.corners.map(p=>[p.lat,p.lng] as [number,number]):[]);area.setStyle({fillOpacity:editing ? .12 : .06,dashArray:editing?'6 4':undefined});
      if(plan){const p:L.LatLngExpression=[plan.referencePoint.lat,plan.referencePoint.lng];if(basis)basis.setLatLng(p);else basis=L.marker(p,{pane:'bada-search-area',interactive:false,icon:L.divIcon({className:'search-area-reference',html:'<span style="display:block;width:12px;height:12px;color:#2563eb;font-size:18px;line-height:12px;text-align:center">+</span>',iconSize:[12,12],iconAnchor:[6,6]})}).addTo(map);}
      else{basis?.remove();basis=null;}
    },(path,color)=>{track.setStyle({color});const points=path.map(p=>[p.lat,p.lng] as [number,number]);outline.setLatLngs(points);track.setLatLngs(points);},gps);
    return()=>{unsubscribe();area.remove();outline.remove();track.remove();basis?.remove();};
  },[controller,map,gps]);
  const adapter=useLeafletSearchAdapter();
  return <SearchAreaOverlay controller={controller} adapter={adapter}/>;
}

export function LegacyLeafletCanvas({
  sharedSearchPreview=null,
  searchGps = null,
  searchArea = null, performedEditor=null, historyGpsTracks=[],
  searchEditing = false,
  permitFocus,
  onSelectPermit,
  mobState = EMPTY_MOB_MAP,
  rockPoints = EMPTY_ROCK_POINTS,
  onSelectRock,
  warningFocus,
  onSelectWarning, onSelectMapFeature, onSelectHistory, savedSearchFocus, searchHistoryItems=[],
  baseMapType,
  overlayMapTypes,
  activeMainTab,
  navSubTab,
  features,
  hazardPoints = EMPTY_REFERENCE_POINTS,
  portNamePoints = EMPTY_REFERENCE_POINTS,
  selectedFeature,
  onSelectFeature,
  layers,
  geoJsonLayersData,
  showPorpoiseLayer,
  isPorpoiseAddMode,
  isReportPickMode, fieldPicking=false,
  porpoiseRecords,
  onSelectPorpoise,
  onMapClickForPorpoise,
  onMapClickForReport,
  routeWaypoints,
  routeLegs,
  portsList,
  showPortMarkersOnMap,
  selectedLegIndex = null,
  onSelectLeg,
  showDirectionArrows: _showDirectionArrows = true,
  showLegDurationOnMap = true,
  showLegDistanceOnMap = true,
  routeDistanceUnit = 'NM',
  fitRouteBoundsTrigger = 0,
  candidatePortId = null,
  onSelectRoutePort,
  onUpdateWaypointPos,
  onRemoveWaypoint,
  onMapClickForRoute,
  weatherCoords,
  weatherGrade,
  onUpdateWeatherCoords,
  userLocation, foregroundGps,
  viewport,
  onViewportChange,
  flyTarget,
  zoomStepTrigger,
  isMapFocused,
}: LegacyLeafletCanvasProps) {
  const mapPicking=mobState.selecting||searchEditing||!!performedEditor||fieldPicking;
  const historyClick=useRef({blocked:false,onSelectHistory});
  useLayoutEffect(()=>{historyClick.current={blocked:isMapFocused||mapPicking||isPorpoiseAddMode||isReportPickMode,onSelectHistory};},[isMapFocused,mapPicking,isPorpoiseAddMode,isReportPickMode,onSelectHistory]);
  const featureClick = useRef(onSelectMapFeature);
  useLayoutEffect(() => { featureClick.current = onSelectMapFeature; }, [onSelectMapFeature]);
  const mobIcons = useMemo(() => [false,true].map(temporary => { const spec=buildMobMarkerSpec(temporary);return L.divIcon({className:'mob-map-marker',html:spec.html,iconSize:[spec.width,spec.height],iconAnchor:[spec.anchorX,spec.anchorY]}); }), []);
  const [selectedReference, setSelectedReference] = useState<string | null>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(viewport.zoom || DEFAULT_ZOOM);
  const referenceLabels = useMemo(() => referenceLabelIds(portNamePoints, currentZoom), [portNamePoints, currentZoom]);
  const initialCenter = useMemo<[number, number]>(
    () => [viewport.lat, viewport.lng],
    // 초기 마운트 시점의 viewport로만 MapContainer 초기화
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const initialZoom = useMemo<number>(
    () => viewport.zoom || DEFAULT_ZOOM,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const activeWaypointPortIds = useMemo(() => {
    const set = new Set<string>();
    for (const wp of routeWaypoints) {
      if (wp.matchedPortId) set.add(wp.matchedPortId);
    }
    return set;
  }, [routeWaypoints]);

  const polylinePositions = useMemo(() => {
    if (routeLegs.length > 0) {
      const pts: [number, number][] = [];
      for (const leg of routeLegs) {
        if (leg.pathPositions && leg.pathPositions.length >= 2) {
          pts.push(...leg.pathPositions);
        } else {
          pts.push([leg.from.lat, leg.from.lng], [leg.to.lat, leg.to.lng]);
        }
      }
      if (pts.length >= 2) return pts;
    }
    return routeWaypoints.map((wp) => [wp.lat, wp.lng] as [number, number]);
  }, [routeLegs, routeWaypoints]);

  return (
    <MapContainer
      center={initialCenter}
      zoom={initialZoom}
      minZoom={7}
      maxZoom={18}
      zoomControl={false}
      bounceAtZoomLimits={false}
      worldCopyJump={false}
      className="h-full w-full"
    >
      {baseMapType === 'skyview' || baseMapType === 'hybrid' ? (
        <TileLayer
          attribution="Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics"
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          maxZoom={18}
        />
      ) : overlayMapTypes.includes('terrain') ? (
        <TileLayer
          attribution='Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, SRTM | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a>'
          url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
          maxZoom={17}
        />
      ) : (
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
      )}

      <MapEventsAndCameraController
        activeMainTab={activeMainTab}
        navSubTab={navSubTab}
        isPorpoiseAddMode={isPorpoiseAddMode}
        isReportPickMode={isReportPickMode || mapPicking}
        onMapClickForPorpoise={onMapClickForPorpoise}
        onMapClickForReport={performedEditor ? (lat,lng)=>performedEditor.onPick({lat,lng}) : searchEditing ? (lat,lng)=>searchArea?.select(lat,lng) : mobState.selecting ? (() => {}) : onMapClickForReport}
        onMapClickForRoute={onMapClickForRoute}
        onUpdateWeatherCoords={onUpdateWeatherCoords}
        onZoomChange={setCurrentZoom}
        onViewportChange={onViewportChange}
        flyTarget={flyTarget}
        zoomStepTrigger={zoomStepTrigger}
        isMapFocused={isMapFocused}
        fitRouteBoundsTrigger={fitRouteBoundsTrigger}
        routeBoundsPositions={polylinePositions}
      />

      {!isMapFocused&&activeMainTab==='notebook'&&(performedEditor||historyGpsTracks.length>0)&&<LeafletPerformed editor={performedEditor} tracks={historyGpsTracks}/>}
      {activeMainTab==='notebook'&&savedSearchFocus&&<LeafletSavedSearchFocus request={savedSearchFocus}/>}
      {activeMainTab==='notebook'&&sharedSearchPreview&&<LeafletSharedPreview preview={sharedSearchPreview} items={searchHistoryItems}/>}
      {activeMainTab==='notebook'&&searchHistoryItems.length>0&&<LeafletHistoryLabels items={searchHistoryItems}/>}
      {searchGps&&activeMainTab==='notebook'&&<LeafletSearchGps controller={searchGps}/>}
      {searchArea && !isMapFocused && activeMainTab === 'notebook' && <LeafletSearchArea controller={searchArea} gps={searchGps}/>}
      <PermitBoundsEffect target={activeMainTab === 'notebook' ? permitFocus : null} />
      <PermitBoundsEffect target={activeMainTab === 'notebook' ? warningFocus : null} />
      {/* 1. QGIS 공간정보 레이어 (Polygon, LineString, Point 및 동적 스타일/라벨) */}
      {layers.map((layer,index) => {
        const fc: SpatialFeatureCollection | undefined = geoJsonLayersData[layer.id];
        if (!layer.visible || layer.id === 'docking' || layer.isSystemLayer || !fc) {
          return null;
        }
        if(layer.fieldSymbol&&(mapPicking||isReportPickMode||isPorpoiseAddMode))return null;
        if(layer.id==='vts')return activeMainTab==='notebook'?<VtsLayerOverlay key={layer.id} layer={layer} order={index} data={fc}/>:null;
        const ordered=activeMainTab==='notebook'&&layers.some(l=>l.id==='vts'&&l.visible);
        const isNavMode = activeMainTab === 'navigation';
        const strokeColor = layer.style?.strokeColor || layer.color || '#10b981';
        const strokeWidth =
          layer.style?.strokeWidth ?? (layer.id === 'national_park' ? 2.5 : 3);
        const baseStrokeOpacity = layer.style?.strokeOpacity ?? 0.92;
        const strokeOpacity = isNavMode ? baseStrokeOpacity * 0.45 : baseStrokeOpacity;
        const strokeDash =
          layer.style?.strokeDash ??
          (layer.id === 'protected_area' ? 'shortdash' : 'solid');
        const dashArray =
          strokeDash === 'shortdash'
            ? '8 5'
            : strokeDash === 'shortdot'
              ? '3 5'
              : undefined;
        const fillColor = layer.style?.fillColor || layer.color || '#10b981';
        const baseFillOpacity =
          layer.style?.fillOpacity ?? (layer.id === 'national_park' ? 0.08 : 0.16);
        const fillOpacity = isNavMode ? baseFillOpacity * 0.45 : baseFillOpacity;
        const pointRadius = layer.style?.pointRadius ?? 7;
        const labelField = layer.style?.labelField || 'name';
        const showLabels = layer.style?.showLabels !== false && !isNavMode;
        const featureIndexes = activeMainTab === 'notebook' ? new Map<object, number>(fc.features.map((feature, featureIndex) => [feature, featureIndex])) : null;
        const versionKey = `${activeMainTab}:${layer.id}:${layer.color}:${strokeColor}:${strokeWidth}:${strokeDash}:${fillColor}:${fillOpacity}:${pointRadius}:${labelField}:${showLabels}:${fc?.features?.length ?? 0}:${layer.sourceMeta?.dataSha256 ?? ''}`;

        const fieldLabelCells=new Set<string>();
        const rendered=(
          <GeoJSON
            key={`${versionKey}:${layer.fieldSymbol?layer.fieldSymbol+':'+currentZoom:''}:${spatialCollectionKey(fc)}:${layer.id === 'hazard' ? warningFocus?.id ?? '' : ''}${mapPicking ? ':coordinate-pick' : ''}`}
            data={fc}
            style={(feature) => ({
              color: layer.id===SEARCH_HISTORY_LAYER_ID&&feature?.properties?.historyPlanOnly?'#2563eb':strokeColor,
              weight: strokeWidth + (layer.id === 'hazard' && feature?.properties?.warningId === warningFocus?.id ? 2 : 0),
              opacity: strokeOpacity,
              fillColor: layer.id===SEARCH_HISTORY_LAYER_ID&&feature?.properties?.historyPlanOnly?'#93c5fd':fillColor,
              fillOpacity: layer.id===SEARCH_HISTORY_LAYER_ID ? feature?.properties?.historyFill??.6 : layer.id === 'hazard'
                ? feature?.geometry.type === 'Polygon'
                  ? Math.min(1, fillOpacity + (feature.properties?.warningId === warningFocus?.id ? .08 : 0))
                  : .16 // Keep the existing warning point appearance.
                : fillOpacity,
              dashArray: layer.id===SEARCH_HISTORY_LAYER_ID ? (feature?.properties?.historyPlanOnly?'6 4':undefined) : layer.id === 'hazard' && feature?.geometry.type !== 'Polygon' ? undefined : dashArray,
            })}
            pointToLayer={(feature, latlng) => {
              if(layer.fieldSymbol){
                const name=String(feature.properties?.name??'');
                const spec=buildFieldPointSpec(fillColor,name,layer.fieldSymbol,showLabels&&claimFieldPointLabel(latlng.lat,latlng.lng,currentZoom,fieldLabelCells));
                return L.marker(latlng,{title:name,alt:name,icon:L.divIcon({className:'field-point-marker',html:spec.html,iconSize:[spec.width,spec.height],iconAnchor:[spec.anchorX,spec.anchorY]})});
              }
              return L.circleMarker(latlng, {
                radius: pointRadius + (layer.id === 'hazard' && feature.properties?.warningId === warningFocus?.id ? 2 : 0),
                color: '#ffffff',
                weight: 2,
                fillColor,
                fillOpacity: 0.92,
              });
            }}
            onEachFeature={(feature, leafletLayer) => {
              if(layer.id===SEARCH_HISTORY_LAYER_ID)leafletLayer.on('click',(event:L.LeafletMouseEvent)=>{if(!historyClick.current.blocked){L.DomEvent.stopPropagation(event.originalEvent);historyClick.current.onSelectHistory?.(feature.properties?.historyId,event.latlng?{lat:event.latlng.lat,lng:event.latlng.lng}:undefined);}});
              const permit = layer.id === PERMIT_LAYER_ID;
              if (layer.id === 'hazard') leafletLayer.on('click', (event: L.LeafletMouseEvent) => {
                if (!isMapFocused && !mapPicking && !isPorpoiseAddMode && !isReportPickMode) { L.DomEvent.stopPropagation(event.originalEvent); onSelectWarning?.(feature.properties?.warningId); }
              });
              if (permit) leafletLayer.on('click', (event: L.LeafletMouseEvent) => {
                if (!isMapFocused && !mapPicking && !isPorpoiseAddMode && !isReportPickMode) { L.DomEvent.stopPropagation(event.originalEvent); onSelectPermit?.(feature.properties?.permitId); }
              });
              const featureIndex = featureIndexes?.get(feature);
              if (featureIndex !== undefined && isEditableMapFeature(layer, fc.features[featureIndex])) {
                leafletLayer.on('click', (event: L.LeafletMouseEvent) => {
                  if (historyClick.current.blocked || !featureClick.current) return;
                  L.DomEvent.stopPropagation(event.originalEvent);
                  featureClick.current({ layerId: layer.id, featureIndex });
                });
              }
              if (layer.fieldSymbol || !showLabels) return;
              const props = feature?.properties ?? {};
              const lbl =
                props[labelField] ?? props.name ?? props.명칭 ?? props.이름 ?? '';
              if (lbl) {
                const content = document.createElement('span');
                content.textContent = String(lbl);
                leafletLayer.bindTooltip(content, {
                  permanent: permit,
                  direction: permit ? 'center' : 'top',
                });
                const anchor = props.labelPoint;
                if (permit && anchor) leafletLayer.openTooltip(L.latLng(anchor.lat, anchor.lng));
              }
            }}
          />
        );
        return ordered?<Pane key={layer.id} name={'spatial-order-'+layer.id} style={{zIndex:300+index}}>{rendered}</Pane>:rendered;
      })}

      {activeMainTab === 'notebook' && !mapPicking && currentZoom >= ROCK_DOCKING_MIN_ZOOM && !isReportPickMode && !isPorpoiseAddMode && rockPoints.map(point => <RockDockingMarker key={'rock:' + point.id} point={point} onSelect={onSelectRock} />)}

      {activeMainTab === 'notebook' && !mapPicking && [...portNamePoints.map(point => ({ point, hazard: false })), ...hazardPoints.map(point => ({ point, hazard: true }))].map(({ point, hazard }) => {
        const key = (hazard ? 'hazard:' : 'port:') + point.id;
        const spec = buildReferencePointSpec(point.name, hazard || referenceLabels.has(point.id) || selectedReference === key, hazard);
        return <Marker key={key} position={[point.lat, point.lng]} icon={L.divIcon({ className: 'reference-map-point', html: spec.html, iconSize: [spec.width, spec.height], iconAnchor: [spec.anchorX, spec.anchorY] })}
          zIndexOffset={hazard ? 380 : 140} eventHandlers={{ click: event => { L.DomEvent.stopPropagation(event.originalEvent); setSelectedReference(current => current === key ? null : key); } }} />;
      })}

      {activeMainTab === 'notebook' && !mobState.previous && mobState.origin && mobState.location && calculateMobNavigation(mobState.origin,mobState.location) && <Pane name="bada-mob-link" style={{zIndex:SEARCH_MAP_LAYERS.mob}}><Polyline positions={[[mobState.origin.lat,mobState.origin.lng],[mobState.location.lat,mobState.location.lng]]} pathOptions={{color:mobState.previous?'#b45309':'#dc2626',weight:2,dashArray:'6 6',opacity:.8,interactive:false,className:'mob-connection-line'}} /></Pane>}
      {activeMainTab === 'notebook' && mobState.location && <Marker position={[mobState.location.lat,mobState.location.lng]} icon={mobIcons[0]} interactive zIndexOffset={1400} eventHandlers={{click:()=>mobState.onMarkerClick?.()}}/>}

      {/* 2. [3.1 꼬미의 바다수첩] 갯바위 접안 및 소규모 선착장 마커 */}
      {activeMainTab === 'notebook' &&
        !mapPicking && layers.find((l) => l.id === 'docking')?.visible !== false &&
        features.map((feature) => {
          const [lng, lat] = feature.geometry.coordinates;
          const isSelected =
            selectedFeature?.properties.id === feature.properties.id;
          const icon = getDockingMarkerIcon(
            feature.properties.color,
            feature.properties.id,
            isSelected,
          );

          return (
            <Marker
              key={feature.properties.id}
              position={[lat, lng]}
              icon={icon}
              zIndexOffset={getDockingMarkerLeafletZOffset(
                feature.properties.color,
                isSelected,
              )}
              eventHandlers={{
                click: () => onSelectFeature(feature),
              }}
            />
          );
        })}

      {/* 3. [3.1 꼬미의 바다수첩] 개인 상괭이 관찰기록 마커 */}
      {activeMainTab === 'notebook' &&
        !mapPicking && showPorpoiseLayer &&
        porpoiseRecords.map((record) => (
          <Marker
            key={record.id}
            position={[record.lat, record.lng]}
            icon={getPorpoiseIcon(record.count)}
            eventHandlers={{
              click: () => onSelectPorpoise(record),
            }}
          />
        ))}

      {/* 4. [3.2 바닷길 콕콕 - 시간계산기] */}
      {activeMainTab === 'navigation' && navSubTab === 'route' && (
        <>
          {showPortMarkersOnMap &&
            portsList
              .filter((port) => !activeWaypointPortIds.has(port.id))
              .map((port) => {
                const isCandidate = candidatePortId === port.id;
                return (
                  <Marker
                    key={`nav-port-${port.id}`}
                    position={[port.lat, port.lng]}
                    icon={getNavPortPinIcon(port, currentZoom >= 13, isCandidate)}
                    zIndexOffset={isCandidate ? 620 : 150}
                    eventHandlers={{
                      click: (e) => {
                        e.originalEvent?.stopPropagation();
                        if (onSelectRoutePort) {
                          onSelectRoutePort(port.id);
                        } else {
                          onMapClickForRoute(port.lat, port.lng);
                        }
                      },
                    }}
                  />
                );
              })}

          {routeLegs.map(leg=>{const points:[number,number][]=leg.pathPositions&&leg.pathPositions.length>=2?leg.pathPositions:[[leg.from.lat,leg.from.lng],[leg.to.lat,leg.to.lng]];return <span key={'leg-poly-group-'+leg.id}><Polyline positions={points} pathOptions={{color:ROUTE_LINE_STYLE.outline,weight:ROUTE_LINE_STYLE.outlineWidth,opacity:ROUTE_LINE_STYLE.outlineOpacity,lineCap:'round',interactive:false}}/><Polyline positions={points} pathOptions={{color:ROUTE_LINE_STYLE.color,weight:ROUTE_LINE_STYLE.width,opacity:1,lineCap:'round',interactive:false}}/></span>;})}
          <RouteLegLabels legs={routeLegs} selected={selectedLegIndex} onSelect={onSelectLeg} duration={showLegDurationOnMap} distance={showLegDistanceOnMap} unit={routeDistanceUnit}/>

          {routeWaypoints.map((wp, idx) => (
            <Marker
              key={wp.id}
              position={[wp.lat, wp.lng]}
              icon={getRouteWaypointIcon(wp.type, wp.name, idx, wp.id)}
              draggable={!isMapFocused}
              zIndexOffset={700}
              eventHandlers={{
                click: (e) => {
                  if (isMapFocused) return;
                  e.originalEvent?.stopPropagation();
                  const origTarget = e.originalEvent?.target as HTMLElement | null;
                  const removeBtn = origTarget?.closest(
                    '[data-remove-waypoint-id]',
                  ) as HTMLElement | null;
                  if (removeBtn && onRemoveWaypoint) {
                    onRemoveWaypoint(wp.id);
                    return;
                  }
                  if (wp.matchedPortId && onSelectRoutePort) {
                    onSelectRoutePort(wp.matchedPortId);
                  } else {
                    onMapClickForRoute(wp.lat, wp.lng);
                  }
                },
                dragend: (e) => {
                  if (isMapFocused) { e.target.setLatLng([wp.lat, wp.lng]); return; }
                  const latlng = e.target.getLatLng();
                  onUpdateWaypointPos(wp.id, latlng.lat, latlng.lng);
                },
              }}
            />
          ))}
        </>
      )}

      {/* 5. [3.2 바닷길 콕콕 - 해상기상] 3단계 신호등 드래그 마커 */}
      {activeMainTab === 'navigation' && navSubTab === 'weather' && (
        <Marker
          position={[weatherCoords.lat, weatherCoords.lng]}
          icon={getWeatherPinIcon(weatherGrade)}
          draggable={!isMapFocused}
          zIndexOffset={800}
          eventHandlers={{
            dragend: (e) => {
              if (isMapFocused) { e.target.setLatLng([weatherCoords.lat, weatherCoords.lng]); return; }
              const latlng = e.target.getLatLng();
              onUpdateWeatherCoords(latlng.lat, latlng.lng);
            },
          }}
        />
      )}

      {foregroundGps ? <LeafletForegroundGps gps={foregroundGps} /> : <GpsMarker location={userLocation} />}
    </MapContainer>
  );
}

function LeafletForegroundGps({ gps }: { gps: ForegroundGps }) {
  return <GpsMarker location={useSyncExternalStore(gps.subscribe, gps.getSnapshot)} />;
}

const gpsCircleStyle = { color: '#38bdf8', fillColor: '#0ea5e9', fillOpacity: 0.14, weight: 1.5 };
function GpsMarker({ location }: { location: LegacyLeafletCanvasProps['userLocation'] }) {
  const gpsPulseIcon = useMemo(() => getGpsPulseIcon(), []);
  if (!location) return null;
  const position: [number, number] = [location.lat, location.lng];
  return <>
    <Circle center={position} radius={location.accuracy ?? 120} pathOptions={gpsCircleStyle} />
    <Marker position={position} icon={gpsPulseIcon} zIndexOffset={1000} interactive={false} keyboard={false} />
  </>;
}
