import { getStorage, ref, getBlob } from 'firebase/storage';
import { getFirebaseClient } from './firebaseClient';
import { ROCK_DOCKING_PHOTO_MAX_BYTES, ROCK_DOCKING_STORAGE_ENABLED } from '../config/rockDocking';
import { createRockPhotoStore, putStoredRockPhoto, removeStoredRockPhoto } from './rockDockingPhotoStorage';
import { isFixedRockPhoto, validateRockPhotoData, rockSaveStep } from './rockDockingPhotoPlan';
import type { RockPhoto } from './rockDockingModel';
import { compressBrowserPhoto, isHeifPhoto } from './photoImage';

export function rockStorageReady() { return ROCK_DOCKING_STORAGE_ENABLED && Boolean(getFirebaseClient()?.db.app.options.storageBucket); }
function storage() { const client = getFirebaseClient(); if (!rockStorageReady() || !client) throw Error('사진 저장소가 연결되지 않았습니다.'); return getStorage(client.db.app); }
export async function compressRockPhoto(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const supported = /^image\/(?:jpeg|png|webp)$/i.test(file.type) || isHeifPhoto(file)
    || (!file.type || file.type === 'application/octet-stream') && /\.(?:jpe?g|png|webp)$/i.test(file.name);
  if (!supported || file.size > 25 * 1024 * 1024) throw Error('25MB 이하 JPEG·PNG·WebP·HEIC·HEIF 사진을 선택해 주세요.');
  return compressBrowserPhoto(file, {
    types: ['image/webp', 'image/jpeg'], sizes: [1600, 1280, 960, 640],
    qualities: [.85, .7, .55, .4], maxBytes: ROCK_DOCKING_PHOTO_MAX_BYTES, maxPixels: 80_000_000,
  });
}
export async function uploadRockPhoto(pointId: string, ownerUid: string, role: RockPhoto['role'], data: { blob: Blob; width: number; height: number }, photoId: string): Promise<RockPhoto> {
  if (!isFixedRockPhoto(photoId)) throw Error('고정 사진 슬롯을 확인해 주세요.');
  const extension = validateRockPhotoData(data);
  const photo: RockPhoto = { id:photoId, path:'rockDocking/'+pointId+'/'+ownerUid+'/'+photoId+extension, role, size:data.blob.size, width:data.width, height:data.height };
  await putStoredRockPhoto(storage(),photo,data.blob); return photo;
}
// Authenticated blob reads: never create public download-token URLs.
export async function loadRockPhoto(photo: RockPhoto) { return rockSaveStep('사진 조회',photo.path,() => getBlob(ref(storage(), photo.path), ROCK_DOCKING_PHOTO_MAX_BYTES)); }
export async function removeRockPhoto(photo: RockPhoto) { return removeStoredRockPhoto(storage(),photo); }
export function rockPhotoStore(unchanged: () => Promise<boolean>) { return createRockPhotoStore(storage(),unchanged); }
