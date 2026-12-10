import { validCalendarDate } from './sharedCalendarModel.ts';

export type EnginePreset = { id: string; name: string; interval: number; warning: number; archived: boolean };
export type UsagePeriod = { from: string; through: string; hours: number };
type EventHeader = { id: string; recordedAt: string };
export type UsageEvent = EventHeader & {
  kind: 'usage'; period: UsagePeriod; itemIds: string[];
  revisions: { at: string; period: UsagePeriod; cancelled: boolean }[];
};
type HourAdjustment = EventHeader & { kind: 'adjust'; itemId: string; name: string; before: number | null; hours: number; date: string };
type ServiceItem = { id: string; name: string; before: number | null; mode: 'reset' | 'confirmed' | 'historical'; confirmedHours?: number };
type ServiceEvent = EventHeader & { kind: 'service'; date: string; note: string; items: ServiceItem[] };
export type EngineEvent = UsageEvent | HourAdjustment | ServiceEvent;
export type EngineData = { presets: EnginePreset[]; events: EngineEvent[] };
export type EngineTarget = { engineId: string };

// Hours are stored as integer hundredths so corrections and remaining time are exact.
const unitsPerHour = 100;
const maxInput = 1_000_000 * unitsPerHour;
const defaults = [
  { interval: 250, warning: 50, names: ['엔진오일', '기어오일', '주기 오일필터', '주기 연료필터', '주기 냉각수필터', '각종 V-Belt', '로커암 밸브간극'] },
  { interval: 1000, warning: 100, names: ['변속기', '각종 세이프티 센서 장치'] },
  { interval: 5000, warning: 250, names: ['연료노즐', '터보차저', '엔진냉각수 펌프', '해수펌프', '시동모터', '로드베어링'] },
];

export const defaultEnginePresets = (): EnginePreset[] => defaults.flatMap(group => group.names.map((name, index) => ({
  id: `engine-${group.interval}-${index}`, name, interval: group.interval * unitsPerHour, warning: group.warning * unitsPerHour, archived: false,
})));
export const emptyEngineData = (): EngineData => ({ presets: defaultEnginePresets(), events: [] });
export const isPristineEngine = (data: EngineData) => !data.events.length && JSON.stringify(data.presets) === JSON.stringify(defaultEnginePresets());

const numberFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
export const formatEngineHours = (units: number) => numberFormat.format(units / unitsPerHour);
export const engineHoursInput = (units: number) => units % unitsPerHour ? '' : String(units / unitsPerHour);

export function readEngineHours(text: string, previous?: number) {
  const value = text.trim();
  // Leave legacy fractional values untouched unless the user supplies a new whole-hour value.
  if (value === '' && previous !== undefined && validHours(previous) && engineHoursInput(previous) === '') return previous;
  if (!/^\d+$/.test(value)) throw Error('시간은 1시간 단위의 정수로 입력해 주세요.');
  const units = Number(value) * unitsPerHour;
  if (!validHours(units) || units > maxInput) throw Error('입력한 시간을 확인해 주세요.');
  return units;
}

export function engineProgressPercent(hours: number | null, interval: number) {
  return hours === null ? 0 : Math.min(100, hours / interval * 100);
}

const remainingHoursLabel = (units: number) => units < unitsPerHour ? '1h 미만' : `${formatEngineHours(units)}h`;

const validHours = (value: number) => Number.isSafeInteger(value) && value >= 0;
const validId = (id: unknown) => typeof id === 'string' && /^[a-z\d-]{1,100}$/i.test(id);
const validName = (name: unknown) => typeof name === 'string' && !!name.trim() && name.length <= 120;
const validTime = (value: unknown) => typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
const validDate = (value: unknown) => typeof value === 'string' && validCalendarDate(value);
const unique = (ids: string[]) => new Set(ids).size === ids.length;
const validPeriod = (period: UsagePeriod) => period && validDate(period.from) && validDate(period.through) &&
  period.from <= period.through && validHours(period.hours) && period.hours > 0 && period.hours <= maxInput;
const validPreset = (preset: EnginePreset) => preset && validId(preset.id) && validName(preset.name) &&
  validHours(preset.interval) && preset.interval > 0 && preset.interval <= maxInput &&
  validHours(preset.warning) && preset.warning <= preset.interval && typeof preset.archived === 'boolean';
const validBefore = (value: number | null) => value === null || validHours(value);

export function validEngineData(raw: unknown): raw is EngineData {
  const data = raw as EngineData;
  if (!data || !Array.isArray(data.presets) || !data.presets.every(validPreset) ||
    !unique(data.presets.map(row => row.id)) || !Array.isArray(data.events)) return false;
  const known = new Set(data.presets.map(row => row.id));
  return data.events.every(event => {
    if (!event || !validId(event.id) || !validTime(event.recordedAt)) return false;
    if (event.kind === 'usage') return validPeriod(event.period) && Array.isArray(event.itemIds) && event.itemIds.length > 0 &&
      event.itemIds.every(id => known.has(id)) && unique(event.itemIds) && Array.isArray(event.revisions) &&
      event.revisions.every(r => r && validTime(r.at) && validPeriod(r.period) && typeof r.cancelled === 'boolean');
    if (event.kind === 'adjust') return known.has(event.itemId) && validName(event.name) &&
      validDate(event.date) && validBefore(event.before) && validHours(event.hours) && event.hours <= maxInput;
    return event.kind === 'service' && validDate(event.date) && typeof event.note === 'string' && event.note.length <= 1000 &&
      Array.isArray(event.items) && event.items.length > 0 && event.items.every(row => row && known.has(row.id) &&
        validName(row.name) && validBefore(row.before) &&
        (row.mode === 'confirmed' ? row.confirmedHours !== undefined && validHours(row.confirmedHours) && row.confirmedHours <= maxInput
          : row.mode === 'reset' || row.mode === 'historical')) && unique(event.items.map(row => row.id));
  }) && unique(data.events.map(event => event.id));
}

export function usageValue(event: UsageEvent) {
  const revision = event.revisions.at(-1);
  return { period: revision?.period ?? event.period, cancelled: revision?.cancelled ?? false };
}

export function usageOverlaps(data: EngineData, period: UsagePeriod, except?: string) {
  return data.events.flatMap(event => {
    if (event.kind !== 'usage' || event.id === except) return [];
    const { period: other, cancelled } = usageValue(event);
    return !cancelled && other.from <= period.through && period.from <= other.through ? [other] : [];
  });
}

export function latestUsage(data: EngineData) {
  return data.events.findLast(event => event.kind === 'usage' && !usageValue(event).cancelled) as UsageEvent | undefined;
}

export function nextUsageStart(data: EngineData, today: string) {
  const last = data.events.reduce((latest, event) => {
    if (event.kind !== 'usage') return latest;
    const { period, cancelled } = usageValue(event);
    return !cancelled && period.through > latest ? period.through : latest;
  }, '');
  if (!last) return '';
  const next = new Date(Date.parse(last + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10);
  return next <= today ? next : '';
}

type Anchor = { index: number; hours: number; serviceDate?: string; automaticCarry?: boolean };
export function engineItemReading(data: EngineData, itemId: string) {
  let anchor: Anchor | undefined;
  let lastService = '';
  data.events.forEach((event, index) => {
    if (event.kind === 'adjust' && event.itemId === itemId) anchor = { index, hours: event.hours };
    if (event.kind !== 'service') return;
    const item = event.items.find(row => row.id === itemId);
    if (!item || item.mode === 'historical') return;
    lastService = event.date;
    anchor = { index, hours: item.confirmedHours ?? 0, serviceDate: event.date, automaticCarry: item.mode === 'reset' };
  });
  if (!anchor) return { hours: null, needsReview: false, lastService };
  let hours = anchor.hours;
  let needsReview = false;
  const basis = anchor;
  data.events.forEach((event, index) => {
    if (event.kind !== 'usage' || !event.itemIds.includes(itemId) || (index < basis.index && !basis.automaticCarry)) return;
    const { period, cancelled } = usageValue(event);
    if (cancelled) return;
    if (basis.serviceDate && period.from <= basis.serviceDate) {
      if (period.through >= basis.serviceDate) needsReview = true;
      return;
    }
    hours += period.hours;
  });
  return { hours: needsReview ? null : hours, needsReview, lastService };
}

export function engineItemStatus(preset: EnginePreset, reading: ReturnType<typeof engineItemReading>) {
  if (reading.hours === null) return { kind: 'unset', tone: 'muted', remaining: null,
    label: reading.needsReview ? '시간 확인 필요' : '기준 미설정' } as const;
  const remaining = preset.interval - reading.hours;
  if (remaining <= 0) return { kind: 'due', tone: 'red', remaining,
    label: remaining === 0 ? '정비 도래' : `${remainingHoursLabel(-remaining)} 초과` } as const;
  const soon = remaining <= preset.warning;
  return { kind: soon ? 'soon' : 'normal', tone: soon ? 'amber' : 'green', remaining, label: `${remainingHoursLabel(remaining)} 남음` } as const;
}

export function engineGroups(data: EngineData) {
  const groups = new Map<number, (EnginePreset & ReturnType<typeof engineItemReading> & { status: ReturnType<typeof engineItemStatus> })[]>();
  for (const preset of data.presets.filter(row => !row.archived)) {
    const reading = engineItemReading(data, preset.id);
    const rows = groups.get(preset.interval) ?? [];
    rows.push({ ...preset, ...reading, status: engineItemStatus(preset, reading) });
    groups.set(preset.interval, rows);
  }
  return [...groups].sort(([a], [b]) => a - b).map(([interval, items]) => {
    const known = items.filter(item => item.status.remaining !== null).sort((a, b) => a.status.remaining! - b.status.remaining!);
    const alerts = known.filter(item => item.status.kind === 'due' || item.status.kind === 'soon');
    return { interval, items, earliest: known[0], alerts, unset: items.length - known.length };
  });
}

const eventHeader = () => ({ id: crypto.randomUUID(), recordedAt: new Date().toISOString() });
const append = (data: EngineData, event: EngineEvent): EngineData => ({ ...data, events: [...data.events, event] });
const activeItem = (data: EngineData, id: string) => data.presets.find(row => row.id === id && !row.archived);

function checkPeriod(data: EngineData, period: UsagePeriod, today: string, allowed: boolean, except?: string) {
  if (!validPeriod(period) || period.through > today) throw Error('반영 기간과 0보다 큰 사용시간을 확인해 주세요.');
  const overlaps = usageOverlaps(data, period, except);
  if (overlaps.some(other => other.from === period.from && other.through === period.through)) throw Error('같은 기간은 이미 반영했습니다. 기존 반영 이력에서 수정해 주세요.');
  if (overlaps.length && !allowed) throw Error('겹치는 반영 기간을 확인해 주세요.');
}

export function addEngineUsage(data: EngineData, period: UsagePeriod, today: string, allowOverlap = false) {
  checkPeriod(data, period, today, allowOverlap);
  const itemIds = data.presets.filter(row => {
    if (row.archived) return false;
    const reading = engineItemReading(data, row.id);
    return reading.hours !== null || reading.needsReview;
  }).map(row => row.id);
  if (!itemIds.length) throw Error('먼저 정비항목의 기준 사용시간을 입력해 주세요.');
  return append(data, { ...eventHeader(), kind: 'usage', period, itemIds, revisions: [] });
}

export function reviseEngineUsage(data: EngineData, expected: UsageEvent, period: UsagePeriod | null, today: string, allowOverlap = false) {
  const event = data.events.find(row => row.id === expected.id);
  if (event?.kind !== 'usage' || JSON.stringify(event) !== JSON.stringify(expected) || usageValue(event).cancelled) {
    throw Error('반영 이력이 변경되었습니다. 목록에서 다시 확인해 주세요.');
  }
  if (period) checkPeriod(data, period, today, allowOverlap, event.id);
  const next = { ...event, revisions: [...event.revisions, {
    period: period ?? usageValue(event).period, at: new Date().toISOString(), cancelled: period === null,
  }] };
  return { ...data, events: data.events.map(row => row.id === event.id ? next : row) };
}

export function adjustEngineHours(data: EngineData, itemId: string, hours: number, today: string) {
  const item = activeItem(data, itemId);
  if (!item || !validDate(today) || !validHours(hours) || hours > maxInput) throw Error('정비항목과 사용시간을 확인해 주세요.');
  return append(data, { ...eventHeader(), kind: 'adjust', itemId, name: item.name, before: engineItemReading(data, itemId).hours, hours, date: today });
}

export function engineServiceMode(data: EngineData, id: string, date: string): ServiceItem['mode'] {
  if (engineItemReading(data, id).lastService > date) return 'historical';
  const ambiguous = data.events.some(event => {
    if (event.kind === 'adjust') return event.itemId === id && event.date > date;
    if (event.kind !== 'usage') return false;
    const { period, cancelled } = usageValue(event);
    return !cancelled && period.through >= date && (period.from <= date || !event.itemIds.includes(id));
  });
  return ambiguous ? 'confirmed' : 'reset';
}

export function recordEngineService(data: EngineData, ids: ReadonlySet<string>, date: string, note: string,
  today: string, confirmed: ReadonlyMap<string, number> = new Map()) {
  if (!ids.size || !validDate(date) || date > today || note.length > 1000) throw Error('정비항목과 정비일을 확인해 주세요.');
  const items = [...ids].map(id => {
    const item = activeItem(data, id);
    if (!item) throw Error('정비항목이 변경되었습니다. 다시 선택해 주세요.');
    const mode = engineServiceMode(data, id, date);
    const before = engineItemReading(data, id).hours;
    const confirmedHours = confirmed.get(id);
    if (mode === 'confirmed') {
      if (confirmedHours === undefined || !validHours(confirmedHours) || confirmedHours > maxInput) throw Error('정비 후 현재 사용시간을 직접 확인해 입력해 주세요.');
      return { id, name: item.name, before, mode, confirmedHours };
    }
    return { id, name: item.name, before, mode };
  });
  return append(data, { ...eventHeader(), kind: 'service', date, note: note.trim(), items });
}

export function restoreEnginePresets(data: EngineData): EngineData {
  const presets = defaultEnginePresets();
  const ids = new Set(presets.map(row => row.id));
  return { ...data, presets: [...presets, ...data.presets.filter(row => !ids.has(row.id)).map(row => ({ ...row, archived: true }))] };
}
