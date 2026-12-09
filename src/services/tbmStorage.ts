import { TBM_PHOTO_LIMIT, validTbmCaption, validTbmPreset, validTbmRecord, type TbmPhoto, type TbmPreset, type TbmRecord } from './tbmModel.ts';

const STORES = ['records', 'photos', 'settings'] as const;
let connection: Promise<IDBDatabase> | undefined;
function open() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('bada_tbm_v1', 1);
    request.onupgradeneeded = () => {
      for (const store of STORES) request.result.createObjectStore(store);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connection = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch(error => { connection = undefined; throw error; });
  return connection;
}

async function transaction<T>(mode: IDBTransactionMode, action: (tx: IDBTransaction) => () => T): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([...STORES], mode);
    tx.onabort = () => reject(tx.error ?? Error('TBM 저장을 완료하지 못했습니다.'));
    try {
      const result = action(tx);
      tx.oncomplete = () => resolve(result());
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

async function read<T>(store: typeof STORES[number], key?: string) {
  return transaction('readonly', tx => {
    const table = tx.objectStore(store);
    const request = key === undefined ? table.getAll() : table.get(key);
    return () => request.result as T;
  });
}

export const listTbmRecords = () => read<TbmRecord[]>('records');
export const readTbmPhotos = async (id: string) => (await read<TbmPhoto[] | undefined>('photos', id)) ?? [];
export const readTbmPresets = () => read<TbmPreset[] | undefined>('settings', 'presets');
let draftWrite: Promise<unknown> = Promise.resolve();
export async function readTbmDraft() {
  await draftWrite.catch(() => {});
  return transaction('readonly', tx => {
    const draft = tx.objectStore('settings').get('draft');
    const photos = tx.objectStore('photos').get('draft');
    return () => draft.result ? { ...draft.result as { record: TbmRecord; editing: boolean }, photos: (photos.result ?? []) as TbmPhoto[] } : undefined;
  });
}
export async function saveTbmPresets(presets: TbmPreset[]) {
  if (presets.length > 30 || !presets.every(validTbmPreset)) throw Error('프리셋을 확인해 주세요.');
  await transaction('readwrite', tx => { tx.objectStore('settings').put(presets, 'presets'); return () => undefined; });
}
export function saveTbmDraft(record: TbmRecord, photos: TbmPhoto[], editing: boolean) {
  const write = draftWrite.catch(() => {}).then(() => transaction('readwrite', tx => {
    tx.objectStore('settings').put({ record, editing }, 'draft');
    tx.objectStore('photos').put(photos, 'draft');
    return () => undefined;
  }));
  draftWrite = write;
  return write;
}
export function clearTbmDraft() {
  return transaction('readwrite', tx => {
    tx.objectStore('settings').delete('draft');
    tx.objectStore('photos').delete('draft');
    return () => undefined;
  });
}
export function saveTbmRecord(record: TbmRecord, photos: TbmPhoto[]) {
  if (!validTbmRecord(record)) throw Error('실시일시, 작업 유형과 작업내용을 확인해 주세요.');
  return transaction('readwrite', tx => {
    tx.objectStore('records').put(record, record.id);
    tx.objectStore('photos').put(photos, record.id);
    tx.objectStore('settings').delete('draft');
    tx.objectStore('photos').delete('draft');
    return () => undefined;
  });
}
export function deleteTbmRecord(id: string) {
  return transaction('readwrite', tx => {
    tx.objectStore('records').delete(id);
    tx.objectStore('photos').delete(id);
    const settings = tx.objectStore('settings');
    const draft = settings.get('draft');
    draft.onsuccess = () => {
      if (draft.result?.record.id === id) {
        settings.delete('draft');
        tx.objectStore('photos').delete('draft');
      }
    };
    return () => undefined;
  });
}
export interface TbmBackupRow { record: TbmRecord; photos: TbmPhoto[] }
export function readTbmBackup(): Promise<TbmBackupRow[]> {
  return transaction('readonly', tx => {
    const rows: TbmBackupRow[] = [];
    const cursor = tx.objectStore('records').openCursor();
    cursor.onsuccess = () => {
      const item = cursor.result;
      if (!item) return;
      const record = item.value as TbmRecord;
      const photos = tx.objectStore('photos').get(item.key);
      photos.onsuccess = () => rows.push({ record, photos: photos.result ?? [] });
      item.continue();
    };
    return () => rows;
  });
}

export function restoreTbmRecords(rows: TbmBackupRow[]) {
  const ids = new Set(rows.map(row => row.record.id));
  if (ids.size !== rows.length || !rows.every(({ record, photos }) => validTbmRecord(record) && photos.length <= 2 &&
    photos.every(p => p.blob.type === 'image/jpeg' && p.blob.size > 0 && p.blob.size <= TBM_PHOTO_LIMIT && validTbmCaption(p.caption)))) {
    throw Error('TBM 백업 내용을 확인해 주세요.');
  }
  let added = 0;
  return transaction('readwrite', tx => {
    const records = tx.objectStore('records');
    for (const { record, photos } of rows) {
      const existing = records.getKey(record.id);
      existing.onsuccess = () => {
        if (existing.result !== undefined) return;
        records.add(record, record.id);
        tx.objectStore('photos').add(photos, record.id);
        added++;
      };
    }
    return () => added;
  });
}
