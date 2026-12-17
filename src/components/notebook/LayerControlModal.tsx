import {splitFieldLayerFiles,type FieldImportGroup} from '../../services/fieldLayerArchive';
import {loadVtsData} from '../../services/vtsData';
import {importSpatialFiles,runSpatialJob,downloadLayerArchive,spatialDisplayCache} from '../../services/spatialWorkerClient';
import { editedSpatialProperty, isEditableMapFeature, isEditableSpatialLayer, isFeatureIdentityProperty, spatialPropertyText, type SpatialFeatureTarget } from '../../services/spatialFeatureEditing';
import {LayerCard,layerCardAction} from './LayerCard';
import {FieldLayerCreate,FieldLayersPanel,type FieldLayerControls} from './FieldLayersPanel';
import {LayerExportPanel,type LayerExportTarget} from './FieldLayerTransfer';
import {confirmSearchAction} from './searchConfirmation';
import type { ReactNode, Ref } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Settings,
  AlertTriangle,
  Check,
  CheckCircle2,
  Database,
  Download,
  FileUp,
  FolderGit2,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  MapLayerConfig,
  StrokeDashPattern,
} from '../../types/config';
import {
  buildDefaultLayerStyle,
  type GitHubSyncConfig,
  type GitHubSyncResult,
  type LayerReleaseSnapshot,
  type ParsedLayerCandidate,
  type SpatialFeature,
  type SpatialFeatureCollection,
} from '../../types/spatialLayer';
import {
  reprojectAndNormalizeFeatureCollection,
} from '../../services/spatialFileParser';
import {
  loadGitHubSyncConfig,
  saveGitHubSyncConfig,
} from '../../services/githubLayerSyncService';
import { resolveLayerProvenance } from '../../config/dataSources';
import type { PorpoiseRecord } from '../../types/porpoise';
import { buildMapInformationItems, MapInformationCards, type MapInformationProps } from './MapInformationCards';
import { MapLayerListSettings } from './MapLayerListSettings';
import { DEFAULT_MAP_INFORMATION_ORDER, moveListedMapLayer, orderedMapLayers, saveMapLayerSelection, type MapLayerList } from './mapInformationOrder';
import { fieldMapLayer } from '../../services/fieldLayers';
import type { WarningData } from '../../services/navigationalWarningService';

interface LayerControlModalProps {
  permitVisible?: boolean;
  permitCount?: number;
  onTogglePermits?: () => void;
  isOpen: boolean;
  onClose: () => void;
  featureTarget?: SpatialFeatureTarget;
  layers: MapLayerConfig[];
  geoJsonLayersData: Record<string, SpatialFeatureCollection>;
  onToggleLayer: (layerId: string, visible?:boolean) => void;
  mapLayerList?: {preferences:MapLayerList;update:(change:(previous:MapLayerList)=>MapLayerList)=>boolean;storageError:boolean};
  showHazardInformation: boolean;
  onToggleHazardInformation: () => void;
  onOpenNavigationalWarnings?: () => void;
  onOpenRockDocking?: () => void;
  onManageSearchRecords?:()=>void;
  historyVisible?: boolean;
  onToggleHistory?: () => void;
  historyControls?: ReactNode;
  historyNotices?: ReactNode;
  historyCount?: number;
  rockDockingCount?: number;
  portNamesVisible?: boolean;
  portNamesCount?: number;
  onTogglePortNames?: () => void;
  dockingCount: number;
  warningData: WarningData | null;
  onFitProtectedAreas: () => void;
  notebookDisplayControls: ReactNode;
  dockingFiltersOpen?: boolean;
  onToggleDockingFilters?: () => void;
  dockingCardRef?: Ref<HTMLLIElement>;
  fieldLayerControls?: FieldLayerControls;
  fieldImportControls?: (groups:FieldImportGroup[],onFinish:(count:number)=>void,onCancel:()=>void)=>ReactNode;
  onSaveOperationalLayers: (params: {
    nextLayers: MapLayerConfig[];
    nextGeoJsonById: Record<string, SpatialFeatureCollection>;
    summary?: string;
    syncRemote?:boolean;
  }) => Promise<{
    releaseId: string;
    updatedAt: string;
    syncResult: GitHubSyncResult;
  }>;
  onFlyToPoint?: (lat: number, lng: number, zoom?: number) => void;
  releaseId: string;
  lastSavedAt: string;
  remoteSyncStatus: 'synced' | 'local_only' | 'pending' | 'failed';
  remoteCommitUrl?: string;
  snapshots: LayerReleaseSnapshot[];
  showPorpoiseLayer: boolean;
  onTogglePorpoiseLayer: () => void;
  porpoiseCount: number;
  porpoiseRecords: readonly PorpoiseRecord[];
}

type ModalWorkspaceTab = 'list' | 'import' | 'export' | 'create' | 'features' | 'history' | 'list-settings';

const toolbarButton = 'flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-1 text-xs font-bold disabled:opacity-40 sm:flex-row sm:gap-1';

const LAYER_COLOR_PRESETS = [
  '#10b981', // 에메랄드 (공원구역)
  '#a855f7', // 퍼플 (특별보호구역)
  '#38bdf8', // 스카이 (해상항로/수역)
  '#f59e0b', // 앰버 (주의해역/시설)
  '#ef4444', // 로즈레드 (위험/통제구역)
  '#14b8a6', // 틸 (생태관찰)
  '#eab308', // 옐로우 (부표/표지)
  '#f97316', // 오렌지 (순찰구역)
];

function formatKoreanDateTime(iso: string): string {
  if (!iso) return '기본 내장 데이터';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('ko-KR', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getFeatureCenterLatLng(feature: SpatialFeature): [number, number] | null {
  const geom = feature?.geometry;
  if (!geom || !geom.coordinates) return null;
  if (geom.type === 'Point') {
    return [geom.coordinates[1], geom.coordinates[0]];
  }
  if (geom.type === 'MultiPoint' || geom.type === 'LineString') {
    const pt = geom.coordinates[0];
    return pt ? [pt[1], pt[0]] : null;
  }
  if (geom.type === 'MultiLineString' || geom.type === 'Polygon') {
    const ring = geom.coordinates[0];
    if (!Array.isArray(ring) || ring.length === 0) return null;
    let sumLng = 0;
    let sumLat = 0;
    for (const pt of ring) {
      sumLng += pt[0];
      sumLat += pt[1];
    }
    return [sumLat / ring.length, sumLng / ring.length];
  }
  if (geom.type === 'MultiPolygon') {
    const ring = geom.coordinates[0]?.[0];
    if (!Array.isArray(ring) || ring.length === 0) return null;
    let sumLng = 0;
    let sumLat = 0;
    for (const pt of ring) {
      sumLng += pt[0];
      sumLat += pt[1];
    }
    return [sumLat / ring.length, sumLng / ring.length];
  }
  return null;
}

export function LayerControlModal({
  permitCount = 0,
  permitVisible = true,
  onTogglePermits,
  isOpen,
  onClose,
  featureTarget,
  layers,
  geoJsonLayersData,
  onToggleLayer,
  mapLayerList,
  showHazardInformation,
  onToggleHazardInformation,
  onOpenNavigationalWarnings,
  onOpenRockDocking,
  rockDockingCount, historyVisible, onToggleHistory, historyControls, historyNotices, historyCount,onManageSearchRecords,
  portNamesVisible,
  portNamesCount,
  onTogglePortNames,
  dockingCount,
  warningData = null,
  onFitProtectedAreas,
  notebookDisplayControls,
  dockingFiltersOpen = false,
  onToggleDockingFilters,
  dockingCardRef,
  onSaveOperationalLayers, fieldLayerControls, fieldImportControls,
  onFlyToPoint,
  releaseId,
  lastSavedAt,
  remoteSyncStatus,
  remoteCommitUrl,
  snapshots,
  showPorpoiseLayer,
  onTogglePorpoiseLayer,
  porpoiseRecords,
}: LayerControlModalProps) {
  const [activeTab, setActiveTab] = useState<ModalWorkspaceTab>(featureTarget ? 'features' : 'list');
  const [exportTarget,setExportTarget]=useState<LayerExportTarget>();
  const [detailed, setDetailed] = useState(!!featureTarget);
  const initialTargetCollection = useRef(featureTarget ? geoJsonLayersData[featureTarget.layerId] : undefined);
  const [importResult,setImportResult]=useState('');
  const [fieldImports,setFieldImports]=useState<FieldImportGroup[]>([]);
  const [parseProgress,setParseProgress]=useState(''),[isExporting,setIsExporting]=useState(false);
  const processing=useRef<AbortController|null>(null);
  const cancelProcessing=()=>{processing.current?.abort();processing.current=null;setIsParsingFiles(false);setIsExporting(false);setParseProgress(' 취소했습니다.');};
  useEffect(()=>{if(!isOpen)processing.current?.abort();return()=>processing.current?.abort();},[isOpen]);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  useEffect(() => { titleRef.current?.focus(); }, [detailed]);
  useEffect(() => {
    if(activeTab==='export'||activeTab==='create'||activeTab==='list-settings'){
      scrollArea.current?.scrollTo(0,0);
      titleRef.current?.focus();
    }
  },[activeTab]);

  // 편집 중인 작업 레이어 및 GeoJSON 맵 상태 ([저장] 클릭 시 즉시 운영 반영)
  const [draftLayers, setDraftLayers] = useState<MapLayerConfig[]>(() =>
    layers.map((l) => ({
      ...l,
      style: l.style ?? buildDefaultLayerStyle(l.color, l.id),
    })),
  );
  const [draftGeoJsonById, setDraftGeoJsonById] = useState<
    Record<string, SpatialFeatureCollection>
  >(() => ({ ...geoJsonLayersData }));
  useEffect(()=>{if(geoJsonLayersData.vts)setDraftGeoJsonById(old=>old.vts?old:{...old,vts:geoJsonLayersData.vts});},[geoJsonLayersData.vts]);
  const ensureVtsDraft=async()=>{try{const data=await loadVtsData('full');setDraftGeoJsonById(old=>old.vts?old:{...old,vts:data});return data;}catch(error){setParseErrors([error instanceof Error?error.message:'VTS 자료 조회 실패']);return null;}};
  const [pendingNotes, setPendingNotes] = useState<string[]>([]);

  // 스타일/속성 편집 대상 레이어 ID
  const [expandedStyleLayerId, setExpandedStyleLayerId] = useState<string | null>(
    null,
  );
  const [selectedFeatureLayerId, setSelectedFeatureLayerId] = useState<string>(
    () => featureTarget?.layerId ?? layers.find(isEditableSpatialLayer)?.id ?? 'national_park',
  );
  const [featureSearchQuery, setFeatureSearchQuery] = useState<string>('');
  const [newColumnKey, setNewColumnKey] = useState<string>('');

  // 멀티 포맷 파일 가져오기 상태
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [lastSelectedFiles, setLastSelectedFiles] = useState<File[]>([]);
  const [isParsingFiles, setIsParsingFiles] = useState<boolean>(false);
  const [parsedCandidates, setParsedCandidates] = useState<
    Array<{
      candidate: ParsedLayerCandidate;
      selected: boolean;
      targetMode: 'new' | string; // 'new' 또는 교체할 기존 layer.id
      customName: string;
      customDescription: string;
      customColor: string;
      customLabelField: string;
    }>
  >([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);

  // 저장/동기화 실행 상태
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
    commitUrl?: string;
  } | null>(null);

  // 원격 GitHub 저장소 자동 커밋 설정 상태
  const [gitHubConfig, setGitHubConfig] = useState<GitHubSyncConfig>(() =>
    loadGitHubSyncConfig(),
  );
  const [gitHubConfigSavedMsg, setGitHubConfigSavedMsg] = useState<string | null>(
    null,
  );

  const editableGeoLayers = useMemo(
    () => draftLayers.filter(isEditableSpatialLayer),
    [draftLayers],
  );

  const activeFeatureLayer = useMemo(
    () =>
      editableGeoLayers.find((l) => l.id === selectedFeatureLayerId) ??
      (featureTarget ? null : editableGeoLayers[0]) ??
      null,
    [editableGeoLayers, selectedFeatureLayerId, featureTarget],
  );

  const activeFeatureCollection = useMemo(() => {
    if (!activeFeatureLayer) return null;
    return draftGeoJsonById[activeFeatureLayer.id] ?? null;
  }, [activeFeatureLayer, draftGeoJsonById]);

  const activeLayerAttributeKeys = useMemo(() => {
    if (!activeFeatureCollection) return ['id', 'name'];
    const keys = new Set<string>(['id', 'name']);
    const features = featureTarget ? [activeFeatureCollection.features[featureTarget.featureIndex]] : activeFeatureCollection.features.slice(0, 50);
    for (const f of features) {
      for (const k of Object.keys(f?.properties ?? {})) {
        keys.add(k);
      }
    }
    return Array.from(keys);
  }, [activeFeatureCollection, featureTarget]);

  const recordChangeNote = useCallback((note: string) => {
    setPendingNotes((prev) => (prev.includes(note) ? prev : [...prev, note]));
    setSaveBanner(null);
  }, []);

  // 1. 레이어 가시성·스타일·순서·삭제 핸들러
  const suppressed=new Set(mapLayerList?.preferences.off);
  const handleToggleDraftLayer=(layerId:string,visible:boolean)=>{
    setDraftLayers(previous=>previous.map(layer=>layer.id===layerId?{...layer,visible}:layer));
    if(layers.some(layer=>layer.id===layerId))onToggleLayer(layerId,visible);
    else recordChangeNote(`레이어 표시 전환 (${layerId})`);
  };
  const [fieldVisibilityError,setFieldVisibilityError]=useState('');
  const fieldVisibilityPending=useRef(false);
  const toggleMapInformation=async(id:string)=>{
    if(!id.startsWith('field:')){
      const layer=layers.find(row=>row.id===id);
      if(layer)handleToggleDraftLayer(id,!layer.visible||suppressed.has(id));
      return;
    }
    const field=fieldLayerControls?.layers.find(row=>'field:'+row.id===id);
    if(!field||!fieldLayerControls?.onToggleVisibility||fieldVisibilityPending.current)return;
    fieldVisibilityPending.current=true;
    setFieldVisibilityError('');
    try {await fieldLayerControls.onToggleVisibility(field.id,!field.visible||suppressed.has(id));}
    catch {setFieldVisibilityError('현장 레이어 표시 상태를 저장하지 못했습니다.');}
    finally {fieldVisibilityPending.current=false;}
  };

  const handleUpdateLayerMeta = useCallback(
    (layerId: string, patch: Partial<MapLayerConfig>) => {
      setDraftLayers((prev) =>
        prev.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
      );
      recordChangeNote(`레이어 설정 수정 (${layerId})`);
    },
    [recordChangeNote],
  );

  const handleUpdateLayerStyle = useCallback(
    (
      layerId: string,
      stylePatch: Partial<NonNullable<MapLayerConfig['style']>>,
    ) => {
      setDraftLayers((prev) =>
        prev.map((l) => {
          if (l.id !== layerId) return l;
          const baseStyle =
            l.style ?? buildDefaultLayerStyle(l.color, l.id, 'name');
          const nextStyle = { ...baseStyle, ...stylePatch };
          return {
            ...l,
            color: stylePatch.strokeColor ?? stylePatch.fillColor ?? l.color,
            style: nextStyle,
          };
        }),
      );
      recordChangeNote(`레이어 스타일 변경 (${layerId})`);
    },
    [recordChangeNote],
  );

  const handleMoveLayerOrder = useCallback(
    (index: number, direction: -1 | 1) => {
      setDraftLayers((prev) => {
        const targetIdx = index + direction;
        if (targetIdx < 0 || targetIdx >= prev.length) return prev;
        const copy = [...prev];
        const [item] = copy.splice(index, 1);
        copy.splice(targetIdx, 0, item);
        return copy;
      });
      recordChangeNote('레이어 표시 순서 변경');
    },
    [recordChangeNote],
  );

  const handleDeleteLayer = useCallback(
    async (asyncLayer: MapLayerConfig) => {
      const layer=asyncLayer;
      if (layer.id === 'docking' || layer.isSystemLayer||['national_park','protected_area','vts'].includes(layer.id)) return;
      if(!await confirmSearchAction('이 기기의 레이어를 삭제할까요?','레이어 삭제'))return;
      setDraftLayers((prev) => prev.filter((l) => l.id !== layer.id));
      setDraftGeoJsonById((prev) => {
        const copy = { ...prev };
        delete copy[layer.id];
        return copy;
      });
      recordChangeNote(`레이어 삭제 (${layer.name})`);
    },
    [recordChangeNote],
  );

  const exportLayers=async(selected:MapLayerConfig[])=>{if(isExporting||isParsingFiles)return;const controller=new AbortController();processing.current=controller;setIsExporting(true);setParseErrors([]);try{const vts=selected.some(l=>l.id==='vts')&&!draftGeoJsonById.vts?await ensureVtsDraft():draftGeoJsonById.vts;if(selected.some(l=>l.id==='vts')&&!vts)throw Error('VTS 자료를 불러오지 못했습니다.');const bytes=await runSpatialJob<Uint8Array>({kind:'export',layers:selected,data:Object.fromEntries(selected.map(layer=>[layer.id,layer.id==='vts'?vts!:draftGeoJsonById[layer.id]]))},{signal:controller.signal});if(!controller.signal.aborted)downloadLayerArchive(bytes);}catch(error){if(!controller.signal.aborted)setParseErrors([error instanceof Error?error.message:'반출 실패']);}finally{if(processing.current===controller){setIsExporting(false);processing.current=null;}}};
  const canExportLayer=(layer:MapLayerConfig)=>layer.id==='vts'||!!draftGeoJsonById[layer.id];
  const openExport=(target?:LayerExportTarget)=>{
    setParseErrors([]);setExportTarget(target);setActiveTab('export');
  };
  const markLocalDataEdited=useCallback((id:string)=>setDraftLayers(old=>old.map(layer=>layer.id===id?{...layer,localDataOverride:true}:layer)),[]);
  const handleFlyToLayerBounds = useCallback(
    (layer: MapLayerConfig) => {
      if (!onFlyToPoint) return;
      const bbox = layer.bbox;
      if (bbox && bbox.length === 4) {
        const centerLng = (bbox[0] + bbox[2]) / 2;
        const centerLat = (bbox[1] + bbox[3]) / 2;
        onFlyToPoint(centerLat, centerLng, 12);
        return;
      }
      const fc = draftGeoJsonById[layer.id];
      if (fc && fc.features.length > 0) {
        const pt = getFeatureCenterLatLng(fc.features[0]);
        if (pt) {
          onFlyToPoint(pt[0], pt[1], 12);
        }
      }
    },
    [onFlyToPoint, draftGeoJsonById],
  );

  // 2. QGIS 멀티 포맷 파일 파싱 (.gpkg, .zip, .shp+.dbf+.prj+.cpg, .geojson, .kml/.kmz)
  const executeSpatialFileParse = useCallback(
    async (
      files: File[],
    ) => {
      if (files.length === 0) return;
      processing.current?.abort();const request=new AbortController();processing.current=request;
      setIsParsingFiles(true);setParseProgress('파일 확인 중');
      setParsedCandidates([]);setParseErrors([]);setFieldImports([]);
      try {
        const selected=fieldImportControls?await splitFieldLayerFiles(files):{groups:[],rest:files};
        if(request.signal.aborted)return;
        setFieldImports(selected.groups);
        if(!selected.rest.length)return;
        const res = await importSpatialFiles(selected.rest,{signal:request.signal,onProgress:setParseProgress});if(request.signal.aborted)return;
        setParseErrors(res.errors);
        setParsedCandidates(
          res.candidates.map((cand, idx) => ({
            candidate: cand,
            selected: true,
            targetMode: 'new',
            customName: cand.layerName,
            customDescription: cand.description,
            customColor:cand.archiveSettings?.color??
              LAYER_COLOR_PRESETS[
                (draftLayers.length + idx) % LAYER_COLOR_PRESETS.length
              ],
            customLabelField: cand.archiveSettings?.style?.labelField??cand.recommendedLabelField??'name',
          })),
        );
      }catch(error){if(!request.signal.aborted)setParseErrors([error instanceof Error?error.message:'등록 불가']);} finally {
        if(processing.current===request){processing.current=null;setIsParsingFiles(false);setParseProgress('');}
      }
    },
    [draftLayers.length,fieldImportControls],
  );

  const handleFileInputChange = useCallback(
    (fileList: FileList | File[] | null) => {
      if (!fileList || fileList.length === 0) return;
      const arr = Array.from(fileList);
      setImportResult('');setLastSelectedFiles(arr);
      void executeSpatialFileParse(arr);
    },
    [executeSpatialFileParse],
  );

  const mergeCheckedCandidatesIntoDraft = useCallback((): {
    mergedLayers: MapLayerConfig[];
    mergedGeoJson: Record<string, SpatialFeatureCollection>;
    addedDescriptions: string[];
  } => {
    const selectedItems = parsedCandidates.filter((i) => i.selected);
    if (selectedItems.length === 0) {
      return {
        mergedLayers: draftLayers,
        mergedGeoJson: draftGeoJsonById,
        addedDescriptions: [],
      };
    }

    let nextLayers = [...draftLayers];
    const nextGeoJson = { ...draftGeoJsonById };
    const addedDescriptions: string[] = [];

    for (const item of selectedItems) {
      const cand = item.candidate;
      const finalFc = cand.featureCollection;

      if (item.targetMode !== 'new') {
        // 기존 레이어 교체
        const targetId = item.targetMode;
        nextLayers = nextLayers.map((l) => {
          if (l.id !== targetId) return l;
          return {
            ...l,
            name: item.customName.trim() || l.name,
            description: item.customDescription.trim() || l.description,
            color: item.customColor || l.color,
            visible: true,
            geometryTypes: cand.geometryTypes,
            featureCount: finalFc.features.length,
            bbox: cand.bbox,
            style: {
              ...(l.style ?? buildDefaultLayerStyle(item.customColor, l.id)),
              strokeColor: item.customColor,
              fillColor: item.customColor,
              labelField: item.customLabelField || 'name',
            },
            sourceMeta: {
              originalFileName: cand.sourceFileName,
              originalFormat: cand.sourceFormat,
              detectedCrs: `${cand.appliedCrs} → EPSG:4326`,
              detectedEncoding: cand.detectedEncoding,
              updatedAt: new Date().toISOString().slice(0, 10),
              dataSha256: cand.dataSha256,
            },
          };
        });
        nextGeoJson[targetId] = finalFc;
        addedDescriptions.push(`${item.customName} 레이어 교체`);
      } else {
        // 신규 레이어 생성
        const safeSlug = cand.layerName
          .toLowerCase()
          .replace(/[^a-z0-9가-힣]+/g, '_')
          .slice(0, 24);
        const newLayerId = `layer_${safeSlug}_${crypto.randomUUID()}`;
        const newLayer: MapLayerConfig = {
          id: newLayerId,
          name: item.customName.trim() || cand.layerName,
          description: item.customDescription.trim() || cand.description,
          visible: cand.archiveSettings?.visible??true,
          color: item.customColor,
          url: `/data/layers/${newLayerId}.geojson`,
          geometryTypes: cand.geometryTypes,
          featureCount: finalFc.features.length,
          bbox: cand.bbox,
          style: buildDefaultLayerStyle(
            item.customColor,
            newLayerId,
            item.customLabelField || 'name',
          ),
          sourceMeta: {
            originalFileName: cand.sourceFileName,
            originalFormat: cand.sourceFormat,
            detectedCrs: `${cand.appliedCrs} → EPSG:4326`,
            detectedEncoding: cand.detectedEncoding,
            updatedAt: new Date().toISOString().slice(0, 10),
            dataSha256: cand.dataSha256,
          },
        };
        if(cand.archiveSettings){newLayer.style=cand.archiveSettings.style??newLayer.style;newLayer.sourceMeta=cand.archiveSettings.sourceMeta??newLayer.sourceMeta;newLayer.description=cand.archiveSettings.description;}
        nextLayers.push(newLayer);
        nextGeoJson[newLayerId] = finalFc;
        setSelectedFeatureLayerId(newLayerId);
        addedDescriptions.push(`신규 레이어 등록 (${newLayer.name})`);
      }
    }

    return {
      mergedLayers: nextLayers,
      mergedGeoJson: nextGeoJson,
      addedDescriptions,
    };
  }, [
    parsedCandidates,
    draftLayers,
    draftGeoJsonById,
  ]);

  const handleStageImportedCandidates = useCallback(() => {
    const { mergedLayers, mergedGeoJson, addedDescriptions } =
      mergeCheckedCandidatesIntoDraft();
    if (addedDescriptions.length === 0) return;

    setDraftLayers(mergedLayers);
    setDraftGeoJsonById(mergedGeoJson);
    setImportResult(addedDescriptions.length+'건 등록'+(parseErrors.length?' · '+parseErrors.length+'건 제외':''));
    setParsedCandidates([]);
    setLastSelectedFiles([]);
    addedDescriptions.forEach((d) => recordChangeNote(d));
    setActiveTab('list');
  }, [mergeCheckedCandidatesIntoDraft, recordChangeNote,parseErrors.length]);

  // 3. 피처·속성 CRUD 핸들러
  const handleUpdateFeatureProperty = useCallback(
    (featureIndex: number, propKey: string, nextValue: string) => {
      if (!activeFeatureLayer) return;
      const layerId = activeFeatureLayer.id;
      if (isFeatureIdentityProperty(layerId, propKey)) return;
      const fc = draftGeoJsonById[layerId];
      if (!fc) return;

      const nextFeatures = fc.features.map((f, idx) => {
        if (idx !== featureIndex) return f;
        return {
          ...f,
          properties: {
            ...f.properties,
            [propKey]: nextValue,
          },
        };
      });

      setDraftGeoJsonById((prev) => ({
        ...prev,
        [layerId]: {
          ...fc,
          features: nextFeatures,
        },
      }));
      markLocalDataEdited(layerId);
      recordChangeNote(`${activeFeatureLayer.name} 피처 속성 수정`);
    },
    [activeFeatureLayer, draftGeoJsonById, recordChangeNote,markLocalDataEdited],
  );

  const handleAddAttributeColumn = useCallback(() => {
    const col = newColumnKey.trim();
    if (!col || !activeFeatureLayer || isFeatureIdentityProperty(activeFeatureLayer.id, col)) return;
    const layerId = activeFeatureLayer.id;
    const fc = draftGeoJsonById[layerId];
    if (!fc) return;

    const nextFeatures = fc.features.map((f) => ({
      ...f,
      properties: {
        ...f.properties,
        [col]: f.properties?.[col] ?? '',
      },
    }));

    setDraftGeoJsonById((prev) => ({
      ...prev,
      [layerId]: {
        ...fc,
        features: nextFeatures,
      },
    }));
    setNewColumnKey('');
    markLocalDataEdited(layerId);
    recordChangeNote(`${activeFeatureLayer.name} 속성 컬럼 추가 (${col})`);
  }, [newColumnKey, activeFeatureLayer, draftGeoJsonById, recordChangeNote,markLocalDataEdited]);

  const handleAddPointFeatureToLayer = useCallback(() => {
    if (!activeFeatureLayer) return;
    const layerId = activeFeatureLayer.id;
    const fc = draftGeoJsonById[layerId] ?? {
      type: 'FeatureCollection',
      name: activeFeatureLayer.name,
      features: [],
    };
    const nextIdx = fc.features.length + 1;
    const newFeat: SpatialFeature = {
      type: 'Feature',
      id: `${layerId.toUpperCase()}-${nextIdx}`,
      properties: {
        id: `${layerId.toUpperCase()}-${nextIdx}`,
        name: `${activeFeatureLayer.name} 신규 지점 #${nextIdx}`,
        description: '직원 현장 추가 지점',
      },
      geometry: {
        type: 'Point',
        coordinates: [128.5085, 34.8125],
      },
    };

    const nextFc: SpatialFeatureCollection = {
      ...fc,
      features: [...fc.features, newFeat],
    };
    const norm = reprojectAndNormalizeFeatureCollection(nextFc, 'EPSG:4326');

    setDraftGeoJsonById((prev) => ({
      ...prev,
      [layerId]: norm.featureCollection,
    }));
    setDraftLayers((prev) =>
      prev.map((l) =>
        l.id === layerId
          ? {
              ...l,
              featureCount: norm.featureCollection.features.length,
              geometryTypes: norm.geometryTypes,
              bbox: norm.bbox,
            }
          : l,
      ),
    );
    markLocalDataEdited(layerId);
    recordChangeNote(`${activeFeatureLayer.name} 신규 피처 추가`);
  }, [activeFeatureLayer, draftGeoJsonById, recordChangeNote,markLocalDataEdited]);

  const handleDeleteFeatureFromLayer = useCallback(
    (featureIndex: number) => {
      if (!activeFeatureLayer) return;
      const layerId = activeFeatureLayer.id;
      const fc = draftGeoJsonById[layerId];
      if (!fc) return;

      const nextFeatures = fc.features.filter((_, idx) => idx !== featureIndex);
      const nextFc: SpatialFeatureCollection = {
        ...fc,
        features: nextFeatures,
      };
      const norm = reprojectAndNormalizeFeatureCollection(nextFc, 'EPSG:4326');

      setDraftGeoJsonById((prev) => ({
        ...prev,
        [layerId]: norm.featureCollection,
      }));
      setDraftLayers((prev) =>
        prev.map((l) =>
          l.id === layerId
            ? {
                ...l,
                featureCount: norm.featureCollection.features.length,
                geometryTypes: norm.geometryTypes,
                bbox: norm.bbox,
              }
            : l,
        ),
      );
      markLocalDataEdited(layerId);
      recordChangeNote(`${activeFeatureLayer.name} 피처 삭제`);
    },
    [activeFeatureLayer, draftGeoJsonById, recordChangeNote,markLocalDataEdited],
  );

  // 4. 스냅샷 롤백 선택 핸들러
  const handleRestoreSnapshotToDraft = useCallback(
    (snap: LayerReleaseSnapshot) => {
      setDraftLayers(
        snap.layers.map((l) => ({
          ...l,
          style: l.style ?? buildDefaultLayerStyle(l.color, l.id),
        })),
      );
      setDraftGeoJsonById({ ...snap.geoJsonById });
      recordChangeNote(`이전 버전(${snap.releaseId}) 복원 선택`);
      setActiveTab('list');
    },
    [recordChangeNote],
  );

  // 5. [핵심] [저장 (운영 반영)] 버튼 클릭 핸들러
  const handleSaveToProduction = useCallback(async (syncRemote=false) => {
    setIsSaving(true);
    setSaveBanner(null);

    try {
      // 만약 파일 등록 탭에서 아직 목록에 편입하지 않은 선택된 후보가 있다면 함께 즉시 편입하여 운영 반영!
      let mergedLayers = draftLayers, mergedGeoJson = draftGeoJsonById;
      if (featureTarget) {
        const { layerId, featureIndex } = featureTarget;
        const current = geoJsonLayersData[layerId];
        const layer = layers.find(item => item.id === layerId);
        if (!layer || current !== initialTargetCollection.current || !isEditableMapFeature(layer, current?.features[featureIndex])) {
          throw Error('레이어가 갱신되었습니다. 지도에서 피처를 다시 선택해 주세요.');
        }
        const draft = draftGeoJsonById[layerId].features[featureIndex];
        const original = current.features[featureIndex];
        const properties = { ...original.properties };
        for (const [key, value] of Object.entries(draft.properties)) {
          if (!isFeatureIdentityProperty(layerId, key)) {
            properties[key] = typeof value === 'string' ? editedSpatialProperty(original.properties[key], value) : value;
          }
        }
        const features = current.features.slice();
        features[featureIndex] = { ...original, properties };
        mergedLayers = layers.map(item => item.id === layerId ? { ...item, localDataOverride: true } : item);
        mergedGeoJson = { ...geoJsonLayersData, [layerId]: { ...current, features } };
      }

      const displayLayers = featureTarget ? mergedLayers.filter(layer => layer.id === featureTarget.layerId) : mergedLayers;
      for (const layer of displayLayers) {
        const data = mergedGeoJson[layer.id];
        if (['national_park', 'protected_area', 'docking', 'vts'].includes(layer.id) || !data?.features.length) continue;
        const display = await runSpatialJob<SpatialFeatureCollection>({ kind: 'display', data });
        if (featureTarget) spatialDisplayCache.set(data, display);
      }
      const summaryText =
        pendingNotes.length > 0
          ? pendingNotes.join(', ')
          : `공간정보 레이어 ${mergedLayers.length}건 운영 상태 확정`;

      const result = await onSaveOperationalLayers({
        nextLayers: mergedLayers,
        nextGeoJsonById: mergedGeoJson,
        summary: summaryText,
        syncRemote: !featureTarget && syncRemote,
      });

      if (featureTarget) {
        onClose();
        return;
      }
      setDraftLayers(mergedLayers);
      setDraftGeoJsonById(mergedGeoJson);
      setParsedCandidates([]);
      setLastSelectedFiles([]);
      setPendingNotes([]);

      setSaveBanner({
        type: result.syncResult.status === 'failed' ? 'warning' : 'success',
        message: result.syncResult.status==='failed'?'기기 저장 완료 · 원격 반영 실패':'저장했습니다.',
        commitUrl: result.syncResult.commitUrl,
      });
    } catch (err: unknown) {
      setSaveBanner({
        type: 'error',
        message: `저장 중 오류가 발생했습니다: ${
          err instanceof Error ? err.message : '알 수 없는 오류'
        }`,
      });
    } finally {
      setIsSaving(false);
    }
  }, [
    draftLayers,draftGeoJsonById,
    pendingNotes,
    onSaveOperationalLayers,
    featureTarget, geoJsonLayersData, layers, onClose,
  ]);

  const handleResetDraftChanges = useCallback(() => {
    setDraftLayers(
      layers.map((l) => ({
        ...l,
        style: l.style ?? buildDefaultLayerStyle(l.color, l.id),
      })),
    );
    setDraftGeoJsonById({ ...geoJsonLayersData });
    setParsedCandidates([]);
    setLastSelectedFiles([]);
    setPendingNotes([]);
    setSaveBanner(null);
  }, [layers, geoJsonLayersData]);

  const handleSaveGitHubConfig = useCallback(() => {
    saveGitHubSyncConfig(gitHubConfig);
    setGitHubConfigSavedMsg('설정을 저장했습니다.');
    window.setTimeout(() => setGitHubConfigSavedMsg(null), 2500);
  }, [gitHubConfig]);

  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const requestClose=async()=>{if(isSaving)return;if(pendingNotes.length&&!await confirmSearchAction('변경사항을 저장하지 않고 닫을까요?','레이어 닫기'))return;cancelProcessing();onClose();};
  const totalPendingChanges =
    pendingNotes.length + parsedCandidates.filter((c) => c.selected).length;

  const mapInformation:MapInformationProps={
    layers:[...layers.map(layer=>({...layer,visible:layer.visible&&!suppressed.has(layer.id),
      featureCount:geoJsonLayersData[layer.id]?.features.length??layer.featureCount})),
    ...(fieldLayerControls?.layers??[]).map(layer=>({...fieldMapLayer(layer),visible:layer.visible&&!suppressed.has('field:'+layer.id),featureCount:layer.points.length}))],
    onToggleLayer:id=>void toggleMapInformation(id),showHazardInformation,onToggleHazardInformation,onOpenNavigationalWarnings,
    onOpenRockDocking,rockDockingCount,onManageSearchRecords,historyVisible,onToggleHistory,historyControls,historyNotices,historyCount,
    portNamesVisible,portNamesCount,onTogglePortNames,permitVisible,permitCount,onTogglePermits,showPorpoiseLayer,onTogglePorpoiseLayer,
    porpoiseRecords,dockingCount,warningData,protectedCount:draftGeoJsonById.protected_area?.features.length??layers.find(layer=>layer.id==='protected_area')?.featureCount??0,
    dockingFilters:notebookDisplayControls,dockingFiltersOpen,onToggleDockingFilters,dockingCardRef,
  };
  const items=buildMapInformationItems(mapInformation);
  const catalog=[...new Set([...DEFAULT_MAP_INFORMATION_ORDER,...Object.keys(items)])];
  const ordered=orderedMapLayers(mapLayerList?.preferences.order??[],catalog);
  const listed=ordered.filter(id=>!mapLayerList?.preferences.hidden.includes(id));
  const moveListedLayer=(id:string,direction:-1|1)=>mapLayerList?.update(previous=>({
    ...previous,order:moveListedMapLayer(ordered,previous.hidden,id,direction),
  }))??false;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="layer-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        void requestClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          void requestClose();
        }
      }}
      className="bada-modal-dialog fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none items-center justify-center border-none bg-transparent p-2.5 text-[#003360] sm:p-4"
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-[#003360] shadow-sm [&_button]:min-h-11 [&_button]:min-w-11 [&_summary]:min-h-11"
      >
        <div className="flex shrink-0 items-center gap-1 border-b border-slate-200 px-3 py-1">
          {detailed&&!featureTarget&&<button type="button" aria-label="뒤로" onClick={()=>{cancelProcessing();if(activeTab==='list')setDetailed(false);else setActiveTab(activeTab==='history'&&mapLayerList?'list-settings':'list');}} className="flex h-11 w-11 items-center justify-center"><ArrowLeft size={19}/></button>}
          <h2 ref={titleRef} tabIndex={-1} id="layer-modal-title" className="min-w-0 flex-1 text-base font-bold">{featureTarget ? '피처 속성 수정' : !detailed ? '레이어' : activeTab==='export' ? '자료 반출' : activeTab==='create' ? '레이어 만들기' : activeTab==='list-settings' ? '레이어 목록 설정' : '레이어 관리'}</h2>
          {detailed&&!featureTarget&&activeTab==='list'&&<button type="button" aria-label="레이어 설정" onClick={()=>setActiveTab(mapLayerList?'list-settings':'history')} className="flex h-11 w-11 items-center justify-center"><Settings size={19}/></button>}
          <button type="button" aria-label="레이어 창 닫기" onClick={()=>void requestClose()} className="flex h-11 w-11 items-center justify-center"><X size={19}/></button>
        </div>
        {detailed&&!featureTarget&&activeTab==='list'&&<div className="grid shrink-0 grid-cols-3 gap-2 px-3 py-2">
          <button type="button" onClick={()=>setActiveTab('import')} className={toolbarButton}><FileUp size={16} aria-hidden="true"/>파일 불러오기</button>
          <button type="button" disabled={isParsingFiles||isExporting||(!draftLayers.some(canExportLayer)&&!fieldLayerControls?.layers.length)} onClick={()=>openExport()} className={toolbarButton}><Download size={16} aria-hidden="true"/>자료 반출</button>
          <button type="button" disabled={!fieldLayerControls||fieldLayerControls.disabled} onClick={()=>setActiveTab('create')} className={toolbarButton}><Plus size={16} aria-hidden="true"/>레이어 만들기</button>
        </div>}
        {importResult&&<p role="status" className="px-3 py-1 text-xs">{importResult}</p>}
        {(isParsingFiles||isExporting)&&<div className="flex items-center gap-2 px-3 text-xs" role="status"><span className="flex-1">{isExporting?'반출 중':parseProgress}</span><button type="button" onClick={cancelProcessing} className="min-h-11 px-2">취소</button></div>}
        {parseErrors.length>0&&<div className="max-h-24 overflow-y-auto px-3 text-xs text-rose-700" role="alert">{parseErrors.map((text,index)=><p key={index}>{text}</p>)}</div>}
        {(mapLayerList?.storageError||fieldVisibilityError)&&<p role="alert" className="px-3 py-1 text-xs text-rose-700">{fieldVisibilityError||'레이어 목록 설정을 기기에 저장하지 못했습니다.'}</p>}
        <div ref={scrollArea} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-5">
          {detailed&&activeTab==='export'&&<LayerExportPanel general={draftLayers.filter(canExportLayer)} field={fieldLayerControls?.layers??[]}
            initial={exportTarget} generalBusy={isExporting} onExportGeneral={selected=>void exportLayers(selected)}/>}
          {detailed&&activeTab==='create'&&fieldLayerControls&&<FieldLayerCreate commit={fieldLayerControls.commit} onClose={()=>setActiveTab('list')}/>}
          {!detailed&&<MapInformationCards {...mapInformation} items={items} order={listed} onMove={moveListedLayer}/>}
          {detailed&&activeTab==='list-settings'&&mapLayerList&&<MapLayerListSettings items={items} order={ordered} defaultOrder={catalog} hidden={mapLayerList.preferences.hidden}
            onCancel={()=>setActiveTab('list')} onHistory={()=>setActiveTab('history')} onSave={(hidden,resetOrder)=>{
              if(mapLayerList.update(previous=>saveMapLayerSelection(previous,hidden,resetOrder)))setActiveTab('list');
            }}/>}
          {/* ================================================================
              TAB 1: 레이어 목록 · 표시/숨김 · 스타일/라벨 편집
             ================================================================ */}
          {detailed && activeTab === 'list' && (
            <div className="space-y-2">
              {!featureTarget&&fieldLayerControls&&<FieldLayersPanel {...fieldLayerControls} suppressed={suppressed} onExport={id=>openExport({kind:'field',id})}/>}
              {draftLayers.map((layer, index) => {
                const isSystem = layer.id === 'docking' || layer.isSystemLayer;
                const fc = draftGeoJsonById[layer.id];
                const featureCount =
                  fc?.features?.length ?? layer.featureCount ?? 0;
                const geomTypesLabel =
                  layer.geometryTypes && layer.geometryTypes.length > 0
                    ? layer.geometryTypes.join('/')
                    : isSystem
                      ? 'Point'
                      : 'Polygon';
                const isStyleOpen = expandedStyleLayerId === layer.id;
                const layerStyle =
                  layer.style ?? buildDefaultLayerStyle(layer.color, layer.id);


                return (
                  <LayerCard key={layer.id} id={layer.id} name={layer.name} summary={geomTypesLabel+' · '+featureCount+'건'} visible={layer.visible&&!suppressed.has(layer.id)}
                    symbol={<span className="size-3 rounded-full" style={{backgroundColor:layer.color}}/>} onToggle={visible=>handleToggleDraftLayer(layer.id,visible)}
                    menu={<>
                      <button type="button" className="px-2" disabled={isSystem} onClick={()=>{setExpandedStyleLayerId(layer.id);if(layer.id==='vts'&&!fc)void ensureVtsDraft();}}>이름 변경</button>
                      <button type="button" className="px-2" disabled={isSystem} onClick={()=>{setSelectedFeatureLayerId(layer.id);setActiveTab('features');if(layer.id==='vts'&&!fc)void ensureVtsDraft();}}>속성·피처 편집</button>
                      <button type="button" className="px-2" disabled={index===0} onClick={()=>handleMoveLayerOrder(index,-1)}>위로</button>
                      <button type="button" className="px-2" disabled={index===draftLayers.length-1} onClick={()=>handleMoveLayerOrder(index,1)}>아래로</button>
                      <button type="button" className="px-2" disabled={!canExportLayer(layer)||isExporting} onClick={()=>openExport({kind:'general',id:layer.id})}>자료 반출</button>
                      <button type="button" className="px-2 text-rose-700" disabled={isSystem||['national_park','protected_area','vts'].includes(layer.id)} onClick={()=>void handleDeleteLayer(layer)}>삭제</button>
                    </>}
                    actions={<>
                      <button type="button" disabled={!fc} onClick={()=>layer.id==='protected_area'?onFitProtectedAreas():handleFlyToLayerBounds(layer)} className={layerCardAction}>지도에서 보기</button>
                      <button type="button" disabled={isSystem} onClick={()=>{setExpandedStyleLayerId(isStyleOpen?null:layer.id);if(layer.id==='vts'&&!fc)void ensureVtsDraft();}} className={layerCardAction}>스타일·라벨</button>
                    </>}>
                    {/* 인라인 스타일·라벨 편집 패널 */}
                    {!isSystem && isStyleOpen && (
                      <div className="mt-3 space-y-2.5 rounded-xl border border-sky-200 bg-[#f0f9ff] p-3 text-xs">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div>
                            <label className="block text-[11px] font-bold text-[#003360]">
                              레이어 이름
                            </label>
                            <input
                              type="text"
                              value={layer.name}
                              onChange={(e) =>
                                handleUpdateLayerMeta(layer.id, {
                                  name: e.target.value,
                                })
                              }
                              className="mt-1 w-full rounded-lg border-2 border-slate-400 bg-white px-2.5 py-1.5 text-xs font-bold text-[#003360]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#003360]">
                              레이어 설명
                            </label>
                            <input
                              type="text"
                              value={layer.description}
                              onChange={(e) =>
                                handleUpdateLayerMeta(layer.id, {
                                  description: e.target.value,
                                })
                              }
                              className="mt-1 w-full rounded-lg border-2 border-slate-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#484843]"
                            />
                          </div>
                        </div>

                        <div>
                          <span className="block text-[11px] font-bold text-[#003360]">
                            대표 색상 (선·면 공통)
                          </span>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {LAYER_COLOR_PRESETS.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() =>
                                  handleUpdateLayerStyle(layer.id, {
                                    strokeColor: hex,
                                    fillColor: hex,
                                  })
                                }
                                className={`h-6 w-6 rounded-full border-2 ${
                                  layer.color === hex
                                    ? 'scale-110 border-[#003360]'
                                    : 'border-transparent opacity-80'
                                }`}
                                style={{ backgroundColor: hex }}
                                aria-label={`색상 ${hex}`}
                              />
                            ))}
                            <input
                              type="color"
                              value={layer.color}
                              onChange={(e) =>
                                handleUpdateLayerStyle(layer.id, {
                                  strokeColor: e.target.value,
                                  fillColor: e.target.value,
                                })
                              }
                              className="h-6 w-8 cursor-pointer rounded border border-slate-400 bg-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-[#003360]">
                              선 종류
                            </label>
                            <select
                              value={layerStyle.strokeDash}
                              onChange={(e) =>
                                handleUpdateLayerStyle(layer.id, {
                                  strokeDash: e.target
                                    .value as StrokeDashPattern,
                                })
                              }
                              className="mt-1 w-full rounded-lg border-2 border-slate-400 bg-white px-2 py-1.5 text-xs font-bold text-[#003360]"
                            >
                              <option value="solid">실선 (Solid)</option>
                              <option value="shortdash">파선 (Dash)</option>
                              <option value="shortdot">점선 (Dot)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-[#003360]">
                              선 굵기 ({layerStyle.strokeWidth}px)
                            </label>
                            <input
                              type="range"
                              min={1}
                              max={6}
                              step={0.5}
                              value={layerStyle.strokeWidth}
                              onChange={(e) =>
                                handleUpdateLayerStyle(layer.id, {
                                  strokeWidth: Number(e.target.value),
                                })
                              }
                              className="mt-2 w-full accent-[#0284c7]"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-[#003360]">
                              면 투명도 ({Math.round(layerStyle.fillOpacity * 100)}%)
                            </label>
                            <input
                              type="range"
                              min={0}
                              max={0.6}
                              step={0.04}
                              value={layerStyle.fillOpacity}
                              onChange={(e) =>
                                handleUpdateLayerStyle(layer.id, {
                                  fillOpacity: Number(e.target.value),
                                })
                              }
                              className="mt-2 w-full accent-[#00846c]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <label className="flex items-center gap-2 text-xs font-bold text-[#003360]">
                            <input
                              type="checkbox"
                              checked={layerStyle.showLabels !== false}
                              onChange={(e) =>
                                handleUpdateLayerStyle(layer.id, {
                                  showLabels: e.target.checked,
                                })
                              }
                              className="h-4 w-4 rounded accent-[#00846c]"
                            />
                            <span>지도 위 피처 이름(라벨) 표시</span>
                          </label>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-[#484843]">
                              라벨 속성명:
                            </span>
                            <input
                              type="text"
                              value={layerStyle.labelField ?? 'name'}
                              onChange={(e) =>
                                handleUpdateLayerStyle(layer.id, {
                                  labelField: e.target.value,
                                })
                              }
                              className="w-24 rounded border-2 border-slate-400 bg-white px-2 py-1 font-mono text-xs font-bold text-[#003360]"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </LayerCard>
                );
              })}

            </div>
          )}

          {/* ================================================================
              TAB 2: + 파일 등록 (QGIS .gpkg / .zip Shapefile / .geojson / .kml)
             ================================================================ */}
          {detailed&&activeTab==='import'&&<section className="space-y-2 text-xs">
            {fieldImports.length>0&&fieldImportControls?.(fieldImports,count=>{setFieldImports([]);setImportResult('현장 지점 '+count+'건을 반영했습니다.');if(!parsedCandidates.length)setActiveTab('list');},()=>setFieldImports([]))}
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 font-bold"><FileUp size={16}/>파일 선택<input ref={fileInputRef} type="file" multiple accept=".shp,.shx,.dbf,.prj,.cpg,.zip,.gpkg,.geojson,.json,.kml,.kmz" className="sr-only" disabled={isParsingFiles||isExporting} onChange={event=>{handleFileInputChange(event.target.files);event.target.value='';}}/></label>
            <p className="text-slate-500">SHP · ZIP · GPKG · GeoJSON · KML</p>
            {lastSelectedFiles.map((file,index)=><p key={index} className="break-words">{file.name}</p>)}
            {parsedCandidates.map((item,index)=><label key={item.candidate.candidateId} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={item.selected} onChange={event=>setParsedCandidates(old=>old.map((row,i)=>i===index?{...row,selected:event.target.checked}:row))}/><input type="text" aria-label={'레이어 이름 '+(index+1)} className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-200 px-2 text-base" value={item.customName} onChange={event=>setParsedCandidates(old=>old.map((row,i)=>i===index?{...row,customName:event.target.value}:row))}/><span>{item.candidate.featureCount}건</span></label>)}
            <div className="flex justify-end gap-2"><button type="button" className="min-h-11 px-3" onClick={()=>{cancelProcessing();setParsedCandidates([]);setLastSelectedFiles([]);setActiveTab('list');}}>취소</button><button type="button" className="min-h-11 rounded-lg bg-[#00846c] px-3 font-bold text-white disabled:opacity-40" disabled={isParsingFiles||!parsedCandidates.some(row=>row.selected)} onClick={handleStageImportedCandidates}>불러오기</button></div>
          </section>}

          {/* ================================================================
              TAB 3: 속성·피처 편집 (CRUD)
             ================================================================ */}
          {detailed && activeTab === 'features' && (
            <div className="space-y-3">
              {!featureTarget && <>
              {/* 편집 대상 레이어 선택 및 검색 바 */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-[#f0f9ff] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black text-[#003360]">
                    대상 레이어:
                  </span>
                  <select
                    value={activeFeatureLayer?.id ?? ''}
                    onChange={(e) => setSelectedFeatureLayerId(e.target.value)}
                    className="rounded-xl border-2 border-slate-400 bg-white px-3 py-1.5 text-xs font-black text-[#003360]"
                  >
                    {editableGeoLayers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({draftGeoJsonById[l.id]?.features.length ?? 0}건)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddPointFeatureToLayer}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#00846c] bg-emerald-50 px-2.5 py-1.5 text-xs font-black text-[#00846c] hover:bg-emerald-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>+ 피처(지점) 추가</span>
                  </button>
                </div>
              </div>

              {/* 검색 및 새 컬럼 추가 */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    value={featureSearchQuery}
                    onChange={(e) => setFeatureSearchQuery(e.target.value)}
                    placeholder="피처 ID, 이름, 속성값 검색..."
                    className="w-full rounded-xl border-2 border-slate-400 bg-white py-2 pr-3 pl-8 text-xs font-bold text-[#003360] placeholder-slate-500"
                  />
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newColumnKey}
                    onChange={(e) => setNewColumnKey(e.target.value)}
                    placeholder="새 속성 필드명 (예: 관리담당자)"
                    className="min-w-0 flex-1 rounded-xl border-2 border-slate-400 bg-white px-3 py-2 text-base font-bold text-[#003360] placeholder-slate-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddAttributeColumn}
                    className="shrink-0 rounded-xl border border-sky-400 bg-sky-100 px-3 py-2 text-xs font-black text-[#003360] hover:bg-sky-200"
                  >
                    + 컬럼 추가
                  </button>
                </div>
              </div>

              </>}
              {/* 피처 카드 리스트 */}
              {activeFeatureCollection ? (
                <div className="space-y-2">
                  {activeFeatureCollection.features.map((feat, fIdx) => {
                    if (featureTarget && fIdx !== featureTarget.featureIndex) return null;
                    const q = featureSearchQuery.trim().toLowerCase();
                    if (
                      q &&
                      !JSON.stringify(feat.properties ?? {})
                        .toLowerCase()
                        .includes(q)
                    ) {
                      return null;
                    }
                    const centerPt = featureTarget ? null : getFeatureCenterLatLng(feat);

                    return (
                      <div
                        key={String(feat.id ?? fIdx)}
                        className="rounded-2xl border border-sky-200 bg-white p-3 text-xs shadow-2xs"
                      >
                        <div className="flex items-center justify-between border-b border-sky-100 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-sky-100 px-2 py-0.5 font-mono text-[10px] font-black text-sky-900">
                              #{fIdx + 1} · {feat.geometry.type}
                            </span>
                            <span className="font-black text-[#003360]">
                              {String(
                                feat.properties?.name ??
                                  feat.properties?.id ??
                                  `Feature ${fIdx + 1}`,
                              )}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {centerPt && onFlyToPoint && (
                              <button
                                type="button"
                                onClick={() =>
                                  onFlyToPoint(centerPt[0], centerPt[1], 13)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-[#003360]"
                              >
                                <MapPin className="h-3 w-3 text-sky-700" />
                                <span>위치 이동</span>
                              </button>
                            )}
                            {!featureTarget && <button
                              type="button"
                              onClick={() => handleDeleteFeatureFromLayer(fIdx)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#b2415f]/60 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-[#870b41]"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>피처 삭제</span>
                            </button>}
                          </div>
                        </div>

                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {activeLayerAttributeKeys.map((key) => (
                            <div key={key}>
                              <label className="block font-mono text-[10px] font-bold text-[#484843]">
                                {key}
                              </label>
                              <input
                                type="text"
                                aria-label={key}
                                disabled={isSaving}
                                readOnly={!!activeFeatureLayer && isFeatureIdentityProperty(activeFeatureLayer.id, key)}
                                value={spatialPropertyText(feat.properties?.[key])}
                                onChange={(e) =>
                                  handleUpdateFeatureProperty(
                                    fIdx,
                                    key,
                                    e.target.value,
                                  )
                                }
                                className="mt-0.5 w-full rounded-lg border-2 border-slate-400 bg-white px-2 py-1 text-xs font-bold text-[#003360]"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="py-6 text-center text-xs font-bold text-[#484843]">
                  편집할 공간 레이어를 선택해 주세요.
                </p>
              )}
            </div>
          )}

          {/* ================================================================
              TAB 4: 버전 이력(롤백) · GitHub 원격 저장소 자동 배포 설정
             ================================================================ */}
          {detailed && activeTab === 'history' && (
            <div className="space-y-3"><details><summary className="cursor-pointer font-bold">버전·출처</summary><p>{releaseId} · {formatKoreanDateTime(lastSavedAt)} · {remoteSyncStatus}</p>{remoteCommitUrl&&<a href={remoteCommitUrl}>원격 반영</a>}{draftLayers.map(layer=><p key={layer.id} className="break-words text-xs">{layer.name} · {resolveLayerProvenance(layer).sourceDetail}</p>)}</details><details><summary className="cursor-pointer font-bold">보존 자료</summary><a href={import.meta.env.BASE_URL+'data/docking_points.geojson'} download>기존 접안 원본</a></details><button type="button" className="min-h-11 rounded-lg border border-slate-300 px-3 text-xs font-bold" disabled={isSaving||isParsingFiles||isExporting||!gitHubConfig.autoCommitOnSave||!gitHubConfig.token.trim()} onClick={async()=>{if(await confirmSearchAction('저장한 자료를 원격 운영에 반영할까요?','원격 운영 반영'))void handleSaveToProduction(true);}}>원격 운영 반영</button>
              {/* 1. 저장된 운영 버전 스냅샷 이력 및 원클릭 복원 */}
              <div className="rounded-2xl border border-sky-200 bg-[#f0f9ff] p-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-[#00846c]" />
                    <h3 className="text-xs font-black text-[#003360]">
                      운영 반영(저장) 버전 스냅샷 이력 ({snapshots.length}건)
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-[#484843]">
                    이전 버전 선택 후 [저장]을 누르면 즉시 복원됩니다
                  </span>
                </div>

                {snapshots.length === 0 ? (
                  <p className="mt-3 text-xs font-semibold text-[#484843]">
                    아직 기기에 기록된 신규 스냅샷이 없습니다. 하단 [저장 (운영 반영)]을 누르면 스냅샷이 자동 생성됩니다.
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    {snapshots.map((snap) => (
                      <div
                        key={snap.releaseId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs shadow-2xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-[#00846c]">
                              {snap.releaseId}
                            </span>
                            <span className="text-[11px] font-semibold text-[#484843]">
                              {formatKoreanDateTime(snap.createdAt)}
                            </span>
                            <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-900">
                              레이어 {snap.layers.length}개
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] font-bold text-[#003360]">
                            {snap.summary}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {snap.remoteCommitUrl && (
                            <a
                              href={snap.remoteCommitUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-lg border border-sky-400 bg-sky-50 px-2 py-1 text-[11px] font-bold text-[#003360]"
                            >
                              GitHub 커밋 보기
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRestoreSnapshotToDraft(snap)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#00846c] bg-emerald-50 px-2.5 py-1 text-[11px] font-black text-[#00846c] hover:bg-emerald-100"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>이 버전으로 복원 선택</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. 원격 GitHub 저장소 자동 커밋 연동 설정 (관리자 고급 설정 접기) */}
              <details className="rounded-2xl border border-[#d6c6b2] bg-[#f7f4ee] p-3.5 text-xs">
                <summary className="flex cursor-pointer items-center gap-2 font-black text-[#003360]">
                  <FolderGit2 className="h-4 w-4 text-[#003360]" />
                  <span>원격 운영 관리</span>
                </summary>
                <p className="mt-2 text-xs text-rose-700">공용 기기에는 토큰을 저장하지 마세요.</p>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="block text-[10px] font-bold text-[#003360]">
                      GitHub Owner
                    </label>
                    <input
                      type="text"
                      value={gitHubConfig.owner}
                      onChange={(e) =>
                        setGitHubConfig((prev) => ({
                          ...prev,
                          owner: e.target.value,
                        }))
                      }
                      className="mt-0.5 w-full rounded-lg border-2 border-slate-400 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#003360]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[#003360]">
                      Repository
                    </label>
                    <input
                      type="text"
                      value={gitHubConfig.repo}
                      onChange={(e) =>
                        setGitHubConfig((prev) => ({
                          ...prev,
                          repo: e.target.value,
                        }))
                      }
                      className="mt-0.5 w-full rounded-lg border-2 border-slate-400 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#003360]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[#003360]">
                      운영 브랜치
                    </label>
                    <input
                      type="text"
                      value={gitHubConfig.branch}
                      onChange={(e) =>
                        setGitHubConfig((prev) => ({
                          ...prev,
                          branch: e.target.value,
                        }))
                      }
                      className="mt-0.5 w-full rounded-lg border-2 border-slate-400 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#003360]"
                    />
                  </div>
                </div>

                <div className="mt-2">
                  <label className="block text-[10px] font-bold text-[#003360]">
                    GitHub Fine-grained Personal Access Token (`contents: write`)
                  </label>
                  <input
                    type="password"
                    value={gitHubConfig.token}
                    onChange={(e) =>
                      setGitHubConfig((prev) => ({
                        ...prev,
                        token: e.target.value,
                      }))
                    }
                    placeholder="github_pat_... (미입력 시 기기 내 즉시 운영 반영 모드로 동작)"
                    className="mt-0.5 w-full rounded-lg border-2 border-slate-400 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#00846c]"
                  />
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 font-bold text-[#003360]">
                    <input
                      type="checkbox"
                      checked={gitHubConfig.autoCommitOnSave}
                      onChange={(e) =>
                        setGitHubConfig((prev) => ({
                          ...prev,
                          autoCommitOnSave: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded accent-[#00846c]"
                    />
                    <span>원격 운영 반영 허용</span>
                  </label>

                  <button
                    type="button"
                    onClick={handleSaveGitHubConfig}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#003360] px-3 py-1.5 text-xs font-black text-white active:scale-95"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>연동 설정 기기 저장</span>
                  </button>
                </div>

                {gitHubConfigSavedMsg && (
                  <p className="mt-2 text-[11px] font-bold text-[#00846c]">
                    ✓ {gitHubConfigSavedMsg}
                  </p>
                )}
              </details>
            </div>
          )}
        </div>

        {!detailed && <div className="flex items-center justify-between gap-2 border-t border-sky-200 bg-white px-4 py-3 sm:px-5">
          <button type="button" onClick={() => setDetailed(true)} className="min-h-11 rounded-xl border border-sky-200 bg-white px-3 text-sm font-bold">레이어 관리{totalPendingChanges > 0 ? ` (${totalPendingChanges})` : ''}</button>
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl bg-[#00846c] px-5 text-sm font-black text-white shadow-md">닫기</button>
        </div>}
        {/* 4. 하단 고정 [저장 = 즉시 운영 반영] 액션 바 */}
        {detailed && activeTab!=='export' && activeTab!=='create' && activeTab!=='list-settings' && <>
        <div className="border-t border-sky-200 bg-sky-50/90 px-4 py-3 sm:px-5">
          {saveBanner && (
            <div
              role="status"
              className={`mb-2.5 flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
                saveBanner.type === 'success'
                  ? 'border-[#00846c] bg-emerald-50 text-[#00846c]'
                  : saveBanner.type === 'warning'
                    ? 'border-amber-500 bg-amber-50 text-amber-900'
                    : 'border-[#b2415f] bg-rose-50 text-[#870b41]'
              }`}
            >
              <div className="flex items-start gap-2">
                {saveBanner.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00846c]" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                )}
                <div>
                  <p>{saveBanner.message}</p>
                  {saveBanner.commitUrl && (
                    <a
                      href={saveBanner.commitUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 inline-block underline text-[#0284c7]"
                    >
                      원격 GitHub 배포 커밋 확인하기 ↗
                    </a>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSaveBanner(null)}
                aria-label="저장 알림 닫기"
                className="text-slate-500 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <div className="flex items-center gap-2">
              {featureTarget ? (
                <button type="button" disabled={isSaving} onClick={() => void requestClose()}
                  className="rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold">취소</button>
              ) : totalPendingChanges > 0 && (
                <button
                  type="button"
                  onClick={handleResetDraftChanges}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-[#003360] hover:bg-slate-100 active:scale-95"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>변경 취소</span>
                </button>
              )}

              <button
                type="button"
                disabled={isSaving||isParsingFiles||isExporting||!pendingNotes.length}
                onClick={() => void handleSaveToProduction()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00846c] px-5 py-2.5 text-xs font-black text-white shadow-lg transition hover:bg-[#00a79d] active:scale-95 disabled:opacity-50 sm:text-sm"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>저장 중...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 stroke-[2.5]" />
                    <span>저장</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
        </>}
      </div>
    </dialog>
  );
}
