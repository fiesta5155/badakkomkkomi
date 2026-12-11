import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import {
  activeCrewItems, addExpiryPresets, defaultCrewPresets, defaultVesselPresets, emptyExpiryFields, emptyVesselData,
  expiryStatus, formatExpiryPresets, koreaToday, managementAlerts, mergeVesselBackup, parseMaintenancePreference, parseVesselData, parseVesselManagementView, removeCrewMember,
  removeExpiryPresets, renewExpiry, replaceItem, resolveCrewTarget, resolveMaintenanceSelection, resolveVesselTarget, saveCrewItems, saveExpiryPresets,
  sortExpiry, vesselAlerts,
  type CrewFields, type CrewMember, type ExpiryItem,
} from '../services/vesselExpiry.ts';
import { encodeExpiryBackup, restoreExpiryBackup } from '../services/vesselExpiryBackup.ts';
import { vesselMaintenancePreferenceKey, vesselStorageKey } from '../hooks/useVesselExpiry.ts';

const today = '2026-12-10';
function item(id: string, due: string, vessel: ExpiryItem['vessel'] = '101'): ExpiryItem {
  return { ...emptyExpiryFields('공통'), id, name: id, due, vessel, history: [] };
}

test('정비관리 선택은 기존 기본값, 지원 선박과 알림 진입 대상을 고려한다', () => {
  assert.deepEqual(resolveMaintenanceSelection(undefined, '101'), { vessel: '101', tab: 'engine' });
  assert.deepEqual(resolveMaintenanceSelection({ vessel: '999', tab: 'memo' }, '103'), { vessel: '103', tab: 'memo' });
  assert.deepEqual(resolveMaintenanceSelection({ vessel: '101', tab: 'invalid' }, '103'), { vessel: '101', tab: 'engine' });
  assert.deepEqual(resolveMaintenanceSelection({ vessel: '103', tab: 'engine' }, '101'), { vessel: '103', tab: 'memo' });
  const preference = { vessel: '103', tab: 'memo' } as const;
  assert.deepEqual(resolveMaintenanceSelection(preference, '101', { engineId: 'engine-250-0' }), { vessel: '101', tab: 'engine' });
  assert.deepEqual(resolveMaintenanceSelection(preference, '101'), preference);
});

test('정비관리 설정은 로컬 JSON과 ZIP을 왕복하며 기존 백업에 필드가 없어도 유지된다', () => {
  const preference = { vessel: '101', tab: 'memo' } as const;
  const current = { ...emptyVesselData(), maintenanceSelection: preference };
  assert.deepEqual(parseVesselData(JSON.parse(JSON.stringify(current))).maintenanceSelection, preference);
  assert.deepEqual(restoreExpiryBackup(emptyVesselData(), encodeExpiryBackup(current)).maintenanceSelection, preference);
  assert.deepEqual(restoreExpiryBackup(current, encodeExpiryBackup(emptyVesselData())).maintenanceSelection, preference);
  assert.equal(parseVesselData(emptyVesselData()).maintenanceSelection, undefined);
  assert.deepEqual(parseVesselData({ ...current, maintenanceSelection: { vessel: '999' } }).maintenanceSelection, { vessel: '101', tab: 'engine' });
});

test('정비관리 전용 로컬 설정은 기록 키와 분리하고 유효한 계정별 선택만 읽는다', () => {
  assert.equal(vesselMaintenancePreferenceKey(null), vesselStorageKey(null) + ':maintenance-selection');
  assert.notEqual(vesselMaintenancePreferenceKey('crew-a'), vesselMaintenancePreferenceKey(null));
  assert.notEqual(vesselMaintenancePreferenceKey('crew-a'), vesselMaintenancePreferenceKey('crew-b'));
  for (const selection of [{ vessel: '103', tab: 'memo' }, { vessel: '101', tab: 'engine' }, { vessel: '101', tab: 'memo' }]) {
    assert.deepEqual(parseMaintenancePreference(JSON.stringify(selection)), selection);
  }
  for (const invalid of [null, 'bad JSON', 'null', '{"vessel":"103","tab":"engine"}', '{"vessel":"999","tab":"memo"}', '{"vessel":"101"}']) {
    assert.equal(parseMaintenancePreference(invalid), null);
  }
});

test('선박관리 화면은 저장한 내부 탭과 조회 상태를 복원하고 잘못된 값만 기본값으로 읽는다', () => {
  const defaults = { tab: 'expiry', scope: 'vessel', vesselFilter: 'all', crewFilter: 'alert', crewId: '' };
  assert.deepEqual(parseVesselManagementView(null), defaults);
  assert.deepEqual(parseVesselManagementView('bad JSON'), defaults);
  const remembered = { tab: 'maintenance', scope: 'crew', vesselFilter: 'alert', crewFilter: 'all', crewId: 'member-1' };
  assert.deepEqual(parseVesselManagementView(JSON.stringify(remembered)), remembered);
  assert.deepEqual(parseVesselManagementView('{"scope":"crew","crewFilter":null,"crewId":3}'), { ...defaults, scope: 'crew' });
});

test('한국 자정과 만료 임박 구간의 경계', () => {
  assert.equal(koreaToday(new Date('2026-12-09T14:59:59Z')), '2026-12-09');
  assert.equal(koreaToday(new Date('2026-12-09T15:00:00Z')), today);
  for (const [due, kind, tone, label] of [
    ['', 'unset', 'muted', '미설정'],
    ['2026-12-07', 'expired', 'red', 'D+3'],
    [today, 'soon', 'red', 'D-Day'],
    ['2026-12-17', 'soon', 'red', 'D-7'],
    ['2026-12-18', 'soon', 'amber', 'D-8'],
    ['2027-01-09', 'soon', 'amber', 'D-30'],
    ['2027-01-10', 'normal', 'green', 'D-31'],
  ]) assert.deepEqual(expiryStatus(due, today), { kind, tone, label });
});

test('메인 알림은 두 선박을 통합해 최대 2건을 보여주고 기록으로 이동한다', () => {
  const first = item('expired', '2026-12-07', '103');
  const second = item('due', today);
  const third = item('warn', '2026-12-25', '103');
  const normal = item('normal', '2027-01-15');
  const unset = item('unset', '');
  const items = [unset, third, second, normal, first];
  assert.deepEqual(sortExpiry(items), [first, second, third, normal, unset]);
  const alerts = vesselAlerts(items, today);
  assert.deepEqual(alerts.entries.map(entry => entry.item), [first, second]);
  assert.equal(alerts.total, 3);
  assert.deepEqual(alerts.counts, { expired: 1, soon: 2, normal: 1, unset: 1 });
  const data = { ...emptyVesselData(), items };
  assert.deepEqual(resolveVesselTarget(data, { vessel: '103', category: '기관', id: first.id }),
    { selection: { vessel: '103', category: '공통' }, id: first.id });
  assert.equal(resolveVesselTarget(data, { vessel: '101', category: '공통', id: first.id }).id, '');
  assert.deepEqual(resolveVesselTarget(data, null).selection, data.selection);
});

test('기본 후보 45종과 공제·보험 통합, 선박별 등록, 프리셋 사본 보존', () => {
  const data = emptyVesselData();
  assert.deepEqual(['항해', '기관', '공통'].map(category => data.presets.filter(p => p.category === category).length), [13, 17, 15]);
  assert.equal(data.items.length, 0);
  const insurance = data.presets.filter(p => /보험|공제/.test(p.name));
  assert.deepEqual(insurance.map(p => p.name), ['선박·선원 공제 및 보험']);
  const ids = new Set(insurance.map(p => p.id));
  const ship101 = addExpiryPresets(data, ids, '101', '공통');
  const ship103 = addExpiryPresets(ship101, ids, '103', '공통');
  const repeated = addExpiryPresets(ship103, ids, '101', '공통');
  assert.deepEqual(repeated.items.map(p => p.vessel), ['101', '103', '101']);
  assert.equal(new Set(repeated.items.map(p => p.id)).size, 3);
  assert.ok(repeated.items.every(p => p.due === '' && p.name === insurance[0].name));
  const reset = { ...repeated, presets: defaultVesselPresets() };
  reset.presets.find(p => p.id === insurance[0].id)!.name = '수정한 프리셋';
  assert.equal(reset.items[0].name, insurance[0].name);
});

test('갱신과 버전 1 복원은 이력과 기존 기록을 보존하고 계정을 분리한다', () => {
  const data = emptyVesselData();
  const old = { ...item('local', '2026-12-07'), quantity: '2개', note: '점검' };
  const next = renewExpiry(old, '2027-02-01', today, ' 교체 ', new Date('2026-12-10T01:00:00Z'));
  assert.equal(next.note, old.note);
  assert.equal(next.quantity, old.quantity);
  assert.deepEqual(next.history, [{ previousDue: old.due, previousServiced: '', due: next.due, serviced: today, note: '교체', createdAt: '2026-12-10T01:00:00.000Z' }]);
  assert.deepEqual(old.history, []);
  assert.throws(() => renewExpiry(old, '2026-02-29', today, ''));
  const remote = renewExpiry(item('remote', '', '103'), '2027-03-01', today, '');
  const selection = { vessel: '103', category: '공통' } as const;
  const imported = JSON.parse(JSON.stringify({ version: 1, presets: data.presets, selection, items: [old, remote] }));
  const merged = mergeVesselBackup({ ...data, items: [next] }, imported);
  assert.deepEqual(merged.items, [next, remote]);
  assert.deepEqual(merged.selection, selection);
  assert.throws(() => parseVesselData({ ...data, items: [old, old] }));
  assert.equal(new Set([vesselStorageKey(null), vesselStorageKey('local'), vesselStorageKey('other')]).size, 3);
});

const member: CrewMember = { id: 'crew-one', name: '홍길동', role: '기관장', vessel: '101', archived: false };
const field: CrewFields = { name: '상급안전교육', category: '교육', serviced: '2026-01-01', due: '2026-12-25', note: '' };

test('선원 명부 변경·보관·복원은 ID로 등록 기록을 유지한다', () => {
  const data = emptyVesselData();
  const other = { ...member, id: 'crew-two' };
  let crew = saveCrewItems({ ...data.crew, members: [member, other] }, member.id, [field, { ...field, due: '' }]);
  crew = saveCrewItems(crew, other.id, [field]);
  const target = { crewId: member.id, id: crew.items[0].id };
  assert.equal(activeCrewItems(crew, member.id).length, 2);
  assert.equal(new Set(crew.items.map(item => item.id)).size, 3);
  assert.deepEqual(resolveCrewTarget(crew, target), target);
  const revised = { ...member, name: '이순신', vessel: '103' } as const;
  crew = { ...crew, members: replaceItem(crew.members, member, revised) };
  const item = crew.items[0];
  crew = saveCrewItems(crew, member.id, [{ ...field, note: '입력 정정' }], item);
  assert.equal(crew.items[0].id, item.id);
  assert.deepEqual(crew.items[0].history, []);
  const renewed = renewExpiry(crew.items[0], '2027-12-25', today, '재이수');
  assert.equal(renewed.history[0].previousServiced, field.serviced);
  assert.equal(renewed.history[0].previousDue, field.due);
  assert.equal(renewed.history[0].serviced, today);
  crew = { ...crew, items: replaceItem(crew.items, crew.items[0], renewed) };
  const archived = { ...revised, archived: true };
  crew = { ...crew, members: replaceItem(crew.members, revised, archived) };
  assert.equal(activeCrewItems(crew).length, 1);
  assert.deepEqual(resolveCrewTarget(crew, target), { crewId: '', id: '' });
  assert.throws(() => saveCrewItems(crew, member.id, [field]));
  crew = { ...crew, members: replaceItem(crew.members, archived, revised) };
  assert.deepEqual(activeCrewItems(crew, member.id)[0].history, renewed.history);
  assert.deepEqual(removeCrewMember(crew, member.id).items, [crew.items[2]]);
});

test('선박·선원 통합 알림은 날짜를 우선하고 인명은 포함하지 않는다', () => {
  const data = emptyVesselData();
  const other = { ...member, id: 'crew-two' };
  let crew = saveCrewItems({ ...data.crew, members: [member, other] }, member.id, [field, { ...field, due: '' }]);
  crew = saveCrewItems(crew, other.id, [{ ...field, due: '2026-12-07' }, { ...field, due: '2026-12-13' }]);
  data.items = [item('ship', '2026-12-10', '103')];
  const before = managementAlerts({ ...data, crew }, today);
  assert.deepEqual(before.entries.map(entry => entry.item.prefix), ['선원', '103호']);
  assert.equal(before.total, 4);
  assert.equal(before.counts.unset, 1);
  assert.deepEqual(before.entries[0].item.target, { id: crew.items[2].id, crewId: other.id });
  assert.deepEqual(before.entries[1].item.target, { id: 'ship', vessel: '103', category: '공통' });
  assert.ok(!JSON.stringify(before).includes(member.name));
  crew = { ...crew, members: [member, { ...other, archived: true }] };
  assert.deepEqual(managementAlerts({ ...data, crew }, today).entries.map(entry => entry.item.prefix), ['103호', '선원']);
});

test('프리셋 목록 복사에는 모든 분류가 순서대로 나오며 빈 사용자 목록을 보존한다', () => {
  const data = emptyVesselData();
  const crew = saveCrewItems({ ...data.crew, members: [member] }, member.id, [{ ...field, note: '비공개 메모' }]);
  const rows = [{ id: 'custom-first', category: '공통', name: '앞 항목' }, { id: 'custom-second', category: '공통', name: '뒤 항목' }] as const;
  assert.equal(formatExpiryPresets(rows, [crew.presets[0]]),
    '[선박 - 항해]\n\n[선박 - 기관]\n\n[선박 - 공통]\n앞 항목\n뒤 항목\n\n[선원 - 교육]\n상급안전교육\n\n[선원 - 건강진단]\n\n[선원 - 면허·자격]');
  assert.equal(defaultCrewPresets().length, 10);
  const single = removeExpiryPresets([...rows], new Set([rows[1].id]));
  assert.deepEqual(single, [rows[0]]);
  const cleaned = removeExpiryPresets([...rows], new Set(rows.map(row => row.id)));
  const crewCleaned = removeExpiryPresets(crew.presets, new Set(crew.presets.map(row => row.id)));
  assert.throws(() => saveExpiryPresets(single, [...rows], cleaned));
  const saved = parseVesselData(JSON.parse(JSON.stringify({ ...data,
    presets: saveExpiryPresets([...rows], [...rows], cleaned), crew: { ...crew, presets: crewCleaned },
  })));
  assert.deepEqual(saved.presets, []);
  assert.deepEqual(saved.crew.presets, []);
  assert.deepEqual(saved.crew.items, crew.items);
  assert.equal(saved.crew.members[0].name, member.name);
});

test('ZIP v1 마이그레이션과 최신 형식 왕복은 기존 명부·기록·빈 설정을 보존한다', () => {
  const data = emptyVesselData();
  const crew = saveCrewItems({ ...data.crew, members: [member], presets: [] }, member.id, [field]);
  crew.items[0] = renewExpiry(crew.items[0], '2027-12-25', today, '완료');
  const legacy = { version: 1, selection: data.selection, items: [item('old', today)], presets: [] };
  const migrated = parseVesselData(legacy);
  assert.equal(migrated.version, 3);
  assert.deepEqual(migrated.presets, []);
  assert.equal(migrated.crew.presets.length, 10);
  const v1 = zipSync({ 'bada-vessel-expiry.json': strToU8(JSON.stringify(legacy)) });
  const restored = restoreExpiryBackup({ ...data, crew }, v1);
  assert.deepEqual(restored.items, legacy.items);
  assert.deepEqual(restored.crew, crew);
  const newAccount = restoreExpiryBackup(emptyVesselData(), encodeExpiryBackup(restored));
  assert.deepEqual(newAccount, restored);
  const local = { ...restored, crew: { ...crew, members: [{ ...member, archived: true }] } };
  assert.deepEqual(restoreExpiryBackup(local, encodeExpiryBackup(restored)).crew.members, local.crew.members);
  assert.throws(() => parseVesselData({ ...restored, crew: { ...crew, members: [] } }));
});
