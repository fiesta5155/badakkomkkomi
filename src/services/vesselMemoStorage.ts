import { isVesselMemo, type VesselMemo } from './vesselMemo.ts';

const storeName = 'memos';
const accountIndex = 'account';
const scopeOf = (uid: string | null) => uid ? 'user:' + uid : 'local';
type StoredMemo = { account: string; id: string; memo: VesselMemo };
let connection: Promise<IDBDatabase> | undefined;

function openMemoDatabase() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('bada_vessel_memos_v1', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: ['account', 'id'] }).createIndex(accountIndex, 'account');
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

async function memoTransaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, fail: (error: Error) => void) => () => T) {
  const db = await openMemoDatabase();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const fail = (error: Error) => { reject(error); tx.abort(); };
    tx.onabort = () => reject(tx.error ?? Error('정비·관리 메모 저장소를 확인해 주세요.'));
    try {
      const finish = run(tx.objectStore(storeName), fail);
      tx.oncomplete = () => resolve(finish());
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

export function readVesselMemos(uid: string | null): Promise<VesselMemo[]> {
  return memoTransaction('readonly', store => {
    const request = store.index(accountIndex).getAll(scopeOf(uid));
    return () => (request.result as StoredMemo[]).map(row => row.memo);
  });
}

function updateMemo(uid: string | null, id: string, expected: string | null, next: VesselMemo | null) {
  const account = scopeOf(uid);
  return memoTransaction('readwrite', (store, fail) => {
    const request = store.get([account, id]);
    request.onsuccess = () => {
      const saved = request.result as StoredMemo | undefined;
      if ((saved?.memo.revision ?? null) !== expected) {
        fail(Error('다른 화면에서 메모가 변경되었습니다. 목록에서 다시 확인해 주세요.'));
      } else if (next) store.put({ account, id, memo: next });
      else store.delete([account, id]);
    };
    return () => undefined;
  });
}

export async function saveVesselMemo(uid: string | null, memo: VesselMemo, expected: string | null) {
  if (!isVesselMemo(memo)) throw Error('메모의 날짜, 제목과 사진을 확인해 주세요.');
  await updateMemo(uid, memo.id, expected, memo);
}

export const deleteVesselMemo = (uid: string | null, memo: VesselMemo) => updateMemo(uid, memo.id, memo.revision, null);

export async function restoreVesselMemos(uid: string | null, rows: VesselMemo[]) {
  if (!rows.every(isVesselMemo) || new Set(rows.map(row => row.id)).size !== rows.length) throw Error('정비·관리 메모 백업을 확인해 주세요.');
  if (!rows.length) return 0;
  const account = scopeOf(uid);
  return memoTransaction('readwrite', store => {
    let count = 0;
    for (const memo of rows) {
      const request = store.getKey([account, memo.id]);
      request.onsuccess = () => {
        if (request.result !== undefined) return;
        store.add({ account, id: memo.id, memo });
        count++;
      };
    }
    return () => count;
  });
}
