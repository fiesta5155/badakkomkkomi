export interface TbmPreset {
  id: string;
  title: string;
  items: { text: string; source: 'example' | 'user' }[];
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
export interface TbmRecord extends Record<TbmField, string> {
  id: string;
  vessel: TbmVessel;
  date: string;
  task: string;
  preset: TbmPreset | null;
}
export interface TbmPhoto { blob: Blob; caption: string }
export const TBM_PHOTO_LIMIT = 2_000_000;

const examples = [
  ['해상순찰', '출항 전 기상과 운항 구역의 위험요인을 함께 확인한다.', '갑판 이동과 통신 담당을 확인한다.'],
  ['접이안', '계류줄 작업 담당자와 신호를 확인한다.', '계류줄 반동과 선체 사이 끼임 위험 구간을 공유한다.'],
  ['해양쓰레기 수거', '날카로운 물체, 중량물, 미끄럼 위험을 확인한다.', '보호구와 수거물 적재·고정 방법을 확인한다.'],
  ['승선자 안전관리', '승하선 순서와 보조 담당자를 확인한다.', '구명조끼 착용과 비상 시 행동을 안내한다.'],
  ['해상수색', '수색 구역과 통신 담당, 중단 기준을 확인한다.', '갑판 관측 중 추락 위험과 인원 위치를 공유한다.'],
  ['선박정비 및 일상작업', '정비 대상 장비와 작업 범위, 재가동 방지 방법을 확인한다.', '공구·보호구와 작업 구역의 상태를 점검한다.'],
  ['기타', '작업별 위험요인과 통제 방법을 공유한다.', '작업 변경이나 위험 발견 시 보고 방법을 확인한다.'],
];

export const defaultTbmPresets = (): TbmPreset[] => examples.map(([title, ...items], index) => ({
  id: 'default-' + index, title, items: items.map(text => ({ text, source: 'example' })),
}));

export function newTbmRecord(vessel: TbmVessel, now = new Date()): TbmRecord {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return { id: crypto.randomUUID(), vessel, date: local.toISOString().slice(0, 16), task: '', work: '', attendees: '', risks: '', measures: '', notes: '', preset: null };
}

const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const validId = (value: unknown): value is string => typeof value === 'string' && /^[a-z\d-]{1,64}$/i.test(value);
export const validTbmCaption = (value: unknown): value is string => text(value, 120);
export function validTbmPreset(value: unknown): value is TbmPreset {
  const p = value as TbmPreset | null;
  return !!p && validId(p.id) && text(p.title, 80) && Array.isArray(p.items) && p.items.length <= 30 &&
    p.items.every(item => !!item && text(item.text, 300) && ['example', 'user'].includes(item.source));
}

export function validTbmRecord(value: unknown): value is TbmRecord {
  const r = value as TbmRecord | null;
  return !!r && validId(r.id) && ['101', '103'].includes(r.vessel) &&
    typeof r.date === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(r.date) && Number.isFinite(Date.parse(r.date)) &&
    text(r.task, 80) && !!r.task.trim() && Object.keys(TBM_FIELDS).every(key => text(r[key as TbmField], 4000)) &&
    !!r.work.trim() && (r.preset === null || validTbmPreset(r.preset));
}
