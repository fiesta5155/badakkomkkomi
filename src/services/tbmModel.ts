export { defaultTbmPresets } from './tbmDefaults.ts';
import { defaultTbmPresets } from './tbmDefaults.ts';

export interface TbmPreset {
  id: string;
  title: string;
  heading?: string;
  items: { text: string; source: 'example' | 'user' | 'rule' | 'guide'; risk?: string; measure?: string }[];
}

export type TbmVessel = '101' | '103';
export const TBM_FIELDS = {
  work: '작업내용',
  attendees: '참석자',
  risks: '주요 위험요인',
  measures: '안전대책 및 점검사항',
  notes: '추가 전달사항',
} as const;
export type TbmField = keyof typeof TBM_FIELDS;
export interface TbmAttendee {
  id: string;
  name: string;
  position?: string;
  signature?: { image: string; revision: string };
}
export interface TbmRecord extends Record<TbmField, string> {
  id: string;
  vessel: TbmVessel;
  date: string;
  task: string;
  preset: TbmPreset | null;
  confirmed?: string[];
  people?: TbmAttendee[];
  revision?: string;
  place?: string;
  assessment?: boolean | null;
  riskPairs?: TbmRiskPair[];
}
export interface TbmRiskPair {
  id: string;
  risk: string;
  measure: string;
  focus?: boolean;
  action?: 'pending' | 'done' | null;
}
export interface TbmReuse {
  places: Partial<Record<TbmVessel, string>>;
  people: { name: string; position: string }[];
}
export const emptyTbmReuse = (): TbmReuse => ({ places: {}, people: [] });
export interface TbmPhoto { blob: Blob; caption: string }
export interface TbmDraft {
  record: TbmRecord;
  photos: TbmPhoto[];
  editing: boolean;
  step?: number;
  completed?: number[];
  flowVersion?: 2;
}
export const TBM_PHOTO_LIMIT = 2_000_000;

export function mergeTbmPresets(stored?: TbmPreset[]) {
  const defaults = defaultTbmPresets();
  if (!stored) return defaults;
  if (stored.some(p => defaults.some(d => d.id === p.id))) return stored;
  const titles = ['해상순찰', '접이안', '해양쓰레기 수거', '승선자 안전관리', '해상수색', '선박정비 및 일상작업', '기타'];
  const custom = stored.filter(p => !/^default-[0-6]$/.test(p.id) ||
    p.title !== titles[Number(p.id.slice(-1))] || p.items.length !== 2 || p.items.some(i => i.source !== 'example'));
  // Keep all custom presets, even in a full library.
  return [...defaults.slice(0, Math.max(0, 30 - custom.length)), ...custom];
}

export function newTbmRecord(vessel: TbmVessel, now = new Date(), reuse = emptyTbmReuse()): TbmRecord {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return { id: crypto.randomUUID(), vessel, date: local.toISOString().slice(0, 16), task: '', work: '', attendees: '', risks: '', measures: '', notes: '', preset: null, confirmed: [], people: [], revision: crypto.randomUUID(), place: reuse.places[vessel] ?? '', assessment: null, riskPairs: [] };
}

export function rememberTbmInputs(previous: TbmReuse, record: TbmRecord): TbmReuse {
  const people = [...previous.people];
  for (const p of tbmAttendees(record)) {
    const entry = { name: p.name.trim(), position: p.position?.trim() ?? '' };
    if (entry.name && !people.some(old => old.name === entry.name && old.position === entry.position)) people.push(entry);
  }
  return { places: { ...previous.places, ...(record.place !== undefined ? { [record.vessel]: record.place } : {}) }, people: people.slice(-100) };
}

export function normalizeTbmDraft(draft: TbmDraft): TbmDraft {
  if (draft.flowVersion === 2) return { ...draft, step: Math.max(0, Math.min(3, draft.step ?? 0)), completed: [...new Set(draft.completed ?? [])].filter(i => i >= 0 && i < 4) };
  const map = [0, 0, 1, 3, 2, 3];
  const old = draft.completed ?? [];
  return { ...draft, flowVersion: 2, step: map[draft.step ?? 0] ?? 0,
    completed: [old.includes(0) && old.includes(1) ? 0 : -1, old.includes(2) ? 1 : -1, old.includes(4) ? 2 : -1, old.includes(3) ? 3 : -1].filter(i => i >= 0) };
}

export function tbmAttendees(record: TbmRecord): TbmAttendee[] {
  return record.people ?? record.attendees.split(/[,，;\n]+/).map(name => name.trim()).filter(Boolean)
    .map((name, index) => ({ id: 'legacy-' + index, name }));
}

export function signatureStatus(record: TbmRecord, person: TbmAttendee) {
  if (!person.signature) return '미서명';
  return person.signature.revision === record.revision ? '서명 완료' : '재서명 필요';
}

export function patchTbmRecord(record: TbmRecord, patch: Partial<TbmRecord>): TbmRecord {
  const identity = (people: TbmAttendee[]) => people.map(p => [p.id, p.name, p.position ?? '']);
  const peopleChanged = patch.people !== undefined && JSON.stringify(identity(tbmAttendees(record))) !== JSON.stringify(identity(patch.people));
  const revised = peopleChanged || ['vessel', 'date', 'task', 'work', 'risks', 'measures', 'notes', 'confirmed', 'place', 'assessment', 'riskPairs'].some(key =>
    key in patch && JSON.stringify(record[key as keyof TbmRecord]) !== JSON.stringify(patch[key as keyof TbmRecord]));
  return { ...record, ...patch, ...(revised ? { revision: crypto.randomUUID() } : {}) };
}

export function tbmDateValid(date: string) {
  return /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(date) && Number.isFinite(Date.parse(date));
}

const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const validId = (value: unknown): value is string => typeof value === 'string' && /^[a-z\d-]{1,64}$/i.test(value);
export const validTbmCaption = (value: unknown): value is string => text(value, 120);
export function validTbmPreset(value: unknown): value is TbmPreset {
  const p = value as TbmPreset | null;
  return !!p && validId(p.id) && text(p.title, 80) && (p.heading === undefined || text(p.heading, 80)) &&
    Array.isArray(p.items) && p.items.length <= 30 && p.items.every(item =>
      !!item && text(item.text, 300) && ['example', 'user', 'rule', 'guide'].includes(item.source) &&
      (item.risk === undefined || text(item.risk, 300)) && (item.measure === undefined || text(item.measure, 300)));
}

export function validTbmRecord(value: unknown): value is TbmRecord {
  const r = value as TbmRecord | null;
  return !!r && validId(r.id) && ['101', '103'].includes(r.vessel) &&
    typeof r.date === 'string' && tbmDateValid(r.date) && text(r.task, 80) && !!r.task.trim() &&
    Object.keys(TBM_FIELDS).every(key => text(r[key as TbmField], 4000)) && !!r.work.trim() &&
    (r.revision === undefined || validId(r.revision)) &&
    (r.place === undefined || text(r.place, 200)) &&
    (r.assessment === undefined || r.assessment === null || typeof r.assessment === 'boolean') &&
    (r.riskPairs === undefined || (Array.isArray(r.riskPairs) && r.riskPairs.length <= 30 &&
      new Set(r.riskPairs.map(p => p?.id)).size === r.riskPairs.length && r.riskPairs.every(p => !!p && validId(p.id) && text(p.risk, 1000) && text(p.measure, 1000) &&
        (p.focus === undefined || typeof p.focus === 'boolean') && (p.action === undefined || p.action === null || ['pending', 'done'].includes(p.action))))) &&
    (r.confirmed === undefined || (Array.isArray(r.confirmed) && r.confirmed.length <= 100 && r.confirmed.every(item => text(item, 300)))) &&
    (r.people === undefined || (Array.isArray(r.people) && r.people.length <= 100 &&
      new Set(r.people.map(person => person?.id)).size === r.people.length && r.people.every(person => person &&
        validId(person.id) && text(person.name, 80) && !!person.name.trim() && (person.position === undefined || text(person.position, 80)) &&
        (person.signature === undefined || (person.signature && validId(person.signature.revision) &&
          text(person.signature.image, 240_000) && /^data:image\/png;base64,[a-z0-9+/]+=*$/i.test(person.signature.image)))))) &&
    (r.preset === null || validTbmPreset(r.preset));
}
