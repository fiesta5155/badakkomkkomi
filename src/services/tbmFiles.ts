import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { TBM_PHOTO_LIMIT, validTbmCaption, validTbmRecord, type TbmPhoto } from './tbmModel';
import type { TbmStorage } from './tbmStorage';

const BACKUP_LIMIT = 128 * 1024 * 1024;
export async function prepareTbmPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.size > 25 * 1024 * 1024) throw Error('25MB 이하의 사진을 선택해 주세요.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('사진을 변환하지 못했습니다.');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .83));
    if (!blob || blob.type !== 'image/jpeg' || blob.size > TBM_PHOTO_LIMIT) throw Error('사진을 저장할 수 없습니다.');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

export function downloadTbmFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function backupTbm(storage: TbmStorage) {
  const rows = await storage.readTbmBackup();
  let size = 0;
  const files: Record<string, Uint8Array> = {};
  const records = [];
  for (const { record, photos } of rows) {
    const metadata = [];
    for (const [index, photo] of photos.entries()) {
      size += photo.blob.size;
      if (size > BACKUP_LIMIT) throw Error('백업 가능한 파일 크기를 초과했습니다.');
      const path = 'photos/' + record.id + '-' + index + '.jpg';
      files[path] = new Uint8Array(await photo.blob.arrayBuffer());
      metadata.push({ path, caption: photo.caption });
    }
    records.push({ record, photos: metadata });
  }
  files['tbm.json'] = strToU8(JSON.stringify({ format: 'bada-tbm', version: 1, records }));
  if (size + files['tbm.json'].length > BACKUP_LIMIT) throw Error('백업 가능한 파일 크기를 초과했습니다.');
  const bytes = zipSync(files, { level: 0 });
  downloadTbmFile(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }), 'TBM_백업.zip');
}

export async function restoreTbm(file: File, storage: TbmStorage) {
  if (file.size > BACKUP_LIMIT + 1024 * 1024) throw Error('백업 파일이 너무 큽니다.');
  let expanded = 0;
  const seen = new Set<string>();
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: entry => {
    expanded += entry.originalSize;
    if (expanded > BACKUP_LIMIT || seen.size >= 10000 || seen.has(entry.name) ||
        !/^(tbm\.json|photos\/[a-z\d-]{1,70}\.jpg)$/i.test(entry.name) ||
        (entry.name !== 'tbm.json' && entry.originalSize > TBM_PHOTO_LIMIT)) throw Error('TBM 백업 파일 구성을 확인해 주세요.');
    seen.add(entry.name);
    return true;
  } });
  const data = JSON.parse(strFromU8(files['tbm.json'] ?? new Uint8Array()));
  if (data.format !== 'bada-tbm' || data.version !== 1 || !Array.isArray(data.records)) throw Error('TBM 백업 파일을 선택해 주세요.');
  const rows = data.records.map((row: { record: unknown; photos: { path: string; caption: string }[] }) => {
    if (!row || !validTbmRecord(row.record) || !Array.isArray(row.photos) || row.photos.length > 2) throw Error('TBM 기록을 확인해 주세요.');
    const id = row.record.id;
    const photos: TbmPhoto[] = row.photos.map((photo, index) => {
      if (!photo || !validTbmCaption(photo.caption) || photo.path !== 'photos/' + id + '-' + index + '.jpg') throw Error('사진 정보를 확인해 주세요.');
      const bytes = files[photo.path];
      if (!bytes || bytes[0] !== 255 || bytes[1] !== 216) throw Error('백업 사진을 확인해 주세요.');
      return { blob: new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }), caption: photo.caption };
    });
    return { record: row.record, photos };
  });
  return storage.restoreTbmRecords(rows);
}
