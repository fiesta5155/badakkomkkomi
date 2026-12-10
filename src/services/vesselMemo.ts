import { categories, vessels, type Category, type Vessel } from './vesselExpiry.ts';
import { validCalendarDate } from './sharedCalendarModel.ts';

export const memoStatuses = ['note', 'needed', 'done'] as const;
export type MemoStatus = typeof memoStatuses[number];
export type MemoFilter = 'all' | 'needed' | 'done';
export const memoStatusLabels: Record<MemoStatus, string> = { note: '일반 메모', needed: '조치 필요', done: '조치 완료' };
export const memoPhotoCount = 3;
export const memoPhotoSize = 2_000_000;
export const memoTitleLimit = 120;
export const memoTextLimit = 4000;

export type MemoOriginal = { date: string; category: Category; title: string; content: string; photos: Blob[] };
export type MemoActionFields = { date: string; result: string; photos: Blob[] };
export type MemoAction = MemoActionFields & { id: string };
export type VesselMemo = MemoOriginal & {
  id: string; revision: string; vessel: Vessel; status: MemoStatus; createdAt: string; actions: MemoAction[];
};

const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-z\d-]{1,70}$/i.test(id);
const validDate = (value: unknown): value is string => typeof value === 'string' && validCalendarDate(value);
const within = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const validPhotos = (photos: unknown): photos is Blob[] => Array.isArray(photos) && photos.length <= memoPhotoCount &&
  photos.every(photo => photo instanceof Blob && photo.type === 'image/jpeg' && photo.size > 0 && photo.size <= memoPhotoSize);

export function isVesselMemo(raw: unknown): raw is VesselMemo {
  const row = raw as VesselMemo;
  return !!row && validId(row.id) && validId(row.revision) && vessels.includes(row.vessel) &&
    validDate(row.date) && categories.includes(row.category) && within(row.title, memoTitleLimit) && !!row.title.trim() &&
    within(row.content, memoTextLimit) && memoStatuses.includes(row.status) && within(row.createdAt, 40) &&
    Number.isFinite(Date.parse(row.createdAt)) && validPhotos(row.photos) && Array.isArray(row.actions) &&
    row.actions.every(action => !!action && validId(action.id) && validDate(action.date) && within(action.result, memoTextLimit) &&
      validPhotos(action.photos)) && new Set(row.actions.map(action => action.id)).size === row.actions.length;
}

export function changeVesselMemo<T extends Partial<MemoOriginal> & { status?: MemoStatus; actions?: MemoAction[] }>(memo: VesselMemo, change: T) {
  return { ...memo, ...change, revision: crypto.randomUUID() };
}

export function completeVesselMemo(memo: VesselMemo, action: MemoActionFields) {
  return changeVesselMemo(memo, { status: 'done', actions: [...memo.actions, { ...action, id: crypto.randomUUID() }] });
}

export function editMemoAction(memo: VesselMemo, id: string, fields: MemoActionFields) {
  if (!memo.actions.some(action => action.id === id)) throw Error('수정할 조치 결과를 찾을 수 없습니다.');
  return changeVesselMemo(memo, { actions: memo.actions.map(action => action.id === id ? { ...fields, id } : action) });
}

export function filterVesselMemos(rows: readonly VesselMemo[], vessel: Vessel, filter: MemoFilter, query: string) {
  const needle = query.trim().toLocaleLowerCase('ko-KR');
  return rows.filter(row => row.vessel === vessel && (filter === 'all' || row.status === filter) &&
    [row.title, row.content, ...row.actions.map(action => action.result)].some(value => value.toLocaleLowerCase('ko-KR').includes(needle)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
}
