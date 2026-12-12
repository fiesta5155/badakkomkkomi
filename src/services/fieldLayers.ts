import { buildDefaultLayerStyle, type SpatialFeatureCollection } from '../types/spatialLayer.ts';
import type { MapLayerConfig } from '../types/config.ts';
import { SITE_PHOTO_MAX_BYTES } from './photoImage.ts';

export const FIELD_SYMBOLS = {
  pin: ['핀', '<path d="M12 22s7-7 7-13a7 7 0 1 0-14 0c0 6 7 13 7 13Z"/><circle cx="12" cy="9" r="2"/>'],
  circle: ['원', '<circle cx="12" cy="12" r="6"/>'],
  star: ['별', '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9Z"/>'],
  flag: ['깃발', '<path d="M5 21V4m0 1c5-5 9 5 15 0v10c-6 5-10-5-15 0"/>'],
  warning: ['경고', '<path d="M12 3 2.5 20h19Z M12 9v4m0 3v.5"/>'],
  camera: ['카메라', '<path d="M3 7h5l2-3h4l2 3h5v13H3Z"/><circle cx="12" cy="13" r="3"/>'],
  anchor: ['닻', '<circle cx="12" cy="5" r="2"/><path d="M12 7v14m-5-9h10m4 2a9 7 0 0 1-18 0"/>'],
  trash: ['쓰레기', '<path d="M4 6h16m-11 0V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7"/>'],
  facility: ['시설물', '<path d="M3 21h18M5 21V8l7-5 7 5v13m-9 0v-6h4v6"/>'],
} as const;
export type FieldSymbol = keyof typeof FIELD_SYMBOLS;
export const validFieldSymbol = (value: unknown): value is FieldSymbol => typeof value === 'string' && Object.hasOwn(FIELD_SYMBOLS, value);
export const fieldPhotoMime = (blob: Blob) => blob.type === 'image/webp' ? 'webp' : blob.type === 'image/jpeg' ? 'jpg' : null;
export const validFieldPhoto = (blob: unknown): blob is Blob => blob instanceof Blob && !!fieldPhotoMime(blob) && blob.size > 0 && blob.size <= SITE_PHOTO_MAX_BYTES;
export const fieldId = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
export const fieldCoordinates = (lat: number, lng: number) => Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180;
export const fieldDate = (date: unknown): date is string => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(date) && Number.isFinite(Date.parse(date));
export interface FieldPoint {
  id: string; name: string; memo: string; lat: number; lng: number;
  createdAt: string; updatedAt: string; photos: Blob[];
  originId?: string; ancestors?: string[]; transferSource?: string;
}
export interface FieldLayer {
  id: string; name: string; description: string; color: string; symbol: FieldSymbol;
  visible: boolean; showLabels: boolean; points: FieldPoint[];
  originId?: string; transfers?: string[];
}
export interface FieldLayerState { revision: number; layers: FieldLayer[] }
export const EMPTY_FIELD_LAYERS: FieldLayerState = { revision: 0, layers: [] };
export const newFieldLayer = (): FieldLayer => ({id:crypto.randomUUID(), name:'기타 현장기록', description:'', color:'#1674b8', symbol:'pin', visible:true, showLabels:true, points:[]});

export function fieldSymbolSvg(symbol: FieldSymbol, color: string) {
  const safeColor = /^#[0-9a-f]{6}$/i.test(color) ? color : '#1674b8';
  const path = FIELD_SYMBOLS[validFieldSymbol(symbol) ? symbol : 'pin'][1];
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><circle cx="12" cy="12" r="11" fill="'+safeColor+'" stroke="white"/><g transform="translate(4 4) scale(.67)" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+path+'</g></svg>';
}
export const fieldMapLayer = (layer: FieldLayer): MapLayerConfig => {
  const id = 'field:' + layer.id;
  return {id,name:layer.name,description:layer.description,color:layer.color,visible:layer.visible,fieldSymbol:layer.symbol,
    geometryTypes:['Point'],style:{...buildDefaultLayerStyle(layer.color,id),showLabels:layer.showLabels}};
};
export function fieldCollection(layer: FieldLayer, photoPaths?: ReadonlyMap<string,string[]>): SpatialFeatureCollection {
  return {type:'FeatureCollection',features:layer.points.map(({id,name,memo,lng,lat,createdAt,updatedAt,originId,ancestors})=>({
    type:'Feature',id,geometry:{type:'Point',coordinates:[lng,lat]},
    properties:{name,memo,createdAt,updatedAt,...(originId?{originId}:{}),...(ancestors?.length?{ancestors}:{}),...(photoPaths?.has(id)?{photos:photoPaths.get(id)}:{})},
  }))};
}
export function saveFieldPoint(layers: FieldLayer[], layerId: string, point: FieldPoint) {
  if (!layers.some(layer=>layer.id===layerId)) throw Error('저장할 레이어를 선택하세요.');
  if (!point.name.trim() || point.name.length>120 || point.memo.length>4000 || !fieldCoordinates(point.lat,point.lng)
      || point.photos.length>4 || !point.photos.every(validFieldPhoto)) throw Error('지점 이름, 좌표와 사진을 확인해 주세요.');
  return layers.map(layer => {
    const prior = layer.points.findIndex(p=>p.id===point.id);
    if (layer.id===layerId) return {...layer,points:prior<0?[...layer.points,point]:layer.points.map(p=>p.id===point.id?point:p)};
    return prior<0?layer:{...layer,points:layer.points.filter(p=>p.id!==point.id)};
  });
}
