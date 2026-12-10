import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import {
  addEngineUsage, adjustEngineHours, engineGroups, engineHoursInput, engineItemReading, engineProgressPercent, engineServiceMode, formatEngineHours,
  latestUsage, nextUsageStart, readEngineHours, recordEngineService, restoreEnginePresets, reviseEngineUsage, usageOverlaps, usageValue,
  type EngineData, type EnginePreset, type UsageEvent, type UsagePeriod,
} from '../../services/engineMaintenance';
import { expiryColors, replaceItem } from '../../services/vesselExpiry';
import { FormActions, input, primary, secondary } from './ExpiryControls';

type UpdateEngine = (update: (current: EngineData) => EngineData) => void;
type Editor =
  | { type: 'usage'; event?: UsageEvent }
  | { type: 'hours'; id: string }
  | { type: 'service'; ids: string[] }
  | { type: 'presets' | 'usageHistory' | 'serviceHistory' };
type Commit = (update: (current: EngineData) => EngineData) => boolean;

const hours = (value: number | null) => value === null ? '미확인' : `${formatEngineHours(value)}h`;
const dateTime = (value: string) => new Date(value).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
const recordedDate = (value: string) => new Date(value).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' });
const dateRange = (period: UsagePeriod) => `${period.from} ~ ${period.through}`;
const progressTone = { red: 'bg-red-700', amber: 'bg-amber-500', green: 'bg-green-700', muted: 'bg-slate-300' };

function EngineHourInput({ name, units, min = 0 }: { name: string; units?: number; min?: number }) {
  const value = units === undefined ? '' : engineHoursInput(units);
  const preserve = units !== undefined && value === '';
  return <input type="number" min={min} max={1000000} step="1" inputMode="numeric" required={!preserve}
    name={name} className={input} defaultValue={value} placeholder={preserve ? '비워 두면 기존 시간 유지' : undefined} />;
}

function EngineGauge({ usage, interval, tone, group = false }: {
  usage: number | null; interval: number; tone: keyof typeof progressTone; group?: boolean;
}) {
  return <span aria-hidden="true" className={`block overflow-hidden rounded-full bg-slate-200 ${group ? 'h-[7px]' : 'h-1'}`}>
    {usage !== null && <span className={`block h-full rounded-full ${progressTone[tone]}`}
      style={{ width: `${engineProgressPercent(usage, interval)}%` }} />}
  </span>;
}

const hourPair = (usage: number | null, interval: number) =>
  `${usage === null ? '—' : formatEngineHours(usage)} / ${hours(interval)}`;

function submitForm(event: FormEvent<HTMLFormElement>, action: (fields: FormData) => void, onError: (message: string) => void) {
  event.preventDefault();
  try { action(new FormData(event.currentTarget)); }
  catch (error) { onError(error instanceof Error ? error.message : '입력 내용을 확인해 주세요.'); }
}

function UsageForm({ data, today, event, submit, onCancel, onError }: {
  data: EngineData; today: string; event?: UsageEvent; submit: (period: UsagePeriod, allowOverlap: boolean) => void; onCancel: () => void;
  onError: (message: string) => void;
}) {
  const previous = event && usageValue(event).period;
  return <form className="grid gap-3" onSubmit={e => submitForm(e, fields => {
    const period = { from: String(fields.get('from')), through: String(fields.get('through')), hours: readEngineHours(String(fields.get('hours')), previous?.hours) };
    const overlap = usageOverlaps(data, period, event?.id);
    if (overlap.some(other => other.from === period.from && other.through === period.through)) {
      submit(period, false);
    } else if (!overlap.length || window.confirm('이미 반영한 날짜와 일부 겹칩니다. 중복 사용시간이 없는지 확인한 후 반영할까요?')) {
      submit(period, overlap.length > 0);
    }
  }, onError)}>
    <label className="text-sm font-semibold">추가 사용시간(h)
      <EngineHourInput name="hours" units={previous?.hours} min={1} />
    </label>
    <div className="grid gap-2 min-[370px]:grid-cols-2">
      <label className="min-w-0 text-sm font-semibold">반영 시작일
        <input required type="date" name="from" max={today} className={input} defaultValue={previous?.from ?? nextUsageStart(data, today)} />
      </label>
      <label className="min-w-0 text-sm font-semibold">반영 종료일
        <input required type="date" name="through" max={today} className={input} defaultValue={previous?.through ?? today} />
      </label>
    </div>
    <FormActions onCancel={onCancel}>{event ? '수정 저장' : '사용시간 반영'}</FormActions>
  </form>;
}

function HoursForm({ data, item, onSave, onCancel, onError }: {
  data: EngineData; item: EnginePreset; onSave: (value: number) => void; onCancel: () => void;
  onError: (message: string) => void;
}) {
  const reading = engineItemReading(data, item.id);
  const current = reading.hours ?? undefined;
  return <form className="grid gap-3" onSubmit={e => submitForm(e, fields => onSave(readEngineHours(String(fields.get('hours')), current)), onError)}>
    <label className="text-sm font-semibold">정비 후 현재 사용시간(h)
      <EngineHourInput name="hours" units={current} />
    </label>
    <FormActions onCancel={onCancel}>저장</FormActions>
  </form>;
}

function ServiceForm({ data, ids, today, onSave, onCancel, onError }: {
  data: EngineData; ids: string[]; today: string;
  onSave: (selected: Set<string>, date: string, note: string, confirmed: Map<string, number>) => void; onCancel: () => void;
  onError: (message: string) => void;
}) {
  const items = data.presets.filter(item => !item.archived && ids.includes(item.id));
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [date, setDate] = useState(today);
  const check = items.filter(item => selected.has(item.id) && date && engineServiceMode(data, item.id, date) === 'confirmed');
  const historical = items.filter(item => selected.has(item.id) && date && engineServiceMode(data, item.id, date) === 'historical');
  return <form className="grid gap-3" onSubmit={e => submitForm(e, fields => {
    const confirmed = new Map(check.map(item => [item.id, readEngineHours(String(fields.get(item.id)))]));
    onSave(selected, date, String(fields.get('note')), confirmed);
  }, onError)}>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={secondary} onClick={() => setSelected(new Set(items.map(item => item.id)))}>전체 선택</button>
      <button type="button" className={secondary} onClick={() => setSelected(new Set())}>전체 해제</button>
    </div>
    <fieldset className="min-w-0 divide-y divide-slate-100">
      <legend className="text-sm font-semibold">정비항목</legend>
      {items.map(item => <label key={item.id} className="flex min-h-11 items-center gap-2 py-1 text-sm">
        <input type="checkbox" checked={selected.has(item.id)} onChange={e => {
          const next = new Set(selected);
          if (e.currentTarget.checked) next.add(item.id); else next.delete(item.id);
          setSelected(next);
        }} />{item.name}
      </label>)}
    </fieldset>
    <label className="text-sm font-semibold">정비일
      <input required type="date" max={today} value={date} onChange={e => setDate(e.currentTarget.value)} className={input} />
    </label>
    {historical.length > 0 && <p className="text-sm text-slate-600">더 최근 정비가 있는 {historical.length}개 항목은 이력만 기록합니다.</p>}
    {check.length > 0 && <div className="grid gap-2">
      <p className="text-sm text-slate-600">반영 기간 또는 수정 이력으로 시간을 나눌 수 없습니다. 선택한 정비 이후 현재까지의 사용시간을 확인해 입력하세요.</p>
      {check.map(item => <label key={item.id + date} className="text-sm font-semibold">{item.name} 정비 후 현재 사용시간(h)
        <EngineHourInput name={item.id} />
      </label>)}
    </div>}
    <label className="text-sm font-semibold">정비 메모<textarea name="note" maxLength={1000} rows={2} className={input} /></label>
    <FormActions onCancel={onCancel} disabled={!selected.size}>정비 등록</FormActions>
  </form>;
}

function EnginePresets({ data, commit, onBack, onError }: {
  data: EngineData; commit: Commit; onBack: () => void; onError: (message: string) => void;
}) {
  const [editing, setEditing] = useState<EnginePreset | 'new' | null>(null);
  const current = editing && editing !== 'new' ? editing : null;
  function save(fields: FormData) {
    const name = String(fields.get('name')).trim();
    const interval = readEngineHours(String(fields.get('interval')), current?.interval);
    const warning = readEngineHours(String(fields.get('warning')), current?.warning);
    if (!name || !interval || warning > interval) throw Error('항목명과 정비주기를 입력하고, 임박 기준을 정비주기 이내로 설정해 주세요.');
    const preset = { id: current?.id ?? crypto.randomUUID(), name, interval, warning, archived: false };
    if (commit(value => ({ ...value, presets: current ? replaceItem(value.presets, current, preset) : [...value.presets, preset] }))) setEditing(null);
  }
  return editing ? <form className="grid gap-3" onSubmit={e => submitForm(e, save, onError)}>
    <label className="text-sm font-semibold">항목명<input required maxLength={120} name="name" className={input} defaultValue={current?.name} /></label>
    <div className="grid gap-2 min-[370px]:grid-cols-2">
      <label className="min-w-0 text-sm font-semibold">정비주기(h)<EngineHourInput name="interval" units={current?.interval} min={1} /></label>
      <label className="min-w-0 text-sm font-semibold">임박 기준(h)<EngineHourInput name="warning" units={current?.warning ?? 0} /></label>
    </div>
    <FormActions onCancel={() => setEditing(null)}>저장</FormActions>
  </form> : <>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={primary} onClick={() => setEditing('new')}>프리셋 추가</button>
      <button type="button" className={secondary} onClick={() => {
        if (window.confirm('기본 프리셋으로 복원할까요? 정비기록과 사용시간은 보존됩니다.')) commit(restoreEnginePresets);
      }}>기본값 복원</button>
      <button type="button" className={secondary} onClick={onBack}>목록</button>
    </div>
    <ul className="divide-y divide-slate-200">
      {data.presets.filter(item => !item.archived).map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold">{item.name}</p>
          <p className="text-xs text-slate-600">주기 {hours(item.interval)} · 임박 {hours(item.warning)} 이내</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={secondary} onClick={() => setEditing(item)}>수정</button>
          <button type="button" className={secondary + ' text-red-700'} onClick={() => {
            if (window.confirm(`“${item.name}”을 관리 목록에서 삭제할까요? 이전 기록과 사용시간은 보존됩니다.`)) {
              commit(value => ({ ...value, presets: replaceItem(value.presets, item, { ...item, archived: true }) }));
            }
          }}>삭제</button>
        </div>
      </li>)}
    </ul>
  </>;
}

export function EngineMaintenancePanel({ data, today, target, write }: {
  data: EngineData; today: string; target?: string; write: UpdateEngine;
}) {
  const groups = engineGroups(data);
  const [expanded, setExpanded] = useState(() => groups.find(group => group.items.some(item => item.id === target))?.interval);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [message, setMessage] = useState('');
  const targetRow = useRef<HTMLLIElement>(null);
  const editorHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    targetRow.current?.focus({ preventScroll: true });
    targetRow.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  useEffect(() => {
    editorHeading.current?.focus({ preventScroll: true });
    editorHeading.current?.scrollIntoView({ block: 'nearest' });
  }, [editor]);
  const previous = latestUsage(data);
  const close = () => show(null);
  function show(next: Editor | null) { setMessage(''); setEditor(next); }
  function commit(update: Parameters<UpdateEngine>[0]) {
    try {
      write(update);
      setMessage('');
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '정비 정보를 저장하지 못했습니다.');
      return false;
    }
  }

  const apply = (update: Parameters<UpdateEngine>[0]) => { if (commit(update)) close(); };
  function submitUsage(period: UsagePeriod, allowOverlap: boolean) {
    const original = editor?.type === 'usage' ? editor.event : undefined;
    const update = (current: EngineData) => original ? reviseEngineUsage(current, original, period, today, allowOverlap)
      : addEngineUsage(current, period, today, allowOverlap);
    if (original) {
      if (commit(update)) show({ type: 'usageHistory' });
    } else apply(update);
  }

  const editingItem = editor?.type === 'hours' ? data.presets.find(item => item.id === editor.id && !item.archived) : undefined;
  return <div className="grid gap-3">
    {message && <p role="alert" className="break-words text-sm text-red-700">{message}</p>}
    {editor ? <section className="grid min-w-0 gap-3">
      <h3 ref={editorHeading} tabIndex={-1} className="break-words font-bold">
        {editor.type === 'usage' && editor.event ? '반영 이력 수정' : editor.type === 'hours' ? `${editingItem?.name ?? '항목'} 사용시간 수정` : {
          usage: '사용시간 추가', service: '정비 등록', presets: '정비 프리셋 관리', usageHistory: '사용시간 반영 이력', serviceHistory: '정비 이력',
        }[editor.type]}
      </h3>
      {editor.type === 'usage' && <UsageForm data={data} today={today} event={editor.event} submit={submitUsage} onError={setMessage}
        onCancel={() => editor.event ? show({ type: 'usageHistory' }) : close()} />}
      {editor.type === 'hours' && (editingItem ? <HoursForm data={data} item={editingItem} onError={setMessage}
        onSave={value => apply(current => adjustEngineHours(current, editingItem.id, value, today))} onCancel={close} />
        : <button type="button" className={secondary} onClick={close}>목록</button>)}
      {editor.type === 'service' && <ServiceForm data={data} ids={editor.ids} today={today} onError={setMessage}
        onSave={(ids, date, note, confirmed) => apply(current => recordEngineService(current, ids, date, note, today, confirmed))} onCancel={close} />}
      {editor.type === 'presets' && <EnginePresets data={data} commit={commit} onBack={close} onError={setMessage} />}
      {editor.type === 'usageHistory' && <UsageHistory data={data} onBack={close} onEdit={event => show({ type: 'usage', event })}
        onCancel={event => {
          if (window.confirm('이 사용시간 반영을 취소할까요? 이후 개별 수정과 정비 기록은 유지됩니다.')) {
            commit(current => reviseEngineUsage(current, event, null, today));
          }
        }} />}
      {editor.type === 'serviceHistory' && <ServiceHistory data={data} onBack={close} />}
    </section> : <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
        <div>
          <h3 className="font-bold">기기사용시간</h3>
          <p className="text-sm text-slate-600">최근 반영일 {previous ? recordedDate(previous.recordedAt) : '없음'}</p>
        </div>
        <button type="button" className={primary + ' inline-flex items-center gap-1'} onClick={() => show({ type: 'usage' })}><Plus size={16} aria-hidden="true" />사용시간 추가</button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">정비주기</h3>
        <button type="button" className={secondary} onClick={() => show({ type: 'presets' })}>프리셋 관리</button>
      </div>
      {!groups.length && <p className="helm-empty">등록된 정비항목이 없습니다.</p>}
      {groups.map(group => <article key={group.interval} className="rounded-xl border border-slate-200">
        <button type="button" className="grid min-h-12 w-full gap-1.5 px-3 py-2 text-start" aria-expanded={expanded === group.interval}
          onClick={() => setExpanded(expanded === group.interval ? undefined : group.interval)}>
          <span className="flex min-w-0 items-center gap-2">
            <strong className="min-w-0 flex-1 text-sm">{formatEngineHours(group.interval)}시간 정비</strong>
            {group.earliest && <span className={`shrink-0 text-xs font-semibold ${expiryColors[group.earliest.status.tone]}`}>{group.earliest.status.label}</span>}
            <ChevronDown size={16} aria-hidden="true" className={expanded === group.interval ? 'shrink-0 rotate-180' : 'shrink-0'} />
          </span>
          <EngineGauge group usage={group.earliest?.hours ?? null} interval={group.interval} tone={group.earliest?.status.tone ?? 'muted'} />
          <span className="flex flex-wrap justify-between gap-x-2 text-xs text-slate-600">
            <span>{group.items.length}개 항목{group.unset > 0 ? ` · 기준 미확인 ${group.unset}개` : ''}</span>
            <span className="ml-auto tabular-nums">{hourPair(group.earliest?.hours ?? null, group.interval)}</span>
          </span>
        </button>
        {expanded === group.interval && <div className="space-y-2 border-t border-slate-200 px-3 pb-3">
          <ul className="divide-y divide-slate-200">
            {group.items.map(item => <li key={item.id} ref={item.id === target ? targetRow : undefined}
              tabIndex={item.id === target ? -1 : undefined} className="grid min-w-0 gap-1.5 py-2">
              <div className="flex justify-between gap-2">
                <strong className="min-w-0 break-words text-sm">{item.name}</strong>
                <span className={`shrink-0 text-xs font-semibold ${expiryColors[item.status.tone]}`}>{item.status.label}</span>
              </div>
              <EngineGauge usage={item.hours} interval={item.interval} tone={item.status.tone} />
              <p className="text-xs tabular-nums text-slate-600">{hourPair(item.hours, item.interval)}
                {item.lastService && ` · 최근 정비 ${item.lastService}`}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondary} onClick={() => show({ type: 'hours', id: item.id })}>{item.hours === null ? '사용시간 입력' : '사용시간 수정'}</button>
                <button type="button" className={secondary} onClick={() => show({ type: 'service', ids: [item.id] })}>개별 정비 등록</button>
              </div>
            </li>)}
          </ul>
          <button type="button" className={primary} onClick={() => show({ type: 'service', ids: group.items.map(item => item.id) })}>정비 등록</button>
        </div>}
      </article>)}
      <p className="text-xs text-slate-600">사용시간은 예방정비 참고값입니다. 실제 정비는 기관부 점검 결과와 정비기준을 우선하세요.</p>
      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-2">
        <button type="button" className={secondary} onClick={() => show({ type: 'usageHistory' })}>사용시간 반영 이력</button>
        <button type="button" className={secondary} onClick={() => show({ type: 'serviceHistory' })}>정비 이력</button>
      </div>
    </>}
  </div>;
}

function UsageHistory({ data, onBack, onEdit, onCancel }: {
  data: EngineData; onBack: () => void; onEdit: (event: UsageEvent) => void; onCancel: (event: UsageEvent) => void;
}) {
  const events = data.events.toReversed().filter(event => event.kind !== 'service');
  return <>
    {events.length === 0 && <p className="helm-empty">사용시간 이력이 없습니다.</p>}
    <ul className="divide-y divide-slate-200">
      {events.map(event => {
        if (event.kind === 'adjust') return <li key={event.id} className="grid gap-1 py-2 text-sm">
          <strong>개별 수정 · {event.name}</strong><span>{hours(event.before)} → {hours(event.hours)}</span>
          <span className="text-xs text-slate-600">{dateTime(event.recordedAt)}</span>
        </li>;
        const { period, cancelled } = usageValue(event);
        return <li key={event.id} className="grid gap-1 py-2 text-sm">
          <strong>일괄 반영 {cancelled && '· 취소됨'}</strong>
          <p>{dateRange(period)} · {hours(period.hours)} · {event.itemIds.length}개 항목</p>
          <p className="text-xs text-slate-600">{dateTime(event.recordedAt)}</p>
          {event.revisions.length > 0 && <details>
            <summary className="min-h-11 cursor-pointer py-2 text-sm">수정·취소 이력 {event.revisions.length}건</summary>
            <p>최초 반영 {dateRange(event.period)} · {hours(event.period.hours)}</p>
            <ul>{event.revisions.toReversed().map((revision, index) => <li key={index}>
              {dateTime(revision.at)} · {revision.cancelled ? '취소' : `수정 ${dateRange(revision.period)} · ${hours(revision.period.hours)}`}
            </li>)}</ul>
          </details>}
          {!cancelled && <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} onClick={() => onEdit(event)}>수정</button>
            <button type="button" className={secondary + ' text-red-700'} onClick={() => onCancel(event)}>반영 취소</button>
          </div>}
        </li>;
      })}
    </ul>
    <button type="button" className={secondary + ' justify-self-start'} onClick={onBack}>목록</button>
  </>;
}

function ServiceHistory({ data, onBack }: { data: EngineData; onBack: () => void }) {
  const events = data.events.filter(event => event.kind === 'service').sort((a, b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt));
  return <>
    {events.length === 0 && <p className="helm-empty">정비 이력이 없습니다.</p>}
    <ul className="divide-y divide-slate-200">
      {events.map(event => <li key={event.id} className="grid gap-1 py-2 text-sm">
        <strong>{event.date} · {event.items.length}개 항목</strong>
        <ul>{event.items.map(item => <li key={item.id}>{item.name} · 등록 직전 {hours(item.before)}
          {item.mode === 'historical' && ' · 과거 이력 기록'}
          {item.confirmedHours !== undefined && ` · 확인한 현재 사용시간 ${hours(item.confirmedHours)}`}
        </li>)}</ul>
        {event.note && <p className="whitespace-pre-wrap break-words text-slate-600">{event.note}</p>}
      </li>)}
    </ul>
    <button type="button" className={secondary + ' justify-self-start'} onClick={onBack}>목록</button>
  </>;
}
