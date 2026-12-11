import type { MapLayerConfig } from '../types/config';
import type { SpatialFeature } from '../types/spatialLayer';

export interface SpatialFeatureTarget {
  layerId: string;
  featureIndex: number;
}

export type SelectMapFeature = (target: SpatialFeatureTarget) => void;

export function isEditableSpatialLayer(layer: MapLayerConfig) {
  return layer.id !== 'docking' && !layer.isSystemLayer;
}

export function isEditableMapFeature(layer: MapLayerConfig, feature: SpatialFeature | undefined) {
  // Derived overlays have their own detail and editing paths.
  if (!feature || !isEditableSpatialLayer(layer) || ['vts', 'hazard', 'activity_permits', 'local_search_history'].includes(layer.id)) return false;
  return feature.geometry.type === 'Polygon' || feature.geometry.type === 'MultiPolygon'
    || !!layer.sourceMeta?.originalFileName || !layer.url;
}

export function isFeatureIdentityProperty(layerId: string, key: string) {
  return ['id', 'fid', 'objectid'].includes(key.toLowerCase()) || (layerId === 'protected_area' && key === '코드명');
}

export function spatialPropertyText(value: unknown): string {
  return value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
}

export function editedSpatialProperty(previous: unknown, value: string): unknown {
  if (value === spatialPropertyText(previous)) return previous;
  if (typeof previous === 'number' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  if (typeof previous === 'boolean' && (value === 'true' || value === 'false')) return value === 'true';
  if (previous !== null && typeof previous === 'object') {
    try { return JSON.parse(value) as unknown; }
    catch { return value; }
  }
  return value;
}

const protectedFields = [
  ['명칭', '명칭'], ['보호대상', '보호대상'], ['입지', '입지'], ['유형', '유형'],
  ['지정일', '지정일'], ['만료년', '만료연도'], ['고시면', '고시면적'], ['주소', '주소'],
  ['관리', '관리'], ['office', '관리기관'],
] as const;

const areaNumber = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 20 });

function protectedValue(key: string, raw: string) {
  if (key === '지정일' && /^\d{8}$/.test(raw)) {
    const iso = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6)}`;
    const date = new Date(iso);
    if (Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso)) return iso.replaceAll('-', '.') + '.';
  }
  if (key === '만료년' && /^\d{4}$/.test(raw)) return `${raw}년`;
  if (key === '고시면') {
    // Keep a unit only when it is present in the source value.
    const match = raw.trim().match(/^([+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?)(?:\s*(㎡|m²|ha|km²))?$/i);
    if (match) {
      const value = Number(match[1].replaceAll(',', ''));
      if (Number.isFinite(value)) return [areaNumber.format(value), match[2]].filter(Boolean).join(' ');
    }
  }
  return raw;
}

export function spatialFeatureDetails(layerId: string, feature: SpatialFeature) {
  const raw = Object.entries(feature.properties ?? {}).map(([key, value]) => ({ key, label: key, value: spatialPropertyText(value) }));
  if (layerId !== 'protected_area') return { raw, primary: raw, heading: '', code: '', status: '' };

  const byKey = new Map(raw.map(row => [row.key, row.value]));
  const primary = protectedFields.flatMap(([key, label]) => {
    const value = byKey.get(key);
    return value === undefined ? [] : [{ key, label, value: protectedValue(key, value) }];
  });
  const labels = new Map<string, string>([...protectedFields, ['name', '구역명']]);
  return {
    heading: byKey.get('name') || byKey.get('명칭') || '',
    code: byKey.get('코드명') || '',
    status: byKey.get('상태') || '',
    primary,
    raw: raw.map(row => ({ ...row, label: labels.get(row.key) ?? row.key })),
  };
}
