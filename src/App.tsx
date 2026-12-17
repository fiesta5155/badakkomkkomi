import {MobWorkspace,MobHistoryPanel,mobButton} from './components/notebook/MobPanels';
import {SearchExportPanel} from './components/notebook/SearchExportPanel';
import {mobGpsUsable,type MobRecord} from './services/mobRecord';
import type {SavedSearchMapFocus} from './services/searchMapFocus';
import {boundsCorners} from './services/performedSearchArea';
import {createSearchHistoryVisibility,performedDisplayKey,planDisplayKey,sessionDisplayKey,sharedDisplayKey} from './services/searchHistoryVisibility';
import {SearchHistoryVisibilityContext} from './components/notebook/SearchHistoryVisibility';
import {SavedSearchHistoryPopup} from './components/notebook/SavedSearchHistoryPopup';
import {useSearchHistory} from './hooks/useSearchHistory';
import {useSharedSearchMap} from './hooks/useSharedSearchMap';
import {buildSearchHistoryMap,type SearchHistoryMapRecord} from './services/searchHistoryMapModel';
import {searchRecordManagementTarget} from './services/searchRecordManagement';
import {useContactDirectory} from './hooks/useContactDirectory';
import {ContactDirectoryModal} from './components/notebook/ContactDirectoryModal';
import type {FieldReportDraft} from './types/report';
import type {SharedSearchHistory} from './services/sharedSearchHistoryModel';
import type {SearchRecordManagementRequest} from './services/searchRecordManagement';
import type {SearchLibraryPresentation} from './components/notebook/SearchPlanLibraryPanel';
import {usePerformedSearch} from './hooks/usePerformedSearch';
import {performedMapItems,type PerformedAreaView} from './services/performedSearchArea';
import {PerformedEditorPanel,PerformedSearchNotices,PerformedAreaManager} from './components/notebook/PerformedSearchPanel';
import {cancelSearchConfirmation,confirmSearchAction} from './components/notebook/searchConfirmation';
import {NotebookToolbar,WorkspaceNavigation} from './components/notebook/NotebookHeader';
import { FieldPointEditor,type FieldEditorTarget } from './components/notebook/FieldLayersPanel';
import { EMPTY_FIELD_LAYERS,fieldCollection,fieldMapLayer,saveFieldPoint,type FieldLayer } from './services/fieldLayers';
import { FieldLayerImportReview } from './components/notebook/FieldLayerTransfer';
import { recordFieldEdit } from './services/fieldLayerMerge';
import { commitFieldLayers,readFieldLayers } from './services/layerStorageService';
import { MapFeatureDetail } from './components/notebook/MapFeatureDetail';
import { isEditableMapFeature, type SelectMapFeature, type SpatialFeatureTarget } from './services/spatialFeatureEditing';
import type { SpatialFeature } from './types/spatialLayer';
import {historyContains,searchHistoryFeatures,searchHistoryLayer,SEARCH_HISTORY_LAYER_ID} from './services/searchHistory';
import { useRockDocking } from './hooks/useRockDocking';
import { useMobSupport } from './hooks/useMobSupport';
import { useSearchArea } from './hooks/useSearchArea';
import {useSearchGpsRecorder} from './hooks/useSearchGpsRecorder';
import { SearchAreaPanel } from './components/notebook/SearchAreaPanel';
import {useSearchModalOpen} from './components/notebook/SearchEmergencyControl';
import type { SearchMethod } from './services/searchAreaGeometry';

import { watchGpsPosition } from './services/gpsPositionRequest';
import { createForegroundGps, type DisplayGpsLocation } from './services/foregroundGps';
import { rockComparison, type RockVessel, type RockMapPoint } from './services/rockDockingModel';
import { useRockTrialTides } from './hooks/useRockTrialTides';
import { trialRockHeight } from './services/rockDockingTrialTides';
import type { RockPanelMode } from './components/notebook/RockDockingPanel';
import { buildWarningMap, warningMapLayer, warningMapFeatures, type WarningMapFocus } from './services/navigationalWarningMap';
import { fetchWarningData, type WarningData } from './services/navigationalWarningService';
import { EMPTY_REFERENCE_POINTS, hazardPointsFromGeoJson, type ReferenceMapPoint } from './components/notebook/mapInformationData';
import { portNamePointsFromGeoJson } from './data/portNameMapPoints';
import operationalPortNamesGeoJson from '../data/public-port-names.final-candidate.geojson?raw';
import { DEFAULT_MAP_INFORMATION_VISIBILITY, loadMapInformationVisibility, MAP_INFORMATION_VISIBILITY_KEY, type MapInformationVisibility } from './components/notebook/mapInformationVisibility';
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Navigation,
  Search,
  ShieldCheck,
  Waves,
  X,
} from 'lucide-react';

import { getNotebookDisplay } from './components/notebook/notebookPresentation';
import { HomeScreen, type NotebookLaunchPreset } from './components/home/HomeScreen';
import { useHelmNavigation } from './components/navigation/useHelmNavigation';
import type { SourceCategoryKey } from './config/dataSources';

const MapView = lazy(() =>
  import('./components/MapView').then((m) => ({ default: m.MapView })),
);
const DockingDetailSheet = lazy(() =>
  import('./components/DockingDetailSheet').then((m) => ({
    default: m.DockingDetailSheet,
  })),
);
const LayerControlModal = lazy(() =>
  import('./components/notebook/LayerControlModal').then((m) => ({
    default: m.LayerControlModal,
  })),
);
const RockDockingPanel = lazy(() => import('./components/notebook/RockDockingPanel'));
const NavigationalWarningPanel = lazy(() => import('./components/notebook/NavigationalWarningPanel'));
const FieldReportModal = lazy(() =>
  import('./components/notebook/FieldReportModal').then((m) => ({
    default: m.FieldReportModal,
  })),
);
const PorpoiseObservationModal = lazy(() =>
  import('./components/notebook/PorpoiseObservationModal').then((m) => ({
    default: m.PorpoiseObservationModal,
  })),
);
const RouteTimeCalculator = lazy(() =>
  import('./components/navigation/RouteTimeCalculator').then((m) => ({
    default: m.RouteTimeCalculator,
  })),
);
const CalendarScreen = lazy(() =>
  import('./components/calendar/CalendarScreen').then((m) => ({
    default: m.CalendarScreen,
  })),
);
const PortSelectModal = lazy(() =>
  import('./components/navigation/PortSelectModal').then((m) => ({
    default: m.PortSelectModal,
  })),
);
const MarineWeatherPanel = lazy(() =>
  import('./components/navigation/MarineWeatherPanel').then((m) => ({
    default: m.MarineWeatherPanel,
  })),
);
const WeatherThresholdSettings = lazy(() =>
  import('./components/navigation/WeatherThresholdSettings').then((m) => ({
    default: m.WeatherThresholdSettings,
  })),
);

import type {
  DockingFeature,
  DockingFeatureCollection,
  MarkerColor,
} from './types/docking';
import {
  ALL_MARKER_COLORS,
  MARKER_COLOR_MAP,
  MARKER_PRIORITY_ORDER,
  SECONDARY_MARKER_COLORS,
} from './types/docking';
import type { PorpoiseRecord } from './types/porpoise';
import type { MarinePort, MarineWaypointNode, PortsDataset } from './types/port';
import type { RouteMapTapMode, RouteWaypoint } from './types/route';
import type { RoadviewTargetLocation } from './types/kakao';

import { useAppConfig } from './hooks/useAppConfig';
import { useMapLayerList } from './hooks/useMapLayerList';
import { DEFAULT_MAP_INFORMATION_ORDER, pruneMapLayerList, revealMapLayer } from './components/notebook/mapInformationOrder';
import { useAppRoute, type NavPanelType } from './hooks/useAppRoute';
import { usePorpoiseStorage } from './hooks/usePorpoiseStorage';
import { usePorpoiseLocationPicker } from './hooks/usePorpoiseLocationPicker';
import { useActivityPermits } from './hooks/useActivityPermits';
import { ActivityPermitPanel } from './components/notebook/ActivityPermitPanel';
import { PERMIT_LAYER_ID, activePermitRecords, permitFeatureCollection, permitLayer, type PermitMapFocus, type PermitSnapshot } from './services/activityPermitModel';
import { useMarineWeather } from './hooks/useMarineWeather';
import {
  calculateRouteSummary,
  resolveSmartWaypoint,
} from './services/routeGeoService';
import {
  appendSequentialRouteWaypoint,
  applyDirectPortSelection,
  applyResolvedWaypointSelection,
  findNearestRegisteredPort,
  sanitizeCommittedRouteWaypoints,
} from './services/routePortSelectionService';
import {
  classifyGpsError,
  loadWorkspaceDraft,
  saveWorkspaceDraft,
} from './services/workspaceDraftRepository';
import {
  appendStraightRoutePoint,
  moveStraightRoutePoint,
  removeStraightRoutePoint,
} from './services/straightRouteService';

const namePoints = portNamePointsFromGeoJson(JSON.parse(operationalPortNamesGeoJson));

export function App() {
  const {
    config,
    layers: storedLayers,
    isLoading: loadingLayers,
    geoJsonLayersData,
    layerLoadErrorIds,
    releaseId,
    lastSavedAt,
    remoteSyncStatus,
    remoteCommitUrl,
    snapshots,
    toggleLayer: toggleStoredLayer,
    saveOperationalLayers,
    retryFailedGeoJsonLayers,
  } = useAppConfig();
  const mapLayerList=useMapLayerList();
  const {preferences:layerListPreferences,update:updateLayerList}=mapLayerList;
  const suppressedLayers=useMemo(()=>new Set(layerListPreferences.off),[layerListPreferences.off]);
  const layers=useMemo(()=>storedLayers.map(layer=>suppressedLayers.has(layer.id)&&layer.visible?{...layer,visible:false}:layer),[storedLayers,suppressedLayers]);
  const toggleLayer=useCallback((id:string,visible?:boolean)=>{
    const layer=storedLayers.find(row=>row.id===id);
    if(!layer)return;
    const next=visible??!(layer.visible&&!suppressedLayers.has(id));
    if(next)updateLayerList(previous=>revealMapLayer(previous,id));
    if(layer.visible!==next)toggleStoredLayer(id,next);
  },[storedLayers,suppressedLayers,toggleStoredLayer,updateLayerList]);
  const {
    records: porpoiseRecords,
    addRecord: addPorpoise,
    updateRecord: updatePorpoise,
    deleteRecord: deletePorpoise,
  } = usePorpoiseStorage();

  // 1. 라우트(Home / Notebook / Navigation) 및 서브 탭 상태 (URL Query & History API 양방향 동기화)
  const {
    route,
    navigateToScreen,
    switchWorkspaceScreen,
    navigateHome,
    replaceNavPanel,
  } = useAppRoute();
  const isHomeScreen = route.screen === 'home';
  const isCalendarScreen = route.screen === 'calendar';
  const [hasEnteredWorkspace, setHasEnteredWorkspace] = useState<boolean>(
    () => route.screen === 'notebook' || route.screen === 'navigation',
  );
  const [lastTriggeredCardId, setLastTriggeredCardId] = useState<
    'notebook' | 'navigation' | null
  >(() => (route.screen === 'notebook' || route.screen === 'navigation' ? route.screen : null));
  const workspaceHeadingRef = useRef<HTMLHeadingElement | null>(null);

  // 브라우저 앞으로/뒤로 가기(popstate)로 작업공간에 진입했을 때도 hasEnteredWorkspace 및 최근 카드 ID를 동기화
  useEffect(() => {
    const handlePopStateSync = () => {
      const params = new URLSearchParams(window.location.search);
      const screenParam = params.get('screen');
      if (screenParam === 'notebook' || screenParam === 'navigation') {
        setHasEnteredWorkspace(true);
        setLastTriggeredCardId(screenParam);
      }
    };
    window.addEventListener('popstate', handlePopStateSync);
    return () => window.removeEventListener('popstate', handlePopStateSync);
  }, []);

  const activeMainTab: 'notebook' | 'navigation' =
    route.screen === 'navigation' ? 'navigation' : 'notebook';
  const navSubTab: 'route' | 'weather' = route.panel;

  // 2. 정적 데이터 (접안 포인트 GeoJSON + 주요 항포구·소규모 선착장·변침점 JSON)
  const [collection, setCollection] = useState<DockingFeatureCollection | null>(null);
  const [portsList, setPortsList] = useState<MarinePort[]>([]);
  const [marineWaypoints, setMarineWaypoints] = useState<MarineWaypointNode[]>([]);
  const [snapRadiusMeters, setSnapRadiusMeters] = useState<number>(500);
  const [showPortMarkersOnMap, setShowPortMarkersOnMap] = useState<boolean>(true);
  const [selectedLegIndex, setSelectedLegIndex] = useState<number | null>(null);
  const [fitRouteBoundsTrigger, setFitRouteBoundsTrigger] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // '위험주의(red)' 우선 인지(Hazard-First) 기본값 + 권역(전체/통영/거제) 및 검색어 필터 (선속·필터 설정만 영속 복원, 초기 경로는 항상 빈 배열 [])
  const initialWorkspaceDraft = useMemo(
    () => loadWorkspaceDraft([], config.route_defaults?.default_speed_knots || 15),
    // 초기 마운트 시 1회만 로컬스토리지 환경설정 복원
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [selectedColors, setSelectedColors] = useState<MarkerColor[]>(
    () => initialWorkspaceDraft.selectedColors,
  );
  const [selectedRegion, setSelectedRegion] = useState<'all' | 'tongyeong' | 'geoje'>(
    () => initialWorkspaceDraft.selectedRegion,
  );
  const [showLegDurationOnMap, setShowLegDurationOnMap] = useState<boolean>(
    () => initialWorkspaceDraft.showLegDurationOnMap ?? true,
  );
  const [showLegDistanceOnMap, setShowLegDistanceOnMap] = useState<boolean>(
    () => initialWorkspaceDraft.showLegDistanceOnMap ?? true,
  );
  const [routeDistanceUnit, setRouteDistanceUnit] = useState<'NM' | 'km'>('NM');
  const [lastReporterName, setLastReporterName] = useState<string>(
    () => initialWorkspaceDraft.lastReporterName ?? '',
  );
  const [dockingSearchQuery, setDockingSearchQuery] = useState<string>('');
  const [storedMapVisibility, setMapVisibility] = useState(() => { try { return loadMapInformationVisibility(window.localStorage); } catch { return { ...DEFAULT_MAP_INFORMATION_VISIBILITY }; } });
  const mapVisibility=useMemo(()=>{
    const visible={...storedMapVisibility};
    for(const key of Object.keys(visible) as (keyof MapInformationVisibility)[])if(suppressedLayers.has(key))visible[key]=false;
    return visible;
  },[storedMapVisibility,suppressedLayers]);
  const [savedSearchFocus,setSavedSearchFocus]=useState<SavedSearchMapFocus|null>(null);
  const [sharedPreview,setSharedPreview]=useState<{row:SharedSearchHistory;uid:string}|null>(null);
  const performed=usePerformedSearch(mapVisibility.search_history&&route.screen==='notebook');
  useEffect(()=>{setSharedPreview(null);setSavedSearchFocus(null);},[performed.uid,route.screen]);
  const [searchManagementRequest,setSearchManagementRequest]=useState<SearchRecordManagementRequest|null>(null);
  useEffect(()=>{if(route.screen!=='notebook')setSearchManagementRequest(null);},[route.screen]);
  const openSearchRecordManagement=(record?:SearchHistoryMapRecord)=>{setIsLayerModalOpen(false);setHistoryHits([]);setSearchManagementRequest(old=>({serial:(old?.serial??0)+1,target:searchRecordManagementTarget(record),shared:record?.source==='shared'}));};
  const [historyDisplay]=useState(()=>createSearchHistoryVisibility(performed.uid,localStorage));
  const displayState=useSyncExternalStore(historyDisplay.subscribe,historyDisplay.getSnapshot);
  useLayoutEffect(()=>historyDisplay.setIdentity(performed.uid),[historyDisplay,performed.uid]);
  const legacyLocal=useSearchHistory(route.screen==='notebook');
  const legacyShared=useSharedSearchMap(mapVisibility.search_history&&route.screen==='notebook');
  useLayoutEffect(()=>historyDisplay.setGroups(new Map(legacyLocal.entries.map(entry=>[planDisplayKey(entry.id),[planDisplayKey(entry.id),...entry.sessions.filter(row=>row.status==='completed').map(row=>sessionDisplayKey(row.id))]]))),[historyDisplay,legacyLocal.entries,performed.uid]);
  const [historyHits,setHistoryHits]=useState<string[]>([]);
  const performedItems=useMemo(()=>performedMapItems(performed.views.filter(view=>!displayState.hidden.has(performedDisplayKey(view))),'all','all').map(item=>({...item,storage:item.records.some(view=>!!view.shared)?'shared' as const:'local' as const})),[performed.views,displayState]);
  const legacyItems=useMemo(()=>buildSearchHistoryMap(legacyLocal.entries,legacyShared.records,legacyShared.fetchedAt,'all','all',true,{allSavedPlans:true}).flatMap(item=>{const records=item.records.filter(record=>!displayState.hidden.has(record.source==='shared'?sharedDisplayKey({id:record.sharedId!,authorUid:record.authorUid!,sourcePlanId:record.planId,sourceSessionId:record.sessionId}):record.sessionId?sessionDisplayKey(record.sessionId):planDisplayKey(record.planId)));if(!records.length)return [];const record=records[0];return [{...item,records,planOnly:true,storage:records.some(record=>record.source!=='local')?'shared' as const:'local' as const,label:((record.sharedVessel??record.vessel)?(record.sharedVessel??record.vessel)+'호':'선박 미지정')+'\n'+new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit'}).format(record.date).replace(/\s/g,'').replace(/\.$/,''),sharedIds:records.flatMap(record=>record.sharedId?[record.sharedId]:[])}];}),[legacyLocal.entries,legacyShared.records,legacyShared.fetchedAt,performed.uid,displayState]);
  const historyItems=useMemo(()=>[...performedItems,...legacyItems],[performedItems,legacyItems]);
  useEffect(()=>{if(!performed.localLoaded||!legacyLocal.loaded||legacyLocal.error||legacyLocal.unreadable||!legacyShared.loaded||legacyShared.loading||legacyShared.error||legacyShared.invalidCount||legacyShared.stale||!performed.shared.loaded||performed.shared.loading||performed.shared.error||performed.shared.invalidCount||performed.shared.stale||performed.unreadable||performed.localError)return;const keys=new Set([...legacyLocal.entries.flatMap(entry=>[planDisplayKey(entry.id),...entry.sessions.map(session=>sessionDisplayKey(session.id))]),...legacyShared.records.map(row=>sharedDisplayKey(row)),...performed.views.map(performedDisplayKey)]);historyDisplay.prune(keys);},[legacyLocal,legacyShared,performed.views,performed.shared,performed.localLoaded,performed.unreadable,performed.localError,performed.uid,historyDisplay]);
  const historyData=useMemo(()=>searchHistoryFeatures(historyItems),[historyItems]);
  const visibleHistory=mapVisibility.search_history&&route.screen==='notebook'?historyItems:[];
  const visibilityRef = useRef(storedMapVisibility);
  const setMapInformationVisible = useCallback((key: keyof MapInformationVisibility, visible: boolean | ((previous: boolean) => boolean)) => {
    const value=typeof visible==='function'?visible(visibilityRef.current[key]&&!suppressedLayers.has(key)):visible;
    if(value)updateLayerList(previous=>revealMapLayer(previous,key));
    const next = { ...visibilityRef.current, [key]: value };
    visibilityRef.current = next;
    setMapVisibility(next);
    try { window.localStorage.setItem(MAP_INFORMATION_VISIBILITY_KEY, JSON.stringify(next)); }
    catch { /* Keep the current session usable when storage is unavailable. */ }
  }, [suppressedLayers,updateLayerList]);
  const showHazardInformation = mapVisibility.hazard;
  const setShowHazardInformation = useCallback((visible: boolean | ((previous: boolean) => boolean)) => setMapInformationVisible('hazard', visible), [setMapInformationVisible]);
  const [independentHazards, setIndependentHazards] = useState<ReferenceMapPoint[]>([]);
  const [hazardLoadError, setHazardLoadError] = useState<string | null>(null);
  const [isNavigationalWarningOpen, setIsNavigationalWarningOpen] = useState(false);
  const [warningData, setWarningData] = useState<WarningData | null>(null);
  const [isLayerModalOpen, setIsLayerModalOpen] = useState(false);
  const [fieldState,setFieldState]=useState(EMPTY_FIELD_LAYERS);
  const [fieldReady,setFieldReady]=useState(false),[fieldError,setFieldError]=useState('');
  const [fieldEditor,setFieldEditor]=useState<FieldEditorTarget|null>(null);
  const [fieldPicking,setFieldPicking]=useState(false),[fieldPicked,setFieldPicked]=useState<{lat:number;lng:number}|null>(null);
  useEffect(()=>{
    let live=true;
    void readFieldLayers().then(value=>{if(live){setFieldState(value);setFieldReady(true);}}).catch(()=>{if(live)setFieldError('현장기록 저장소를 열지 못했습니다.');});
    return()=>{live=false;};
  },[]);
  useEffect(()=>{if(route.screen!=='notebook'){setFieldEditor(null);setFieldPicking(false);setFieldPicked(null);}},[route.screen]);
  const changeFieldLayers=useCallback(async(update:(layers:FieldLayer[])=>FieldLayer[])=>{
    if(!fieldReady)throw Error('현장기록 저장소를 열 수 없습니다.');
    setFieldState(await commitFieldLayers(fieldState.revision,update(fieldState.layers)));
  },[fieldReady,fieldState]);
  const setFieldLayerVisible=async(id:string,visible:boolean)=>{
    const layer=fieldState.layers.find(row=>row.id===id);
    if(!layer)return;
    if(layer.visible!==visible)await changeFieldLayers(old=>old.map(row=>row.id===id?{...row,visible}:row));
    if(visible)updateLayerList(previous=>revealMapLayer(previous,'field:'+id));
  };
  useEffect(()=>{
    if(loadingLayers||!fieldReady)return;
    const ids=[...DEFAULT_MAP_INFORMATION_ORDER,...storedLayers.map(layer=>layer.id),...fieldState.layers.map(layer=>'field:'+layer.id)];
    updateLayerList(previous=>pruneMapLayerList(previous,ids));
  },[loadingLayers,fieldReady,storedLayers,fieldState.layers,updateLayerList]);
  const openFieldEditor=useCallback((target:FieldEditorTarget)=>{setFieldPicked(null);setFieldEditor(target);},[]);
  const fieldOverlay=useMemo(()=>({
    layers:fieldState.layers.map(layer=>fieldMapLayer(suppressedLayers.has('field:'+layer.id)?{...layer,visible:false}:layer)),
    data:Object.fromEntries(fieldState.layers.map(layer=>['field:'+layer.id,fieldCollection(layer)])),
  }),[fieldState.layers,suppressedLayers]);
  const [selectedMapFeature, setSelectedMapFeature] = useState<(SpatialFeatureTarget & { geometry: SpatialFeature['geometry'] }) | null>(null);
  const [isMapFeatureEditing, setIsMapFeatureEditing] = useState(false);
  const mapFeatureLayer = selectedMapFeature && layers.find(layer => layer.id === selectedMapFeature.layerId);
  const mapFeature = selectedMapFeature && geoJsonLayersData[selectedMapFeature.layerId]?.features[selectedMapFeature.featureIndex];
  const hasMapFeatureDetail = !!mapFeatureLayer && !!mapFeature && mapFeature.geometry === selectedMapFeature?.geometry;
  const selectMapFeature = useCallback<SelectMapFeature>(target => {
    if(target.layerId.startsWith('field:')){
      const layer=fieldState.layers.find(row=>'field:'+row.id===target.layerId),point=layer?.points[target.featureIndex];
      if(layer&&point)openFieldEditor({layerId:layer.id,point,inspect:true});
      return;
    }
    const layer = layers.find(item => item.id === target.layerId);
    const feature = geoJsonLayersData[target.layerId]?.features[target.featureIndex];
    if (layer && feature && isEditableMapFeature(layer, feature)) setSelectedMapFeature({ ...target, geometry: feature.geometry });
  }, [layers, geoJsonLayersData,fieldState.layers,openFieldEditor]);
  const closeLayerModal = () => {
    setIsLayerModalOpen(false);
    setIsMapFeatureEditing(false);
  };
  useEffect(() => {
    if (route.screen === 'notebook') return;
    setSelectedMapFeature(null);
    if (isMapFeatureEditing) {
      setIsMapFeatureEditing(false);
      setIsLayerModalOpen(false);
    }
  }, [route.screen, isMapFeatureEditing]);
  const [warningDocument, setWarningDocument] = useState<string | null>(null);
  const [warningFocus, setWarningFocus] = useState<WarningMapFocus | null>(null);
  const warningMap = useMemo(() => buildWarningMap(warningData?.snapshot ?? null), [warningData?.snapshot]);
  const warningFeatures = useMemo(() => warningMapFeatures(warningMap.areas), [warningMap]);
  useEffect(() => {
    if (!showHazardInformation || route.screen !== 'notebook') setWarningFocus(null);
    if (route.screen !== 'notebook' || (!showHazardInformation && !isLayerModalOpen)) return;
    const controller = new AbortController();
    const preview = import.meta.env.DEV && document.querySelector('meta[name="bada-nav-warning-preview"]')?.getAttribute('content') === '1';
    const base = preview ? import.meta.env.BASE_URL + '__dev/' : import.meta.env.BASE_URL;
    void fetchWarningData(base, controller.signal).then(data => { if (!controller.signal.aborted) setWarningData(data); });
    return () => controller.abort();
  }, [showHazardInformation, isLayerModalOpen, route.screen]);
  useEffect(() => { if (route.screen !== 'notebook') { setIsNavigationalWarningOpen(false); setWarningDocument(null); } }, [route.screen]);
  const handleSelectWarning = useCallback((id: string) => {
    const area = warningMap.areas.find(item => item.id === id);
    if (area) { setWarningDocument(area.docNum); setIsNavigationalWarningOpen(true); }
  }, [warningMap]);
  const handleFocusWarning = useCallback((id: string) => {
    const area = warningMap.areas.find(item => item.id === id);
    if (!area) return;
    setShowHazardInformation(true);
    setWarningFocus({ id, vertices: area.vertices, nonce: Date.now() });
    setIsNavigationalWarningOpen(false);
  }, [warningMap, setShowHazardInformation]);
  const [isColorFilterOpen, setIsColorFilterOpen] = useState<boolean>(false);
  const colorFilterPopoverRef = useRef<HTMLLIElement | null>(null);
  const [selectedFeature, setSelectedFeature] = useState<DockingFeature | null>(null);

  // 3. 모달 및 지도 인터랙션 모드 상태
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isContactsOpen,setIsContactsOpen]=useState(false);
  const contactBook=useContactDirectory(isContactsOpen);
  const [reportMemory,setReportMemory]=useState<{uid:string|null;draft:FieldReportDraft}>({uid:performed.uid,draft:{memo:'',photos:[]}});
  const reportSession=reportMemory.uid===performed.uid?reportMemory:{uid:performed.uid,draft:{memo:'',photos:[]}};
  const reportIdentity=useRef(performed.uid);
  useLayoutEffect(()=>{reportIdentity.current=performed.uid;},[performed.uid]);
  const [reportTargetFeature, setReportTargetFeature] = useState<DockingFeature | null>(null);
  const [customReportCoords, setCustomReportCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isReportPickMode, setIsReportPickMode] = useState(false);
  const [rockMode, setRockMode] = useState<RockPanelMode | null>(null);
  const [rockSelectedId, setRockSelectedId] = useState<string | null>(null);
  const [rockPicking, setRockPicking] = useState(false);
  const [rockPicked, setRockPicked] = useState<{lat: number; lng: number; nonce: number} | null>(null);
  const [rockVessel, setRockVessel] = useState<RockVessel>('101');
  const rockVisible = layers.find(layer => layer.id === 'docking')?.visible !== false;
  const rockWorkspace = useRockDocking(route.screen === 'notebook' && (rockVisible || rockMode !== null));
  const rockViewport = useRef({ lat: 34.8195, lng: 128.552, zoom: 11 });
  const rockReturnViewport = useRef(rockViewport.current);
  const mobViewportReady=useRef(false),mobPreviewing=useRef(false),mobPreviewReturn=useRef(rockViewport.current);
  const observeRockViewport = useCallback((view: {lat: number; lng: number; zoom: number}) => { rockViewport.current = view;mobViewportReady.current=true;if(mobCurrent.current.selecting&&!mobPreviewing.current)mobCurrent.current.selectPosition(view.lat,view.lng); }, []);
  const hasRockPoints = rockWorkspace.points.length > 0;
  const rockTidesWanted = route.screen === 'notebook' && rockWorkspace.ready && hasRockPoints && (rockVisible || rockMode === 'brief' || rockMode === 'detail');
  const rockTrialHeights = useRockTrialTides(rockTidesWanted);
  useEffect(() => { if (route.screen !== 'notebook') { setRockMode(null); setRockSelectedId(null); setRockPicking(false); } }, [route.screen]);
  // Stable identity until a marker's visible data/color actually changes; clock
  // updates must not recreate either engine's map overlays every minute.
  const rockMarkerKey = JSON.stringify(rockVisible && route.screen === 'notebook' && rockWorkspace.ready
    ? rockWorkspace.points.map(p => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, state: rockComparison(trialRockHeight(rockTrialHeights, p), p.ranges[rockVessel]) })) : []);
  const rockMarkers = useMemo<readonly RockMapPoint[]>(() => JSON.parse(rockMarkerKey), [rockMarkerKey]);
  const rockSelected = rockWorkspace.points.find(p => p.id === rockSelectedId);
  const rockHeight = rockSelected ? trialRockHeight(rockTrialHeights, rockSelected) : null;


  const showPorpoiseLayer = mapVisibility.porpoise;
  const setShowPorpoiseLayer = useCallback((visible: boolean | ((previous: boolean) => boolean)) => setMapInformationVisible('porpoise', visible), [setMapInformationVisible]);
  const permitWorkspace = useActivityPermits();
  const permitVisible = mapVisibility.permits;
  const setPermitVisible = useCallback((visible: boolean | ((previous: boolean) => boolean)) => setMapInformationVisible('permits', visible), [setMapInformationVisible]);
  const [permitPanel, setPermitPanel] = useState<'list' | 'detail' | null>(null);
  const [selectedPermit, setSelectedPermit] = useState<(PermitSnapshot & { id: string }) | null>(null);
  const [permitFocus, setPermitFocus] = useState<PermitMapFocus | null>(null);
  useEffect(() => { if (route.screen !== 'notebook') { setPermitPanel(null); setSelectedPermit(null); setPermitFocus(null); } }, [route.screen]);
  useEffect(() => { setSelectedPermit(null); setPermitPanel(current => current === 'detail' ? null : current); }, [permitWorkspace.profile?.uid]);
  const permitMapRecords = useMemo(
    () => activePermitRecords(permitWorkspace.records, permitWorkspace.today),
    [permitWorkspace.records, permitWorkspace.today],
  );
  const permitMapLayers = useMemo(() => [searchHistoryLayer(mapVisibility.search_history&&route.screen==='notebook'), ...layers.filter(layer => layer.id !== 'hazard'), ...(route.screen==='notebook'?fieldOverlay.layers:[]), warningMapLayer(showHazardInformation && route.screen === 'notebook'), permitLayer(layers.find(l => l.id === 'protected_area'), permitVisible && route.screen === 'notebook')], [layers, permitVisible, showHazardInformation, route.screen, mapVisibility.search_history,fieldOverlay.layers]);
  const permitMapData = useMemo(() => ({ ...geoJsonLayersData,...fieldOverlay.data, [SEARCH_HISTORY_LAYER_ID]:historyData, hazard: warningFeatures, [PERMIT_LAYER_ID]: permitFeatureCollection(permitMapRecords) }), [geoJsonLayersData, permitMapRecords, warningFeatures, historyData,fieldOverlay.data]);
  const [porpoiseModalCoords, setPorpoiseModalCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedPorpoise, setSelectedPorpoise] = useState<PorpoiseRecord | null>(null);

  const [isMapFocused, setIsMapFocused] = useState(false);
  const [foregroundGps] = useState(() => createForegroundGps({
    isVisible: () => document.visibilityState !== 'hidden',
    watch: (success, failure, positionOptions) => watchGpsPosition({ geolocation: navigator.geolocation, success, failure, positionOptions }),
  }));
  const {
    active: isPorpoiseAddMode, pending: isPorpoiseGpsPending,
    setActive: setIsPorpoiseAddMode, press: handlePorpoisePress, select: handleMapClickForPorpoise,
  } = usePorpoiseLocationPicker({
    enabled: route.screen === 'notebook' && !isMapFocused,
    requestGps: foregroundGps.request,
    onPick: (lat, lng) => { setPorpoiseModalCoords({ lat, lng }); setSelectedPorpoise(null); },
    onGpsPick: (lat, lng) => { setFlyTarget({ lat, lng, zoom: 14, nonce: Date.now() }); },
  });
  useEffect(() => { if (isHomeScreen || isCalendarScreen) setIsMapFocused(false); }, [isHomeScreen, isCalendarScreen]);

  const showHomeFromHelm = useCallback(() => navigateToScreen('home'), [navigateToScreen]);
  const { current: helm, open: openHelm, navigate: navigateHelm, leave: leaveHelm } = useHelmNavigation(showHomeFromHelm);
  const [externalRoadviewTarget, setExternalRoadviewTarget] =
    useState<RoadviewTargetLocation | null>(null);

  const handleOpenSourcesInfo = useCallback((sourceId?: SourceCategoryKey) => {
    openHelm({ section: 'sources', source: sourceId });
  }, [openHelm]);
  const [portSelectorTarget, setPortSelectorTarget] = useState<{
    waypointId: string;
    label: string;
  } | null>(null);

  const handleOpenWorkspaceFromHome = useCallback(
    (target: 'notebook' | 'navigation') => {
      setLastTriggeredCardId(target);
      setHasEnteredWorkspace(true);
      navigateToScreen(target, 'route');
      window.setTimeout(() => {
        workspaceHeadingRef.current?.focus({ preventScroll: true });
      }, 60);
    },
    [navigateToScreen],
  );

  // 인트로 허브에서 '꼬미의 바다수첩' 세부 프리셋(위험주의 9 / 전체 55 / 공간 레이어)으로 직행
  const handleOpenNotebookPresetFromHome = useCallback(
    (preset: NotebookLaunchPreset) => {
      setLastTriggeredCardId('notebook');
      setHasEnteredWorkspace(true);
      setIsPorpoiseAddMode(false);
      setIsReportPickMode(false);
      setIsColorFilterOpen(false);
      if (preset === 'hazard') {
        setSelectedColors(['red']);
        setSelectedRegion('all');
        setDockingSearchQuery('');
      } else if (preset === 'all') {
        setSelectedColors([...ALL_MARKER_COLORS]);
        setSelectedRegion('all');
        setDockingSearchQuery('');
      } else if (preset === 'layers') {
        setIsColorFilterOpen(false);
        setIsLayerModalOpen(true);
      }
      navigateToScreen('notebook', 'route');
      window.setTimeout(() => {
        workspaceHeadingRef.current?.focus({ preventScroll: true });
      }, 60);
    },
    [navigateToScreen, setIsPorpoiseAddMode],
  );

  // 인트로 허브에서 '바닷길 콕콕' 세부 탭(시간계산 / 해상기상 판정)으로 직행
  const handleOpenNavigationPanelFromHome = useCallback(
    (panel: NavPanelType) => {
      setLastTriggeredCardId('navigation');
      setHasEnteredWorkspace(true);
      setIsPorpoiseAddMode(false);
      setIsReportPickMode(false);
      setIsColorFilterOpen(false);
      navigateToScreen('navigation', panel);
      window.setTimeout(() => {
        workspaceHeadingRef.current?.focus({ preventScroll: true });
      }, 60);
    },
    [navigateToScreen, setIsPorpoiseAddMode],
  );

  const handleReturnToHome = useCallback(() => {
    // Home 복귀 시 일시적인 픽커 모드 및 모달은 종료하고 주요 작업 상태(항로/필터/카메라)는 보존
    setIsPorpoiseAddMode(false);
    setIsReportPickMode(false);
    setIsColorFilterOpen(false);
    setIsLayerModalOpen(false);
    setIsReportModalOpen(false);
    setIsContactsOpen(false);
    setExternalRoadviewTarget(null);
    setPortSelectorTarget(null);
    navigateHome(navSubTab);
  }, [navigateHome, navSubTab, setIsPorpoiseAddMode]);

  // 4. GPS, 온라인 상태 및 PWA 설치 프롬프트
  const [userLocation, setUserLocation] = useState<DisplayGpsLocation | null>(null);
  const currentLocation = useCallback(() => {
    const marker = foregroundGps.getSnapshot();
    return marker?.isSimulated ? marker : foregroundGps.getFreshFix();
  }, [foregroundGps]);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [flyTarget, setFlyTarget] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    nonce: number;
  } | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const cancelManualGps = useRef<(() => void) | undefined>(undefined);
  const searchGps = useSearchGpsRecorder(fix => { foregroundGps.acceptExternal(fix); setUserLocation(fix); },
    () => foregroundGps.setBlocked('recording', true));
  useLayoutEffect(() => {
    const sync = () => {
      const session = searchGps.getSnapshot().session;
      foregroundGps.setBlocked('recording', !!session && session.status !== 'completed');
    };
    sync();
    return searchGps.subscribe(sync);
  }, [searchGps, foregroundGps]);
  const mob = useMobSupport({
    accountId:performed.uid, locationSource: foregroundGps, inNotebook: route.screen === 'notebook',
    beforeRequest: () => {
      if (!mobCurrent.current.location || mobCurrent.current.selecting) searchGps.setMobActive(true);
      cancelManualGps.current?.();
    },
    onLocation: fix => { foregroundGps.acceptExternal(fix); setUserLocation(fix); },
  });
  const gpsHelmPage = helm?.entry.page;
  useLayoutEffect(() => {
    const map = !gpsHelmPage && (route.screen === 'notebook' || route.screen === 'navigation');
    const surface = gpsHelmPage ? `helm:${gpsHelmPage}` : `${route.screen}:${route.panel}`;
    foregroundGps.setSurface(map ? 'map' : 'general', surface);
  }, [foregroundGps, gpsHelmPage, route.screen, route.panel]);
  useEffect(() => {
    const sync = () => foregroundGps.setVisible(document.visibilityState !== 'hidden');
    const hide = () => foregroundGps.setVisible(false);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
    window.addEventListener('pagehide', hide);
    let mounted = true;
    queueMicrotask(() => { if (mounted) sync(); });
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pageshow', sync);
      window.removeEventListener('pagehide', hide);
      hide();
    };
  }, [foregroundGps]);
  const mobFocus=mob.phase==='active'&&(mob.selecting||!mob.location);
  useEffect(()=>searchGps.setMobActive(mobFocus),[searchGps,mobFocus]);
  const mobPrevious = mob.gpsStale || mob.gps !== 'success' || !!mob.trackingError || mob.background;
  const [mobHistoryOpen,setMobHistoryOpen]=useState(false),[mobDetailOpen,setMobDetailOpen]=useState(false),[mobPreview,setMobPreview]=useState<{uid:string|null;record:MobRecord}|null>(null),[exportRequest,setExportRequest]=useState<{key?:string;nonce:number}|null>(null);
  useLayoutEffect(()=>{mobPreviewing.current=!!mobPreview&&mobPreview.uid===performed.uid;},[mobPreview,performed.uid]);
  const closeMobPreview=()=>{setMobPreview(null);setMobDetailOpen(false);setFlyTarget({...mobPreviewReturn.current,nonce:Date.now()});};
  const openExport=(key?:string)=>setExportRequest({key,nonce:Date.now()});
  const openMobDetail=useCallback(()=>setMobDetailOpen(true),[]);
  const mobMapState = useMemo(() => ({active:mobFocus&&route.screen==='notebook',selecting:mob.selecting,location:mobPreview?.uid===performed.uid?mobPreview.record.location:mob.location,draft:null,origin:mobPreview?.uid===performed.uid?null:mob.fix,previous:mobPrevious||!mobGpsUsable(mob.fix),onMarkerClick:openMobDetail}),[mobFocus,route.screen,mob.selecting,mob.location,mob.fix,mobPrevious,mobPreview,performed.uid,openMobDetail]);
  const mobCurrent=useRef(mob),mobExitPending=useRef(false);mobCurrent.current=mob;
  useEffect(()=>{if(mob.phase==='active'&&mob.selecting&&mobViewportReady.current){const view=rockViewport.current;mob.selectPosition(view.lat,view.lng);}},[mob.phase,mob.selecting,mob.selectPosition]);
  const endMob=async()=>{if(mob.phase!=='active'||mobExitPending.current)return;mobExitPending.current=true;const id=mob.record?.id;try{if(await confirmSearchAction('MOB 대응을 종료하고 저장할까요?','대응 종료')){const current=mobCurrent.current;if(current.phase==='active'&&current.record?.id===id&&current.finish()){setMobDetailOpen(false);setMobPreview(null);}}}finally{mobExitPending.current=false;}};
  const pickMobGps=async()=>{const snapshot=mobCurrent.current,fix=snapshot.fix;if(!fix){snapshot.refreshGps();return;}if(!mobGpsUsable(fix)&&!await confirmSearchAction('GPS 위치가 오래되었거나 정확도가 낮습니다. 이 위치를 사용할까요?','위치 사용'))return;if(mobCurrent.current.record?.id!==snapshot.record?.id||!mobCurrent.current.selecting)return;setFlyTarget({lat:fix.lat,lng:fix.lng,zoom:rockViewport.current.zoom,nonce:Date.now()});snapshot.selectPosition(fix.lat,fix.lng,'GPS');};
  const searchOverlayOpen=useSearchModalOpen();
  const [searchPanelOpen,setSearchPanelOpen]=useState(false);
  useEffect(()=>{if(mob.phase==='active')setSearchPanelOpen(false);},[mob.phase]);
  const searchModalOpen=!!fieldEditor||isContactsOpen||isLayerModalOpen||isReportModalOpen||rockMode!==null||permitPanel!==null||isNavigationalWarningOpen||hasMapFeatureDetail;
  const searchMapPicking=isPorpoiseAddMode||isReportPickMode||rockPicking||fieldPicking;
  const otherSearchWork=searchModalOpen||searchMapPicking;
  const search=useSearchArea(route.screen==='notebook',otherSearchWork&&searchPanelOpen,searchModalOpen&&!searchMapPicking,performed.uid);
  const performedEditing=!!performed.editor&&!mobFocus;
  const searchEditing=searchPanelOpen&&search.state.editing||performedEditing;
  const beginPerformed=(source?:{planId:string;sessionId:string|null},basis:PerformedAreaView|null=null)=>{setIsLayerModalOpen(false);setSearchPanelOpen(false);setHistoryHits([]);setIsMapFocused(false);void performed.begin(source,basis);};
  useEffect(()=>()=>cancelSearchConfirmation(),[]);
  useEffect(()=>{if(route.screen!=='notebook')cancelSearchConfirmation();},[route.screen]);
  const pressSearch=()=>{
    if(fieldPicking)return;
    setIsPorpoiseAddMode(false);setIsReportPickMode(false);setRockPicking(false);setRockMode(null);setPermitPanel(null);setSelectedPermit(null);setPermitFocus(null);
    if(mob.phase==='active'){setSearchPanelOpen(true);setHistoryHits([]);setIsMapFocused(false);if(!search.controller.getSnapshot().mobDraftPending)search.controller.openMenu();return;}

    setSearchPanelOpen(true);
    setHistoryHits([]);
    cancelSearchConfirmation();
    search.controller.suspendForMob();
    if(!search.controller.getSnapshot().mobDraftPending)search.controller.openMenu();
    mob.press();
  };
  const historyInteraction=useRef({items:visibleHistory,blocked:true});
  useLayoutEffect(()=>{historyInteraction.current={items:visibleHistory,blocked:mobFocus||mob.phase==='armed'||searchEditing||otherSearchWork||isMapFocused};},[visibleHistory,mobFocus,mob.phase,searchEditing,otherSearchWork,isMapFocused]);
  const selectHistory=useCallback((id:string,point?:{lat:number;lng:number})=>{const context=historyInteraction.current;if(context.blocked)return;const hits=point?context.items.filter(row=>historyContains(row.vertices,point)):context.items.filter(row=>row.id===id);setHistoryHits(hits.map(row=>row.id));},[]);
  const chooseSearch=(method:SearchMethod)=>{if(mobFocus||otherSearchWork)return;mob.cancelArming();searchGps.closeComparison();search.controller.start(method);};
  const historyDetailVisible=route.screen==='notebook'&&mapVisibility.search_history&&!mobFocus&&mob.phase!=='armed'&&!searchEditing&&!otherSearchWork&&!isMapFocused&&historyHits.length>0&&visibleHistory.some(row=>historyHits.includes(row.id));
  const workspaceHeader=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{const header=workspaceHeader.current,workspace=header?.parentElement;if(!header||!workspace)return;const update=()=>workspace.style.setProperty('--workspace-map-controls-top',(header.getBoundingClientRect().bottom+8)+'px');update();const observer=new ResizeObserver(update);observer.observe(header);return()=>observer.disconnect();},[hasEnteredWorkspace,route.screen]);
  const searchWorkspaceVisible=route.screen==='notebook';
  const searchEntryVisible=searchWorkspaceVisible&&!isMapFocused;
  const searchControlsVisible=searchEntryVisible&&!otherSearchWork&&!searchOverlayOpen&&searchPanelOpen&&!historyDetailVisible&&!search.state.coordinateInputOpen;
  const performedMapEditor=useMemo(()=>performedEditing&&route.screen==='notebook'&&!isMapFocused&&!searchOverlayOpen&&!otherSearchWork&&performed.editor?{id:performed.editor.id,locked:performed.busy,bounds:performed.editor.bounds,anchor:performed.editor.anchor,onPick:performed.pick,onChange:(bounds:NonNullable<typeof performed.editor>['bounds'])=>performed.setEditor(old=>old?.uid===performed.uid?{...old,bounds}:old)}:null,[performed.editor,performedEditing,route.screen,isMapFocused,searchOverlayOpen,otherSearchWork,performed.busy,performed.uid]);
  const performedManager=(close:()=>void,active:boolean,presentation:SearchLibraryPresentation)=><PerformedAreaManager onExport={openExport} active={active} presentation={presentation} history={performed} onCreate={()=>{close();beginPerformed();}} onView={view=>{close();setSearchPanelOpen(false);historyDisplay.setVisible([performedDisplayKey(view)],true);setMapInformationVisible('search_history',true);setSavedSearchFocus({vertices:boundsCorners(view.area.bounds)});setHistoryHits([view.key]);}}/>;
  const cancelMobArming=mob.cancelArming;
  useEffect(()=>{if(search.state.editing)cancelMobArming();},[search.state.editing,cancelMobArming]);
  useEffect(() => () => cancelManualGps.current?.(), []);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true
    );
  });

  // 5. 바닷길 콕콕 - 시간계산기 상태 & 최대 10단계 실행취소(Undo) 히스토리 스택 (WorkspaceDraftRepository + 선박 속력 기기 영속 저장 지원)
  const [speedKnots, setSpeedKnotsState] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem('bada_vessel_speed_knots_v1');
      if (saved !== null) {
        const num = Number(saved);
        if (Number.isFinite(num) && num >= 5 && num <= 45) {
          return num;
        }
      }
    } catch {
      // ignore storage error
    }
    return initialWorkspaceDraft.speedKnots;
  });

  const setSpeedKnots = useCallback((nextSpeed: number) => {
    if (!Number.isFinite(nextSpeed) || nextSpeed < 5 || nextSpeed > 45) return;
    setSpeedKnotsState(nextSpeed);
    try {
      window.localStorage.setItem('bada_vessel_speed_knots_v1', String(nextSpeed));
    } catch {
      // ignore storage error
    }
  }, []);
  // [초기 빈 경로 불변식] 페이지 접속 시 사용자가 아직 선택하지 않은 경로가 미리 지정되어 있지 않도록 항상 빈 배열([])로 시작
  const [routeWaypoints, setRouteWaypoints] = useState<RouteWaypoint[]>([]);
  const [routeUndoStack, setRouteUndoStack] = useState<RouteWaypoint[][]>([]);
  const [isRouteDrawing, setIsRouteDrawing] = useState<boolean>(true);
  const [routeMapTapMode, setRouteMapTapMode] = useState<RouteMapTapMode>('draw');

  // 항로 웨이포인트·선속·등급 필터·권역 필터·지도 배지 토글·제보자명 변경 시 WorkspaceDraftRepository에 자동 영속화 (앱 재시작·SW 업데이트 시 보존)
  useEffect(() => {
    saveWorkspaceDraft({
      routeWaypoints,
      speedKnots,
      selectedColors,
      selectedRegion,
      showLegDurationOnMap,
      showLegDistanceOnMap,
      lastReporterName,
    });
  }, [
    routeWaypoints,
    speedKnots,
    selectedColors,
    selectedRegion,
    showLegDurationOnMap,
    showLegDistanceOnMap,
    lastReporterName,
  ]);

  const commitRouteWaypoints = useCallback(
    (updater: (prev: RouteWaypoint[]) => RouteWaypoint[]) => {
      setRouteWaypoints((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        setRouteUndoStack((stack) => [...stack.slice(-9), prev]);
        return next;
      });
    },
    [],
  );

  // 6. 바닷길 콕콕 - 해상기상 상태판정 훅 (ECMWF IFS HRES + WAM HRES 전용, app_config.json 단일 원천 연결)
  const marineWeather = useMarineWeather(34.8195, 128.552, config.weather_defaults);
  const { updateCoordinates: updateWeatherCoordinates } = marineWeather;

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string, durationMs = 2800) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setGpsStatusMsg(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setGpsStatusMsg(null);
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // PWA 설치 이벤트 리스너
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      showToast('바다꼼꼬미 앱이 기기에 설치되었습니다!');
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [showToast]);

  // 온라인/오프라인 감지
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 정적 GeoJSON 및 항포구·소규모 선착장(ports.json) 비동기 로드
  useEffect(() => {
    const controller = new AbortController();
    const base = import.meta.env.BASE_URL;
    const geoJsonUrl = `${base}data/operational/docking_points.geojson`;
    const portsUrl = `${base}data/ports.json`;

    Promise.all([
      fetch(geoJsonUrl, {
        headers: { Accept: 'application/geo+json, application/json' },
        signal: controller.signal,
      }),
      fetch(portsUrl, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }).catch(() => null),
    ])
      .then(async ([geoRes, portsRes]) => {
        if (!geoRes.ok) {
          throw new Error(`HTTP ${geoRes.status}: 접안 포인트 GeoJSON을 찾을 수 없습니다.`);
        }
        const geoData = (await geoRes.json()) as DockingFeatureCollection;
        if (!geoData || geoData.type !== 'FeatureCollection' || !Array.isArray(geoData.features)) {
          throw new Error('GeoJSON 형식이 올바르지 않습니다 (FeatureCollection 필요).');
        }
        setCollection(geoData);

        if (portsRes && portsRes.ok) {
          const portsData = (await portsRes.json()) as PortsDataset;
          if (Array.isArray(portsData.ports)) {
            setPortsList(portsData.ports);
          }
          if (Array.isArray(portsData.waypoints)) {
            setMarineWaypoints(portsData.waypoints);
          }
          if (typeof portsData.snap_radius_meters === 'number') {
            setSnapRadiusMeters(portsData.snap_radius_meters);
          }
        }
        setErrorMsg(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMsg(err instanceof Error ? err.message : '데이터 로드 실패');
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(import.meta.env.BASE_URL + 'data/operational/hazards.geojson', { signal: controller.signal, cache: 'no-cache' })
      .then(response => { if (!response.ok) throw new Error('항행경보 준비 자료를 불러오지 못했습니다.'); return response.json(); })
      .then(data => setIndependentHazards(hazardPointsFromGeoJson(data)))
      .catch((error: unknown) => { if (!(error instanceof DOMException && error.name === 'AbortError')) setHazardLoadError(error instanceof Error ? error.message : '항행경보 준비 자료 오류'); });
    return () => controller.abort();
  }, []);
  // 접안지 등급별 건수 사전 집계
  const colorCounts = useMemo<Record<MarkerColor, number>>(() => {
    const counts: Record<MarkerColor, number> = {
      red: 0,
      amber: 0,
      green: 0,
      blue: 0,
      purple: 0,
    };
    if (!collection) return counts;
    for (const f of collection.features) {
      const c = f.properties.color;
      if (c in counts) {
        counts[c] += 1;
      }
    }
    return counts;
  }, [collection]);

  const totalDockingCount = collection?.features.length ?? 0;

  // 권역별(전체 / 통영권 / 거제권) 건수 사전 집계
  const regionCounts = useMemo(() => {
    const counts = { all: 0, tongyeong: 0, geoje: 0 };
    if (!collection) return counts;
    for (const f of collection.features) {
      counts.all += 1;
      if (f.properties.id.includes('GJ')) {
        counts.geoje += 1;
      } else {
        counts.tongyeong += 1;
      }
    }
    return counts;
  }, [collection]);

  // 접안 포인트 다중 필터링(등급 + 권역 + 검색어) + 위험도 우선순위(red→amber→green→blue→purple) 자동 정렬
  const filteredFeatures = useMemo(() => {
    if (!collection) return [];
    const activeSet = new Set<MarkerColor>(selectedColors);
    const query = dockingSearchQuery.trim().toLowerCase();
    return collection.features
      .filter((f) => {
        if (!activeSet.has(f.properties.color)) return false;
        if (selectedRegion === 'geoje' && !f.properties.id.includes('GJ')) return false;
        if (selectedRegion === 'tongyeong' && f.properties.id.includes('GJ')) return false;
        if (query) {
          const hay = `${f.properties.id} ${f.properties.name} ${f.properties.purpose} ${f.properties.hazard}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .slice()
      .sort(
        (a, b) =>
          (MARKER_PRIORITY_ORDER[a.properties.color] ?? 99) -
          (MARKER_PRIORITY_ORDER[b.properties.color] ?? 99),
      );
  }, [collection, selectedColors, selectedRegion, dockingSearchQuery]);

  const { visibleFeatures: notebookVisibleFeatures, hazardFeatures: notebookHazardFeatures } = useMemo(
    () => getNotebookDisplay(filteredFeatures, showHazardInformation, independentHazards),
    [filteredFeatures, showHazardInformation, independentHazards],
  );

  const isRedOnly =
    selectedColors.length === 1 && selectedColors[0] === 'red';
  const isAllColorsSelected =
    selectedColors.length === ALL_MARKER_COLORS.length;

  // 등급 선택 팝오버 외부 클릭 및 Escape 닫기 가드
  useEffect(() => {
    if (!isColorFilterOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        colorFilterPopoverRef.current &&
        !colorFilterPopoverRef.current.contains(e.target as Node)
      ) {
        setIsColorFilterOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsColorFilterOpen(false);
      }
    };
    // Collapse after the target's click, so cards do not move between pointerdown and click.
    window.addEventListener('click', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isColorFilterOpen]);

  const handleToggleColor = useCallback(
    (colorKey: MarkerColor) => {
      setSelectedColors((prev) => {
        const exists = prev.includes(colorKey);
        if (exists) {
          const next = prev.filter((c) => c !== colorKey);
          // 최소 1개 등급 활성 보장 가드 (빈 지도 방지)
          if (next.length === 0) {
            showToast('최소 1개 등급이 필요하여 위험주의(기본) 상태로 유지됩니다.');
            return ['red'];
          }
          if (selectedFeature && !next.includes(selectedFeature.properties.color)) {
            setSelectedFeature(null);
          }
          return next;
        }
        const next = [...prev, colorKey].sort(
          (a, b) => MARKER_PRIORITY_ORDER[a] - MARKER_PRIORITY_ORDER[b],
        );
        return next;
      });
    },
    [selectedFeature, showToast],
  );

  const handleResetToHazardOnly = useCallback(() => {
    setSelectedColors(['red']);
    if (selectedFeature && selectedFeature.properties.color !== 'red') {
      setSelectedFeature(null);
    }
    showToast(`위험주의(${colorCounts.red}개소) 집중 표시 모드로 전환되었습니다.`);
  }, [selectedFeature, showToast, colorCounts.red]);

  const handleSelectAllColors = useCallback(() => {
    setSelectedColors([...ALL_MARKER_COLORS]);
    showToast(`운영 접안정보 ${totalDockingCount}곳을 표시합니다.`);
  }, [totalDockingCount, showToast]);

  const handleHazardPrimaryChipClick = useCallback(() => {
    if (!selectedColors.includes('red') || selectedColors.length > 1) {
      setSelectedColors(['red']);
      if (selectedFeature && selectedFeature.properties.color !== 'red') {
        setSelectedFeature(null);
      }
      showToast(`접안 주의등급 ${colorCounts.red}곳을 표시합니다.`);
      return;
    }
    // 이미 위험주의 단독 모드일 때 탭하면 통영·거제 전체 위험지점 시야로 리셋 안내
    setFlyTarget({ lat: 34.8195, lng: 128.552, zoom: 11, nonce: Date.now() });
    showToast(`통영·거제 위험주의 ${colorCounts.red}개소 집중 표시 중 (레이어 메뉴에서 다른 등급도 선택할 수 있습니다.)`);
  }, [selectedColors, selectedFeature, showToast, colorCounts.red]);


  // 지도에서 찍은 좌표를 순서대로 직선 연결한다.
  const routeCalculation = useMemo(() => {
    return calculateRouteSummary(routeWaypoints, speedKnots, portsList, marineWaypoints, 'direct');
  }, [routeWaypoints, speedKnots, portsList, marineWaypoints]);

  // GPS 위치 요청 (실패 시 원인별 명확한 안내 제공, 가상 위치를 실제 GPS로 오인하지 않도록 분리 — RC-SAFETY-02)
  const { refreshGps: refreshMobGps } = mob;
  const handleRequestGps = useCallback(() => {
    if (mob.gps === 'pending') { showToast('MOB GPS 위치 갱신 중입니다.'); return; }
    if (mob.phase === 'active') { refreshMobGps(); return; }
    if (!('geolocation' in navigator)) {
      showToast('GPS 위치 기능을 지원하지 않는 기기입니다. [시뮬레이션 위치] 버튼을 이용해 주세요.');
      return;
    }
    showToast('위성 GPS 신호 수신 중...');
    cancelManualGps.current?.();
    cancelManualGps.current = foregroundGps.request(
      nextLoc => {
        setUserLocation(nextLoc);
        showToast('실제 GPS 위치 수신 완료');
        setFlyTarget({ lat: nextLoc.lat, lng: nextLoc.lng, zoom: 13, nonce: Date.now() });
      },
      reason => {
        const diagnosis = classifyGpsError({ code: reason === 'denied' ? 1 : reason === 'timeout' ? 3 : 2 });
        showToast(diagnosis.message, 4200);
      },
    );
  }, [foregroundGps, showToast, mob.gps, mob.phase, refreshMobGps]);

  const handleSimulateFieldGps = useCallback(() => {
    if (mob.phase === 'active') { showToast('MOB 종료 후 시뮬레이션 위치를 사용할 수 있습니다.'); return; }
    const simLoc = {
      lat: 34.8125,
      lng: 128.5085,
      accuracy: 85,
      isSimulated: true as const,
    };
    setUserLocation(simLoc);
    foregroundGps.simulate(simLoc);
    showToast('통영·거제 한산수도 조사선 GPS(시뮬레이션) 활성화');
    setFlyTarget({ lat: simLoc.lat, lng: simLoc.lng, zoom: 12, nonce: Date.now() });
  }, [foregroundGps, showToast, mob.phase]);

  const handleResetBounds = useCallback(() => {
    setFlyTarget({ lat: 34.8195, lng: 128.552, zoom: 11, nonce: Date.now() });
  }, []);

  const handleFlyToPoint = useCallback((lat: number, lng: number, zoom = 14) => {
    setFlyTarget({ lat, lng, zoom, nonce: Date.now() });
  }, []);
  const closeRock = useCallback(() => { setRockMode(null); setRockSelectedId(null); setRockPicking(false); }, []);
  const focusRock = useCallback((id: string) => {
    const p = rockWorkspace.points.find(item => item.id === id); if (!p) return;
    setRockPicked(null); setRockSelectedId(id); setRockMode('brief'); setIsLayerModalOpen(false); setIsPorpoiseAddMode(false); setIsReportPickMode(false); setSelectedFeature(null);
    if (!rockVisible) toggleLayer('docking');
    handleFlyToPoint(p.lat, p.lng, 15);
  }, [rockWorkspace.points, rockVisible, toggleLayer, handleFlyToPoint, setIsPorpoiseAddMode]);
  const selectRock = useCallback((id: string) => { setRockPicked(null); setRockSelectedId(id); setRockMode('brief'); setSelectedFeature(null); }, []);
  const pickRock = useCallback(() => {
    rockReturnViewport.current = rockViewport.current; setIsLayerModalOpen(false); setIsPorpoiseAddMode(false); setIsReportPickMode(false); setRockPicking(true);
  }, [setIsPorpoiseAddMode]);
  const cancelRockPick = useCallback(() => { setRockPicking(false); const v = rockReturnViewport.current; handleFlyToPoint(v.lat, v.lng, v.zoom); }, [handleFlyToPoint]);
  const handleFocusPermit = useCallback((p: PermitSnapshot & { id: string }) => {
    setIsPorpoiseAddMode(false); setIsReportPickMode(false); setSelectedFeature(null);
    // An explicit selection turns the layer ON for all live, valid permits.
    // Selection requests a camera move only; it never adds a snapshot to the map.
    setSelectedPermit(p); setPermitVisible(true); setPermitPanel('detail');
    setPermitFocus({ vertices: p.vertices, nonce: Date.now() });
    setHasEnteredWorkspace(true); navigateToScreen('notebook', 'route');
  }, [navigateToScreen, setIsPorpoiseAddMode, setPermitVisible]);
  const handleSelectPermit = useCallback((id: string) => {
    const p = permitWorkspace.records.find(item => item.id === id) ?? (selectedPermit?.id === id ? selectedPermit : null);
    if (p) handleFocusPermit(p);
  }, [permitWorkspace.records, selectedPermit, handleFocusPermit]);
  const handleCalendarPermit = useCallback((id: string, snapshot: PermitSnapshot) => {
    handleFocusPermit(permitWorkspace.records.find(p => p.id === id) ?? { ...snapshot, id });
  }, [permitWorkspace.records, handleFocusPermit]);

  // PWA 앱 설치 핸들러
  const handleInstallClick = async () => {
    if (isStandalone) return;
    const prompt = deferredPrompt;
    if (!prompt) throw new Error('Installation prompt is unavailable');
    // Native prompts are single-use, including when the user dismisses one.
    setDeferredPrompt(null);
    await prompt.prompt();
    await prompt.userChoice;
  };

  // [3.2.C] 등록된 136개 항구·선착장 즉시 선택 처리 (지도 마커 선택 및 [항구선택] 모달 공통 창구)
  const handleSelectRoutePort = useCallback(
    (
      portId: string,
      targetSlot?: 'start' | 'end' | 'add_waypoint' | 'new_waypoint' | string | null,
    ) => {
      const port = portsList.find((p) => p.id === portId);
      if (!port) return;

      // 지도 마커 직접 클릭(!targetSlot) 시:
      // - '이동만(pan_only)' 모드이고 이미 항로가 완료된 상태에서도 등록 항구 마커 클릭은 경유지 토글/추가 지원
      // - '항로 그리기(isRouteDrawing)' 중에는 찍은 순서대로 순차 연결(1 ➔ 2 ➔ 3)하되, 이미 중간 경유지인 마커 재클릭은 즉시 해제
      const effectiveSlot =
        !targetSlot && routeMapTapMode === 'set_start'
          ? 'start'
          : !targetSlot && routeMapTapMode === 'set_end'
            ? 'end'
            : !targetSlot && routeMapTapMode === 'add_waypoint'
              ? 'add_waypoint'
              : targetSlot;

      const result =
        !effectiveSlot && isRouteDrawing
          ? appendSequentialRouteWaypoint(
              {
                name: port.name,
                lat: port.lat,
                lng: port.lng,
                matchedPortId: port.id,
                isCustomCoord: false,
                subCategory: port.subCategory,
                facilityLabel: port.facilityLabel,
                minDepthMeters: port.minDepthMeters,
                tidalSensitivity: port.tidalSensitivity,
                maxVesselTons: port.maxVesselTons,
                hazards: port.hazards,
              },
              routeWaypoints,
            )
          : applyDirectPortSelection(port, routeWaypoints, effectiveSlot);

      if (result.error) {
        showToast(result.error);
        return;
      }

      const { waypoints: nextWaypoints, notice } = sanitizeCommittedRouteWaypoints(
        result.waypoints,
      );
      commitRouteWaypoints(() => nextWaypoints);
      setShowPortMarkersOnMap(true);
      if (routeMapTapMode === 'set_start' || routeMapTapMode === 'set_end') {
        setRouteMapTapMode('draw');
      }

      if (nextWaypoints.length === 1) {
        showToast(notice ?? `출발지: ${port.name}`);
      } else if (nextWaypoints.length >= 2) {
        if (result.addedRole === 'removed_waypoint') {
          showToast(notice ?? `경유지 해제됨: ${port.name} ([실행취소]로 복구 가능)`);
        } else {
          const roleLabel =
            result.addedRole === 'start'
              ? '출발지'
              : result.addedRole === 'waypoint'
                ? '경유지 추가'
                : '도착지';
          showToast(notice ?? `${roleLabel}: ${port.name}`);
        }
      }
    },
    [
      portsList,
      routeWaypoints,
      isRouteDrawing,
      routeMapTapMode,
      commitRouteWaypoints,
      showToast,
    ],
  );

  // 마커를 이동하더라도 드롭한 좌표를 그대로 사용한다.
  const handleUpdateWaypointPos = useCallback(
    (id: string, lat: number, lng: number) => {
      commitRouteWaypoints((prev) => moveStraightRoutePoint(prev, id, lat, lng));
      showToast('지점 위치를 이동했습니다.');
    },
    [commitRouteWaypoints, showToast],
  );

  // 지도 클릭 좌표를 보정하거나 항구에 맞추지 않고 순서대로 추가한다.
  const handleMapClickForRoute = useCallback(
    (lat: number, lng: number) => {
      const id = crypto.randomUUID();
      commitRouteWaypoints((prev) =>
        appendStraightRoutePoint(prev, lat, lng, id),
      );
    },
    [commitRouteWaypoints],
  );

  // [RC-BERTH-05 해결] [✅ 도착 완료] 클릭 시 항로를 확정하고 지도를 '이동만(pan_only)' 모드로 자동 잠금 (오터치 원천 방지)
  const handleCompleteRoute = useCallback(() => {
    if (routeWaypoints.length < 2) {
      showToast('출발지와 도착지를 최소 2곳 이상 지정해 주세요.');
      return;
    }
    commitRouteWaypoints((prev) => sanitizeCommittedRouteWaypoints(prev).waypoints);
    setIsRouteDrawing(false);
    setRouteMapTapMode('pan_only');
    showToast('✅ 항로 설정이 완료되어 지도가 [이동만] 모드로 잠겼습니다.');
  }, [routeWaypoints.length, commitRouteWaypoints, showToast]);

  const handleChangeRouteMapTapMode = useCallback(
    (nextMode: RouteMapTapMode) => {
      setRouteMapTapMode(nextMode);
      if (nextMode !== 'pan_only') {
        setIsRouteDrawing(true);
        showToast('✏️ 직선 그리기: 지도를 누르면 좌표가 순서대로 연결됩니다.');
      } else {
        showToast('✋ 이동만 모드: 지도를 탭해도 지점이 추가되지 않습니다.');
      }
    },
    [showToast],
  );

  // [+ 경유지] 버튼 클릭 시 경유지 항구선택 모달 오픈
  const handleAddWaypointButton = useCallback(() => {
    setShowPortMarkersOnMap(true);
    setPortSelectorTarget({
      waypointId: 'new_waypoint',
      label: '경유지 추가',
    });
  }, []);

  const handleRemoveWaypoint = useCallback(
    (id: string) => {
      const target = routeWaypoints.find((wp) => wp.id === id);
      commitRouteWaypoints((prev) => removeStraightRoutePoint(prev, id));
      if (target) {
        showToast(`지점 취소됨: ${target.name}`);
      }
    },
    [routeWaypoints, commitRouteWaypoints, showToast],
  );

  // 중간 경유지 일괄 비우기 (출발지와 목적지만 유지 + A→B→A 비우기 시 A→A 붕괴 방지)
  const handleClearWaypoints = useCallback(() => {
    const intermediateCount = Math.max(0, routeWaypoints.length - 2);
    if (intermediateCount === 0) return;
    commitRouteWaypoints(
      (prev) =>
        sanitizeCommittedRouteWaypoints(prev.filter((wp) => wp.type !== 'waypoint')).waypoints,
    );
    showToast(`중간 경유지 ${intermediateCount}곳이 모두 취소되었습니다 ([실행취소]로 복구 가능)`);
  }, [routeWaypoints.length, commitRouteWaypoints, showToast]);

  // 다중 경유지 순서 위/아래 이동 (이동 후 연속 중복 무결성 검증)
  const handleMoveWaypoint = useCallback(
    (id: string, direction: 'up' | 'down') => {
      commitRouteWaypoints((prev) => {
        const idx = prev.findIndex((wp) => wp.id === id && wp.type === 'waypoint');
        if (idx < 1 || idx >= prev.length - 1) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 1 || targetIdx >= prev.length - 1) return prev;
        const next = [...prev];
        const [moved] = next.splice(idx, 1);
        next.splice(targetIdx, 0, moved);
        return sanitizeCommittedRouteWaypoints(next).waypoints;
      });
      showToast(
        direction === 'up'
          ? '경유지 순서를 앞으로 이동했습니다.'
          : '경유지 순서를 뒤로 이동했습니다.',
      );
    },
    [commitRouteWaypoints, showToast],
  );

  // 직전 경로 변경 실행취소(Undo)
  const handleUndoRoute = useCallback(() => {
    setRouteUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previousWaypoints = stack[stack.length - 1];
      setRouteWaypoints(previousWaypoints);
      return stack.slice(0, -1);
    });
    showToast('↩ 직전 항로 상태로 되돌렸습니다.');
  }, [showToast]);

  const handleReverseRoute = useCallback(() => {
    commitRouteWaypoints((prev) => {
      if (prev.length < 2) return prev;
      const reversed = [...prev].reverse();
      return sanitizeCommittedRouteWaypoints(reversed).waypoints;
    });
    showToast('출발지와 목적지 경로가 반전되었습니다.');
  }, [commitRouteWaypoints, showToast]);

  const handleResetRoute = useCallback(() => {
    setIsRouteDrawing(true);
    setRouteMapTapMode('draw');
    commitRouteWaypoints(() => []);
    showToast('경로를 비웠습니다. 지도를 눌러 새 직선을 그리세요.');
  }, [commitRouteWaypoints, showToast]);

  // 항구 선택 모달에서 항구·소규모 선착장 선택 시 즉시 반영
  const handleSelectPortForWaypoint = useCallback(
    (port: MarinePort) => {
      const targetSlot = portSelectorTarget?.waypointId ?? null;
      handleSelectRoutePort(port.id, targetSlot);
      setPortSelectorTarget(null);
    },
    [portSelectorTarget, handleSelectRoutePort],
  );

  // [RC-BERTH-03 해결] 항구 선택 모달에서 [내 선박 현재 GPS 위치로 설정 — 즉시 적용] 클릭 시 해당 슬롯에 선박 GPS 좌표 즉시 반영
  const handleSelectUserGpsForWaypoint = useCallback(() => {
    const location = currentLocation();
    if (!location && foregroundGps.getSnapshot() && !foregroundGps.getSnapshot()?.isSimulated) {
      showToast('최근 GPS 위치가 없습니다. 현위치를 다시 확인해 주세요.');
      return;
    }
    const activeGps = location ?? {
      lat: 34.8125,
      lng: 128.5085,
      accuracy: 85,
      isSimulated: true as const,
    };
    if (!location) {
      setUserLocation(activeGps);
      if (activeGps.isSimulated) foregroundGps.simulate(activeGps);
    }

    const targetSlot = portSelectorTarget?.waypointId ?? 'start';
    const resolved = resolveSmartWaypoint(
      activeGps.lat,
      activeGps.lng,
      portsList,
      '내 선박 현재 위치',
      snapRadiusMeters,
    );
    const gpsCandidate = resolved.isCustomCoord
      ? {
          ...resolved,
          name: `내 선박 현재 위치 (${activeGps.lat.toFixed(3)}°N, ${activeGps.lng.toFixed(3)}°E)`,
          facilityLabel: activeGps.isSimulated ? '선박 GPS (시뮬레이션)' : '선박 실시간 GPS',
        }
      : resolved;

    const result = applyResolvedWaypointSelection(
      gpsCandidate,
      routeWaypoints,
      targetSlot,
    );
    if (result.error) {
      showToast(result.error);
      return;
    }

    const { waypoints: nextWaypoints, notice } = sanitizeCommittedRouteWaypoints(
      result.waypoints,
    );
    commitRouteWaypoints(() => nextWaypoints);
    setPortSelectorTarget(null);

    if (nextWaypoints.length === 1) {
      showToast(notice ?? `출발지: ${gpsCandidate.name}`);
    } else if (nextWaypoints.length >= 2) {
      showToast(notice ?? `${portSelectorTarget?.label ?? '지점'} 설정: ${gpsCandidate.name}`);
    }
  }, [
    currentLocation,
    foregroundGps,
    portSelectorTarget,
    portsList,
    snapRadiusMeters,
    routeWaypoints,
    commitRouteWaypoints,
    showToast,
  ]);

  // [RC-BERTH-07 해결: 교차 기능 브릿지] 3.1 꼬미의 바다수첩 상세 시트에서 선택한 접안지를 목적지(또는 내 선박 GPS 출발 ➔ 접안지 도착)로 정확히 반영하고 3.2 바닷길 콕콕으로 이동
  const handleNavigateToDockingPoint = useCallback(
    (feature: DockingFeature) => {
      const [lng, lat] = feature.geometry.coordinates;
      const p = feature.properties;
      const matchedPort =
        portsList.find((port) => port.id === p.id) ??
        findNearestRegisteredPort(lat, lng, portsList, snapRadiusMeters);
      updateWeatherCoordinates(lat, lng);
      setSelectedFeature(null);
      setIsPorpoiseAddMode(false);
      setIsReportPickMode(false);
      setIsColorFilterOpen(false);
      setShowPortMarkersOnMap(true);
      setLastTriggeredCardId('navigation');
      switchWorkspaceScreen('navigation', 'route');

      const destCandidate = matchedPort
        ? {
            name: matchedPort.name,
            lat: matchedPort.lat,
            lng: matchedPort.lng,
            matchedPortId: matchedPort.id,
            isCustomCoord: false,
            subCategory: matchedPort.subCategory,
            facilityLabel: matchedPort.facilityLabel,
            minDepthMeters: matchedPort.minDepthMeters,
            tidalSensitivity: matchedPort.tidalSensitivity,
            maxVesselTons: matchedPort.maxVesselTons,
            hazards: matchedPort.hazards,
          }
        : resolveSmartWaypoint(lat, lng, portsList, p.name || '선택 접안지', snapRadiusMeters);

      // 빈 경로이고 현재 선박 GPS가 있는 경우: [내 선박 현재 위치(출발) ➔ 선택 접안지(도착)] 원터치 완성
      const userLocation = currentLocation();
      if (routeWaypoints.length === 0 && userLocation) {
        const startResolved = resolveSmartWaypoint(
          userLocation.lat,
          userLocation.lng,
          portsList,
          '내 선박 현재 위치',
          snapRadiusMeters,
        );
        const startCandidate = startResolved.isCustomCoord
          ? {
              ...startResolved,
              name: `내 선박 현재 위치 (${userLocation.lat.toFixed(3)}°N, ${userLocation.lng.toFixed(3)}°E)`,
              facilityLabel: userLocation.isSimulated
                ? '선박 GPS (시뮬레이션)'
                : '선박 실시간 GPS',
            }
          : startResolved;
        const step1 = applyResolvedWaypointSelection(startCandidate, [], 'start');
        const step2 = applyResolvedWaypointSelection(
          destCandidate,
          step1.waypoints,
          'end',
        );
        if (!step2.error) {
          const { waypoints: nextWaypoints } = sanitizeCommittedRouteWaypoints(
            step2.waypoints,
          );
          commitRouteWaypoints(() => nextWaypoints);
          showToast(`출발(현재 위치) ➔ 도착(${destCandidate.name}) 항로가 연결되었습니다.`);
          return;
        }
      }

      // 출발지가 이미 있으면 'end'(도착지)로, 빈 경로이고 GPS가 없으면 'start'(출발지)로 반영
      const targetSlot = routeWaypoints.length >= 1 ? 'end' : 'start';
      const result = applyResolvedWaypointSelection(
        destCandidate,
        routeWaypoints,
        targetSlot,
      );
      if (result.error) {
        showToast(result.error);
        return;
      }
      const { waypoints: nextWaypoints } = sanitizeCommittedRouteWaypoints(
        result.waypoints,
      );
      commitRouteWaypoints(() => nextWaypoints);
      if (nextWaypoints.length >= 2) {
        showToast(`도착지 설정: ${destCandidate.name}`);
      } else {
        showToast(`출발지 설정: ${destCandidate.name} — 지도에서 도착지를 탭하세요.`);
      }
    },
    [
      portsList,
      snapRadiusMeters,
      routeWaypoints,
      currentLocation,
      updateWeatherCoordinates,
      switchWorkspaceScreen,
      commitRouteWaypoints,
      showToast,
      setIsPorpoiseAddMode,
    ],
  );

  // [RC-BERTH-07 해결: 기상 -> 항로 역방향 브릿지] 해상기상 상태판정에서 조회 중인 해역(500m 내 항구 스냅 또는 실제 해상 좌표 보존)을 즉시 경로에 반영하고 시간계산 탭으로 전환
  const handleAddWeatherCoordAsWaypoint = useCallback(() => {
    const resolved = resolveSmartWaypoint(
      marineWeather.lat,
      marineWeather.lng,
      portsList,
      '기상 조회 해역',
      snapRadiusMeters,
    );
    setShowPortMarkersOnMap(true);
    replaceNavPanel('route');

    const targetSlot =
      routeWaypoints.length >= 2 ? 'add_waypoint' : 'append_sequential';
    const result = applyResolvedWaypointSelection(
      resolved,
      routeWaypoints,
      targetSlot,
    );
    if (result.error) {
      showToast(result.error);
      return;
    }

    const { waypoints: nextWaypoints, notice } = sanitizeCommittedRouteWaypoints(
      result.waypoints,
    );
    commitRouteWaypoints(() => nextWaypoints);
    showToast(notice ?? `기상 조회 해역이 항로에 반영되었습니다: ${resolved.name}`);
  }, [
    marineWeather.lat,
    marineWeather.lng,
    portsList,
    snapRadiusMeters,
    routeWaypoints,
    replaceNavPanel,
    commitRouteWaypoints,
    showToast,
  ]);


  // MapView 및 하위 컴포넌트에 전달되는 핸들러/좌표 객체 참조 안정화 (불필요한 Kakao CustomOverlay 재렌더링 방지)
  const handleSelectFeatureOnMap = useCallback(
    (feature: DockingFeature) => {
      setSelectedFeature(feature);
      const [lng, lat] = feature.geometry.coordinates;
      handleFlyToPoint(lat, lng, 14);
    },
    [handleFlyToPoint],
  );

  const handleSelectPorpoiseOnMap = useCallback((record: PorpoiseRecord) => {
    setIsPorpoiseAddMode(false);
    setSelectedPorpoise(record);
  }, [setIsPorpoiseAddMode]);

  const handleMapClickForReport = useCallback((lat: number, lng: number) => {
    if(fieldPicking){setFieldPicked({lat,lng});setFieldPicking(false);return;}
    if (rockPicking) { setRockPicked({ lat, lng, nonce: Date.now() }); cancelRockPick(); return; }
    setCustomReportCoords({ lat, lng });
    setReportTargetFeature(null);
    setIsReportPickMode(false);
    setIsReportModalOpen(true);
  }, [fieldPicking, rockPicking, cancelRockPick]);

  const handleClearExternalRoadviewTarget = useCallback(() => {
    setExternalRoadviewTarget(null);
  }, []);

  const weatherCoordsMemo = useMemo(
    () => ({ lat: marineWeather.lat, lng: marineWeather.lng }),
    [marineWeather.lat, marineWeather.lng],
  );

  const handleCheckWeatherAtRoutePoint = useCallback(
    (lat: number, lng: number, name: string) => {
      updateWeatherCoordinates(lat, lng);
      replaceNavPanel('weather');
      handleFlyToPoint(lat, lng, 13);
      showToast(`'${name}' 해역 날씨콕콕 탭으로 전환되었습니다.`);
    },
    [updateWeatherCoordinates, replaceNavPanel, handleFlyToPoint, showToast],
  );

  // 인트로 복귀 시 상단 이어하기 배너 요약 문구
  const activeWorkspaceSummary = useMemo(() => {
    if (lastTriggeredCardId === 'navigation') {
      if (routeWaypoints.length >= 2) {
        const startWp = routeWaypoints[0].name;
        const endWp = routeWaypoints[routeWaypoints.length - 1].name;
        return `바닷길 콕콕 · ${startWp} → ${endWp} (약 ${Math.round(routeCalculation.totalDurationMinutes)}분)`;
      }
      if (routeWaypoints.length === 1) {
        return `바닷길 콕콕 · ${routeWaypoints[0].name} 지정 · 다음 지점 선택 대기`;
      }
      return '바닷길 콕콕 · 지도에서 첫 지점 선택 대기 중';
    }
    if (totalDockingCount === 0) return '꼬미의 바다수첩 · 운영 접안정보 0곳';
    return isRedOnly
      ? `꼬미의 바다수첩 · 위험주의 ${filteredFeatures.length}개소 집중 표시 중`
      : `꼬미의 바다수첩 · ${filteredFeatures.length}/${totalDockingCount}개소 표시 중`;
  }, [
    lastTriggeredCardId,
    routeWaypoints,
    routeCalculation.totalDurationMinutes,
    isRedOnly,
    filteredFeatures.length,
    totalDockingCount,
  ]);

  const reportLocation = currentLocation();
  const reportLat = reportTargetFeature
    ? reportTargetFeature.geometry.coordinates[1]
    : (customReportCoords?.lat ?? reportLocation?.lat ?? 34.8195);
  const reportLng = reportTargetFeature
    ? reportTargetFeature.geometry.coordinates[0]
    : (customReportCoords?.lng ?? reportLocation?.lng ?? 128.552);

  return (
    <SearchHistoryVisibilityContext.Provider value={historyDisplay}><div className="relative h-dvh w-full overflow-hidden bg-[#e0f2fe] text-[#003360]">
      <div className="contents" inert={!!helm || undefined}>
      {/* 1. 초기 접속 인트로 허브 (HomeScreen): 새 접속 시 지도/SDK를 미리 로드하지 않고 즉시 표시하며,
          한 번 작업공간에 진입한 뒤 홈으로 복귀하면 오버레이로 열려 하단 작업공간 상태를 보존합니다. */}
      {isHomeScreen && (
        <HomeScreen
          lastTriggeredCardId={lastTriggeredCardId}
          onSelectFeatureCard={handleOpenWorkspaceFromHome}
          onSelectNotebookPreset={handleOpenNotebookPresetFromHome}
          onSelectNavigationPanel={handleOpenNavigationPanelFromHome}
          onSelectCalendar={() => navigateToScreen('calendar')}
          onOpenVessel={target => openHelm({ section: 'vessel', target, fromManagementNotice: true })}
          onOpenSettings={(section = 'thresholds') => openHelm({ section: section === 'thresholds' ? 'main' : section })}
          isCustomThresholds={marineWeather.isCustomThresholds}
          hasActiveWorkspace={hasEnteredWorkspace}
          activeWorkspaceSummary={activeWorkspaceSummary}
          onResumeWorkspace={() =>
            handleOpenWorkspaceFromHome(lastTriggeredCardId ?? 'notebook')
          }
          hazardCount={independentHazards.length}
          totalDockingCount={totalDockingCount}
          totalPortsCount={portsList.length || 136}
          isOnline={isOnline}
        />
      )}


      {mobPreview?.uid===performed.uid&&mobPreview&&route.screen==='notebook'&&<button type="button" className={mobButton+' fixed bottom-2 left-1/2 z-[1200] -translate-x-1/2'} onClick={closeMobPreview}>MOB 이력 조회 닫기</button>}
      {mobHistoryOpen&&route.screen==='notebook'&&<MobHistoryPanel key={performed.uid??'guest'} mob={mob} onClose={()=>setMobHistoryOpen(false)} onExport={openExport} onView={record=>{mobPreviewReturn.current=rockViewport.current;setMobDetailOpen(false);setMobHistoryOpen(false);setMobPreview({uid:performed.uid,record});if(record.location)setFlyTarget({...record.location,zoom:15,nonce:Date.now()});}}/>}
      {exportRequest&&<SearchExportPanel key={(performed.uid??'guest')+':'+exportRequest.nonce} uid={performed.uid} initialKey={exportRequest.key} onClose={()=>setExportRequest(null)}/>}
      {historyDetailVisible&&<SavedSearchHistoryPopup key={(performed.uid??'')+historyHits.join(',')} performed={performedItems.filter(row=>historyHits.includes(row.id)).flatMap(row=>row.records)} legacy={legacyItems.filter(row=>historyHits.includes(row.id)).flatMap(row=>row.records)} history={performed} onClose={()=>setHistoryHits([])} onEdit={view=>beginPerformed(undefined,view)} onManage={openSearchRecordManagement}/>}
      {performedMapEditor&&<PerformedEditorPanel history={performed} onCancel={()=>performed.setEditor(null)}/>}
      {isCalendarScreen && (
        <Suspense fallback={<div className="h-dvh bg-white" />}>
          <CalendarScreen onBackHome={() => navigateHome(navSubTab)} onOpenPermit={handleCalendarPermit} permitWorkspace={permitWorkspace} />
        </Suspense>
      )}

      {/* 2. 메인 작업공간 (WorkspaceScreen): 첫 기능 카드 선택 또는 직접 URL(?screen=...) 진입 시 마운트 후 유지 */}
      {(hasEnteredWorkspace || (!isHomeScreen && !isCalendarScreen)) && (
        <div
          data-map-focused={isMapFocused}
          aria-hidden={isHomeScreen || isCalendarScreen}
          inert={isHomeScreen || isCalendarScreen ? true : undefined}
          className={`bada-workspace relative h-dvh w-full ${
            isHomeScreen || isCalendarScreen
              ? 'pointer-events-none invisible [content-visibility:hidden]'
              : ''
          }`}
        >
          {/* 두 작업 화면이 공유하는 고정 헤더 */}
          <header ref={workspaceHeader}
            className="pointer-events-none fixed inset-x-0 top-0 z-[1000] flex flex-col gap-1 px-2 py-1"
            style={{ paddingTop: 'calc(var(--safe-top) + 0.25rem)' }}
          >
            {(!mobFocus||route.screen!=='notebook')&&<WorkspaceNavigation active={activeMainTab} onHome={handleReturnToHome} headingRef={workspaceHeadingRef} onSwitch={target=>{
              if(target===activeMainTab)return;
              setLastTriggeredCardId(target);setIsPorpoiseAddMode(false);setIsReportPickMode(false);setIsColorFilterOpen(false);switchWorkspaceScreen(target,navSubTab);
            }}/>}

        {/* 3.1 꼬미의 바다수첩 서브 컨트롤 바 (모바일 가로 잘림 제로 · '위험주의' 고정 + 선택형 다중 등급 확장) */}
        {activeMainTab === 'notebook' && (
          <div
            className="pointer-events-auto relative mx-auto flex w-full max-w-3xl flex-col gap-1.5"
          >
            {!mobFocus&&<NotebookToolbar blocked={mob.selecting||searchEditing||fieldPicking} porpoisePending={isPorpoiseGpsPending} porpoiseActive={isPorpoiseAddMode} permitActive={permitPanel!==null} layerActive={isLayerModalOpen} reportActive={isReportModalOpen}
              mobPhase={mob.phase==='active'?'default':mob.phase} remaining={mob.remaining} searchVisible={searchEntryVisible} searchOpen={searchPanelOpen} onSearch={pressSearch}
              onLayer={()=>{mob.cancelArming();setIsColorFilterOpen(false);setIsPorpoiseAddMode(false);setIsLayerModalOpen(true);}}
              onContacts={()=>{mob.cancelArming();setIsPorpoiseAddMode(false);setIsReportPickMode(false);setIsContactsOpen(true);}}
              onReport={()=>{mob.cancelArming();setIsColorFilterOpen(false);setIsPorpoiseAddMode(false);setReportTargetFeature(null);setIsReportModalOpen(true);}}
              onPermit={()=>{mob.cancelArming();setIsPorpoiseAddMode(false);setIsReportPickMode(false);setRockPicking(false);setPermitPanel('list');}}
              onPorpoise={()=>{mob.cancelArming();setIsColorFilterOpen(false);setIsReportPickMode(false);setRockPicking(false);setRockMode(null);setPermitPanel(null);setSelectedPermit(null);setPermitFocus(null);if(!isPorpoiseAddMode){setSearchPanelOpen(false);showToast('지도에서 상괭이를 목격한 위치를 탭하세요.');}handlePorpoisePress();}}/>}
              {route.screen==='notebook'&&<div hidden={!!mobPreview&&mobPreview.uid===performed.uid}><MobWorkspace key={(performed.uid??'guest')+':'+(mob.record?.id??'idle')} mob={mob} detail={mobDetailOpen&&!mobPreview} onDetailClose={()=>setMobDetailOpen(false)} onEnd={()=>void endMob()} onHistory={()=>setMobHistoryOpen(true)} onContacts={()=>setIsContactsOpen(true)} onGpsUse={()=>void pickMobGps()}/></div>}
              <div className="notebook-floating-panels pointer-events-none absolute inset-x-0 top-full mt-1 flex flex-col gap-1">
              <SearchAreaPanel mobReference={mob.phase==='active'&&mob.location?mob.location:null} onMobHistory={()=>setMobHistoryOpen(true)} onExport={openExport} onRefreshHistory={()=>{legacyLocal.refresh();legacyShared.refresh();}} onSharedPreview={row=>{if(!performed.uid)return;historyDisplay.setVisible([sharedDisplayKey(row)],true);setMapInformationVisible('search_history',true);setSharedPreview({row:{...row},uid:performed.uid});setSearchPanelOpen(false);setHistoryHits([]);setIsMapFocused(false);}} performedManager={performedManager} onPerformedRecord={beginPerformed} workspaceVisible={searchWorkspaceVisible} controlsVisible={searchControlsVisible&&!mobFocus} modalOpen={searchOverlayOpen} managementRequest={searchManagementRequest} onActivateRecord={()=>{setSearchPanelOpen(true);setHistoryHits([]);setIsMapFocused(false);}} gps={searchGps} controller={search.controller} onChoose={chooseSearch} onClose={()=>setSearchPanelOpen(false)} hidden={!searchPanelOpen||isMapFocused||historyDetailVisible||mobFocus} suspended={mobFocus} mobPreparing={mob.phase==='armed'}/>


              </div>
          </div>
        )}

        {activeMainTab === 'navigation' && (
          <div className="pointer-events-auto mx-auto grid w-full max-w-3xl grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => replaceNavPanel('route')}
              className={`flex h-8 items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-black tabular-nums transition active:scale-95 sm:h-9 sm:text-xs ${
                navSubTab === 'route'
                  ? 'border-[#397CA8] bg-sky-100 text-[#003360]'
                  : 'border-[#B5C5CF] bg-white text-[#003360] hover:bg-sky-50'
              }`}
            >
              <Navigation className="hidden h-3.5 w-3.5 shrink-0 sm:inline" aria-hidden="true" />
              <span>시간계산</span>
              <span
                className={`rounded px-1.5 py-0.2 text-[10px] font-extrabold ${
                  navSubTab === 'route'
                    ? 'text-[#003360]'
                    : 'text-slate-600'
                }`}
              >
                {Math.round(routeCalculation.totalDurationMinutes)}분
              </span>
            </button>
            <button
              type="button"
              onClick={() => replaceNavPanel('weather')}
              className={`flex h-8 items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-black tabular-nums transition active:scale-95 sm:h-9 sm:text-xs ${
                navSubTab === 'weather'
                  ? 'border-[#397CA8] bg-sky-100 text-[#003360]'
                  : 'border-[#B5C5CF] bg-white text-[#003360] hover:bg-sky-50'
              }`}
            >
              <Waves className="hidden h-3.5 w-3.5 shrink-0 sm:inline" aria-hidden="true" />
              <span>날씨콕콕</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#003360]"><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{backgroundColor:marineWeather.current?.grade==='bad'?'#DC2626':marineWeather.current?.grade==='moderate'?'#D97706':marineWeather.current?.grade==='good'?'#16A34A':'#94a3b8'}}/>
                {marineWeather.current?.grade === 'bad'
                  ? '나쁨'
                  : marineWeather.current?.grade === 'moderate'
                    ? '보통'
                    : marineWeather.current?.grade === 'good'
                      ? '양호'
                      : marineWeather.isLoading
                        ? '조회중…'
                        : '미확인(?)'}
              </span>
            </button>
          </div>
        )}

        {/* 상태 토스트 알림 */}
        {(gpsStatusMsg || isReportPickMode) && (
          <div
            role="status"
            className="pointer-events-auto mx-auto flex items-center gap-1.5 rounded-xl border-2 border-[#00846c] bg-white/98 px-3 py-1 text-[11px] font-extrabold text-[#003360] shadow-xl sm:text-xs"
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#00846c]" />
            <span>
              {isReportPickMode
                ? '지도에서 제보할 위치를 직접 탭하세요.'
                : gpsStatusMsg}
            </span>
          </div>
        )}

        {(errorMsg || hazardLoadError) && (
          <div
            role="alert"
            className="pointer-events-auto mx-auto w-full max-w-xl rounded-2xl border-2 border-[#b2415f] bg-rose-50/98 p-3 text-[#870b41] shadow-2xl"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0 text-[#b2415f]" />
              <p className="text-xs font-black text-[#870b41]">데이터 로드 오류: {errorMsg || hazardLoadError}</p>
            </div>
          </div>
        )}
      </header>

      {/* 메인 100dvh 지도 */}
      <Suspense
        fallback={
          <div className="flex h-dvh w-full items-center justify-center bg-[#e0f2fe] text-xs font-black text-[#003360]">
            해상 전자지도 엔진 준비 중...
          </div>
        }
      >
        <MapView
          searchGps={!mobFocus&&searchPanelOpen&&!historyDetailVisible&&!performedEditing?searchGps:null}
          performedEditor={fieldPicking?null:performedMapEditor} historyGpsTracks={performed.tracks.filter(track=>mapVisibility.search_history&&performedItems.some(item=>item.records.some(view=>view.key===track.id)))}
          searchArea={!fieldPicking&&!mobFocus&&!performedEditing&&searchPanelOpen&&(search.state.editing||search.state.confirmed) ? search.controller : null}
          searchEditing={!fieldPicking&&!mobFocus&&searchEditing}
          mobState={mobMapState}
          onMapClickForMob={mob.selectPosition}
          isMapFocused={isMapFocused}
          onMapFocusChange={setIsMapFocused}
          activeMainTab={activeMainTab}
          navSubTab={navSubTab}
          rockPoints={rockMarkers}
          onSelectRock={selectRock}
          onViewportObserved={observeRockViewport}
          savedSearchFocus={savedSearchFocus}
          sharedSearchPreview={mapVisibility.search_history&&sharedPreview&&!displayState.hidden.has(sharedDisplayKey(sharedPreview.row))&&sharedPreview?.uid===performed.uid&&route.screen==='notebook'&&!mobFocus&&mob.phase!=='armed'&&!otherSearchWork&&!searchOverlayOpen?sharedPreview.row:null}
          onCloseSharedSearchPreview={()=>setSharedPreview(null)}
          searchHistoryItems={visibleHistory}
          onSelectHistory={selectHistory}
          hazardPoints={activeMainTab === 'notebook' ? notebookHazardFeatures : EMPTY_REFERENCE_POINTS}
          portNamePoints={activeMainTab === 'notebook' && mapVisibility.port_names ? namePoints : EMPTY_REFERENCE_POINTS}
          features={activeMainTab === 'notebook' ? notebookVisibleFeatures : filteredFeatures}
          selectedFeature={selectedFeature}
          onSelectFeature={handleSelectFeatureOnMap}
          layers={permitMapLayers}
          geoJsonLayersData={permitMapData}
          warningFocus={showHazardInformation ? warningFocus : null}
          onSelectWarning={handleSelectWarning}
          onSelectMapFeature={selectMapFeature}
          permitFocus={permitFocus}
          onSelectPermit={handleSelectPermit}
          layerLoadErrorIds={layerLoadErrorIds}
          onRetryGeoJsonLayers={retryFailedGeoJsonLayers}
          showPorpoiseLayer={showPorpoiseLayer}
          isPorpoiseAddMode={!mobFocus&&isPorpoiseAddMode}
          fieldPicking={fieldPicking}
          isReportPickMode={!mobFocus&&(isReportPickMode || rockPicking || fieldPicking)}
          porpoiseRecords={porpoiseRecords}
          onSelectPorpoise={handleSelectPorpoiseOnMap}
          onMapClickForPorpoise={handleMapClickForPorpoise}
          onMapClickForReport={handleMapClickForReport}
          routeWaypoints={routeWaypoints}
          routeLegs={routeCalculation.legs}
          portsList={portsList}
          showPortMarkersOnMap={activeMainTab === 'navigation' && navSubTab === 'route' ? false : showPortMarkersOnMap}
          onSelectRoutePort={(portId) => handleSelectRoutePort(portId)}
          selectedLegIndex={
            selectedLegIndex !== null && selectedLegIndex < routeCalculation.legs.length
              ? selectedLegIndex
              : null
          }
          onSelectLeg={undefined}
          showLegDurationOnMap={showLegDurationOnMap}
          showLegDistanceOnMap={showLegDistanceOnMap}
          routeDistanceUnit={routeDistanceUnit}
          fitRouteBoundsTrigger={fitRouteBoundsTrigger}
          onUpdateWaypointPos={handleUpdateWaypointPos}
          onRemoveWaypoint={handleRemoveWaypoint}
          onMapClickForRoute={handleMapClickForRoute}
          weatherCoords={weatherCoordsMemo}
          weatherGrade={marineWeather.current?.grade || 'unknown'}
          onUpdateWeatherCoords={marineWeather.updateCoordinates}
          userLocation={userLocation}
          foregroundGps={foregroundGps}
          onRequestGps={handleRequestGps}
          onSimulateFieldGps={handleSimulateFieldGps}
          flyTarget={flyTarget}
          onResetBounds={handleResetBounds}
          externalRoadviewTarget={externalRoadviewTarget}
          onClearExternalRoadviewTarget={handleClearExternalRoadviewTarget}
        />
      </Suspense>

      {/* 3.2 바닷길 콕콕: 하단 전체폭 패널 (상단 HUD·우측 컨트롤·하단 Leaflet 출처와 충돌 제로) */}
      {activeMainTab === 'navigation' && (
        <aside
          className={`pointer-events-none fixed inset-x-2.5 bottom-4 z-[900] mx-auto sm:inset-x-3 ${navSubTab === 'route' ? 'max-w-[720px]' : 'max-w-xl'}`}
          style={{ paddingBottom: 'var(--safe-bottom)' }}
        >
          <Suspense fallback={null}>
            {navSubTab === 'route' ? (
              <RouteTimeCalculator
                key={routeWaypoints.length === 0 ? 'empty-route' : 'active-route'}
                freeDrawMode
                portsList={portsList}
                waypoints={routeWaypoints}
                speedKnots={speedKnots}
                calculation={routeCalculation}
                onOpenPortSelector={(waypointId, label) => {
                  setPortSelectorTarget({ waypointId, label });
                }}
                onAddWaypoint={handleAddWaypointButton}
                onRemoveWaypoint={handleRemoveWaypoint}
                onClearWaypoints={handleClearWaypoints}
                onMoveWaypoint={handleMoveWaypoint}
                canUndoRoute={routeUndoStack.length > 0}
                onUndoRoute={handleUndoRoute}
                onReverseRoute={handleReverseRoute}
                onChangeSpeed={setSpeedKnots}
                onResetRoute={handleResetRoute}
                isRouteDrawing={isRouteDrawing}
                onCompleteRoute={handleCompleteRoute}
                onStartNewRoute={handleResetRoute}
                routeMapTapMode={routeMapTapMode}
                onChangeRouteMapTapMode={handleChangeRouteMapTapMode}
                onFlyToWaypoint={(lat, lng) => handleFlyToPoint(lat, lng, 13)}
                onCheckWeatherAtPoint={handleCheckWeatherAtRoutePoint}
                showPortMarkersOnMap={showPortMarkersOnMap}
                onTogglePortMarkersOnMap={() => setShowPortMarkersOnMap((v) => !v)}
                totalPortsCount={portsList.length || 136}
                selectedLegIndex={
                  selectedLegIndex !== null && selectedLegIndex < routeCalculation.legs.length
                    ? selectedLegIndex
                    : null
                }
                onSelectLeg={setSelectedLegIndex}
                showLegDurationOnMap={showLegDurationOnMap}
                onToggleLegDurationOnMap={() => setShowLegDurationOnMap((v) => !v)}
                showLegDistanceOnMap={showLegDistanceOnMap}
                onToggleLegDistanceOnMap={() => setShowLegDistanceOnMap((v) => !v)}
                distanceUnit={routeDistanceUnit}
                onChangeDistanceUnit={setRouteDistanceUnit}
                onFitRouteBounds={() => setFitRouteBoundsTrigger((n) => n + 1)}
                onOpenSourcesInfo={handleOpenSourcesInfo}
              />
            ) : (
              <MarineWeatherPanel
                weather={marineWeather}
                waypoints={routeWaypoints}
                onSelectWaypointWeather={(lat, lng, name) => {
                  marineWeather.updateCoordinates(lat, lng);
                  handleFlyToPoint(lat, lng, 13);
                  showToast(`'${name}' 해역 기상 조회 완료`);
                }}
                onAddCurrentWeatherAsWaypoint={handleAddWeatherCoordAsWaypoint}
                onOpenSettings={() => openHelm({ section: 'thresholds' })}
                onRefresh={marineWeather.refresh}
              />
            )}
          </Suspense>
        </aside>
      )}

      {/* 모달 1: 접안 상세 시트 (선택된 포인트가 있을 때만 지연 로드) */}
      {!isMapFocused && selectedFeature && (
        <Suspense fallback={null}>
          <DockingDetailSheet
            key={selectedFeature.properties.id}
            feature={selectedFeature}
            userLocation={currentLocation()}
            onClose={() => setSelectedFeature(null)}
            onFlyToPoint={(lat, lng) => handleFlyToPoint(lat, lng, 15)}
            onRequestNavigateRoute={handleNavigateToDockingPoint}
            onOpenSourcesInfo={handleOpenSourcesInfo}
            onRequestRoadview={(feat) => {
              setExternalRoadviewTarget({
                lat: feat.geometry.coordinates[1],
                lng: feat.geometry.coordinates[0],
                title: feat.properties.name,
                pointId: feat.properties.id,
              });
            }}
            onRequestReport={(feat) => {
              setReportTargetFeature(feat);
              setCustomReportCoords(null);
              setIsReportModalOpen(true);
            }}
          />
        </Suspense>
      )}

      {fieldPicking&&route.screen==='notebook'&&<aside aria-label="현장 지점 위치 선택" className="fixed inset-x-3 top-28 z-[1100] mx-auto flex max-w-xl items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-[#003360]">
        <span>지도를 눌러 지점 위치를 선택하세요</span><button type="button" className="min-h-11 rounded-lg border border-slate-300 px-2" onClick={()=>setFieldPicking(false)}>위치 선택 취소</button>
      </aside>}
      {rockPicking && route.screen === 'notebook' && <aside aria-label="접안 위치 선택" className="fixed inset-x-3 top-28 z-[1100] mx-auto flex max-w-xl items-center justify-between gap-2 rounded-xl border border-sky-200 bg-white p-3 text-sm text-[#003360] shadow-sm"><span>지도를 눌러 접안 위치를 선택하세요</span><button type="button" className="min-h-11 rounded-xl border border-sky-200 px-3" onClick={cancelRockPick}>위치 선택 취소</button></aside>}
      {rockMode && !isHomeScreen && !isCalendarScreen && activeMainTab === 'notebook' && <Suspense fallback={null}>
        <RockDockingPanel workspace={rockWorkspace} mode={rockMode} pointId={rockSelectedId} hidden={rockPicking || isMapFocused || mob.selecting || searchEditing} picked={rockPicked} onPick={pickRock}
          onMode={setRockMode} onNew={() => { setRockSelectedId(null); setRockPicked(null); setRockMode('form'); }} onFocus={focusRock}
          onSaved={id => { setRockSelectedId(id); setRockMode('detail'); }} onClose={closeRock}
          vessel={rockVessel} onVessel={setRockVessel} height={rockHeight} state={rockComparison(rockHeight, rockSelected?.ranges[rockVessel] ?? null)} />
      </Suspense>}

      {/* 모달 2: 공간정보 레이어 관리 (열릴 때만 SHP/GeoJSON 파서 번들과 함께 지연 로드) */}
      {!isMapFocused && !isHomeScreen && !isCalendarScreen && activeMainTab === 'notebook' && isNavigationalWarningOpen && (
        <Suspense fallback={null}>
          <NavigationalWarningPanel mapAreas={warningMap.areas} initialData={warningData} initialDocument={warningDocument} onData={setWarningData} onViewArea={handleFocusWarning} onClose={() => setIsNavigationalWarningOpen(false)} />
        </Suspense>
      )}
      {route.screen === 'notebook' && !isMapFocused && !isLayerModalOpen && mapFeatureLayer && mapFeature
        && hasMapFeatureDetail && <MapFeatureDetail layerId={mapFeatureLayer.id} layerName={mapFeatureLayer.name} feature={mapFeature}
          onClose={() => setSelectedMapFeature(null)}
          onEdit={() => { setIsMapFeatureEditing(true); setIsLayerModalOpen(true); }} />}
      {!isMapFocused && isLayerModalOpen && (
        <Suspense fallback={null}>
          <LayerControlModal
            permitVisible={permitVisible}
            permitCount={permitMapRecords.length}
            onTogglePermits={() => setPermitVisible(v => !v)}
            key={isMapFeatureEditing ? 'map-feature-editor' : 'layer-modal-open'}
            isOpen={isLayerModalOpen&&!fieldPicking}
            fieldLayerControls={{layers:fieldState.layers,commit:changeFieldLayers,onOpen:openFieldEditor,onToggleVisibility:setFieldLayerVisible,
              onView:point=>{setIsLayerModalOpen(false);handleFlyToPoint(point.lat,point.lng,15);},disabled:!fieldReady,error:fieldError}}
            fieldImportControls={(groups,onFinish,onCancel)=><FieldLayerImportReview layers={fieldState.layers} groups={groups} commit={changeFieldLayers} onFinish={onFinish} onCancel={onCancel}/>}
            onClose={closeLayerModal}
            featureTarget={isMapFeatureEditing ? selectedMapFeature ?? undefined : undefined}
            layers={storedLayers}
            mapLayerList={mapLayerList}
            geoJsonLayersData={geoJsonLayersData}
            showHazardInformation={showHazardInformation}
            onToggleHazardInformation={() => setShowHazardInformation((visible) => !visible)}
            onOpenNavigationalWarnings={() => { setWarningDocument(null); setIsNavigationalWarningOpen(true); }}
            onOpenRockDocking={() => { setIsLayerModalOpen(false); setRockSelectedId(null); setRockMode('list'); }}
            onManageSearchRecords={()=>openSearchRecordManagement()} historyVisible={mapVisibility.search_history} onToggleHistory={()=>{if(mapVisibility.search_history)setHistoryHits([]);setMapInformationVisible('search_history',!mapVisibility.search_history);}}
            historyNotices={mapVisibility.search_history?<><PerformedSearchNotices history={performed}/>{legacyLocal.error&&<p role="alert" className="text-xs text-rose-700">{legacyLocal.error}</p>}{legacyShared.error&&<p role="alert" className="text-xs text-rose-700">{legacyShared.error}</p>}</>:null}
            rockDockingCount={rockWorkspace.points.length}
            dockingCount={totalDockingCount}
            warningData={warningData}
            portNamesCount={namePoints.length}
            portNamesVisible={mapVisibility.port_names}
            onTogglePortNames={() => setMapInformationVisible('port_names', !mapVisibility.port_names)}
            onFitProtectedAreas={() => {
              handleFlyToPoint(34.78, 128.44, 11);
              setIsLayerModalOpen(false);
            }}
            dockingFiltersOpen={isColorFilterOpen}
            onToggleDockingFilters={() => setIsColorFilterOpen(open => !open)}
            dockingCardRef={colorFilterPopoverRef}
            notebookDisplayControls={<div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={handleHazardPrimaryChipClick}
                  className="min-h-11 touch-manipulation rounded-xl border border-[#b2415f]/60 bg-rose-50 px-3 text-xs font-bold text-[#870b41] active:bg-rose-100">위험주의</button>
              </div>

            {/* 온디맨드 다중 등급 + 권역·검색 통합 팝오버 (필요한 사용자만 열어서 조석주의·안전접안·전용부두·비상거점·권역 선택) */}
            {isColorFilterOpen && (
              <section
                id="docking-color-filter-popover"
                aria-label="접안지 등급 및 권역 표시 설정"
                className="knps-modal-surface w-full rounded-2xl border-2 border-[#00a79d]/60 bg-white/98 p-3 text-[#003360] shadow-2xl backdrop-blur-xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200 pb-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#b2415f]" />
                    <span className="text-xs font-black text-[#003360] sm:text-sm">
                      접안지 등급 · 권역 필터
                    </span>
                    <span className="rounded-md border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-900">
                      복수 선택 가능 · {notebookVisibleFeatures.length}곳 표시 중
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRegion('all');
                        setDockingSearchQuery('');
                        handleResetToHazardOnly();
                      }}
                      className={`min-h-11 rounded-lg border px-2 py-1 text-[11px] font-black transition active:scale-95 ${
                        isRedOnly && selectedRegion === 'all' && !dockingSearchQuery
                          ? 'border-[#b2415f] bg-rose-100 text-[#870b41]'
                          : 'border-slate-300 bg-white text-[#003360] hover:border-[#b2415f]'
                      }`}
                    >
                      위험주의만 (기본)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRegion('all');
                        setDockingSearchQuery('');
                        handleSelectAllColors();
                      }}
                      className={`min-h-11 rounded-lg border px-2 py-1 text-[11px] font-black transition active:scale-95 ${
                        isAllColorsSelected && selectedRegion === 'all' && !dockingSearchQuery
                          ? 'border-[#00846c] bg-[#00846c] text-white'
                          : 'border-slate-300 bg-white text-[#003360] hover:border-[#00846c]'
                      }`}
                    >
                      전체 {totalDockingCount}곳 보기
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsColorFilterOpen(false)}
                      aria-label="등급 선택 창 닫기"
                      className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* 권역 퀵 필터 + 접안지 빠른 검색 */}
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div
                    role="group"
                    aria-label="해역 권역 필터"
                    className="grid grid-cols-3 gap-1"
                  >
                    {(
                      [
                        { id: 'all', label: `전체 (${regionCounts.all})` },
                        { id: 'tongyeong', label: `통영권 (${regionCounts.tongyeong})` },
                        { id: 'geoje', label: `거제권 (${regionCounts.geoje})` },
                      ] as const
                    ).map((reg) => {
                      const active = selectedRegion === reg.id;
                      return (
                        <button
                          key={reg.id}
                          type="button"
                          onClick={() => {
                            setSelectedRegion(reg.id);
                            if (reg.id === 'tongyeong') {
                              handleFlyToPoint(34.812, 128.435, 11);
                            } else if (reg.id === 'geoje') {
                              handleFlyToPoint(34.835, 128.625, 11);
                            } else {
                              handleResetBounds();
                            }
                          }}
                          className={`min-h-11 rounded-xl border px-2 py-1 text-[11px] font-black transition active:scale-95 ${
                            active
                              ? 'border-[#003360] bg-[#003360] text-white'
                              : 'border-slate-300 bg-white text-[#003360] hover:bg-sky-50'
                          }`}
                        >
                          {reg.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative flex-1 sm:max-w-[230px]">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="search"
                      value={dockingSearchQuery}
                      onChange={(e) => setDockingSearchQuery(e.target.value)}
                      placeholder="접안지명·코드·위험요소 검색"
                      aria-label="접안지명 또는 코드 검색"
                      className="min-h-11 w-full rounded-xl border-2 border-slate-400 bg-white py-1 pr-2.5 pl-8 text-base font-bold text-[#003360] placeholder-slate-500 focus:border-[#00846c] focus:outline-none"
                    />
                  </div>
                </div>

                {/* 1순위: 위험주의 (기본 노출 등급) */}
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => handleToggleColor('red')}
                    aria-pressed={selectedColors.includes('red')}
                    className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-left transition active:scale-[0.99] ${
                      selectedColors.includes('red')
                        ? 'border-[#b2415f] bg-rose-50 text-[#870b41] shadow-xs'
                        : 'border-slate-300 bg-slate-50 text-slate-600 opacity-85 hover:border-[#b2415f]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${
                          selectedColors.includes('red')
                            ? 'border-[#870b41] bg-[#870b41] text-white'
                            : 'border-slate-400 bg-white text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-white shadow-2xs"
                            style={{ backgroundColor: MARKER_COLOR_MAP.red.hex }}
                          />
                          <span className="text-xs font-black text-[#870b41] sm:text-sm">
                            {MARKER_COLOR_MAP.red.label} ({MARKER_COLOR_MAP.red.shortLabel})
                          </span>
                          <span className="rounded bg-rose-200 px-1.5 py-0.5 text-[10px] font-black text-[#870b41]">
                            기본 우선 표시
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] font-bold text-[#484843]">
                          {MARKER_COLOR_MAP.red.description}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-black text-[#870b41] sm:text-sm">
                      {colorCounts.red}곳
                    </span>
                  </button>
                </div>

                {/* 2순위: 필요한 사용자만 선택하는 4개 부가 등급 (2x2 그리드) */}
                <p className="mt-2.5 mb-1.5 text-[11px] font-extrabold text-[#484843]">
                  추가 표시할 접안지 등급 선택 (필요한 항목만 클릭하여 함께 표시)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {SECONDARY_MARKER_COLORS.map((colorKey) => {
                    const meta = MARKER_COLOR_MAP[colorKey];
                    const count = colorCounts[colorKey];
                    const isChecked = selectedColors.includes(colorKey);

                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => handleToggleColor(colorKey)}
                        aria-pressed={isChecked}
                        className={`flex min-h-11 items-start justify-between gap-2 rounded-xl border-2 p-2.5 text-left transition active:scale-[0.98] ${
                          isChecked
                            ? 'border-[#00846c] bg-emerald-50/90 text-[#003360] shadow-xs'
                            : 'border-slate-300 bg-white text-[#484843] hover:border-sky-400'
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-2">
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              isChecked
                                ? 'border-[#00846c] bg-[#00846c] text-white'
                                : 'border-slate-400 bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-700/30"
                                style={{ backgroundColor: meta.hex }}
                              />
                              <span className="truncate text-xs font-black text-[#003360]">
                                {meta.shortLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 line-clamp-1 text-[10px] font-bold text-[#484843]">
                              {meta.description}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-black text-[#00846c]">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-sky-200 pt-2">
                  <span className="text-[11px] font-bold text-[#484843]">
                    선택된 등급:{' '}
                    <strong className="font-black text-[#003360]">
                      {selectedColors.map((c) => MARKER_COLOR_MAP[c].shortLabel).join(' · ')}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsColorFilterOpen(false)}
                    className="min-h-11 rounded-xl border border-[#00846c] bg-[#00846c] px-3 py-1 text-xs font-black text-white shadow-xs active:scale-95"
                  >
                    확인 · 닫기
                  </button>
                </div>
              </section>
            )}

            </div>}
            onToggleLayer={toggleLayer}
            onSaveOperationalLayers={async (params) => {
              const res = await saveOperationalLayers(params);
              showToast('저장했습니다.');
              return res;
            }}
            onFlyToPoint={(lat, lng, zoom) => {
              handleFlyToPoint(lat, lng, zoom ?? 13);
              setIsLayerModalOpen(false);
            }}
            releaseId={releaseId}
            lastSavedAt={lastSavedAt}
            remoteSyncStatus={remoteSyncStatus}
            remoteCommitUrl={remoteCommitUrl}
            snapshots={snapshots}
            showPorpoiseLayer={showPorpoiseLayer}
            onTogglePorpoiseLayer={() => setShowPorpoiseLayer(!showPorpoiseLayer)}
            porpoiseCount={porpoiseRecords.length}
            porpoiseRecords={porpoiseRecords}
          />
        </Suspense>
      )}

      {fieldEditor&&route.screen==='notebook'&&<FieldPointEditor target={fieldEditor} layers={fieldState.layers} visible={!fieldPicking} picked={fieldPicked}
        onClose={()=>setFieldEditor(null)}
        onPick={()=>{mob.cancelArming();setSearchPanelOpen(false);setFieldPicking(true);}}
        onGps={()=>new Promise((resolve,reject)=>{
          foregroundGps.request(fix=>resolve({lat:fix.lat,lng:fix.lng}),reason=>reject(Error(
            reason==='denied'?'위치 접근 권한을 허용하거나 지도에서 위치를 선택하세요.':'GPS 위치를 확인하지 못했습니다. 지도에서 위치를 선택할 수 있습니다.',
          )));
        })}
        onView={point=>{setFieldEditor(null);setIsLayerModalOpen(false);handleFlyToPoint(point.lat,point.lng,15);}}
        onSave={async(layerId,point)=>{const updated=await recordFieldEdit(fieldEditor.point,point);await changeFieldLayers(old=>saveFieldPoint(old,layerId,updated));setFieldEditor(null);}}
        onDelete={async id=>{await changeFieldLayers(old=>old.map(layer=>({...layer,points:layer.points.filter(point=>point.id!==id)})));setFieldEditor(null);}}
      />}
      {isContactsOpen&&route.screen==='notebook'&&<ContactDirectoryModal key={performed.uid??'guest'} book={contactBook} onClose={()=>setIsContactsOpen(false)}/>}
      {/* 모달 3: 현장제보 */}
      {!isMapFocused && isReportModalOpen && (
        <Suspense fallback={null}>
          <FieldReportModal
            key={`report-${performed.uid??'guest'}-${reportTargetFeature?.properties.id ?? 'custom'}-${reportLat.toFixed(4)}-${reportLng.toFixed(4)}`}
            isOpen={isReportModalOpen}
            draft={reportSession.draft}
            onDraftChange={update=>setReportMemory(previous=>{if(reportIdentity.current!==performed.uid)return previous;const current=previous.uid===performed.uid?previous:reportSession;return {...current,draft:update(current.draft)};})}
            onClose={() => {
              setIsReportModalOpen(false);
            }}
            pointId={reportTargetFeature?.properties.id}
            pointName={reportTargetFeature?.properties.name}
            initialLat={reportLat}
            initialLng={reportLng}
            defaultReporterName={lastReporterName}
            onChangeReporterName={setLastReporterName}
            onPickLocationOnMap={() => {
              setIsReportModalOpen(false);
              setIsReportPickMode(true);
            }}
          />
        </Suspense>
      )}

      {permitPanel && !isHomeScreen && !isCalendarScreen && <ActivityPermitPanel key={permitWorkspace.profile?.uid ?? 'guest'} workspace={permitWorkspace} mode={permitPanel}
        selected={selectedPermit} onFocus={handleFocusPermit} onClose={() => { setPermitPanel(null); setSelectedPermit(null); setPermitFocus(null); }} />}
      {/* 모달 4: 상괭이 관찰기록 */}
      {!isMapFocused && (porpoiseModalCoords || selectedPorpoise) && (
        <Suspense fallback={null}>
          <PorpoiseObservationModal
            key={
              selectedPorpoise?.id ??
              `new-${porpoiseModalCoords?.lat.toFixed(5)}-${porpoiseModalCoords?.lng.toFixed(5)}`
            }
            isOpen={Boolean(porpoiseModalCoords || selectedPorpoise)}
            onClose={() => {
              setPorpoiseModalCoords(null);
              setSelectedPorpoise(null);
            }}
            lat={
              selectedPorpoise
                ? selectedPorpoise.lat
                : (porpoiseModalCoords?.lat ?? 34.8195)
            }
            lng={
              selectedPorpoise
                ? selectedPorpoise.lng
                : (porpoiseModalCoords?.lng ?? 128.552)
            }
            existingRecord={selectedPorpoise}
            onSave={addPorpoise}
            onUpdate={updatePorpoise}
            onDelete={deletePorpoise}
          />
        </Suspense>
      )}

      {/* 모달 5: 항포구·접안지 검색 및 선택 모달 */}
      {!isMapFocused && portSelectorTarget && (
        <Suspense fallback={null}>
          <PortSelectModal
            key={portSelectorTarget.waypointId}
            isOpen={Boolean(portSelectorTarget)}
            onClose={() => setPortSelectorTarget(null)}
            targetLabel={portSelectorTarget.label}
            ports={portsList}
            userLocation={currentLocation()}
            routeWaypoints={routeWaypoints}
            isWaypointMode={Boolean(
              portSelectorTarget.waypointId === 'new_waypoint' ||
                portSelectorTarget.waypointId === 'add_waypoint' ||
                portSelectorTarget.label.includes('경유'),
            )}
            onSelectPort={handleSelectPortForWaypoint}
            onSelectUserGps={handleSelectUserGpsForWaypoint}
            onPickOnMap={() => {
              const targetId = portSelectorTarget.waypointId;
              const nextTapMode: RouteMapTapMode =
                targetId === 'start' ||
                (routeWaypoints.length > 0 && targetId === routeWaypoints[0].id)
                  ? 'set_start'
                  : targetId === 'end' ||
                      (routeWaypoints.length >= 2 &&
                        targetId === routeWaypoints[routeWaypoints.length - 1].id)
                    ? 'set_end'
                    : targetId === 'new_waypoint' || targetId === 'add_waypoint'
                      ? 'add_waypoint'
                      : 'draw';
              setIsRouteDrawing(true);
              setRouteMapTapMode(nextTapMode);
              setPortSelectorTarget(null);
              showToast(
                `🗺️ 지도에서 ${portSelectorTarget.label}(바다·해안·항구) 위치를 직접 탭하세요.`,
              );
            }}
          />
        </Suspense>
      )}
        </div>
      )}

      </div>
      {helm && (
        <Suspense fallback={<div className="fixed inset-0 z-[1400] bg-white p-4" role="status">불러오는 중…</div>}>
          <WeatherThresholdSettings
            key={helm.entry.session}
            isOpen
            onClose={() => leaveHelm('close')}
            thresholds={marineWeather.thresholds}
            defaultThresholds={marineWeather.defaultThresholds}
            isCustomThresholds={marineWeather.isCustomThresholds}
            initialSection={helm.launch.section}
            focusSourceId={helm.launch.source}
            vesselTarget={helm.launch.target}
            fromManagementNotice={helm.launch.fromManagementNotice}
            navigation={{ page: helm.entry.page, go: navigateHelm, back: () => leaveHelm('back'), home: () => leaveHelm('home') }}
            isStandalone={isStandalone}
            canInstall={Boolean(deferredPrompt)}
            onInstall={handleInstallClick}
            onSave={(newThresholds) => {
              const ok = marineWeather.updateThresholds(newThresholds);
              if (ok) {
                showToast('기상 판정 기준이 기기에 저장되어 즉시 반영되었습니다.');
              }
              return ok;
            }}
            onReset={() => {
              marineWeather.resetThresholds();
              showToast('기상 판정 기준을 표준 기본값으로 복원했습니다.');
            }}
          />
        </Suspense>
      )}
    </div></SearchHistoryVisibilityContext.Provider>
  );
}

export default App;
