import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import {
  addEngineUsage, adjustEngineHours, emptyEngineData, engineGroups, engineHoursInput, engineItemReading, engineProgressPercent, engineServiceMode, nextUsageStart,
  readEngineHours, recordEngineService, restoreEnginePresets, reviseEngineUsage, usageValue, validEngineData, type EngineData, type UsageEvent,
} from '../services/engineMaintenance.ts';
import { emptyExpiryFields, emptyVesselData, managementAlerts, parseVesselData } from '../services/vesselExpiry.ts';
import { encodeExpiryBackup, restoreExpiryBackup } from '../services/vesselExpiryBackup.ts';

const today = '2026-12-12';
const oil = 'engine-250-0', gear = 'engine-250-1', belt = 'engine-250-5', drive = 'engine-1000-0';
const date = (day: number) => `2026-12-${String(day).padStart(2, '0')}`;
const period = (from: number, through: number, hours: number) => ({ from: date(from), through: date(through), hours: hours * 100 });
const reading = (data: EngineData, id: string) => engineItemReading(data, id).hours;
const baseline = (data: EngineData, id: string, hours: number, day = 1) => adjustEngineHours(data, id, hours * 100, date(day));
const usageRows = (data: EngineData) => data.events.filter((event): event is UsageEvent => event.kind === 'usage');

test('15개 기본 프리셋과 기준 미설정, 정수 입력 및 기간 중복 판정', () => {
  const empty = emptyEngineData();
  assert.deepEqual(engineGroups(empty).map(group => [group.interval, group.items.length, group.items[0].warning]),
    [[25000, 7, 5000], [100000, 2, 10000], [500000, 6, 25000]]);
  assert.ok(engineGroups(empty).every(group => !group.earliest && group.items.every(item => item.status.label === '기준 미설정')));
  assert.throws(() => addEngineUsage(empty, period(2, 3, 20), today));
  assert.equal(readEngineHours('16'), 1600);
  assert.throws(() => readEngineHours('16.25'), /1시간 단위/);
  assert.equal(engineHoursInput(1625), '');
  assert.equal(readEngineHours('', 1625), 1625);
  assert.equal(readEngineHours('16', 1625), 1600);
  assert.throws(() => readEngineHours('', 1600));
  const data = addEngineUsage(baseline(empty, oil, 0), period(2, 3, 16.25), today);
  assert.equal(reading(data, oil), 1625);
  assert.equal(reading(data, gear), null);
  assert.equal(nextUsageStart(data, today), date(4));
  assert.throws(() => addEngineUsage(data, period(2, 3, 5), today, true), /이미 반영/);
  assert.throws(() => addEngineUsage(data, period(3, 4, 5), today), /겹치는/);
  assert.equal(reading(addEngineUsage(data, period(3, 4, 5), today, true), oil), 2125);
});

test('게이지는 최소 잔여시간 항목의 실제 비율을 쓰고 미설정·초과 범위를 처리한다', () => {
  let data = baseline(baseline(emptyEngineData(), oil, 180), gear, 200);
  data = adjustEngineHours(data, belt, 24975, today);
  const group = engineGroups(data)[0];
  assert.equal(group.earliest?.id, belt);
  assert.equal(group.earliest?.status.label, '1h 미만 남음');
  assert.equal(group.earliest?.status.tone, 'amber');
  assert.equal(engineProgressPercent(group.earliest?.hours ?? null, group.interval), 99.9);
  assert.equal(engineProgressPercent(null, group.interval), 0);
  const revised = engineGroups(adjustEngineHours(data, belt, 25025, today))[0];
  assert.equal(revised.earliest?.status.remaining, -25);
  assert.equal(revised.earliest?.status.label, '1h 미만 초과');
  assert.equal(revised.earliest?.status.tone, 'red');
  assert.equal(engineProgressPercent(revised.earliest?.hours ?? null, revised.interval), 100);
});

test('개별·일괄·조기 정비와 이후 기준 설정은 반영 수정 및 취소에서 독립적이다', () => {
  let data = baseline(baseline(baseline(emptyEngineData(), oil, 180), belt, 30), drive, 650);
  data = addEngineUsage(data, period(2, 3, 20), today);
  assert.deepEqual([oil, belt, drive].map(id => reading(data, id)), [20000, 5000, 67000]);
  data = recordEngineService(data, new Set([belt]), date(4), '조기 교체', today);
  assert.deepEqual([oil, belt, drive].map(id => reading(data, id)), [20000, 0, 67000]);
  data = addEngineUsage(data, period(5, 6, 16), today);
  assert.deepEqual([oil, belt, drive].map(id => reading(data, id)), [21600, 1600, 68600]);
  data = baseline(data, oil, 180, 7);
  data = reviseEngineUsage(data, usageRows(data)[0], period(2, 3, 22), today);
  assert.deepEqual([oil, belt, drive].map(id => reading(data, id)), [18000, 1600, 68800]);
  data = reviseEngineUsage(data, usageRows(data)[1], null, today);
  assert.deepEqual([oil, belt, drive].map(id => reading(data, id)), [18000, 0, 67200]);
  assert.equal(usageValue(usageRows(data)[1]).cancelled, true);
  data = recordEngineService(data, new Set([oil, belt]), date(8), '같은 주기 일괄', today);
  assert.deepEqual([oil, belt, drive].map(id => reading(data, id)), [0, 0, 67200]);
  assert.ok(validEngineData(data));
});

test('과거 정비 이후 사용을 보존하고 누적시간 배분이 불명확한 경우 확인한다', () => {
  let data = baseline(emptyEngineData(), oil, 100);
  data = addEngineUsage(data, period(2, 3, 10), today);
  data = addEngineUsage(data, period(6, 7, 25), today);
  data = recordEngineService(data, new Set([oil]), date(4), '', today);
  assert.equal(reading(data, oil), 2500);
  assert.equal(engineServiceMode(data, oil, date(3)), 'historical');
  assert.equal(reading(recordEngineService(data, new Set([oil]), date(3), '', today), oil), 2500);
  assert.equal(engineServiceMode(data, oil, date(6)), 'confirmed');
  assert.throws(() => recordEngineService(data, new Set([oil]), date(6), '', today), /직접 확인/);
  const verified = recordEngineService(data, new Set([oil]), date(6), '', today, new Map([[oil, 500]]));
  assert.equal(reading(reviseEngineUsage(verified, usageRows(verified)[1], period(6, 7, 22), today), oil), 500);
  data = reviseEngineUsage(data, usageRows(data)[1], period(4, 7, 22), today);
  assert.deepEqual(engineItemReading(data, oil), { hours: null, needsReview: true, lastService: date(4) });
  assert.equal(reading(baseline(data, oil, 12), oil), 1200);
});

test('프리셋 복원은 기록을 남기고 알림은 주기별 대표와 날짜 긴급도를 사용한다', () => {
  let engine = baseline(baseline(baseline(emptyEngineData(), oil, 260), gear, 249), drive, 899);
  engine = { ...engine, presets: engine.presets.map(row => row.id === oil ? { ...row, name: '수정 오일', interval: 30000 } : row) };
  assert.equal(reading(engine, oil), 26000);
  engine = restoreEnginePresets(engine);
  assert.equal(reading(engine, oil), 26000);
  const data = { ...emptyVesselData(), engine, items: [{ ...emptyExpiryFields('공통'), id: 'dated', name: '선박보험', due: '2026-12-27',
    vessel: '103' as const, history: [] }] };
  const alerts = managementAlerts(data, today);
  assert.deepEqual(alerts.entries.map(entry => entry.status.label), ['10h 초과', 'D-15']);
  assert.deepEqual(alerts.entries[0].item.target, { engineId: oil });
  assert.equal(alerts.entries[0].item.more, 1);
  assert.equal(engineGroups(engine)[1].items.find(row => row.id === drive)?.status.kind, 'normal');
});

test('이전 ZIP은 주기관 장부를 유지하며 v3 ZIP은 일괄 반영·갱신·정비를 복원한다', () => {
  const data = emptyVesselData();
  let engine = addEngineUsage(baseline(data.engine, oil, 240), period(2, 3, 20), today);
  engine = reviseEngineUsage(engine, usageRows(engine)[0], period(2, 3, 18), today);
  engine = recordEngineService(engine, new Set([oil]), date(4), '정비', today);
  const populated = { ...data, engine };
  const v2 = { version: 2, selection: data.selection, presets: [], items: [], crew: data.crew };
  assert.equal(parseVesselData(v2).version, 3);
  const legacyZip = zipSync({ 'bada-vessel-expiry.json': strToU8(JSON.stringify(v2)) });
  assert.deepEqual(restoreExpiryBackup(populated, legacyZip).engine, engine);
  const zip = encodeExpiryBackup(populated);
  assert.deepEqual(restoreExpiryBackup(data, zip), populated);
  const other = { ...data, engine: baseline(data.engine, oil, 99) };
  assert.deepEqual(restoreExpiryBackup(other, zip).engine, other.engine);
  assert.deepEqual(restoreExpiryBackup(other, zip, true).engine, engine);
});
