import { useState, type ReactNode, type Ref } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { expiryColors, expiryDateLabel as dateLabel, expiryStatus, type Preset, type Renewal } from '../../services/vesselExpiry';

export const primary = 'min-h-11 rounded-lg bg-[#00854a] px-3 text-sm font-semibold text-white disabled:opacity-50';
export const secondary = 'min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold disabled:opacity-50';
export const selectedTab = 'min-h-11 rounded-lg bg-[#173552] px-3 text-sm font-semibold text-white';
export const input = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-1 text-base';

export function ExpiryToolbar({ filter, onFilter, onPresets, onAdd, addDisabled }: {
  filter: 'all' | 'alert'; onFilter: (value: 'all' | 'alert') => void;
  onPresets: () => void; onAdd: () => void; addDisabled?: boolean;
}) {
  return <div className="helm-expiry-toolbar">
    <div className="helm-expiry-toolbar__filter">
      <select aria-label="조회" value={filter} onChange={event => onFilter(event.currentTarget.value as 'all' | 'alert')}>
        <option value="all">전체</option><option value="alert">만료·임박</option>
      </select>
      <ChevronDown size={14} aria-hidden="true" />
    </div>
    <div className="ml-auto flex flex-wrap justify-end gap-1.5">
      <button type="button" className={secondary} onClick={onPresets}>프리셋</button>
      <button type="button" className={primary + ' inline-flex items-center gap-1'} disabled={addDisabled} onClick={onAdd}>
        <Plus size={16} aria-hidden="true" />항목 추가
      </button>
    </div>
  </div>;
}

export function CategoryInput<Group extends string>({ groups, category, onChange }: {
  groups: readonly Group[]; category: Group; onChange: (category: Group) => void;
}) {
  return <label className="min-w-0 text-sm font-semibold">분류
    <select className={input} value={category} onChange={event => onChange(event.currentTarget.value as Group)}>
      {groups.map(value => <option key={value}>{value}</option>)}
    </select>
  </label>;
}

export function PresetChoices({ presets, ids, onChange }: {
  presets: readonly Preset<string>[]; ids: ReadonlySet<string>; onChange: (ids: Set<string>) => void;
}) {
  if (!presets.length) return <p className="text-sm text-slate-600">이 분류에 프리셋이 없습니다.</p>;
  return <div>{presets.map(row =>
    <label key={row.id} className="flex min-h-11 items-center gap-2 border-b border-slate-100 text-sm">
      <input type="checkbox" checked={ids.has(row.id)} onChange={event => {
        const next = new Set(ids);
        if (event.currentTarget.checked) next.add(row.id); else next.delete(row.id);
        onChange(next);
      }} />{row.name}
    </label>)}</div>;
}

export function RenewalForm({ item, today, dateTitle = '교체·정비·검사일', onSave, onCancel }: {
  item: { due: string }; today: string; dateTitle?: string;
  onSave: (due: string, serviced: string, note: string) => void; onCancel: () => void;
}) {
  const [due, setDue] = useState('');
  const [serviced, setServiced] = useState(today);
  const [note, setNote] = useState('');
  return <form className="grid gap-3" onSubmit={event => { event.preventDefault(); onSave(due, serviced, note); }}>
    <p className="text-sm">기존 관리기한 {dateLabel(item.due)}</p>
    <div className="grid gap-2 min-[370px]:grid-cols-2">
      <label className="min-w-0 text-sm font-semibold">{dateTitle}<input required type="date" className={input} value={serviced} onChange={event => setServiced(event.currentTarget.value)} /></label>
      <label className="min-w-0 text-sm font-semibold">새 관리기한<input required type="date" min={serviced || undefined} className={input} value={due} onChange={event => setDue(event.currentTarget.value)} /></label>
    </div>
    <label className="text-sm font-semibold">조치내용<textarea rows={2} maxLength={1000} className={input} value={note} onChange={event => setNote(event.currentTarget.value)} /></label>
    <FormActions onCancel={onCancel}>갱신 저장</FormActions>
  </form>;
}

export function FormActions({ onCancel, children, disabled }: { onCancel: () => void; children: ReactNode; disabled?: boolean }) {
  return <div className="flex justify-end gap-2">
    <button type="button" className={secondary} onClick={onCancel}>취소</button>
    <button type="submit" className={primary} disabled={disabled}>{children}</button>
  </div>;
}

export function ExpiryCard({ item, summary, today, expanded, buttonRef, onToggle, children }: {
  item: { name: string; due: string }; summary: ReactNode; today: string; expanded: boolean;
  buttonRef?: Ref<HTMLButtonElement>; onToggle: () => void; children: ReactNode;
}) {
  const status = expiryStatus(item.due, today);
  return <article className="rounded-xl border border-slate-200 bg-white">
    <button type="button" ref={buttonRef} className="flex min-h-12 w-full items-start gap-2 px-3 py-2 text-left" aria-expanded={expanded} onClick={onToggle}>
      <span className="min-w-0 flex-1">
        <strong className="block break-words text-sm">{item.name}</strong>
        <span className="break-words text-xs text-slate-600">{summary}</span>
      </span>
      <span className={`shrink-0 text-xs font-semibold tabular-nums ${expiryColors[status.tone]}`}>{status.label}</span>
      <ChevronDown size={16} aria-hidden="true" className={expanded ? 'rotate-180' : ''} />
    </button>
    {expanded && <div className="space-y-2 border-t border-slate-200 p-3 text-sm">{children}</div>}
  </article>;
}

function RenewalDetails({ entry, dateTitle }: { entry: Renewal; dateTitle: string }) {
  return <div className="border-t border-slate-100 py-2">
    <p>{dateLabel(entry.previousDue)} → {dateLabel(entry.due)}</p>
    <p className="text-xs text-slate-600">{dateTitle} {entry.previousServiced !== undefined && `${dateLabel(entry.previousServiced)} → `}{dateLabel(entry.serviced)}</p>
    <p className="text-xs text-slate-600">기록 {new Date(entry.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</p>
    {entry.note && <p className="whitespace-pre-wrap break-words">{entry.note}</p>}
  </div>;
}

export function RenewalHistory({ history, dateTitle = '교체·정비·검사' }: { history: readonly Renewal[]; dateTitle?: string }) {
  return <>
    <p className="font-semibold">갱신 이력 {history.length}건</p>
    {history[0] && <RenewalDetails entry={history[0]} dateTitle={dateTitle} />}
    {history.length > 1 && <details key={history.length}>
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">이전 이력 {history.length - 1}건</summary>
      {history.slice(1).map((entry, index) => <RenewalDetails key={index} entry={entry} dateTitle={dateTitle} />)}
    </details>}
  </>;
}
