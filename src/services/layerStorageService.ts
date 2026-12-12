import {EMPTY_FIELD_LAYERS,type FieldLayer,type FieldLayerState} from './fieldLayers.ts';
import {inspectSpatialCollection} from './spatialImportSafety.ts';
import type { MapLayerConfig } from '../types/config';
import type {
  LayerReleaseSnapshot,
  SpatialFeatureCollection,
} from '../types/spatialLayer';

const DB_NAME = 'bada_kkomkkomi_spatial_db';
const DB_VERSION = 2;
const STORE_FIELD_LAYERS = 'field_layers';
const STORE_OPERATIONAL = 'operational_state';
const STORE_SNAPSHOTS = 'release_snapshots';

export const OPERATIONAL_STORAGE_SCHEMA_VERSION = '2026.11.11-v2.4';
const LS_KEY_SCHEMA_VERSION = 'bada_operational_schema_version';
const LS_KEY_OPERATIONAL_META = 'bada_operational_layers_meta_v2';
const LS_KEY_OPERATIONAL_GEOJSON_PREFIX = 'bada_operational_geojson_v2:';
const LS_KEY_SNAPSHOTS_FALLBACK = 'bada_operational_snapshots_v2';
const MAX_SNAPSHOTS = 12;

/**
 * 구버전 임의 추정 더미 폴리곤 ID 목록 (검증된 QGIS 원본으로 교체됨에 따라 영구 차단)
 */
const LEGACY_DUMMY_FEATURE_IDS = new Set([
  'NP-TY-01',
  'NP-GJ-02',
  'SPA-01',
  'SPA-02',
]);

export function hasLegacyDummyFeatures(
  fc?: SpatialFeatureCollection | null,
): boolean {
  if (!fc || !Array.isArray(fc.features)) return false;
  return fc.features.some((f) => {
    const id = String(f?.id ?? f?.properties?.id ?? '').trim();
    return LEGACY_DUMMY_FEATURE_IDS.has(id);
  });
}

function ensureStorageSchemaUpToDateSync(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    const currentSchema = localStorage.getItem(LS_KEY_SCHEMA_VERSION);
    if (currentSchema === OPERATIONAL_STORAGE_SCHEMA_VERSION) {
      return true;
    }
    // 스키마 버전 불일치 시 구버전 로컬 캐시 즉시 무효화
    localStorage.removeItem(LS_KEY_OPERATIONAL_META);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LS_KEY_OPERATIONAL_GEOJSON_PREFIX)) {
        localStorage.removeItem(k);
      }
    }
    localStorage.setItem(
      LS_KEY_SCHEMA_VERSION,
      OPERATIONAL_STORAGE_SCHEMA_VERSION,
    );
    return false;
  } catch {
    return true;
  }
}

export interface OperationalLayerState {
  releaseId: string;
  updatedAt: string;
  summary: string;
  layers: MapLayerConfig[];
  geoJsonById: Record<string, SpatialFeatureCollection>;
  remoteSyncStatus?: 'synced' | 'local_only' | 'pending' | 'failed';
  remoteCommitSha?: string;
  remoteCommitUrl?: string;
}

function openSpatialDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_FIELD_LAYERS)) db.createObjectStore(STORE_FIELD_LAYERS);
      if (!db.objectStoreNames.contains(STORE_OPERATIONAL)) {
        db.createObjectStore(STORE_OPERATIONAL, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'releaseId' });
      }
    };
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => db.close(); resolve(db); };
    req.onblocked = () => reject(Error('다른 탭을 닫고 저장소를 다시 열어 주세요.'));
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open error'));
  });
}

export async function readFieldLayers(): Promise<FieldLayerState> {
  const db = await openSpatialDb();
  try {
    return await new Promise((resolve,reject)=>{
      const req=db.transaction(STORE_FIELD_LAYERS).objectStore(STORE_FIELD_LAYERS).get('current');
      req.onsuccess=()=>resolve(req.result ?? EMPTY_FIELD_LAYERS);
      req.onerror=()=>reject(req.error);
    });
  } finally { db.close(); }
}

export async function commitFieldLayers(revision: number, layers: FieldLayer[]): Promise<FieldLayerState> {
  const db = await openSpatialDb();
  const next = {revision:revision+1,layers};
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE_FIELD_LAYERS,'readwrite');
      const store=tx.objectStore(STORE_FIELD_LAYERS), request=store.get('current');
      let conflict=false;
      request.onsuccess=()=>{
        if ((request.result?.revision ?? 0) !== revision) { conflict=true; tx.abort(); return; }
        store.put(next,'current');
      };
      tx.oncomplete=()=>resolve(next);
      tx.onabort=()=>reject(Error(conflict ? '다른 탭에서 현장기록이 변경됐습니다. 앱을 새로고침해 주세요.' : '현장기록을 저장하지 못했습니다. 저장 공간을 확인해 주세요.'));
    });
  } finally { db.close(); }
}

/**
 * 로컬스토리지에서 동기적으로 마지막 운영 레이어 메타데이터를 즉시 조회 (초기 부팅 깜빡임 방지)
 */
export function loadSyncOperationalMetaFromLocalStorage(): {
  releaseId: string;
  updatedAt: string;
  summary: string;
  layers: MapLayerConfig[];
  remoteSyncStatus?: 'synced' | 'local_only' | 'pending' | 'failed';
  remoteCommitSha?: string;
  remoteCommitUrl?: string;
} | null {
  try {
    if (!ensureStorageSchemaUpToDateSync()) {
      return null;
    }
    const raw = localStorage.getItem(LS_KEY_OPERATIONAL_META);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.layers)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * 로컬스토리지 + IndexedDB에서 전체 운영 레이어 상태 및 GeoJSON 본문 로드
 */
export async function loadOperationalLayerState(): Promise<OperationalLayerState | null> {
  const isFreshSchema = ensureStorageSchemaUpToDateSync();
  let fallback:OperationalLayerState|null=null;try{const saved=JSON.parse(localStorage.getItem('bada_operational_current_fallback_v1')??'null');if(saved&&Array.isArray(saved.layers)&&saved.geoJsonById)fallback=saved;}catch{}

  // 1. IndexedDB 우선 조회
  try {
    const db = await openSpatialDb();
    if (!isFreshSchema) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_OPERATIONAL, 'readwrite');
        tx.objectStore(STORE_OPERATIONAL).delete('current');
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
      return null;
    }
    const record = await new Promise<any>((resolve, reject) => {
      const tx = db.transaction(STORE_OPERATIONAL, 'readonly');
      const store = tx.objectStore(STORE_OPERATIONAL);
      const req = store.get('current');
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if(fallback&&(!record||fallback.updatedAt>=record.updatedAt))return fallback;
    if (record && Array.isArray(record.layers)) {
      const sanitizedGeoJsonById: Record<string, SpatialFeatureCollection> = {};
      for (const [lid, fc] of Object.entries(
        (record.geoJsonById ?? {}) as Record<string, SpatialFeatureCollection>,
      )) {
        if (!hasLegacyDummyFeatures(fc)) {
          sanitizedGeoJsonById[lid] = fc;
        }
      }
      return {
        releaseId: record.releaseId,
        updatedAt: record.updatedAt,
        summary: record.summary ?? '운영 반영 완료',
        layers: record.layers,
        geoJsonById: sanitizedGeoJsonById,
        remoteSyncStatus: record.remoteSyncStatus,
        remoteCommitSha: record.remoteCommitSha,
        remoteCommitUrl: record.remoteCommitUrl,
      };
    }
  } catch {
    // IndexedDB 접근 불가 시 localStorage 폴백
  }

  try{const value=localStorage.getItem('bada_operational_current_fallback_v1');if(value){const saved=JSON.parse(value);if(Array.isArray(saved.layers)&&saved.geoJsonById)return saved;}}catch{}
  // 2. localStorage 폴백 조회
  const meta = loadSyncOperationalMetaFromLocalStorage();
  if (!meta) return null;
  const geoJsonById: Record<string, SpatialFeatureCollection> = {};
  for (const layer of meta.layers) {
    try {
      const gRaw = localStorage.getItem(`${LS_KEY_OPERATIONAL_GEOJSON_PREFIX}${layer.id}`);
      if (gRaw) {
        const parsedFc = JSON.parse(gRaw) as SpatialFeatureCollection;
        if (!hasLegacyDummyFeatures(parsedFc)) {
          geoJsonById[layer.id] = parsedFc;
        } else {
          localStorage.removeItem(`${LS_KEY_OPERATIONAL_GEOJSON_PREFIX}${layer.id}`);
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    releaseId: meta.releaseId,
    updatedAt: meta.updatedAt,
    summary: meta.summary,
    layers: meta.layers,
    geoJsonById,
    remoteSyncStatus: meta.remoteSyncStatus,
    remoteCommitSha: meta.remoteCommitSha,
    remoteCommitUrl: meta.remoteCommitUrl,
  };
}

/**
 * 관리 화면에서 [저장] 클릭 시 호출:
 * 현재 레이어 설정 및 GeoJSON 데이터를 즉시 기기 영속 저장소(IndexedDB + localStorage)에 운영 상태로 확정하고
 * 버전 스냅샷 이력에 자동 등록합니다.
 */
export async function saveOperationalLayerState(params: {
  layers: MapLayerConfig[];
  geoJsonById: Record<string, SpatialFeatureCollection>;
  summary?: string;
  remoteSyncStatus?: 'synced' | 'local_only' | 'pending' | 'failed';
  remoteCommitSha?: string;
  remoteCommitUrl?: string;
}): Promise<OperationalLayerState> {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate(),
  ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(
    now.getMinutes(),
  ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
  const releaseId = `REL-${datePart}-${crypto.randomUUID().slice(0,8)}`;
  const updatedAt = now.toISOString();
  const summary = params.summary || `공간 레이어 ${params.layers.length}건 운영 저장`;

  const state: OperationalLayerState = {
    releaseId,
    updatedAt,
    summary,
    layers: params.layers,
    geoJsonById: params.geoJsonById,
    remoteSyncStatus: params.remoteSyncStatus ?? 'local_only',
    remoteCommitSha: params.remoteCommitSha,
    remoteCommitUrl: params.remoteCommitUrl,
  };

  const snapshot: LayerReleaseSnapshot = {
    releaseId: state.releaseId,
    createdAt: state.updatedAt,
    summary: state.summary,
    layers: state.layers,
    geoJsonById: state.geoJsonById,
    remoteSyncStatus: state.remoteSyncStatus,
    remoteCommitSha: state.remoteCommitSha,
    remoteCommitUrl: state.remoteCommitUrl,
  };

  // 2. IndexedDB 영구 커밋 및 스냅샷 이력 보관
  try {
    const db = await openSpatialDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_OPERATIONAL, STORE_SNAPSHOTS], 'readwrite');
      tx.objectStore(STORE_OPERATIONAL).put({
        key: 'current',
        ...state,
      });
      tx.objectStore(STORE_SNAPSHOTS).put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    try{localStorage.removeItem('bada_operational_current_fallback_v1');}catch{}
    // 오래된 스냅샷 정리 (최대 MAX_SNAPSHOTS개 유지)
    const allSnaps = await listReleaseSnapshots();
    if (allSnaps.length > MAX_SNAPSHOTS) {
      const toDelete = allSnaps.slice(MAX_SNAPSHOTS);
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
        const store = tx.objectStore(STORE_SNAPSHOTS);
        for (const item of toDelete) {
          store.delete(item.releaseId);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
    db.close();
  } catch {
    try{localStorage.setItem('bada_operational_current_fallback_v1',JSON.stringify(state));}catch{throw Error('저장 공간이 부족합니다. 기존 자료는 유지됩니다.');}
  }

  // 1. localStorage 즉시 미러링 (동기 부팅 및 오프라인 보장)
  try {
    localStorage.setItem(
      LS_KEY_OPERATIONAL_META,
      JSON.stringify({
        releaseId: state.releaseId,
        updatedAt: state.updatedAt,
        summary: state.summary,
        layers: state.layers,
        remoteSyncStatus: state.remoteSyncStatus,
        remoteCommitSha: state.remoteCommitSha,
        remoteCommitUrl: state.remoteCommitUrl,
      }),
    );
    const activeLayerIdSet = new Set(state.layers.map((l) => l.id));
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LS_KEY_OPERATIONAL_GEOJSON_PREFIX)) {
        const lid = k.slice(LS_KEY_OPERATIONAL_GEOJSON_PREFIX.length);
        if (!activeLayerIdSet.has(lid) || !state.geoJsonById[lid]) {
          localStorage.removeItem(k);
        }
      }
    }
    for (const [layerId, fc] of Object.entries(state.geoJsonById)) {
      if (fc) {
        try {
          const size=fc.features.length?inspectSpatialCollection(fc):{coordinates:0,propertyBytes:0};if(fc.features.length>100||size.coordinates>1000||size.propertyBytes>128*1024){localStorage.removeItem(`${LS_KEY_OPERATIONAL_GEOJSON_PREFIX}${layerId}`);continue;}
          localStorage.setItem(
            `${LS_KEY_OPERATIONAL_GEOJSON_PREFIX}${layerId}`,
            JSON.stringify(fc),
          );
        } catch {
          // 용량 초과 시 IndexedDB가 본문을 담당
        }
      }
    }
  } catch {
    // ignore storage quota warning
  }


  return state;
}

/**
 * 원격 GitHub 동기화 완료 후 현재 운영 상태의 원격 커밋 정보 업데이트
 */
export async function updateOperationalSyncMetadata(meta: {
  releaseId: string;
  remoteSyncStatus: 'synced' | 'local_only' | 'pending' | 'failed';
  remoteCommitSha?: string;
  remoteCommitUrl?: string;
}): Promise<void> {
  try {
    const lsMeta = loadSyncOperationalMetaFromLocalStorage();
    if (lsMeta && lsMeta.releaseId === meta.releaseId) {
      localStorage.setItem(
        LS_KEY_OPERATIONAL_META,
        JSON.stringify({
          ...lsMeta,
          remoteSyncStatus: meta.remoteSyncStatus,
          remoteCommitSha: meta.remoteCommitSha,
          remoteCommitUrl: meta.remoteCommitUrl,
        }),
      );
    }
  } catch {
    // ignore
  }

  try {
    const db = await openSpatialDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_OPERATIONAL, STORE_SNAPSHOTS], 'readwrite');
      const opStore = tx.objectStore(STORE_OPERATIONAL);
      const getReq = opStore.get('current');
      getReq.onsuccess = () => {
        if (getReq.result?.releaseId===meta.releaseId) {
          opStore.put({
            ...getReq.result,
            remoteSyncStatus: meta.remoteSyncStatus,
            remoteCommitSha: meta.remoteCommitSha,
            remoteCommitUrl: meta.remoteCommitUrl,
          });
        }
      };
      const snapStore = tx.objectStore(STORE_SNAPSHOTS);
      const snapReq = snapStore.get(meta.releaseId);
      snapReq.onsuccess = () => {
        if (snapReq.result) {
          snapStore.put({
            ...snapReq.result,
            remoteSyncStatus: meta.remoteSyncStatus,
            remoteCommitSha: meta.remoteCommitSha,
            remoteCommitUrl: meta.remoteCommitUrl,
          });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore
  }
}

/**
 * 저장된 운영 버전 스냅샷 이력 최신순 조회
 */
export async function listReleaseSnapshots(): Promise<LayerReleaseSnapshot[]> {
  try {
    const db = await openSpatialDb();
    const list = await new Promise<LayerReleaseSnapshot[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
      const req = tx.objectStore(STORE_SNAPSHOTS).getAll();
      req.onsuccess = () => resolve(req.result ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    try {
      const raw = localStorage.getItem(LS_KEY_SNAPSHOTS_FALLBACK);
      if (raw) {
        const parsed = JSON.parse(raw) as LayerReleaseSnapshot[];
        return parsed.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }
    } catch {
      // ignore
    }
    return [];
  }
}
