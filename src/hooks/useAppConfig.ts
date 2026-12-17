import {VTS_LAYER_ID,withVtsLayer} from '../config/vtsLayer';
import {loadVtsData} from '../services/vtsData';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { AppConfig, MapLayerConfig } from '../types/config';
import {
  buildDefaultLayerStyle,
  type GitHubSyncResult,
  type LayerReleaseSnapshot,
  type SpatialFeatureCollection,
} from '../types/spatialLayer';
import {
  hasLegacyDummyFeatures,
  listReleaseSnapshots,
  loadOperationalLayerState,
  loadSyncOperationalMetaFromLocalStorage,
  saveOperationalLayerState,
  updateOperationalSyncMetadata,
} from '../services/layerStorageService';
import { commitLayersToGitHubRepository } from '../services/githubLayerSyncService';
import {
  normalizeWgs84FeatureCollection,
  type Wgs84NormalizedMeta,
} from '../utils/geojsonMeta';

const DEFAULT_LAYERS: MapLayerConfig[] = [
  {
    id: 'docking',
    name: '갯바위 접안 포인트',
    visible: true,
    color: '#38bdf8',
    description: '현장 확인을 완료한 운영 접안정보 (현재 0건)',
    isSystemLayer: true,
    geometryTypes: ['Point'],
    featureCount: 0,
  },
  {
    id: 'national_park',
    name: '한려해상국립공원 경계',
    visible: false,
    color: '#10b981',
    url: '/data/layers/national_park.geojson',
    description: '국립공원 관할 공원구역 경계선 (QGIS 원본 연동 슬롯)',
    geometryTypes: ['Polygon'],
    featureCount: 0,
    style: buildDefaultLayerStyle('#10b981', 'national_park', 'name'),
  },
  {
    id: 'protected_area',
    name: '특별보호구역',
    visible: true,
    color: '#a855f7',
    url: '/data/layers/protected_area.geojson',
    description: '한려해상국립공원 특별보호구역 20개소 (한동 9·한려 11 · QGIS 원본 정합)',
    geometryTypes: ['Polygon', 'MultiPolygon'],
    featureCount: 20,
    style: buildDefaultLayerStyle('#a855f7', 'protected_area', 'name'),
  },
];

const DEFAULT_CONFIG: AppConfig = {
  admin: {
    report_recipient_email: '',
    report_cc_email: '',
    department_name: '국립공원공단 해양조사팀',
  },
  default_region: {
    name: '경상남도 통영·거제 해역',
    center: [34.8195, 128.552],
    zoom: 11,
  },
  route_defaults: {
    default_speed_knots: 15,
  },
  weather_defaults: {
    wind_threshold_knot: { good: 14, moderate: 20 },
    wave_threshold_meter: { good: 1.0, moderate: 1.8 },
  },
  layers: withVtsLayer(DEFAULT_LAYERS),
};

function enrichLayerWithDefaults(layer: MapLayerConfig): MapLayerConfig {
  const isDocking = layer.id === 'docking' || layer.isSystemLayer;
  return {
    ...layer,
    ...(layer.id === 'docking' ? { featureCount: 0, description: '현장 확인을 완료한 운영 접안정보 (현재 0건)' } : {}),
    isSystemLayer: isDocking ? true : layer.isSystemLayer,
    style:
      layer.style ??
      buildDefaultLayerStyle(layer.color || '#10b981', layer.id, 'name'),
  };
}

export function useAppConfig() {
  const syncBootMeta = loadSyncOperationalMetaFromLocalStorage();

  const [config, setConfig] = useState<AppConfig>(() => ({
    ...DEFAULT_CONFIG,
    admin: { ...DEFAULT_CONFIG.admin, report_recipient_email: '' },
  }));
  const [layers, setLayers] = useState<MapLayerConfig[]>(() =>
    syncBootMeta?.layers
      ? withVtsLayer(syncBootMeta.layers).map(enrichLayerWithDefaults)
      : withVtsLayer(DEFAULT_CONFIG.layers).map(enrichLayerWithDefaults),
  );
  const [geoJsonLayersData, setGeoJsonLayersData] = useState<
    Record<string, SpatialFeatureCollection>
  >({});
  const [layerLoadErrorIds, setLayerLoadErrorIds] = useState<string[]>([]);
  const [releaseId, setReleaseId] = useState<string>(
    syncBootMeta?.releaseId ?? 'REL-INITIAL',
  );
  const [lastSavedAt, setLastSavedAt] = useState<string>(
    syncBootMeta?.updatedAt ?? '',
  );
  const [remoteSyncStatus, setRemoteSyncStatus] = useState<
    'synced' | 'local_only' | 'pending' | 'failed'
  >(syncBootMeta?.remoteSyncStatus ?? 'local_only');
  const [remoteCommitUrl, setRemoteCommitUrl] = useState<string | undefined>(
    syncBootMeta?.remoteCommitUrl,
  );
  const [snapshots, setSnapshots] = useState<LayerReleaseSnapshot[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const layerSaveRevision = useRef(0);

  const fetchStaticGeoJsonForLayers = useCallback(
    async (
      targetLayers: MapLayerConfig[],
      existingGeoJsonMap: Record<string, SpatialFeatureCollection>,
    ) => {
      const revision = layerSaveRevision.current;
      const mergedMap: Record<string, SpatialFeatureCollection> = {};
      for (const [lid, fc] of Object.entries(existingGeoJsonMap)) {
        if (!hasLegacyDummyFeatures(fc)) {
          mergedMap[lid] = fc;
        }
      }
      const metaById: Record<string, Wgs84NormalizedMeta> = {};
      const failedIds: string[] = [];

      await Promise.all(
        targetLayers.map(async (layer) => {
          if (layer.id === 'docking' || layer.isSystemLayer) return;
          if(layer.id===VTS_LAYER_ID&&!layer.visible)return;

          const hasCustomUserUpload =
            Boolean(layer.sourceMeta?.originalFileName) && Boolean(mergedMap[layer.id]);

          // 사용자가 직접 업로드한 커스텀 파일이 있는 경우 즉시 정규화 적용
          if (hasCustomUserUpload && mergedMap[layer.id]) {
            metaById[layer.id] = layer.bbox&&layer.geometryTypes?{featureCollection:mergedMap[layer.id],geometryTypes:layer.geometryTypes,bbox:layer.bbox}:normalizeWgs84FeatureCollection(mergedMap[layer.id]);
            return;
          }

          // 공식 정적 URL 레이어는 항상 최신 정본 GeoJSON(Always-Fresh) 우선 로드
          if (layer.url) {
            const fullUrl = `${import.meta.env.BASE_URL}${layer.url.replace(/^\/+/, '')}`;
            try {
              const res = await fetch(fullUrl, { cache: 'no-cache' });
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              const rawData = await res.json();
              const normalized = normalizeWgs84FeatureCollection(rawData);
              if(layer.localDataOverride===true&&mergedMap[layer.id]){
                metaById[layer.id]=normalizeWgs84FeatureCollection(mergedMap[layer.id]);
              }else{
                mergedMap[layer.id] = normalized.featureCollection;
                metaById[layer.id] = normalized;
              }
              return;
            } catch {
              if (mergedMap[layer.id]) {
                metaById[layer.id] = normalizeWgs84FeatureCollection(mergedMap[layer.id]);
                return;
              }
              failedIds.push(layer.id);
              return;
            }
          }

          if (mergedMap[layer.id]) {
            metaById[layer.id] = normalizeWgs84FeatureCollection(mergedMap[layer.id]);
          }
        }),
      );

      // A request started before a local save must not replace the newly saved data.
      if (revision !== layerSaveRevision.current) return mergedMap;
      setGeoJsonLayersData(mergedMap);
      setLayerLoadErrorIds(failedIds);

      // 피처 개수 및 BBox 자동 보강 (빈 슬롯 레이어는 기본 숨김 처리)
      setLayers((prev) =>
        prev.map((l) => {
          const fc = mergedMap[l.id];
          if (!fc) return l;
          const norm = metaById[l.id] ?? normalizeWgs84FeatureCollection(fc);
          const count = fc.features.length;
          return {
            ...l,
            visible: l.id === 'national_park' && count === 0 ? false : l.visible,
            featureCount: count,
            geometryTypes:
              norm.geometryTypes.length > 0 ? norm.geometryTypes : l.geometryTypes,
            bbox: count > 0 ? norm.bbox : undefined,
          };
        }),
      );

      return mergedMap;
    },
    [],
  );

  // 초기 부팅: app_config.json + IndexedDB 영속 운영 상태 통합 로드
  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    const configUrl = `${import.meta.env.BASE_URL}config/app_config.json`;

    async function bootstrap() {
      let staticConfig: AppConfig = {
        ...DEFAULT_CONFIG,
        admin: { ...DEFAULT_CONFIG.admin },
      };
      try {
        const res = await fetch(configUrl, { signal: controller.signal });
        if (res.ok) {
          const data = (await res.json()) as AppConfig;
          staticConfig = data;
        }
      } catch {
        // 정적 파일 실패 시 기본 설정 사용
      }

      staticConfig = {
        ...staticConfig,
        admin: { ...staticConfig.admin, report_recipient_email: '' },
      };

      if (!isMounted) return;
      staticConfig={...staticConfig,layers:withVtsLayer(staticConfig.layers)};
      setConfig(staticConfig);

      // 기기 내 영속 저장소(IndexedDB/localStorage)에 저장된 운영 상태 확인
      const savedOpState = await loadOperationalLayerState();
      const snapList = await listReleaseSnapshots();
      if (!isMounted) return;
      setSnapshots(snapList);

      const activeLayers = withVtsLayer(
        savedOpState?.layers && savedOpState.layers.length > 0
          ? savedOpState.layers
          : staticConfig.layers || DEFAULT_LAYERS
      ).map(enrichLayerWithDefaults);

      if (savedOpState) {
        setReleaseId(savedOpState.releaseId);
        setLastSavedAt(savedOpState.updatedAt);
        setRemoteSyncStatus(savedOpState.remoteSyncStatus ?? 'local_only');
        setRemoteCommitUrl(savedOpState.remoteCommitUrl);
      }

      setLayers(activeLayers);
      await fetchStaticGeoJsonForLayers(
        activeLayers,
        savedOpState?.geoJsonById ?? {},
      );

      if (isMounted) {
        setIsLoading(false);
      }
    }

    bootstrap();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [fetchStaticGeoJsonForLayers]);

  // 빠른 레이어 표시/숨김 토글 (StrictMode 이중 실행 방지를 위해 상태 업데이터 외부에서 영속 저장 수행)
  const toggleLayer = useCallback(
    (layerId: string, visible?: boolean) => {
      const next = layers.map((l) =>
        l.id === layerId ? { ...l, visible: visible ?? !l.visible } : l,
      );
      setLayers(next);
      if(layerId===VTS_LAYER_ID&&next.find(l=>l.id===layerId)?.visible&&!geoJsonLayersData[layerId]){void loadVtsData('full').then(data=>{setGeoJsonLayersData(old=>({...old,[VTS_LAYER_ID]:data}));setLayerLoadErrorIds(old=>old.filter(id=>id!==VTS_LAYER_ID));}).catch(()=>setLayerLoadErrorIds(old=>[...new Set([...old,VTS_LAYER_ID])]));}
      void saveOperationalLayerState({
        layers: next,
        geoJsonById: geoJsonLayersData,
        summary: `레이어 표시 여부 변경 (${layerId})`,
        remoteSyncStatus,
        remoteCommitUrl,
      }).then((saved) => {
        setReleaseId(saved.releaseId);
        setLastSavedAt(saved.updatedAt);
        void listReleaseSnapshots().then(setSnapshots);
      });
    },
    [layers, geoJsonLayersData, remoteSyncStatus, remoteCommitUrl],
  );

  /**
   * [핵심] 관리 화면의 [저장 (운영 반영)] 버튼 실행 핸들러:
   * 1. 런타임 지도 상태(layers + geoJsonLayersData) 즉시 반영
   * 2. 기기 영속 저장소(IndexedDB + localStorage) 즉시 커밋 및 스냅샷 생성
   * 3. 원격 GitHub 저장소(main) 자동 커밋 및 GitHub Pages 배포 트리거
   */
  const saveOperationalLayers = useCallback(
    async (params: {
      nextLayers: MapLayerConfig[];
      nextGeoJsonById: Record<string, SpatialFeatureCollection>;
      summary?: string;
      syncRemote?:boolean;
    }): Promise<{
      releaseId: string;
      updatedAt: string;
      syncResult: GitHubSyncResult;
    }> => {
      const enrichedLayers = params.nextLayers.map(enrichLayerWithDefaults);
      const cleanGeoJsonById: Record<string, SpatialFeatureCollection> = {};
      for (const layer of enrichedLayers) {
        if (layer.id === 'docking' || layer.isSystemLayer) continue;
        const fc = params.nextGeoJsonById[layer.id];
        if (fc) {
          cleanGeoJsonById[layer.id] = fc;
        }
      }

      if(enrichedLayers.some(l=>l.id===VTS_LAYER_ID&&l.visible)&&!cleanGeoJsonById[VTS_LAYER_ID])cleanGeoJsonById[VTS_LAYER_ID]=await loadVtsData('full');
      // 1. 런타임 상태 즉시 반영 (지도 0ms 갱신)


      // 2. IndexedDB + localStorage 즉시 운영 커밋
      const savedState = await saveOperationalLayerState({
        layers: enrichedLayers,
        geoJsonById: cleanGeoJsonById,
        summary: params.summary,
        remoteSyncStatus: params.syncRemote?'pending':'local_only',
      });

      layerSaveRevision.current++;
      setLayers(enrichedLayers);setGeoJsonLayersData(cleanGeoJsonById);setLayerLoadErrorIds([]);
      setReleaseId(savedState.releaseId);
      setLastSavedAt(savedState.updatedAt);
      setRemoteSyncStatus('pending');

      // 3. 원격 GitHub 저장소 자동 커밋 시도
      const syncResult:GitHubSyncResult = params.syncRemote?await commitLayersToGitHubRepository({
        baseAppConfig: config,
        layers: enrichedLayers,
        geoJsonById: cleanGeoJsonById,
        releaseId: savedState.releaseId,
        summary: savedState.summary,
      }):{success:true,status:'local_only',message:'저장했습니다.'};

      await updateOperationalSyncMetadata({
        releaseId: savedState.releaseId,
        remoteSyncStatus: syncResult.status,
        remoteCommitSha: syncResult.commitSha,
        remoteCommitUrl: syncResult.commitUrl,
      });

      setRemoteSyncStatus(syncResult.status);
      setRemoteCommitUrl(syncResult.commitUrl);
      const updatedSnapshots = await listReleaseSnapshots();
      setSnapshots(updatedSnapshots);

      return {
        releaseId: savedState.releaseId,
        updatedAt: savedState.updatedAt,
        syncResult,
      };
    },
    [config],
  );

  const retryFailedGeoJsonLayers = useCallback(() => {
    void fetchStaticGeoJsonForLayers(layers, geoJsonLayersData);
  }, [fetchStaticGeoJsonForLayers, layers, geoJsonLayersData]);

  return {
    config,
    layers,
    geoJsonLayersData,
    layerLoadErrorIds,
    releaseId,
    lastSavedAt,
    remoteSyncStatus,
    remoteCommitUrl,
    snapshots,
    isLoading,
    toggleLayer,
    saveOperationalLayers,
    retryFailedGeoJsonLayers,
  };
}
