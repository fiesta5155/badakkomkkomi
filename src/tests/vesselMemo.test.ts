import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { emptyVesselData } from '../services/vesselExpiry.ts';
import { decodeVesselBackup, encodeExpiryBackup, encodeVesselBackup, restoreExpiryBackup } from '../services/vesselExpiryBackup.ts';
import { changeVesselMemo, completeVesselMemo, editMemoAction, filterVesselMemos, isVesselMemo, type VesselMemo } from '../services/vesselMemo.ts';

const date = '2026-12-10';
const first = new Uint8Array([255, 216, 1, 255, 217]);
const second = new Uint8Array([255, 216, 2, 255, 217]);
const jpeg = (data: Uint8Array) => new Blob([new Uint8Array(data)], { type: 'image/jpeg' });
const memo: VesselMemo = {
  id: 'memo-oil', revision: 'rev-a', date, createdAt: '2026-12-10T01:00:00Z', vessel: '101',
  category: '기관', title: '냉각수 누수', content: '연결부 확인 ABC', photos: [jpeg(first)], actions: [], status: 'needed',
};

test('선박·상태·제목/내용 검색과 작업일 최신순 조회', () => {
  const completed = completeVesselMemo(memo, { date, result: '호스 교체', photos: [] });
  const general = { ...memo, id: 'reference', date: '2026-12-11', title: '부품 정보', status: 'note' } as const;
  const other = { ...memo, id: 'other', vessel: '103' } as const;
  const rows = [completed, other, general];
  assert.deepEqual(filterVesselMemos(rows, '101', 'all', ''), [general, completed]);
  assert.deepEqual(filterVesselMemos(rows, '103', 'needed', '  abc '), [other]);
  assert.deepEqual(filterVesselMemos(rows, '101', 'done', '호스 교체'), [completed]);
  assert.deepEqual(filterVesselMemos(rows, '101', 'needed', '냉각수'), []);
});

test('조치 완료·복귀·재완료와 개별 수정은 최초 확인과 기존 결과를 보존한다', () => {
  const done = completeVesselMemo(memo, { date, result: '호스 교체', photos: [jpeg(second)] });
  assert.equal(done.status, 'done');
  assert.equal(done.content, memo.content);
  assert.equal(done.photos[0], memo.photos[0]);
  assert.notEqual(done.revision, memo.revision);
  const reopened = changeVesselMemo(done, { status: 'needed' });
  const secondDone = completeVesselMemo(reopened, { date: '2026-12-14', result: '추가 점검', photos: [] });
  const edited = editMemoAction(secondDone, done.actions[0].id, { date, result: '호스 및 클램프 교체', photos: [] });
  assert.equal(edited.actions[1].result, '추가 점검');
  assert.equal(edited.actions[0].result, '호스 및 클램프 교체');
  assert.equal(edited.photos[0], memo.photos[0]);
  assert.equal(edited.actions[0].photos.length, 0);
  assert.ok(isVesselMemo(edited));
  assert.equal(isVesselMemo({ ...memo, title: ' ' }), false);
  assert.equal(isVesselMemo({ ...memo, photos: Array(4).fill(jpeg(first)) }), false);
});

test('동일 ZIP에서 선박 자료와 메모의 각 사진을 복원하고 이전 ZIP도 읽는다', async () => {
  const base = emptyVesselData();
  const done = completeVesselMemo(memo, { date, result: '교체', photos: [jpeg(second)] });
  const zip = await encodeVesselBackup(base, [done]);
  const decoded = decodeVesselBackup(zip);
  assert.deepEqual(decoded.expiryData, base);
  assert.equal(decoded.memos[0].vessel, '101');
  assert.equal(decoded.memos[0].actions[0].result, '교체');
  assert.deepEqual(new Uint8Array(await decoded.memos[0].photos[0].arrayBuffer()), first);
  assert.deepEqual(new Uint8Array(await decoded.memos[0].actions[0].photos[0].arrayBuffer()), second);
  assert.deepEqual(restoreExpiryBackup(base, zip), base);
  assert.deepEqual(decodeVesselBackup(encodeExpiryBackup(base)).memos, []);
  const files = unzipSync(zip);
  const metadata = JSON.parse(strFromU8(files['bada-vessel-memos.json']));
  metadata.records[0].photos[0] = 'memo-photos/memo-oil/original/2.jpg';
  files['bada-vessel-memos.json'] = strToU8(JSON.stringify(metadata));
  assert.throws(() => decodeVesselBackup(zipSync(files)), /메모 사진/);
});
