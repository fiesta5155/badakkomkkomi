import {bindKakaoVts} from './kakaoVtsLayer';
import {ROUTE_LINE_STYLE,createRouteLegLabelLayout,type RouteLegLabelElement} from '../../services/routeLegLabelService';
import {SavedSearchFocus} from './SavedSearchFocus';
import type {SavedSearchMapFocus} from '../../services/searchMapFocus';
import type {SharedSearchHistory} from '../../services/sharedSearchHistoryModel';
import {SharedSearchPreviewOverlay} from './SharedSearchPreviewOverlay';
import {KakaoHistoryLabels} from './KakaoHistoryLabels';
import {PerformedAreaOverlay,type PerformedMapEditor} from './PerformedAreaOverlay';
import type {HistoryGpsTrack} from '../../hooks/usePerformedSearch';

import {SEARCH_HISTORY_LAYER_ID,type SearchHistoryRenderable as SearchHistoryItem} from '../../services/searchHistory';
import type {SearchGpsRecorder} from '../../services/searchGpsRecorder';
import type { ForegroundGps } from '../../services/foregroundGps';
import { calculateMobNavigation } from '../../services/mobNavigation';
import type { SearchAreaController } from '../../services/searchAreaState';
import { SearchAreaOverlay, type SearchAreaMapAdapter } from './SearchAreaOverlay';
import {bindKakaoSearchLayers,bindKakaoGpsLayers} from './kakaoSearchLayers';
import { buildMobMarkerSpec } from './mapMarkerTemplates';
import { EMPTY_MOB_MAP, type MobMapState } from '../../services/mobSupport';
import { ROCK_DOCKING_MIN_ZOOM } from '../../config/rockDocking';
import { buildRockDockingMarkerSpec } from './mapMarkerTemplates';
import { EMPTY_ROCK_POINTS, type RockMapPoint } from '../../services/rockDockingModel';
import type { WarningMapFocus } from '../../services/navigationalWarningMap';
import { buildReferencePointSpec } from './mapMarkerTemplates';
import { EMPTY_REFERENCE_POINTS, referenceLabelIds, type ReferenceMapPoint } from '../notebook/mapInformationData';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isEditableMapFeature, type SelectMapFeature } from '../../services/spatialFeatureEditing';
import type { DockingFeature } from '../../types/docking';
import type { PorpoiseRecord } from '../../types/porpoise';
import { PERMIT_LAYER_ID, type PermitMapFocus } from '../../services/activityPermitModel';
import type { MarinePort } from '../../types/port';
import type { RouteLeg, RouteWaypoint } from '../../types/route';
import type { MapLayerConfig } from '../../types/config';
import type {
  KakaoBaseMapType,
  KakaoCircle,
  KakaoCustomOverlay,
  KakaoLatLng,
  KakaoMap,
  KakaoMapsNamespace,
  KakaoMouseEvent,
  KakaoOverlayMapType,
  KakaoPolygon,
  KakaoPolyline,
} from '../../types/kakao';
import {
  kakaoLevelToLeafletZoom,
  leafletZoomToKakaoLevel,
} from '../../services/kakaoMapLoader';
import {
  buildDockingMarkerSpec,
  buildGpsPulseSpec,
  buildNavPortPinSpec,
  buildPorpoiseSpec,
  buildRouteLegBadgeSpec,
  buildRouteWaypointSpec,
  buildSpatialLayerLabelSpec,
  buildSpatialLayerPointSpec, buildFieldPointSpec, claimFieldPointLabel,
  buildWeatherPinSpec,
  getDockingMarkerZIndex,
  type MarkerTemplateSpec,
} from './mapMarkerTemplates';

export interface KakaoMapCanvasProps {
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
  kakaoMaps: KakaoMapsNamespace;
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
  onMapClickForRoadview: (lat: number, lng: number) => void;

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

const DEFAULT_LEAFLET_ZOOM = 11;

/**
 * 마커 HTML 문자열을 실제 DOM Element로 변환하고,
 * 클릭/포인터 이벤트가 하단 Kakao Map으로 전파(버블링)되는 것을 차단하는 헬퍼
 */
function createOverlayElement(
  kakaoMaps: KakaoMapsNamespace,
  spec: MarkerTemplateSpec,
  onClick?: () => void,
): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = spec.html.trim();
  const el = (wrapper.firstElementChild as HTMLElement) ?? wrapper;

  const stopMapPropagation = (e: Event) => {
    e.stopPropagation();
    try {
      kakaoMaps.event.preventMap();
    } catch {
      // ignore if outside map event loop
    }
  };

  if (onClick) {
    let downX = 0;
    let downY = 0;
    let pointerMoved = false;

    el.addEventListener('pointerdown', (e: PointerEvent) => {
      stopMapPropagation(e);
      downX = e.clientX;
      downY = e.clientY;
      pointerMoved = false;
    });
    el.addEventListener('pointermove', (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 4) {
        pointerMoved = true;
      }
    });
    el.addEventListener('mousedown', stopMapPropagation);
    el.addEventListener('touchstart', stopMapPropagation, { passive: true });
    el.addEventListener('click', (e) => {
      stopMapPropagation(e);
      if (pointerMoved) {
        pointerMoved = false;
        return;
      }
      onClick();
    });
  }

  return el;
}

/**
 * Kakao CustomOverlay에 포인터 캡처 기반 60fps 드래그(Pointer-Capture Drag)를 부여하는 헬퍼
 * - modern-web-guidance (drag) 준수:
 *   1) 마커 내부 인터랙티브 버튼([data-remove-waypoint-id] 취소 버튼 등) 클릭 시 드래그 진입 차단 및 즉시 취소 콜백 실행
 *   2) 포인터 이동 거리 4px 초과(Math.hypot > 4) 시에만 실제 드래그 상태로 전환하여 단순 탭 시 불필요한 onDragEnd 오발화 원천 차단
 */
function attachDraggableToCustomOverlay(
  kakaoMaps: KakaoMapsNamespace,
  map: KakaoMap,
  containerEl: HTMLElement,
  overlay: KakaoCustomOverlay,
  el: HTMLElement,
  onDragEnd: (lat: number, lng: number) => void,
  onRemoveWaypoint?: (id: string) => void,
  onClickWithoutDrag?: () => void,
  canEdit: () => boolean = () => true,
): void {
  let isPointerDown = false;
  let hasMoved = false;
  let suppressNextClick = false;
  let startX = 0;
  let startY = 0;
  let activePointerId: number | null = null;
  let initialPosition: KakaoLatLng | null = null;

  el.style.touchAction = canEdit() ? 'none' : 'auto';
  el.style.cursor = canEdit() ? 'grab' : '';

  const stopBubble = (e: Event) => {
    e.stopPropagation();
    try {
      kakaoMaps.event.preventMap();
    } catch {
      // ignore
    }
  };

  el.addEventListener('mousedown', (event) => { if (canEdit()) stopBubble(event); });
  el.addEventListener('touchstart', (event) => { if (canEdit()) stopBubble(event); }, { passive: true });
  el.addEventListener('click', (e: MouseEvent) => {
    if (!canEdit()) return;
    stopBubble(e);
    const target = e.target as HTMLElement | null;
    const removeBtn = target?.closest('[data-remove-waypoint-id]') as HTMLElement | null;
    if (removeBtn && onRemoveWaypoint) {
      const wpId = removeBtn.getAttribute('data-remove-waypoint-id');
      if (wpId) {
        onRemoveWaypoint(wpId);
      }
      return;
    }
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    if (onClickWithoutDrag) {
      onClickWithoutDrag();
    }
  });

  el.addEventListener('pointerdown', (e: PointerEvent) => {
    if (!canEdit()) return;
    stopBubble(e);
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select, textarea, a, [data-remove-waypoint-id]')) {
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') {
      return;
    }
    isPointerDown = true;
    hasMoved = false;
    suppressNextClick = false;
    startX = e.clientX;
    startY = e.clientY;
    activePointerId = e.pointerId;
    initialPosition = overlay.getPosition();
    map.setDraggable(false);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
  });

  el.addEventListener('pointermove', (e: PointerEvent) => {
    if (!isPointerDown || e.pointerId !== activePointerId) return;
    if (!canEdit()) return;
    stopBubble(e);

    if (!hasMoved) {
      const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (dist <= 4) return;
      hasMoved = true;
      suppressNextClick = true;
      el.style.cursor = 'grabbing';
    }

    const rect = containerEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const proj = map.getProjection();
    if (!proj) return;
    const nextLatLng = proj.coordsFromContainerPoint(new kakaoMaps.Point(x, y));
    if (nextLatLng) {
      overlay.setPosition(nextLatLng);
    }
  });

  const finishDrag = (e: PointerEvent) => {
    if (!isPointerDown || e.pointerId !== activePointerId) return;
    stopBubble(e);
    const didMove = hasMoved;
    const isCancelled = e.type === 'pointercancel' || !canEdit();
    isPointerDown = false;
    hasMoved = false;
    activePointerId = null;
    el.style.cursor = 'grab';
    map.setDraggable(true);

    try {
      if (el.hasPointerCapture(e.pointerId)) {
        el.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (isCancelled) {
      if (initialPosition) {
        overlay.setPosition(initialPosition);
      }
      initialPosition = null;
      return;
    }

    initialPosition = null;
    if (didMove) {
      const finalPos = overlay.getPosition();
      onDragEnd(finalPos.getLat(), finalPos.getLng());
    }
  };

  el.addEventListener('pointerup', finishDrag);
  el.addEventListener('pointercancel', finishDrag);
}

interface ParsedKakaoLayerPrimitives {
  polygons: { rings: KakaoLatLng[][]; featureIndex: number; label?: string; center?: KakaoLatLng; permitId?: string; warningId?: string;historyId?:string;historyPlanOnly?:boolean;historyFill?:number }[];
  polylines: { path: KakaoLatLng[]; featureIndex: number; label?: string; center?: KakaoLatLng }[];
  points: { position: KakaoLatLng; featureIndex: number; label: string; warningId?: string }[];
}

/**
 * GeoJSON FeatureCollection 내의 모든 도형(Polygon, MultiPolygon, LineString, MultiLineString, Point, MultiPoint)을
 * Kakao Map 프리미티브 배열로 파싱하는 헬퍼
 */
function parseGeoJsonToKakaoPrimitives(
  kakaoMaps: KakaoMapsNamespace,
  geojson: any,
  labelField = 'name',
  permit = false,
  warning = false,
  history = false,
): ParsedKakaoLayerPrimitives {
  const result: ParsedKakaoLayerPrimitives = {
    polygons: [],
    polylines: [],
    points: [],
  };
  if (!geojson || !Array.isArray(geojson.features)) return result;

  const convertCoords = (coords: number[][]): KakaoLatLng[] =>
    coords
      .filter((pt) => Array.isArray(pt) && pt.length >= 2)
      .map(([lng, lat]) => new kakaoMaps.LatLng(lat, lng));

  const computeCenter = (pts: KakaoLatLng[]): KakaoLatLng | undefined => {
    if (pts.length === 0) return undefined;
    let sumLat = 0;
    let sumLng = 0;
    for (const p of pts) {
      sumLat += p.getLat();
      sumLng += p.getLng();
    }
    return new kakaoMaps.LatLng(sumLat / pts.length, sumLng / pts.length);
  };

  for (const [featureIndex, feature] of geojson.features.entries()) {
    const geom = feature?.geometry;
    if (!geom) continue;
    const props = feature?.properties ?? {};
    const rawLabel =
      props[labelField] ?? props.name ?? props.명칭 ?? props.이름 ?? props.id ?? '';
    const labelStr = rawLabel ? String(rawLabel) : '';

    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      const rings = geom.coordinates.map(convertCoords).filter((r: KakaoLatLng[]) => r.length >= 3);
      if (rings.length > 0) {
        result.polygons.push({
          rings,
          featureIndex,
          label: labelStr,
          center: permit && props.labelPoint ? new kakaoMaps.LatLng(props.labelPoint.lat, props.labelPoint.lng) : computeCenter(rings[0]),
          permitId: permit ? props.permitId : undefined,
          warningId: warning ? props.warningId : undefined, historyId:history?props.historyId:undefined,historyPlanOnly:history?props.historyPlanOnly:undefined,historyFill:history?props.historyFill:undefined,
        });
      }
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
      for (const polyCoords of geom.coordinates) {
        if (Array.isArray(polyCoords)) {
          const rings = polyCoords.map(convertCoords).filter((r: KakaoLatLng[]) => r.length >= 3);
          if (rings.length > 0) {
            result.polygons.push({
              rings,
              featureIndex,
              label: labelStr,
              center: computeCenter(rings[0]),
            });
          }
        }
      }
    } else if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
      const path = convertCoords(geom.coordinates);
      if (path.length >= 2) {
        result.polylines.push({
          path,
          featureIndex,
          label: labelStr,
          center: path[Math.floor(path.length / 2)],
        });
      }
    } else if (geom.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
      for (const lineCoords of geom.coordinates) {
        if (Array.isArray(lineCoords)) {
          const path = convertCoords(lineCoords);
          if (path.length >= 2) {
            result.polylines.push({
              path,
          featureIndex,
              label: labelStr,
              center: path[Math.floor(path.length / 2)],
            });
          }
        }
      }
    } else if (geom.type === 'Point' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
      const [lng, lat] = geom.coordinates;
      result.points.push({
        position: new kakaoMaps.LatLng(lat, lng),
        featureIndex,
        label: labelStr,
        warningId: warning ? props.warningId : undefined,
      });
    } else if (geom.type === 'MultiPoint' && Array.isArray(geom.coordinates)) {
      for (const pt of geom.coordinates) {
        if (Array.isArray(pt) && pt.length >= 2) {
          result.points.push({
            position: new kakaoMaps.LatLng(pt[1], pt[0]),
            featureIndex,
            label: labelStr,
          });
        }
      }
    }
  }

  return result;
}

export function KakaoMapCanvas({
  sharedSearchPreview=null,
  searchGps = null,
  searchArea = null, performedEditor=null, historyGpsTracks=[],
  searchEditing = false,
  permitFocus,
  onSelectPermit,
  mobState = EMPTY_MOB_MAP,
  onMapClickForMob,
  rockPoints = EMPTY_ROCK_POINTS,
  onSelectRock,
  warningFocus,
  onSelectWarning, onSelectMapFeature, onSelectHistory, savedSearchFocus, searchHistoryItems=[],
  kakaoMaps,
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
  onMapClickForRoadview,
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
}: KakaoMapCanvasProps) {
  const mapPicking=mobState.selecting||searchEditing||fieldPicking;
  const [searchAdapter,setSearchAdapter]=useState<SearchAreaMapAdapter|null>(null);
  const focusedRef = useRef(isMapFocused);
  useLayoutEffect(() => { focusedRef.current = isMapFocused; }, [isMapFocused]);
  const canEdit = useCallback(() => !focusedRef.current, []);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<KakaoMap | null>(null);
  const appliedOverlayTypeIdsRef = useRef<number[]>([]);
  const initialViewportRef = useRef(viewport);
  const onViewportChangeRef = useRef(onViewportChange);
  useEffect(() => {
    onViewportChangeRef.current = onViewportChange;
  }, [onViewportChange]);
  const [currentLeafletZoom, setCurrentLeafletZoom] = useState<number>(
    viewport.zoom || DEFAULT_LEAFLET_ZOOM,
  );

  // 각 레이어별 오버레이/도형 인스턴스 Ref (메모리 누수 및 좀비 마커 원천 방지)
  const polygonsRef = useRef<KakaoPolygon[]>([]);
  const spatialPolylinesRef = useRef<KakaoPolyline[]>([]);
  const spatialOverlaysRef = useRef<KakaoCustomOverlay[]>([]);
  const dockingOverlaysRef = useRef<KakaoCustomOverlay[]>([]);
  const porpoiseOverlaysRef = useRef<KakaoCustomOverlay[]>([]);
  const portOverlaysRef = useRef<KakaoCustomOverlay[]>([]);
  const polylinesRef = useRef<KakaoPolyline[]>([]);
  const legBadgeOverlaysRef = useRef<KakaoCustomOverlay[]>([]);
  const waypointOverlaysRef = useRef<KakaoCustomOverlay[]>([]);
  const weatherOverlayRef = useRef<KakaoCustomOverlay | null>(null);
  const gpsCircleRef = useRef<KakaoCircle | null>(null);
  const gpsOverlayRef = useRef<KakaoCustomOverlay | null>(null);

  // 최신 클릭 핸들러 컨텍스트를 Ref로 유지 (지도 및 폴리곤 클릭 이벤트 브릿징용)
  const clickContextRef = useRef({
    searchArea, performedEditor,
    mobState, onMapClickForMob,
    activeMainTab,
    navSubTab,
    isPorpoiseAddMode,
    isReportPickMode,
    overlayMapTypes,
    onMapClickForPorpoise,
    onMapClickForReport,
    onMapClickForRoadview,
    onMapClickForRoute,
    onUpdateWeatherCoords,
  });

  useEffect(() => {
    clickContextRef.current = {
      searchArea, performedEditor,
      mobState, onMapClickForMob,
      activeMainTab,
      navSubTab,
      isPorpoiseAddMode,
      isReportPickMode,
      overlayMapTypes,
      onMapClickForPorpoise,
      onMapClickForReport,
      onMapClickForRoadview,
      onMapClickForRoute,
      onUpdateWeatherCoords,
    };
  }, [
    searchArea, performedEditor,
    mobState, onMapClickForMob,
    activeMainTab,
    navSubTab,
    isPorpoiseAddMode,
    isReportPickMode,
    overlayMapTypes,
    onMapClickForPorpoise,
    onMapClickForReport,
    onMapClickForRoadview,
    onMapClickForRoute,
    onUpdateWeatherCoords,
    isMapFocused,
    canEdit,
  ]);

  const handleCoordinateClick = useCallback((lat: number, lng: number) => {
    if (!canEdit()) return;
    const ctx = clickContextRef.current;
    if(ctx.performedEditor){ctx.performedEditor.onPick({lat,lng});return;}
    if(ctx.searchArea?.getSnapshot().editing){ctx.searchArea.select(lat,lng);return;}
    if (ctx.mobState.selecting) return;
    if (ctx.isReportPickMode) {
      ctx.onMapClickForReport(lat, lng);
      return;
    }
    if (ctx.isPorpoiseAddMode) {
      ctx.onMapClickForPorpoise(lat, lng);
      return;
    }
    // 트러블슈팅 RC-03: 3D 로드뷰 구간(ROADVIEW) 오버레이 활성화 시 국립공원 폴리곤 내부 해안도로 클릭도 최우선으로 3D 로드뷰로 브릿징
    if (ctx.overlayMapTypes.includes('roadview')) {
      ctx.onMapClickForRoadview(lat, lng);
      return;
    }
    if (ctx.activeMainTab === 'navigation') {
      if (ctx.navSubTab === 'route') {
        ctx.onMapClickForRoute(lat, lng);
      } else if (ctx.navSubTab === 'weather') {
        ctx.onUpdateWeatherCoords(lat, lng);
      }
    }
  }, [canEdit]);

  // 1. Kakao Map 인스턴스 초기화 및 ResizeObserver 등록
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initVp = initialViewportRef.current;
    const initialLevel = leafletZoomToKakaoLevel(initVp.zoom);
    const map = new kakaoMaps.Map(container, {
      center: new kakaoMaps.LatLng(initVp.lat, initVp.lng),
      level: initialLevel,
    });
    mapRef.current = map;

    const onMapClick = (mouseEvent: KakaoMouseEvent) => {
      if (!mouseEvent?.latLng) return;
      handleCoordinateClick(mouseEvent.latLng.getLat(), mouseEvent.latLng.getLng());
    };

    const syncViewportToParent = () => {
      const c = map.getCenter();
      const z = kakaoLevelToLeafletZoom(map.getLevel());
      setCurrentLeafletZoom(z);
      onViewportChangeRef.current(c.getLat(), c.getLng(), z);
    };

    kakaoMaps.event.addListener(map, 'click', onMapClick);
    kakaoMaps.event.addListener(map, 'zoom_changed', syncViewportToParent);
    kakaoMaps.event.addListener(map, 'dragend', syncViewportToParent);
    kakaoMaps.event.addListener(map, 'center_changed', syncViewportToParent);

    // 트러블슈팅 #6: 컨테이너 리사이즈(모바일 주소창 변화/모달 전환) 시 중심점 유지 relayout
    const resizeObserver = new ResizeObserver(() => {
      if (!mapRef.current) return;
      const prevCenter = mapRef.current.getCenter();
      mapRef.current.relayout();
      mapRef.current.setCenter(prevCenter);
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      kakaoMaps.event.removeListener(map, 'click', onMapClick);
      kakaoMaps.event.removeListener(map, 'zoom_changed', syncViewportToParent);
      kakaoMaps.event.removeListener(map, 'dragend', syncViewportToParent);
      kakaoMaps.event.removeListener(map, 'center_changed', syncViewportToParent);
      appliedOverlayTypeIdsRef.current = [];
      mapRef.current = null;
      container.innerHTML = '';
    };
  }, [kakaoMaps, handleCoordinateClick]);

  useEffect(()=>{
    const map=mapRef.current;if(!map||!searchArea&&!performedEditor&&!historyGpsTracks.length&&!sharedSearchPreview&&!savedSearchFocus){setSearchAdapter(null);return;}
    const adapter:SearchAreaMapAdapter={
      fitRectangle:corners=>{map.relayout();const bounds=new kakaoMaps.LatLngBounds();corners.forEach(p=>bounds.extend(new kakaoMaps.LatLng(p.lat,p.lng)));map.setBounds(bounds,180,40,280,40);},
      project:p=>map.getProjection().containerPointFromCoords(new kakaoMaps.LatLng(p.lat,p.lng)),
      unproject:p=>{const point=map.getProjection().coordsFromContainerPoint(new kakaoMaps.Point(p.x,p.y));return{lat:point.getLat(),lng:point.getLng()};},
      subscribe:draw=>{const events=['bounds_changed','zoom_changed','idle'];events.forEach(name=>kakaoMaps.event.addListener(map,name,draw));return()=>events.forEach(name=>kakaoMaps.event.removeListener(map,name,draw));},
      lock:()=>{const draggable=map.getDraggable(),zoomable=map.getZoomable();map.setDraggable(false);map.setZoomable(false);return()=>{map.setDraggable(draggable);map.setZoomable(zoomable);};},
      fit:plan=>{map.relayout();const bounds=new kakaoMaps.LatLngBounds();plan.corners.forEach(p=>bounds.extend(new kakaoMaps.LatLng(p.lat,p.lng)));const dock=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--search-gps-dock-height'))||0;map.setBounds(bounds,210,48,Math.min(window.innerHeight*.6,Math.max(dock+60,window.innerHeight-(document.querySelector<HTMLElement>('[aria-label="수색구역 설정"]')?.getBoundingClientRect().top||window.innerHeight)+12)),38);},
    };
    setSearchAdapter(adapter);
  },[kakaoMaps,searchArea,!!performedEditor,historyGpsTracks.length>0,!!sharedSearchPreview,!!savedSearchFocus]);

  useEffect(()=>{const map=mapRef.current;if(!map||!searchGps||activeMainTab!=='notebook')return;return bindKakaoGpsLayers(kakaoMaps,map,searchGps);},[kakaoMaps,searchGps,activeMainTab]);
  useEffect(()=>{
    const map=mapRef.current;if(!map||!searchArea||activeMainTab!=='notebook'||isMapFocused)return;
    return bindKakaoSearchLayers(kakaoMaps,map,searchArea,containerRef.current,searchGps);
  },[kakaoMaps,searchArea,searchGps,activeMainTab,isMapFocused]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const map = mapRef.current;
      if (!map) return;
      const center = map.getCenter();
      map.relayout();
      map.setCenter(center);
    });
    return () => cancelAnimationFrame(frame);
  }, [isMapFocused, kakaoMaps]);

  // 2. 베이스 맵 3종(ROADMAP / SKYVIEW / HYBRID) 및 중첩 오버레이 5종(TERRAIN / USE_DISTRICT / ROADVIEW / TRAFFIC / BICYCLE) 원자적 동기화
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const targetBaseTypeId =
      baseMapType === 'skyview'
        ? kakaoMaps.MapTypeId.SKYVIEW
        : baseMapType === 'hybrid'
          ? kakaoMaps.MapTypeId.HYBRID
          : kakaoMaps.MapTypeId.ROADMAP;
    map.setMapTypeId(targetBaseTypeId);

    const isDarkSatelliteBase = baseMapType === 'skyview' || baseMapType === 'hybrid';
    const desiredOverlayIds: number[] = [];

    for (const key of overlayMapTypes) {
      if (key === 'terrain' && kakaoMaps.MapTypeId.TERRAIN) {
        desiredOverlayIds.push(kakaoMaps.MapTypeId.TERRAIN);
      } else if (key === 'use_district' && kakaoMaps.MapTypeId.USE_DISTRICT) {
        desiredOverlayIds.push(kakaoMaps.MapTypeId.USE_DISTRICT);
      } else if (key === 'roadview' && kakaoMaps.MapTypeId.ROADVIEW) {
        desiredOverlayIds.push(kakaoMaps.MapTypeId.ROADVIEW);
      } else if (key === 'traffic' && kakaoMaps.MapTypeId.TRAFFIC) {
        desiredOverlayIds.push(kakaoMaps.MapTypeId.TRAFFIC);
      } else if (key === 'bicycle') {
        const bikeId = isDarkSatelliteBase
          ? (kakaoMaps.MapTypeId.BICYCLE_HYBRID ?? kakaoMaps.MapTypeId.BICYCLE)
          : kakaoMaps.MapTypeId.BICYCLE;
        if (bikeId) desiredOverlayIds.push(bikeId);
      }
    }

    const prevIds = appliedOverlayTypeIdsRef.current;
    for (const prevId of prevIds) {
      if (!desiredOverlayIds.includes(prevId)) {
        try {
          map.removeOverlayMapTypeId(prevId);
        } catch {
          // ignore
        }
      }
    }

    for (const nextId of desiredOverlayIds) {
      if (!prevIds.includes(nextId)) {
        try {
          map.addOverlayMapTypeId(nextId);
        } catch {
          // ignore
        }
      }
    }

    appliedOverlayTypeIdsRef.current = desiredOverlayIds;
  }, [kakaoMaps, baseMapType, overlayMapTypes]);

  // 3. 카메라 이동 (flyTarget) 반영 (setLevel 애니메이션과 panTo 동시 호출 시 panTo가 무시되는 Kakao SDK 레이스 컨디션 방지)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTarget) return;
    const targetLevel = leafletZoomToKakaoLevel(flyTarget.zoom);
    const targetLatLng = new kakaoMaps.LatLng(flyTarget.lat, flyTarget.lng);
    map.setCenter(targetLatLng);
    map.setLevel(targetLevel);
    setCurrentLeafletZoom(flyTarget.zoom);
    onViewportChangeRef.current(flyTarget.lat, flyTarget.lng, flyTarget.zoom);
  }, [kakaoMaps, flyTarget]);

  // 4. 우측 컨트롤 독 +/- 줌 버튼 제어
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !zoomStepTrigger) return;
    const currentLevel = map.getLevel();
    // Kakao는 level이 작을수록 확대(Zoom In)이므로 delta 부호를 반전
    const nextLevel = Math.max(1, Math.min(13, currentLevel - zoomStepTrigger.delta));
    map.setLevel(nextLevel, { animate: true });
  }, [zoomStepTrigger]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !permitFocus || activeMainTab !== 'notebook') return;
    const bounds = new kakaoMaps.LatLngBounds();
    permitFocus.vertices.forEach(p => bounds.extend(new kakaoMaps.LatLng(p.lat, p.lng)));
    const height = containerRef.current?.clientHeight ?? 640;
    map.setBounds(bounds, Math.min(160, height * .2), 24, Math.min(260, height * .35), 24);
  }, [kakaoMaps, permitFocus, activeMainTab]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !warningFocus || activeMainTab !== 'notebook') return;
    if (warningFocus.vertices.length === 1) {
      const p = warningFocus.vertices[0]; map.setCenter(new kakaoMaps.LatLng(p.lat, p.lng)); map.setLevel(4); return;
    }
    const bounds = new kakaoMaps.LatLngBounds();
    warningFocus.vertices.forEach(p => bounds.extend(new kakaoMaps.LatLng(p.lat, p.lng)));
    const height = containerRef.current?.clientHeight ?? 640;
    map.setBounds(bounds, Math.min(160, height * .2), 24, Math.min(260, height * .35), 24);
  }, [kakaoMaps, warningFocus, activeMainTab]);
  const showSpatialLabels = currentLeafletZoom >= 11 && activeMainTab !== 'navigation';
  const showPortLabels = currentLeafletZoom >= 13;

  // 공간 레이어 GeoJSON 파싱 결과를 메모이제이션하여 줌 변경 시 재파싱 비용 제거
  const parsedSpatialPrimitivesById = useMemo(() => {
    const mapById: Record<string, ParsedKakaoLayerPrimitives> = {};
    for (const layer of layers) {
      if (!layer.visible || layer.id === 'docking' || layer.isSystemLayer || layer.id==='vts') continue;
      const rawGeoJson = geoJsonLayersData[layer.id];
      if (!rawGeoJson) continue;
      const labelField = layer.style?.labelField || 'name';
      mapById[layer.id] = parseGeoJsonToKakaoPrimitives(
        kakaoMaps,
        rawGeoJson,
        labelField,
        layer.id === PERMIT_LAYER_ID,
        layer.id === 'hazard',
        layer.id === SEARCH_HISTORY_LAYER_ID,
      );
    }
    return mapById;
  }, [kakaoMaps, layers, geoJsonLayersData]);

  useEffect(()=>{const map=mapRef.current,container=containerRef.current,layer=layers.find(l=>l.id==='vts');const data=geoJsonLayersData.vts;if(!map||!container||!layer?.visible||!data||activeMainTab!=='notebook')return;return bindKakaoVts(map,kakaoMaps,container,{...layer,style:{...layer.style!,zIndex:(layer.style?.zIndex??15)+layers.indexOf(layer)}},data);},[kakaoMaps,layers,geoJsonLayersData,activeMainTab]);

  // 5. QGIS 공간정보 전 도형(Polygon, LineString, Point) 및 라벨 렌더링 & 클릭 브릿징
  useEffect(() => {
    const map = mapRef.current;
    polygonsRef.current.forEach((p) => p.setMap(null));
    polygonsRef.current = [];
    spatialPolylinesRef.current.forEach((l) => l.setMap(null));
    spatialPolylinesRef.current = [];
    spatialOverlaysRef.current.forEach((o) => o.setMap(null));
    spatialOverlaysRef.current = [];
    if (!map) return;

    const createdPolygons: KakaoPolygon[] = [];
    const shapeListeners: {
      shape: KakaoPolygon | KakaoPolyline;
      handler: (mouseEvent: KakaoMouseEvent) => void;
    }[] = [];
    const createdLines: KakaoPolyline[] = [];
    const createdOverlays: KakaoCustomOverlay[] = [];

    for (const layer of layers) {
      if (!layer.visible || layer.id === 'docking' || layer.isSystemLayer) continue;
      const primitives = parsedSpatialPrimitivesById[layer.id];
      if (!primitives) continue;

      const isNavMode = activeMainTab === 'navigation';
      const strokeColor = layer.style?.strokeColor || layer.color || '#10b981';
      const strokeWeight =
        layer.style?.strokeWidth ?? (layer.id === 'national_park' ? 2.5 : 3);
      const baseStrokeOpacity = layer.style?.strokeOpacity ?? 0.92;
      const strokeOpacity = isNavMode ? baseStrokeOpacity * 0.45 : baseStrokeOpacity;
      const strokeStyle =
        layer.style?.strokeDash ??
        (layer.id === 'protected_area' ? 'shortdash' : 'solid');
      const fillColor = layer.style?.fillColor || layer.color || '#10b981';
      const baseFillOpacity =
        layer.style?.fillOpacity ?? (layer.id === 'national_park' ? 0.08 : 0.16);
      const fillOpacity = isNavMode ? baseFillOpacity * 0.45 : baseFillOpacity;
      const pointRadius = layer.style?.pointRadius ?? 7;
      const showLabels = layer.style?.showLabels !== false && !isNavMode;
      const zIndex = (layer.style?.zIndex ?? 15)+(activeMainTab==='notebook'&&layers.some(l=>l.id==='vts'&&l.visible)?layers.indexOf(layer):0);
      const selectable = (featureIndex: number) => activeMainTab === 'notebook' && !!onSelectMapFeature
        && isEditableMapFeature(layer, geoJsonLayersData[layer.id]?.features[featureIndex]);
      const selectFeature = (featureIndex: number) => {
        const ctx = clickContextRef.current;
        if (!selectable(featureIndex) || ctx.performedEditor || ctx.searchArea?.getSnapshot().editing
          || ctx.mobState.selecting || ctx.isPorpoiseAddMode || ctx.isReportPickMode) return false;
        kakaoMaps.event.preventMap();
        onSelectMapFeature?.({ layerId: layer.id, featureIndex });
        return true;
      };

      for (const polyItem of primitives.polygons) {
        const polygon = new kakaoMaps.Polygon({
          map,
          path: polyItem.rings,
          strokeWeight: strokeWeight + (polyItem.warningId && polyItem.warningId === warningFocus?.id ? 2 : 0),
          strokeColor:polyItem.historyId&&polyItem.historyPlanOnly?'#2563eb':strokeColor,
          strokeOpacity,
          strokeStyle:polyItem.historyId?(polyItem.historyPlanOnly?'shortdash':'solid'):strokeStyle,
          fillColor:polyItem.historyId&&polyItem.historyPlanOnly?'#93c5fd':fillColor,
          fillOpacity: polyItem.historyId?polyItem.historyFill??.6:polyItem.warningId && polyItem.warningId === warningFocus?.id ? Math.min(1, fillOpacity + .08) : fillOpacity,
          zIndex,
        });

        const onPolyClick = (mouseEvent: KakaoMouseEvent) => {
          if(clickContextRef.current.performedEditor){if(mouseEvent?.latLng){kakaoMaps.event.preventMap();handleCoordinateClick(mouseEvent.latLng.getLat(),mouseEvent.latLng.getLng());}return;}
          if(clickContextRef.current.searchArea?.getSnapshot().editing){if(mouseEvent?.latLng)handleCoordinateClick(mouseEvent.latLng.getLat(),mouseEvent.latLng.getLng());return;}
          if (clickContextRef.current.mobState.selecting) { handleCoordinateClick(mouseEvent.latLng.getLat(),mouseEvent.latLng.getLng()); return; }
          if(polyItem.historyId&&onSelectHistory&&!clickContextRef.current.isPorpoiseAddMode&&!clickContextRef.current.isReportPickMode){kakaoMaps.event.preventMap();onSelectHistory(polyItem.historyId,mouseEvent?.latLng?{lat:mouseEvent.latLng.getLat(),lng:mouseEvent.latLng.getLng()}:undefined);return;}
          if (polyItem.warningId && onSelectWarning && !clickContextRef.current.isPorpoiseAddMode && !clickContextRef.current.isReportPickMode) { onSelectWarning(polyItem.warningId); return; }
          if (polyItem.permitId && onSelectPermit && !clickContextRef.current.isPorpoiseAddMode && !clickContextRef.current.isReportPickMode) { onSelectPermit(polyItem.permitId); return; }
          if (selectFeature(polyItem.featureIndex)) return;
          if (!mouseEvent?.latLng) return;
          handleCoordinateClick(mouseEvent.latLng.getLat(), mouseEvent.latLng.getLng());
        };
        kakaoMaps.event.addListener(polygon, 'click', onPolyClick);
        shapeListeners.push({ shape: polygon, handler: onPolyClick });

        createdPolygons.push(polygon);

        if (showLabels && polyItem.label && polyItem.center && (showSpatialLabels || polyItem.permitId)) {
          const lblSpec = buildSpatialLayerLabelSpec(strokeColor, polyItem.label);
          const lblEl = createOverlayElement(kakaoMaps, lblSpec, polyItem.permitId ? () => {
            if (clickContextRef.current.isPorpoiseAddMode || clickContextRef.current.isReportPickMode) {
              handleCoordinateClick(polyItem.center!.getLat(), polyItem.center!.getLng());
            } else onSelectPermit?.(polyItem.permitId!);
          } : undefined);
          if (mapPicking) lblEl.style.pointerEvents = 'none';
          createdOverlays.push(
            new kakaoMaps.CustomOverlay({
              map,
              position: polyItem.center,
              content: lblEl,
              xAnchor: lblSpec.xAnchorRatio,
              yAnchor: lblSpec.yAnchorRatio,
              zIndex: zIndex + 5,
              clickable: Boolean(polyItem.permitId),
            }),
          );
        }
      }

      for (const lineItem of primitives.polylines) {
        const polyline = new kakaoMaps.Polyline({
          map,
          path: lineItem.path,
          strokeWeight,
          strokeColor,
          strokeOpacity,
          strokeStyle,
          zIndex: zIndex + 2,
        });
        createdLines.push(polyline);
        if (selectable(lineItem.featureIndex)) {
          const handler = () => { selectFeature(lineItem.featureIndex); };
          kakaoMaps.event.addListener(polyline, 'click', handler);
          shapeListeners.push({ shape: polyline, handler });
        }

        if (showLabels && lineItem.label && lineItem.center && showSpatialLabels) {
          const lblSpec = buildSpatialLayerLabelSpec(strokeColor, lineItem.label);
          const lblEl = createOverlayElement(kakaoMaps, lblSpec);
          createdOverlays.push(
            new kakaoMaps.CustomOverlay({
              map,
              position: lineItem.center,
              content: lblEl,
              xAnchor: lblSpec.xAnchorRatio,
              yAnchor: lblSpec.yAnchorRatio,
              zIndex: zIndex + 6,
              clickable: false,
            }),
          );
        }
      }

      const fieldLabelCells=new Set<string>();
      for (const ptItem of primitives.points) {
        if (mapPicking || (layer.fieldSymbol && (isReportPickMode || isPorpoiseAddMode))) continue;
        const ptSpec = layer.fieldSymbol ? buildFieldPointSpec(fillColor,ptItem.label,layer.fieldSymbol,
          showLabels&&claimFieldPointLabel(ptItem.position.getLat(),ptItem.position.getLng(),currentLeafletZoom,fieldLabelCells))
          : buildSpatialLayerPointSpec(
          fillColor,
          ptItem.label,
          pointRadius + (ptItem.warningId && ptItem.warningId === warningFocus?.id ? 2 : 0),
          showLabels,
        );
        const openPoint = ptItem.warningId ? () => {
          if (clickContextRef.current.isPorpoiseAddMode || clickContextRef.current.isReportPickMode) handleCoordinateClick(ptItem.position.getLat(), ptItem.position.getLng());
          else onSelectWarning?.(ptItem.warningId!);
        } : selectable(ptItem.featureIndex) ? () => {
          if (!selectFeature(ptItem.featureIndex)) handleCoordinateClick(ptItem.position.getLat(), ptItem.position.getLng());
        } : undefined;
        const ptEl = createOverlayElement(kakaoMaps, ptSpec, openPoint);
        createdOverlays.push(
          new kakaoMaps.CustomOverlay({
            map,
            position: ptItem.position,
            content: ptEl,
            xAnchor: ptSpec.xAnchorRatio,
            yAnchor: ptSpec.yAnchorRatio,
            zIndex: zIndex + 10,
            clickable: Boolean(openPoint),
          }),
        );
      }
    }

    polygonsRef.current = createdPolygons;
    spatialPolylinesRef.current = createdLines;
    spatialOverlaysRef.current = createdOverlays;

    return () => {
      shapeListeners.forEach(({ shape, handler }) => {
        try {
          kakaoMaps.event.removeListener(shape, 'click', handler);
        } catch {
          // ignore
        }
      });
      createdPolygons.forEach((p) => p.setMap(null));
      createdLines.forEach((l) => l.setMap(null));
      createdOverlays.forEach((o) => o.setMap(null));
    };
  }, [
    kakaoMaps,
    activeMainTab,
    layers,
    geoJsonLayersData,
    parsedSpatialPrimitivesById,
    showSpatialLabels,
    currentLeafletZoom, isReportPickMode, isPorpoiseAddMode,
    mapPicking,
    handleCoordinateClick,
    onSelectPermit,
    onSelectWarning,
    onSelectMapFeature,
    onSelectHistory,
    warningFocus,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeMainTab !== 'notebook' || currentLeafletZoom < ROCK_DOCKING_MIN_ZOOM || mapPicking || isReportPickMode || isPorpoiseAddMode) return;
    const overlays = rockPoints.map(point => {
      const spec = buildRockDockingMarkerSpec(point), content = createOverlayElement(kakaoMaps, spec, () => onSelectRock?.(point.id));
      return new kakaoMaps.CustomOverlay({ map, position: new kakaoMaps.LatLng(point.lat, point.lng), content, xAnchor: spec.xAnchorRatio, yAnchor: spec.yAnchorRatio, zIndex: 230, clickable: true });
    });
    return () => overlays.forEach(item => item.setMap(null));
  }, [kakaoMaps, activeMainTab, rockPoints, currentLeafletZoom, mapPicking, isReportPickMode, isPorpoiseAddMode, onSelectRock]);

  useEffect(() => {
    const map=mapRef.current;if(!map || activeMainTab!=='notebook')return;
    const overlays=[mobState.location].flatMap((point,index)=>{
      if(!point)return [];
      const spec=buildMobMarkerSpec(index===1),content=createOverlayElement(kakaoMaps,spec);
      content.style.pointerEvents='auto';content.addEventListener('click',event=>{event.stopPropagation();mobState.onMarkerClick?.();});content.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();mobState.onMarkerClick?.();}});
      return [new kakaoMaps.CustomOverlay({map,position:new kakaoMaps.LatLng(point.lat,point.lng),content,xAnchor:spec.xAnchorRatio,yAnchor:spec.yAnchorRatio,zIndex:1400,clickable:true})];
    });
    return ()=>overlays.forEach(o=>o.setMap(null));
  },[kakaoMaps,activeMainTab,mobState.location,mobState.onMarkerClick]);

  useEffect(() => {
    const map=mapRef.current,from=mobState.origin,to=mobState.location;
    if(!map || activeMainTab!=='notebook' || mobState.previous || !from || !to || !calculateMobNavigation(from,to))return;
    const line=new kakaoMaps.Polyline({map,path:[new kakaoMaps.LatLng(from.lat,from.lng),new kakaoMaps.LatLng(to.lat,to.lng)],strokeWeight:2,strokeColor:mobState.previous?'#b45309':'#dc2626',strokeOpacity:.8,strokeStyle:'dash',zIndex:1250});
    return ()=>line.setMap(null);
  },[kakaoMaps,activeMainTab,mobState.origin,mobState.location,mobState.previous]);

  const [selectedReference, setSelectedReference] = useState<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeMainTab !== 'notebook' || mapPicking) return;
    const labels = referenceLabelIds(portNamePoints, currentLeafletZoom);
    const overlays = [ ...portNamePoints.map(point => ({ point, hazard: false })), ...hazardPoints.map(point => ({ point, hazard: true })) ].map(({ point, hazard }) => {
      const key = (hazard ? 'hazard:' : 'port:') + point.id;
      const spec = buildReferencePointSpec(point.name, hazard || labels.has(point.id) || selectedReference === key, hazard);
      const content = createOverlayElement(kakaoMaps, spec, () => setSelectedReference(current => current === key ? null : key));
      return new kakaoMaps.CustomOverlay({ map, position: new kakaoMaps.LatLng(point.lat, point.lng), content, xAnchor: spec.xAnchorRatio, yAnchor: spec.yAnchorRatio, zIndex: hazard ? 380 : 140, clickable: true });
    });
    return () => overlays.forEach(overlay => overlay.setMap(null));
  }, [kakaoMaps, activeMainTab, portNamePoints, hazardPoints, currentLeafletZoom, selectedReference, mapPicking]);

  // 6. [3.1 꼬미의 바다수첩] 55개 갯바위 접안 및 소규모 선착장 5색 마커
  useEffect(() => {
    const map = mapRef.current;
    dockingOverlaysRef.current.forEach((o) => o.setMap(null));
    dockingOverlaysRef.current = [];
    if (!map) return;

    const isDockingVisible = layers.find((l) => l.id === 'docking')?.visible !== false;
    if (activeMainTab !== 'notebook' || mapPicking || !isDockingVisible) return;

    const created: KakaoCustomOverlay[] = [];
    for (const feature of features) {
      const [lng, lat] = feature.geometry.coordinates;
      const isSelected = selectedFeature?.properties.id === feature.properties.id;
      const spec = buildDockingMarkerSpec(
        feature.properties.color,
        feature.properties.id,
        isSelected,
      );
      const el = createOverlayElement(kakaoMaps, spec, () => onSelectFeature(feature));

      const overlay = new kakaoMaps.CustomOverlay({
        map,
        position: new kakaoMaps.LatLng(lat, lng),
        content: el,
        xAnchor: spec.xAnchorRatio,
        yAnchor: spec.yAnchorRatio,
        zIndex: getDockingMarkerZIndex(feature.properties.color, isSelected),
        clickable: true,
      });
      created.push(overlay);
    }

    dockingOverlaysRef.current = created;
    return () => {
      created.forEach((o) => o.setMap(null));
    };
  }, [kakaoMaps, activeMainTab, layers, features, selectedFeature, onSelectFeature, mapPicking]);

  // 7. [3.1 꼬미의 바다수첩] 개인 상괭이 관찰기록 마커
  useEffect(() => {
    const map = mapRef.current;
    porpoiseOverlaysRef.current.forEach((o) => o.setMap(null));
    porpoiseOverlaysRef.current = [];
    if (!map || activeMainTab !== 'notebook' || mapPicking || !showPorpoiseLayer) return;

    const created: KakaoCustomOverlay[] = [];
    for (const record of porpoiseRecords) {
      const spec = buildPorpoiseSpec(record.count);
      const el = createOverlayElement(kakaoMaps, spec, () => onSelectPorpoise(record));
      const overlay = new kakaoMaps.CustomOverlay({
        map,
        position: new kakaoMaps.LatLng(record.lat, record.lng),
        content: el,
        xAnchor: spec.xAnchorRatio,
        yAnchor: spec.yAnchorRatio,
        zIndex: 450,
        clickable: true,
      });
      created.push(overlay);
    }

    porpoiseOverlaysRef.current = created;
    return () => {
      created.forEach((o) => o.setMap(null));
    };
  }, [kakaoMaps, activeMainTab, showPorpoiseLayer, porpoiseRecords, onSelectPorpoise, mapPicking]);

  // 활성 경로에 포함된 항구 ID 집합 (선착장 핀 중복 표시 제외용)
  const activeWaypointPortIds = useMemo(() => {
    const set = new Set<string>();
    for (const wp of routeWaypoints) {
      if (wp.matchedPortId) set.add(wp.matchedPortId);
    }
    return set;
  }, [routeWaypoints]);

  // 8. [3.2 바닷길 콕콕 - 시간계산] 135개 항포구/소규모 선착장 빠른 탭 마커 (줌 반응형 도트/라벨)
  useEffect(() => {
    const map = mapRef.current;
    portOverlaysRef.current.forEach((o) => o.setMap(null));
    portOverlaysRef.current = [];
    if (
      !map ||
      activeMainTab !== 'navigation' ||
      navSubTab !== 'route' ||
      !showPortMarkersOnMap
    ) {
      return;
    }

    const showLabel = showPortLabels;
    const created: KakaoCustomOverlay[] = [];

    for (const port of portsList) {
      if (activeWaypointPortIds.has(port.id)) continue;
      const isCandidate = candidatePortId === port.id;
      const spec = buildNavPortPinSpec(port, showLabel || isCandidate, isCandidate);
      const el = createOverlayElement(kakaoMaps, spec, () => {
        if (onSelectRoutePort) {
          onSelectRoutePort(port.id);
        } else {
          onMapClickForRoute(port.lat, port.lng);
        }
      });
      const overlay = new kakaoMaps.CustomOverlay({
        map,
        position: new kakaoMaps.LatLng(port.lat, port.lng),
        content: el,
        xAnchor: spec.xAnchorRatio,
        yAnchor: spec.yAnchorRatio,
        zIndex: isCandidate ? 620 : showLabel ? 220 : 160,
        clickable: true,
      });
      created.push(overlay);
    }

    portOverlaysRef.current = created;
    return () => {
      created.forEach((o) => o.setMap(null));
    };
  }, [
    kakaoMaps,
    activeMainTab,
    navSubTab,
    showPortMarkersOnMap,
    portsList,
    activeWaypointPortIds,
    showPortLabels,
    candidatePortId,
    onSelectRoutePort,
    onMapClickForRoute,
  ]);

  // 바닷길 콕콕 출발지 → (경유지) → 도착지 실항로 우회 곡선(Option A: leg.pathPositions) 전체 경계 좌표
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

  // 8-B. Fit the route only on an explicit request (320px bottom panel padding).
  // Only an explicit fit request may change the route viewport.
  const lastFittedTriggerRef = useRef(fitRouteBoundsTrigger ?? 0);

  useEffect(() => {
    const map = mapRef.current;
    const triggerVal = fitRouteBoundsTrigger ?? 0;
    if (triggerVal === lastFittedTriggerRef.current) return;
    lastFittedTriggerRef.current = triggerVal;

    const isRouteNav = activeMainTab === 'navigation' && navSubTab === 'route';
    if (!isRouteNav || triggerVal <= 0 || !map || !polylinePositions || polylinePositions.length < 2) return;

    try {
      const bounds = new kakaoMaps.LatLngBounds();
      for (const [lat, lng] of polylinePositions) {
        bounds.extend(new kakaoMaps.LatLng(lat, lng));
      }
      if (!bounds.isEmpty()) {
        map.setBounds(bounds, 96, 44, 320, 44);
        const c = map.getCenter();
        const z = kakaoLevelToLeafletZoom(map.getLevel());
        setCurrentLeafletZoom(z);
        onViewportChangeRef.current(c.getLat(), c.getLng(), z);
      }
    } catch {
      // ignore if bounds invalid
    }
  }, [kakaoMaps, activeMainTab, navSubTab, fitRouteBoundsTrigger, polylinePositions]);

  // 9. [3.2 바닷길 콕콕 - 시간계산] 어디서 어디로 가는지 한눈에 보이는 직관적 연결선 + 소요시간·거리 중점 배지 + 출발·경유·도착 마커
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    legBadgeOverlaysRef.current.forEach((o) => o.setMap(null));
    legBadgeOverlaysRef.current = [];
    waypointOverlaysRef.current.forEach((o) => o.setMap(null));
    waypointOverlaysRef.current = [];

    if (!map || !container || activeMainTab !== 'navigation' || navSubTab !== 'route') {
      return;
    }

    const createdLines: KakaoPolyline[] = [];
    const createdLegBadges: KakaoCustomOverlay[] = [];
    const createdWaypoints: KakaoCustomOverlay[] = [];

    // Uniform straight-route presentation, independent of land crossings and selection.
    routeLegs.forEach(leg=>{const coordinates=leg.pathPositions&&leg.pathPositions.length>=2?leg.pathPositions:[[leg.from.lat,leg.from.lng],[leg.to.lat,leg.to.lng]],path=coordinates.map(([lat,lng])=>new kakaoMaps.LatLng(lat,lng));
      createdLines.push(new kakaoMaps.Polyline({map,path,strokeWeight:ROUTE_LINE_STYLE.outlineWidth,strokeColor:ROUTE_LINE_STYLE.outline,strokeOpacity:ROUTE_LINE_STYLE.outlineOpacity,strokeStyle:'solid',zIndex:280}),new kakaoMaps.Polyline({map,path,strokeWeight:ROUTE_LINE_STYLE.width,strokeColor:ROUTE_LINE_STYLE.color,strokeOpacity:1,strokeStyle:'solid',zIndex:285}));
    });
    const labelElements:RouteLegLabelElement[]=[];

    // 9-B. 실항로 곡선 50% 누적 거리 중점(leg.midLat, leg.midLng)에 소요시간·거리 배지 배치 (섬·내륙 겹침 원천 차단)
    if (showLegDurationOnMap || showLegDistanceOnMap) {
      routeLegs.forEach((leg, legIdx) => {
        const isSelected = selectedLegIndex === legIdx;
        const badgeLat = Number.isFinite(leg.midLat)
          ? leg.midLat
          : (leg.from.lat + leg.to.lat) / 2;
        const badgeLng = Number.isFinite(leg.midLng)
          ? leg.midLng
          : (leg.from.lng + leg.to.lng) / 2;
        const spec = buildRouteLegBadgeSpec(
          leg.durationMinutes,
          leg.distanceNm,
          leg.bearingDeg,
          leg.cardinal,
          {
            legIndex: legIdx,
            safetyLevel: leg.safetyLevel,
            isSelected,
            showDuration: showLegDurationOnMap,
            showDistance: showLegDistanceOnMap,
            distanceUnit: routeDistanceUnit,
          },
        );
        const el = createOverlayElement(
          kakaoMaps,
          spec,
          onSelectLeg
            ? () => onSelectLeg(isSelected ? null : legIdx)
            : undefined,
        );
        const badgeOverlay = new kakaoMaps.CustomOverlay({
          map,
          position: new kakaoMaps.LatLng(badgeLat, badgeLng),
          content: el,
          xAnchor: spec.xAnchorRatio,
          yAnchor: spec.yAnchorRatio,
          zIndex: isSelected ? 460 : 420,
          clickable: Boolean(onSelectLeg),
        });
        createdLegBadges.push(badgeOverlay);labelElements.push({id:leg.id,from:leg.from,to:leg.to,center:{lat:badgeLat,lng:badgeLng},element:el,priority:isSelected});
      });
    }

    const labelLayout=createRouteLegLabelLayout(labelElements,point=>map.getProjection().containerPointFromCoords(new kakaoMaps.LatLng(point.lat,point.lng)),container);
    for(const event of ['idle','zoom_changed','dragend'])kakaoMaps.event.addListener(map,event,labelLayout.update);

    // 9-C. 출발·경유·도착지 마커 (60fps 포인터 캡처 드래그 이동 + [✕] 즉시 취소 + 왕복 도착지 선택 지원)
    routeWaypoints.forEach((wp, idx) => {
      const spec = buildRouteWaypointSpec(wp.type, wp.name, idx, wp.id);
      const el = createOverlayElement(kakaoMaps, spec);

      const wpOverlay = new kakaoMaps.CustomOverlay({
        map,
        position: new kakaoMaps.LatLng(wp.lat, wp.lng),
        content: el,
        xAnchor: spec.xAnchorRatio,
        yAnchor: spec.yAnchorRatio,
        zIndex: 700 + idx,
        clickable: true,
      });

      attachDraggableToCustomOverlay(
        kakaoMaps,
        map,
        container,
        wpOverlay,
        el,
        (nextLat, nextLng) => {
          onUpdateWaypointPos(wp.id, nextLat, nextLng);
        },
        onRemoveWaypoint,
        () => {
          if (wp.matchedPortId && onSelectRoutePort) {
            onSelectRoutePort(wp.matchedPortId);
          } else {
            onMapClickForRoute(wp.lat, wp.lng);
          }
        },
        canEdit,
      );

      createdWaypoints.push(wpOverlay);
    });

    polylinesRef.current = createdLines;
    legBadgeOverlaysRef.current = createdLegBadges;
    waypointOverlaysRef.current = createdWaypoints;

    return () => {
      for(const event of ['idle','zoom_changed','dragend'])kakaoMaps.event.removeListener(map,event,labelLayout.update);labelLayout.destroy();
      createdLines.forEach((p) => p.setMap(null));
      createdLegBadges.forEach((o) => o.setMap(null));
      createdWaypoints.forEach((o) => o.setMap(null));
    };
  }, [
    kakaoMaps,
    activeMainTab,
    navSubTab,
    routeWaypoints,
    routeLegs,
    selectedLegIndex,
    onSelectLeg,
    showLegDurationOnMap,
    showLegDistanceOnMap,
    routeDistanceUnit,
    onSelectRoutePort,
    onMapClickForRoute,
    onUpdateWaypointPos,
    onRemoveWaypoint,
    isMapFocused,
    canEdit,
  ]);

  // 10. [3.2 바닷길 콕콕 - 해상기상] 3단계 신호등 드래그 마커
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (weatherOverlayRef.current) {
      weatherOverlayRef.current.setMap(null);
      weatherOverlayRef.current = null;
    }

    if (!map || !container || activeMainTab !== 'navigation' || navSubTab !== 'weather') {
      return;
    }

    const spec = buildWeatherPinSpec(weatherGrade);
    const el = createOverlayElement(kakaoMaps, spec);
    const overlay = new kakaoMaps.CustomOverlay({
      map,
      position: new kakaoMaps.LatLng(weatherCoords.lat, weatherCoords.lng),
      content: el,
      xAnchor: spec.xAnchorRatio,
      yAnchor: spec.yAnchorRatio,
      zIndex: 800,
      clickable: true,
    });

    attachDraggableToCustomOverlay(
      kakaoMaps,
      map,
      container,
      overlay,
      el,
      (nextLat, nextLng) => {
        onUpdateWeatherCoords(nextLat, nextLng);
      },
      undefined,
      undefined,
      canEdit,
    );

    weatherOverlayRef.current = overlay;
    return () => {
      overlay.setMap(null);
    };
  }, [
    kakaoMaps,
    activeMainTab,
    navSubTab,
    weatherCoords.lat,
    weatherCoords.lng,
    weatherGrade,
    onUpdateWeatherCoords,
    isMapFocused,
    canEdit,
  ]);

  // 11. GPS 현재 위치 정확도 반경 Circle & 펄스 마커
  const legacyGps = foregroundGps ? null : userLocation;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const sync = () => {
      const location = foregroundGps?.getSnapshot() ?? legacyGps;
      if (!location) return;
      const position = new kakaoMaps.LatLng(location.lat, location.lng);
      const radius = location.accuracy ?? 120;
      if (gpsCircleRef.current && gpsOverlayRef.current) {
        gpsCircleRef.current.setPosition(position);
        gpsCircleRef.current.setRadius(radius);
        gpsOverlayRef.current.setPosition(position);
        return;
      }
      gpsCircleRef.current = new kakaoMaps.Circle({
        map, center: position, radius, strokeWeight: 1.5, strokeColor: '#38bdf8', strokeOpacity: 0.9,
        strokeStyle: 'solid', fillColor: '#0ea5e9', fillOpacity: 0.14, zIndex: 900,
      });
      const spec = buildGpsPulseSpec();
      gpsOverlayRef.current = new kakaoMaps.CustomOverlay({
        map, position, content: createOverlayElement(kakaoMaps, spec),
        xAnchor: spec.xAnchorRatio, yAnchor: spec.yAnchorRatio, zIndex: 1000, clickable: false,
      });
    };
    sync();
    const unsubscribe = foregroundGps?.subscribe(sync);

    return () => {
      unsubscribe?.();
      gpsCircleRef.current?.setMap(null);
      gpsOverlayRef.current?.setMap(null);
      gpsCircleRef.current = gpsOverlayRef.current = null;
    };
  }, [kakaoMaps, foregroundGps, legacyGps]);

  return (
    <div className="relative h-full w-full">
    <div
      ref={containerRef}
      className="bada-kakao-map h-full w-full"
      aria-label="카카오맵 해역 캔버스"
    />
    {activeMainTab==='notebook'&&savedSearchFocus&&searchAdapter&&<SavedSearchFocus request={savedSearchFocus} adapter={searchAdapter}/>}
    {activeMainTab==='notebook'&&sharedSearchPreview&&searchAdapter&&<SharedSearchPreviewOverlay preview={sharedSearchPreview} adapter={searchAdapter} historyItems={searchHistoryItems}/>}
    {activeMainTab==='notebook'&&searchHistoryItems.length>0&&<KakaoHistoryLabels items={searchHistoryItems} sdk={kakaoMaps} mapRef={mapRef} containerRef={containerRef}/>}
    {searchAdapter&&!isMapFocused&&activeMainTab==='notebook'&&(performedEditor||historyGpsTracks.length>0)&&<PerformedAreaOverlay adapter={searchAdapter} editor={performedEditor} tracks={historyGpsTracks}/>}
    {searchArea && searchAdapter && !isMapFocused && activeMainTab === 'notebook' && <SearchAreaOverlay controller={searchArea} adapter={searchAdapter}/>}
    </div>
  );
}
