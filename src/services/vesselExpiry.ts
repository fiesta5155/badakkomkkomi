import { koreaToday, validCalendarDate } from './sharedCalendarModel.ts';
import { emptyEngineData, engineGroups, isPristineEngine, validEngineData, type EngineData, type EngineTarget } from './engineMaintenance.ts';

export const vessels = ['101', '103'] as const;
export const categories = ['항해', '기관', '공통'] as const;
export type Vessel = typeof vessels[number];
export type Category = typeof categories[number];
export type VesselSelection = { vessel: Vessel; category: Category };
export type VesselTarget = VesselSelection & { id: string };
export const crewCategories = ['교육', '건강진단', '면허·자격'] as const;
export type CrewCategory = typeof crewCategories[number];
export type CrewTarget = { crewId: string; id: string };
export type ExpiryTarget = VesselTarget | CrewTarget | EngineTarget;
export type MaintenanceSelection = { vessel: Vessel; tab: 'engine' | 'memo' };
export type ExpiryFilter = 'all' | 'alert';
export type VesselManagementView = {
  tab: 'expiry' | 'maintenance';
  scope: 'vessel' | 'crew';
  vesselFilter: ExpiryFilter;
  crewFilter: ExpiryFilter;
  crewId: string;
};
export type Preset<Group extends string = Category> = { id: string; name: string; category: Group };
export type Renewal = { previousDue: string; previousServiced?: string; due: string; serviced: string; note: string; createdAt: string };
export type ExpiryFields = Omit<Preset, 'id'> & { due: string; serviced: string; quantity: string; note: string };
export type ExpiryItem = ExpiryFields & { id: string; vessel: Vessel; history: Renewal[] };
export type CrewMember = { id: string; name: string; role: string; vessel: Vessel | ''; archived: boolean };
export type CrewFields = Omit<ExpiryFields, 'category' | 'quantity'> & { category: CrewCategory };
export type CrewItem = CrewFields & { id: string; crewId: string; history: Renewal[] };
export type CrewData = { members: CrewMember[]; presets: Preset<CrewCategory>[]; items: CrewItem[] };
type ShipData = { selection: VesselSelection; presets: Preset[]; items: ExpiryItem[] };
export type VesselData = ShipData & { version: 3; crew: CrewData; engine: EngineData; maintenanceSelection?: MaintenanceSelection };

export function parseVesselManagementView(raw: string | null): VesselManagementView {
  let value: Partial<VesselManagementView> | null = null;
  try { if (raw !== null) value = JSON.parse(raw); }
  catch { /* Use the first-visit selections for invalid preferences. */ }
  return {
    tab: value?.tab === 'maintenance' ? 'maintenance' : 'expiry',
    scope: value?.scope === 'crew' ? 'crew' : 'vessel',
    vesselFilter: value?.vesselFilter === 'alert' ? 'alert' : 'all',
    crewFilter: value?.crewFilter === 'all' ? 'all' : 'alert',
    crewId: typeof value?.crewId === 'string' ? value.crewId : '',
  };
}

export function parseMaintenancePreference(raw: string | null): MaintenanceSelection | null {
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw) as Partial<MaintenanceSelection> | null;
    if (value?.vessel === '101' && (value.tab === 'engine' || value.tab === 'memo')) {
      return { vessel: value.vessel, tab: value.tab };
    }
    if (value?.vessel === '103' && value.tab === 'memo') return { vessel: '103', tab: 'memo' };
    return null;
  } catch { return null; }
}

export function resolveMaintenanceSelection(saved: unknown, defaultVessel: Vessel, target?: ExpiryTarget | null): MaintenanceSelection {
  if (target && 'engineId' in target) return { vessel: '101', tab: 'engine' };
  const preference = saved as Partial<MaintenanceSelection> | null;
  const vessel = preference?.vessel;
  if (!vessel || !vessels.includes(vessel)) return { vessel: defaultVessel, tab: defaultVessel === '103' ? 'memo' : 'engine' };
  return { vessel, tab: vessel === '103' || preference.tab === 'memo' ? 'memo' : 'engine' };
}

const names: Record<Category, string[]> = {
  항해: ['로켓낙하산신호', '신호홍염', '발연부신호', '구명부환 자기점화등', '구명부환 자기발연신호', 'EPIRB 배터리', 'EPIRB 자동이탈장치', 'SART 배터리', '비상용 휴대 VHF 배터리', '구명줄발사기', '수밀전기등', '구급약품', '해도 및 수로서지'],
  기관: ['주기관 엔진오일', '주기관 오일필터', '주기관 연료필터', '유수분리기 필터', '주기관 냉각수', '해수펌프 임펠러', '감속기 오일', '스턴드라이브 오일', '발전기 엔진오일', '발전기 오일필터', '발전기 연료필터', '구동벨트', '시동용 축전지', '비상용 축전지', '방식아연(아노드)', '유압유 및 필터', '소화설비 약제·용기'],
  공통: ['선박 정기검사', '제1종 중간검사', '제2종 중간검사', '선저검사', '선박 상태평가', '무선국 정기검사', '무선국 허가 유효기간', '구명뗏목 정비', '구명뗏목 자동이탈장치(HRU)', '팽창식 구명조끼 실린더', '팽창식 구명조끼 작동 카트리지', '구명조끼등', '소화기', '선박·선원 공제 및 보험', '선박 실태점검'],
};

const crewNames: Record<CrewCategory, string[]> = {
  교육: ['상급안전교육', '상급소화교육', '구명정수교육', '선원인권교육', '산업안전보건 정기교육'],
  건강진단: ['선원 건강진단', '특수건강진단'],
  '면허·자격': ['해기사 면허(항해사)', '해기사 면허(기관사)', '해기사 면허(소형선박조종사)'],
};

export const defaultVesselPresets = (): Preset[] => categories.flatMap((category, group) =>
  names[category].map((name, index) => ({ id: `default-${group}-${index}`, name, category })));
export const defaultCrewPresets = (): Preset<CrewCategory>[] => crewCategories.flatMap((category, group) =>
  crewNames[category].map((name, index) => ({ id: `crew-default-${group}-${index}`, name, category })));
const emptyCrewData = (): CrewData => ({ members: [], presets: defaultCrewPresets(), items: [] });
export const emptyVesselData = (): VesselData => ({
  version: 3, selection: { vessel: '101', category: '항해' }, presets: defaultVesselPresets(), items: [], crew: emptyCrewData(),
  engine: emptyEngineData(),
});
export const emptyExpiryFields = (category: Category): ExpiryFields => ({
  name: '', category, due: '', serviced: '', quantity: '', note: '',
});

const dayMs = 86_400_000;
const dateMs = (date: string) => Date.parse(date + 'T00:00:00Z');
export const expiryDateLabel = (date: string) => date ? date.replaceAll('-', '.') + '.' : '미설정';
export function expiryStatus(due: string, today: string) {
  if (!due) return { kind: 'unset', tone: 'muted', label: '미설정' } as const;
  const days = (dateMs(due) - dateMs(today)) / dayMs;
  const label = days < 0 ? `D+${-days}` : days === 0 ? 'D-Day' : `D-${days}`;
  if (days < 0) return { kind: 'expired', tone: 'red', label } as const;
  if (days <= 30) return { kind: 'soon', tone: days <= 7 ? 'red' : 'amber', label } as const;
  return { kind: 'normal', tone: 'green', label } as const;
}

export const expiryColors = {
  red: 'text-red-700', amber: 'text-amber-800', green: 'text-green-800', muted: 'text-slate-600',
};
type DatedItem = { id: string; name: string; due: string };
export function sortExpiry<T extends DatedItem>(items: readonly T[]) {
  return [...items].sort((a, b) => Number(!a.due) - Number(!b.due) || a.due.localeCompare(b.due) || a.name.localeCompare(b.name, 'ko') || a.id.localeCompare(b.id));
}
export function expiryOverview(items: readonly { due: string }[], today: string) {
  const counts = { expired: 0, soon: 0, normal: 0, unset: 0 };
  for (const item of items) counts[expiryStatus(item.due, today).kind]++;
  return counts;
}
export function vesselAlerts<T extends DatedItem>(items: readonly T[], today: string) {
  const alerts = sortExpiry(items).flatMap(item => {
    const status = expiryStatus(item.due, today);
    return status.kind === 'expired' || status.kind === 'soon' ? [{ item, status }] : [];
  });
  return { entries: alerts.slice(0, 2), total: alerts.length, counts: expiryOverview(items, today) };
}

export function activeCrewItems(crew: CrewData, crewId = '') {
  const active = new Set(crew.members.filter(member => !member.archived && (!crewId || member.id === crewId)).map(member => member.id));
  return crew.items.filter(item => active.has(item.crewId));
}

export function managementAlerts(data: VesselData, today: string) {
  type NoticeItem = DatedItem & { prefix: string; target: ExpiryTarget; more?: number };
  const items: NoticeItem[] = [
    ...data.items.map(({ id, name, due, vessel, category }) => ({ id: `vessel-${id}`, name, due, prefix: `${vessel}호`, target: { id, vessel, category } })),
    ...activeCrewItems(data.crew).map(({ id, name, due, crewId }) => ({ id: `crew-${id}`, name, due, prefix: '선원', target: { id, crewId } })),
  ];
  const counts = expiryOverview(items, today);
  const dates = sortExpiry(items).flatMap((item, index) => {
    const status = expiryStatus(item.due, today);
    if (status.kind !== 'expired' && status.kind !== 'soon') return [];
    const urgency = status.kind === 'expired' ? 0 : item.due === today ? 1 : status.tone === 'red' ? 2 : 3;
    return [{ item, status, urgency, index }];
  });
  const groups = engineGroups(data.engine);
  const engines = groups.flatMap(({ alerts }) => {
    const first = alerts[0];
    return first ? [{ first, more: alerts.length - 1 }] : [];
  }).sort((a, b) => a.first.status.remaining! - b.first.status.remaining!).map(({ first, more }, index) => {
    const urgency = first.status.remaining! < 0 ? 0 : first.status.kind === 'due' ? 1 : 3;
    if (urgency < 2) counts.expired++;
    else counts.soon++;
    const item: NoticeItem = { id: `engine:${first.id}`, name: first.name, due: '', prefix: '101호', target: { engineId: first.id }, more };
    return { item, status: first.status, urgency, index };
  });
  const alerts = [...dates, ...engines].sort((a, b) => a.urgency - b.urgency || a.index - b.index);
  const engineItems = groups.flatMap(group => group.items).filter(item => item.hours !== null || item.needsReview);
  counts.normal += engineItems.filter(item => item.status.kind === 'normal').length;
  return { entries: alerts.slice(0, 2), total: alerts.length, counts, itemCount: items.length + engineItems.length,
    engineNeedsReview: engineItems.filter(item => item.needsReview).length };
}

export function resolveVesselTarget(data: VesselData, target: VesselTarget | null) {
  if (!target) return { selection: data.selection, id: '' };
  const item = data.items.find(row => row.id === target.id && row.vessel === target.vessel);
  return { selection: { vessel: target.vessel, category: item?.category ?? target.category }, id: item?.id ?? '' };
}

export function resolveCrewTarget(crew: CrewData, target: CrewTarget | null) {
  const item = target && activeCrewItems(crew, target.crewId).find(row => row.id === target.id);
  return { crewId: item?.crewId ?? '', id: item?.id ?? '' };
}

const stringWithin = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const dateOrEmpty = (value: unknown): value is string => typeof value === 'string' && (!value || validCalendarDate(value));
const idValid = (id: unknown) => typeof id === 'string' && /^[a-z\d-]{1,100}$/i.test(id);
const isPreset = (p: Preset<string>, groups: readonly string[]) => !!p && idValid(p.id) &&
  stringWithin(p.name, 120) && !!p.name.trim() && groups.includes(p.category);
const isRenewal = (h: Renewal) => !!h && dateOrEmpty(h.previousDue) && dateOrEmpty(h.due) && !!h.due &&
  (h.previousServiced === undefined || dateOrEmpty(h.previousServiced)) &&
  dateOrEmpty(h.serviced) && !!h.serviced && h.due >= h.serviced && stringWithin(h.note, 1000) &&
  stringWithin(h.createdAt, 40) && Number.isFinite(Date.parse(h.createdAt));
const uniqueIds = (rows: { id: string }[]) => new Set(rows.map(row => row.id)).size === rows.length;
const validHistory = (item: ExpiryItem | CrewItem) => dateOrEmpty(item.due) && dateOrEmpty(item.serviced) &&
  stringWithin(item.note, 1000) && Array.isArray(item.history) && item.history.every(isRenewal);
function validCrew(crew: CrewData) {
  if (!crew || !Array.isArray(crew.members) || !crew.members.every(member => !!member && idValid(member.id) &&
    stringWithin(member.name, 120) && !!member.name.trim() && stringWithin(member.role, 120) &&
    (member.vessel === '' || vessels.includes(member.vessel)) && typeof member.archived === 'boolean') ||
    !uniqueIds(crew.members) || !Array.isArray(crew.presets) || !crew.presets.every(p => isPreset(p, crewCategories)) ||
    !uniqueIds(crew.presets) || !Array.isArray(crew.items)) return false;
  const memberIds = new Set(crew.members.map(member => member.id));
  return crew.items.every(item => isPreset(item, crewCategories) && memberIds.has(item.crewId) && validHistory(item)) && uniqueIds(crew.items);
}

export function parseVesselData(raw: unknown): VesselData {
  const data = raw as VesselData | (ShipData & { version: 1 }) | (ShipData & { version: 2; crew: CrewData });
  if (![1, 2, 3].includes(data?.version) || !data?.selection || !vessels.includes(data.selection.vessel) ||
    !categories.includes(data.selection.category) || !Array.isArray(data.presets) || !data.presets.every(p => isPreset(p, categories)) ||
    !uniqueIds(data.presets) || !Array.isArray(data.items) || !data.items.every(item => isPreset(item, categories) &&
      vessels.includes(item.vessel) && stringWithin(item.quantity, 40) && validHistory(item)) || !uniqueIds(data.items) ||
    (data.version !== 1 && !validCrew(data.crew)) || (data.version === 3 && !validEngineData(data.engine))) {
    throw Error('선박관리 데이터 형식을 확인해 주세요.');
  }
  if (data.version === 3) return data.maintenanceSelection === undefined ? data
    : { ...data, maintenanceSelection: resolveMaintenanceSelection(data.maintenanceSelection, data.selection.vessel) };
  return { ...data, version: 3, crew: data.version === 1 ? emptyCrewData() : data.crew, engine: emptyEngineData() };
}

export function renewExpiry<T extends ExpiryItem | CrewItem>(item: T, due: string, serviced: string, note: string, now = new Date()): T {
  const renewal = { previousDue: item.due, previousServiced: item.serviced, due, serviced, note: note.trim(), createdAt: now.toISOString() };
  if (!isRenewal(renewal)) throw Error('조치일과 새 관리기한을 확인해 주세요.');
  return { ...item, due, serviced, history: [renewal, ...item.history] };
}

export function addExpiryPresets(data: VesselData, ids: Set<string>, vessel: Vessel, category: Category) {
  return { ...data, items: [...data.items, ...data.presets.filter(p => p.category === category && ids.has(p.id)).map(p => ({
    ...emptyExpiryFields(p.category), id: crypto.randomUUID(), vessel, name: p.name, history: [],
  }))] };
}

function mergeById<T extends { id: string }>(current: T[], restored: T[]) {
  const ids = new Set(current.map(item => item.id));
  return [...current, ...restored.filter(item => !ids.has(item.id))];
}

export function mergeVesselBackup(current: VesselData, raw: unknown, replaceEngine: boolean | ((current: EngineData) => boolean) = false): VesselData {
  const restored = parseVesselData(raw);
  const version = (raw as { version: number }).version;
  const engine = version === 3 && !isPristineEngine(restored.engine) && JSON.stringify(current.engine) !== JSON.stringify(restored.engine) && (
    isPristineEngine(current.engine) || (typeof replaceEngine === 'function' ? replaceEngine(current.engine) : replaceEngine)
  ) ? restored.engine : current.engine;
  const maintenanceSelection = restored.maintenanceSelection ?? current.maintenanceSelection;
  return { ...restored, ...(maintenanceSelection && { maintenanceSelection }), engine, items: mergeById(current.items, restored.items), crew: version === 1 ? current.crew : {
    presets: restored.crew.presets,
    members: mergeById(current.crew.members, restored.crew.members),
    items: mergeById(current.crew.items, restored.crew.items),
  } };
}

export function removeCrewMember(crew: CrewData, id: string): CrewData {
  return { ...crew, members: crew.members.filter(member => member.id !== id), items: crew.items.filter(item => item.crewId !== id) };
}

export function saveCrewItems(crew: CrewData, crewId: string, fields: CrewFields[], existing?: CrewItem): CrewData {
  if (!crew.members.some(member => member.id === crewId && !member.archived)) throw Error('관리 중인 선원을 선택해 주세요.');
  if (existing) {
    if (existing.crewId !== crewId || fields.length !== 1) throw Error('수정할 선원 관리항목을 확인해 주세요.');
    return { ...crew, items: replaceItem(crew.items, existing, { ...existing, ...fields[0] }) };
  }
  return { ...crew, items: [...crew.items, ...fields.map(field => ({ ...field, id: crypto.randomUUID(), crewId, history: [] }))] };
}

export function replaceItem<T extends { id: string }>(items: T[], existing: T, next?: T) {
  const saved = items.find(row => row.id === existing.id);
  if (JSON.stringify(saved) !== JSON.stringify(existing)) throw Error('항목이 다른 화면에서 변경되었습니다. 목록에서 다시 확인해 주세요.');
  return items.flatMap(row => row.id !== existing.id ? [row] : next ? [next] : []);
}

export function formatExpiryPresets(ship: readonly Preset[], crew: readonly Preset<CrewCategory>[]) {
  const group = <T extends string>(label: string, groups: readonly T[], rows: readonly Preset<T>[]) => groups.map(category =>
    [`[${label} - ${category}]`, ...rows.filter(row => row.category === category).map(row => row.name.replace(/[\r\n]+/g, ' ').trim()).filter(Boolean)].join('\n'));
  return [...group('선박', categories, ship), ...group('선원', crewCategories, crew)].join('\n\n');
}

export function removeExpiryPresets<Group extends string>(rows: Preset<Group>[], ids: ReadonlySet<string>) {
  return rows.filter(row => !ids.has(row.id));
}

export function saveExpiryPresets<Group extends string>(current: Preset<Group>[], original: Preset<Group>[], rows: Preset<Group>[]) {
  if (JSON.stringify(current) !== JSON.stringify(original)) throw Error('프리셋이 다른 화면에서 변경되었습니다. 현재 편집 목록을 복사하거나 편집 화면을 다시 열어 주세요.');
  return rows;
}

export { koreaToday };
