import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { mergeVesselBackup, type VesselData } from './vesselExpiry.ts';
import { isVesselMemo, memoPhotoSize, type MemoAction, type VesselMemo } from './vesselMemo.ts';

const entryName = 'bada-vessel-expiry.json';
const memoEntry = 'bada-vessel-memos.json';
const dataLimit = 5 * 1024 * 1024;
const memoDataLimit = 8 * 1024 * 1024;
const expandedLimit = 128 * 1024 * 1024;
const entryLimit = 10000;
export const expiryBackupSizeLimit = expandedLimit + 1024 * 1024;

function encodeExpiryData(data: VesselData) {
  const raw = strToU8(JSON.stringify(data));
  if (raw.length > dataLimit) throw Error('백업 용량 한도를 초과했습니다.');
  return raw;
}

export function encodeExpiryBackup(data: VesselData) {
  return zipSync({ [entryName]: encodeExpiryData(data) });
}

type ArchiveAction = Omit<MemoAction, 'photos'> & { photos: string[] };
type ArchiveMemo = Omit<VesselMemo, 'photos' | 'actions'> & { photos: string[]; actions: ArchiveAction[] };

export async function encodeVesselBackup(data: VesselData, rows: VesselMemo[]) {
  const files: Record<string, Uint8Array> = { [entryName]: encodeExpiryData(data) };
  const records: ArchiveMemo[] = [];
  let size = files[entryName].length;
  let entryCount = 2;
  const pack = async (photos: Blob[], prefix: string) => {
    const paths: string[] = [];
    for (const [i, photo] of photos.entries()) {
      size += photo.size;
      if (size > expandedLimit || ++entryCount > entryLimit) throw Error('백업 용량 한도를 초과했습니다.');
      const path = `${prefix}/${i}.jpg`;
      files[path] = new Uint8Array(await photo.arrayBuffer());
      paths.push(path);
    }
    return paths;
  };
  if (!rows.every(isVesselMemo) || new Set(rows.map(row => row.id)).size !== rows.length) throw Error('정비·관리 메모를 확인해 주세요.');
  for (const memo of rows) {
    const path = `memo-photos/${memo.id}`;
    const actions: ArchiveAction[] = [];
    for (const action of memo.actions) {
      actions.push({ ...action, photos: await pack(action.photos, `${path}/action-${action.id}`) });
    }
    records.push({ ...memo, actions, photos: await pack(memo.photos, `${path}/original`) });
  }
  const metadata = strToU8(JSON.stringify({ version: 1, records }));
  if (metadata.length > memoDataLimit || size + metadata.length > expandedLimit) throw Error('백업 용량 한도를 초과했습니다.');
  files[memoEntry] = metadata;
  return zipSync(files, { level: 0 });
}

export function decodeVesselBackup(bytes: Uint8Array) {
  if (bytes.length > expiryBackupSizeLimit) throw Error('백업 파일이 너무 큽니다.');
  let size = 0;
  const entries = new Set<string>();
  const files = unzipSync(bytes, { filter: entry => {
    const limit = entry.name === entryName ? dataLimit : entry.name === memoEntry ? memoDataLimit
      : /^memo-photos\/[a-z\d-]{1,70}\/(original|action-[a-z\d-]{1,70})\/[012]\.jpg$/i.test(entry.name) ? memoPhotoSize : 0;
    size += entry.originalSize;
    if (!limit || entry.originalSize > limit || size > expandedLimit || entries.size >= entryLimit || entries.has(entry.name)) {
      throw Error('선박관리 백업 파일을 확인해 주세요.');
    }
    entries.add(entry.name);
    return true;
  } });
  const raw = files[entryName];
  if (!raw || raw.length > dataLimit) throw Error('선박관리 백업 파일을 확인해 주세요.');
  entries.delete(entryName);
  const records: VesselMemo[] = [];
  if (files[memoEntry]) {
    entries.delete(memoEntry);
    const metadata = JSON.parse(strFromU8(files[memoEntry]));
    if (metadata?.version !== 1 || !Array.isArray(metadata.records)) throw Error('정비·관리 메모 백업 형식을 확인해 주세요.');
    const unpack = (paths: unknown, prefix: string) => {
      if (!Array.isArray(paths) || paths.length > 3) throw Error('메모의 사진 목록을 확인해 주세요.');
      return paths.map((path, index): Blob => {
        if (path !== `${prefix}/${index}.jpg` || !entries.delete(path)) throw Error('백업에서 메모 사진을 찾을 수 없습니다.');
        const bytes = files[path];
        if (bytes[0] !== 255 || bytes[1] !== 216 || bytes.length > memoPhotoSize) throw Error('백업 사진을 확인해 주세요.');
        return new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' });
      });
    };
    const ids = new Set<string>();
    for (const row of metadata.records as ArchiveMemo[]) {
      if (!row || !Array.isArray(row.actions)) throw Error('메모의 조치 결과를 확인해 주세요.');
      const path = `memo-photos/${row.id}`;
      const memo = { ...row, photos: unpack(row.photos, `${path}/original`), actions: row.actions.map(action => {
        if (!action) throw Error('메모의 조치 결과를 확인해 주세요.');
        return { ...action, photos: unpack(action.photos, `${path}/action-${action.id}`) };
      }) };
      if (!isVesselMemo(memo) || ids.has(memo.id)) throw Error('정비·관리 메모 백업을 확인해 주세요.');
      ids.add(memo.id);
      records.push(memo);
    }
  }
  if (entries.size) throw Error('참조되지 않은 백업 파일이 있습니다.');
  return { expiryData: JSON.parse(strFromU8(raw)) as unknown, memos: records };
}

export function restoreExpiryBackup(current: VesselData, bytes: Uint8Array, replaceEngine?: Parameters<typeof mergeVesselBackup>[2]) {
  return mergeVesselBackup(current, decodeVesselBackup(bytes).expiryData, replaceEngine);
}
