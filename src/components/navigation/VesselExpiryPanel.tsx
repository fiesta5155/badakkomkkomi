import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Archive, ChevronDown } from 'lucide-react';
import { useVesselExpiry, useVesselMaintenancePreference, useVesselManagementView, useVesselToday } from '../../hooks/useVesselExpiry';
import {
  addExpiryPresets, categories, defaultVesselPresets, emptyExpiryFields, expiryColors, expiryDateLabel as dateLabel, expiryOverview, expiryStatus,
  formatExpiryPresets, mergeVesselBackup, renewExpiry, replaceItem, resolveMaintenanceSelection, resolveVesselTarget, saveExpiryPresets, sortExpiry, vessels,
  type ExpiryFields, type ExpiryFilter, type ExpiryItem, type ExpiryTarget, type MaintenanceSelection, type Vessel, type VesselData, type VesselManagementView, type VesselSelection, type VesselTarget,
} from '../../services/vesselExpiry';
import { decodeVesselBackup, encodeVesselBackup, expiryBackupSizeLimit } from '../../services/vesselExpiryBackup';
import { readVesselMemos, restoreVesselMemos } from '../../services/vesselMemoStorage';

import { CategoryInput, ExpiryCard, ExpiryToolbar, input, PresetChoices, primary, RenewalForm, RenewalHistory, secondary, selectedTab } from './ExpiryControls';
import { ExpiryPresetEditor } from './ExpiryPresetEditor';
import { CrewExpiryWorkspace } from './CrewExpiryWorkspace';
import { EngineMaintenancePanel } from './EngineMaintenancePanel';
import { VesselMemoPanel } from './VesselMemoPanel';
import { isMemoSubpage, type VesselPage } from './helmNavigation';

type Write = (update: (current: VesselData) => VesselData) => void;
type Editor = { mode: 'add' } | { mode: 'edit' | 'renew'; item: ExpiryItem };
type VesselNavigation = { page: VesselPage; onNavigate: (page: VesselPage) => void; onBack: () => void };
type VesselLaunch = { uid: string | null; target: ExpiryTarget | null; fromManagementNotice: boolean };

function ExpiryForm({ initial, onSave, onCancel }: { initial: ExpiryFields; onSave: (fields: ExpiryFields) => void; onCancel: () => void }) {
  const [fields, setFields] = useState(initial);
  const set = (key: keyof ExpiryFields, value: string) => setFields(current => ({ ...current, [key]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave({ ...fields, name: fields.name.trim(), note: fields.note.trim(), quantity: fields.quantity.trim() });
  };
  return <form className="grid gap-3" onSubmit={submit}>
    <label className="text-sm font-semibold">관리항목명<input required maxLength={120} className={input} value={fields.name} onChange={e => set('name', e.currentTarget.value)} /></label>
    <div className="grid gap-2 min-[370px]:grid-cols-2">
      <CategoryInput groups={categories} category={fields.category} onChange={value => set('category', value)} />
      <label className="min-w-0 text-sm font-semibold">수량<input maxLength={40} className={input} value={fields.quantity} onChange={e => set('quantity', e.currentTarget.value)} /></label>
      <label className="min-w-0 text-sm font-semibold">관리기한<input type="date" className={input} value={fields.due} onChange={e => set('due', e.currentTarget.value)} /></label>
      <label className="min-w-0 text-sm font-semibold">최근 교체·검사일<input type="date" className={input} value={fields.serviced} onChange={e => set('serviced', e.currentTarget.value)} /></label>
    </div>
    <label className="text-sm font-semibold">관리 메모<textarea rows={2} maxLength={1000} className={input} value={fields.note} onChange={e => set('note', e.currentTarget.value)} /></label>
    <div className="flex justify-end gap-2"><button type="button" className={secondary} onClick={onCancel}>취소</button><button className={primary}>저장</button></div>
  </form>;
}

function ExpiryAdd({ data, selection, onDirect, onPresets, onCancel }: {
  data: VesselData; selection: VesselSelection; onDirect: (fields: ExpiryFields) => void; onPresets: (ids: Set<string>) => void; onCancel: () => void;
}) {
  const [direct, setDirect] = useState(false);
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  const presets = data.presets.filter(p => p.category === selection.category);
  return <div className="space-y-3">
    <div className="flex gap-2">
      <button className={secondary} aria-pressed={!direct} onClick={() => setDirect(false)}>프리셋에서 선택</button>
      <button className={secondary} aria-pressed={direct} onClick={() => setDirect(true)}>직접 입력</button>
    </div>
    {direct ? <ExpiryForm initial={emptyExpiryFields(selection.category)} onSave={onDirect} onCancel={onCancel} /> : <>
      <PresetChoices presets={presets} ids={ids} onChange={setIds} />
      <div className="flex justify-end gap-2"><button className={secondary} onClick={onCancel}>취소</button><button className={primary} disabled={!ids.size} onClick={() => onPresets(ids)}>{ids.size}건 등록</button></div>
    </>}
  </div>;
}

function downloadBackup(bytes: Uint8Array) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = '선박·선원관리_백업.zip';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function VesselExpiryPanel({ uid, target, fromManagementNotice, ...navigation }: VesselLaunch & VesselNavigation) {
  const { data, write } = useVesselExpiry(uid);
  const today = useVesselToday();
  if (!data) return <p role="alert" className="text-sm text-red-700">이 기기의 선박관리 데이터를 읽을 수 없습니다.</p>;
  return <ExpiryManager uid={uid} data={data} write={write} today={today} target={target} fromManagementNotice={fromManagementNotice} {...navigation} />;
}

function ExpiryManager({ uid, data, write, today, target, fromManagementNotice, page, onNavigate, onBack }: {
  data: VesselData; write: Write; today: string;
} & VesselLaunch & VesselNavigation) {
  const { view, remember } = useVesselManagementView(uid);
  const [tab, setTab] = useState<VesselManagementView['tab']>(() => fromManagementNotice
    ? target && 'engineId' in target ? 'maintenance' : 'expiry'
    : view.tab);
  const [scope, setScope] = useState<VesselManagementView['scope']>(() => fromManagementNotice
    ? target && 'crewId' in target ? 'crew' : 'vessel'
    : view.scope);
  const [activeTarget, setActiveTarget] = useState(target);
  const [message, setMessage] = useState('');
  const [backupTask, setBackupTask] = useState<'backup' | 'restore' | null>(null);
  const [revision, setRevision] = useState(0);
  const mounted = useRef(false);
  const listPage = page === 'vessel' && tab === 'expiry';
  const maintenance = page === 'vessel' && tab === 'maintenance';
  const { preference, save: savePreference } = useVesselMaintenancePreference(uid);
  const [unsavedPreference, setUnsavedPreference] = useState<MaintenanceSelection | null>(null);
  const rememberedPreference = preference ?? data.maintenanceSelection;
  const maintenanceSelection = unsavedPreference ?? resolveMaintenanceSelection(rememberedPreference, data.selection.vessel, activeTarget);
  const vesselForMaintenance = maintenanceSelection.vessel;
  const engineView = maintenance && maintenanceSelection.tab === 'engine';
  const memoView = maintenance && maintenanceSelection.tab === 'memo';
  const memoSubpage = isMemoSubpage(page);
  const engineTarget = activeTarget && 'engineId' in activeTarget ? activeTarget.engineId : undefined;
  const crewPage = page === 'crewPresets' || page === 'crewRoster';
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  function selectTab(next: VesselManagementView['tab']) {
    if (next === tab) return;
    setActiveTarget(null);
    setTab(next);
    remember({ tab: next });
    if (next === 'maintenance' && !preference) {
      rememberMaintenance(resolveMaintenanceSelection(unsavedPreference ?? rememberedPreference, data.selection.vessel));
    }
  }

  function rememberMaintenance(next: MaintenanceSelection) {
    try {
      savePreference(next);
      setUnsavedPreference(null);
    } catch { setUnsavedPreference(next); }
  }

  function selectMaintenance(next: MaintenanceSelection) {
    setActiveTarget(null);
    rememberMaintenance(next);
  }

  async function backup() {
    setBackupTask('backup');
    setMessage('');
    try {
      const bytes = await encodeVesselBackup({ ...data, maintenanceSelection: rememberedPreference }, await readVesselMemos(uid));
      if (mounted.current) downloadBackup(bytes);
    } catch (error) {
      if (mounted.current) setMessage(error instanceof Error ? error.message : '백업을 만들지 못했습니다.');
    } finally {
      if (mounted.current) setBackupTask(null);
    }
  }

  async function restore(file: File) {
    if (!window.confirm('백업에 포함된 프리셋과 선택 설정을 적용합니다. 기존 명부·관리항목·갱신 이력·메모를 유지하고 새 기록만 가져올까요?')) return;
    setBackupTask('restore');
    setMessage('');
    try {
      if (file.size > expiryBackupSizeLimit) throw Error('백업 파일이 너무 큽니다.');
      const archive = decodeVesselBackup(new Uint8Array(await file.arrayBuffer()));
      if (!mounted.current) return;
      let restoredPreference: MaintenanceSelection | undefined;
      write(current => {
        const updated = mergeVesselBackup(current, archive.expiryData, () => window.confirm(
          '현재 기기의 주기관 정비 이력을 ZIP 내용으로 교체할까요? 취소하면 현재 주기관 기록을 보존합니다.',
        ));
        if ((archive.expiryData as Partial<VesselData>)?.maintenanceSelection !== undefined) restoredPreference = updated.maintenanceSelection;
        return updated;
      });
      setActiveTarget(null);
      if (restoredPreference) rememberMaintenance(restoredPreference);
      setRevision(value => value + 1);
      try {
        const count = await restoreVesselMemos(uid, archive.memos);
        if (!mounted.current) return;
        if (count) setRevision(value => value + 1);
        setMessage(archive.memos.length ? `백업을 복원했습니다. 새 메모 ${count}건을 가져왔습니다.` : '백업을 복원했습니다.');
      } catch {
        if (mounted.current) setMessage('선박관리 자료는 복원했으나 메모와 사진을 저장하지 못했습니다. 저장공간을 확인한 후 같은 ZIP으로 다시 시도해 주세요.');
      }
    } catch (error) {
      if (mounted.current) setMessage(error instanceof Error ? error.message : '백업을 복원하지 못했습니다.');
    } finally {
      if (mounted.current) setBackupTask(null);
    }
  }

  return <fieldset disabled={backupTask !== null} className="grid min-w-0 gap-2.5">
    <legend className="sr-only">선박관리</legend>
    {(maintenance || listPage) && <div role="group" aria-label="선박관리 메뉴" className="helm-management-menu">
      <button type="button" className={maintenance ? selectedTab : secondary} aria-pressed={maintenance}
        onClick={() => selectTab('maintenance')}>정비관리</button>
      <button type="button" className={!maintenance ? selectedTab : secondary} aria-pressed={!maintenance}
        onClick={() => selectTab('expiry')}>유효기간 관리</button>
    </div>}
    {maintenance && <>
      <VesselPicker vessel={vesselForMaintenance} onSelect={vessel => {
        if (vessel === vesselForMaintenance) return;
        selectMaintenance(resolveMaintenanceSelection({ ...maintenanceSelection, vessel }, vessel));
      }} />
      <div role="group" aria-label="정비관리 메뉴" className="helm-segment"
        style={vesselForMaintenance === '103' ? { gridTemplateColumns: '1fr' } : undefined}>
        {vesselForMaintenance === '101' && <button type="button" aria-pressed={engineView}
          onClick={() => {
            if (engineView) return;
            selectMaintenance({ vessel: '101', tab: 'engine' });
          }}>주기관 정비</button>}
        <button type="button" aria-pressed={memoView} onClick={() => {
          if (memoView) return;
          selectMaintenance({ vessel: vesselForMaintenance, tab: 'memo' });
        }}>정비·관리 메모</button>
      </div>
      {unsavedPreference && <p role="alert" className="text-sm text-red-700">정비관리 선택을 이 기기에 저장하지 못했습니다.</p>}
      {engineView && <EngineMaintenancePanel key={revision}
        data={data.engine} today={today} target={engineTarget}
        write={update => write(current => ({ ...current, engine: update(current.engine) }))} />}
    </>}
    {(memoView || memoSubpage) && <VesselMemoPanel key={revision} uid={uid} vessel={vesselForMaintenance} today={today}
      page={page} onNavigate={onNavigate} onBack={onBack} />}
    {listPage && <div role="group" aria-label="유효기간 관리 대상" className="helm-segment">
      {(['vessel', 'crew'] as const).map(value => <button type="button" key={value}
        aria-pressed={scope === value} onClick={() => { setScope(value); remember({ scope: value }); }}>{value === 'vessel' ? '선박' : '선원'}</button>)}
    </div>}
    <div hidden={!(listPage && scope === 'vessel') && page !== 'vesselPresets'}>
      <div className="grid gap-2.5">
        <ExpiryWorkspace key={revision} data={data} write={write} today={today}
          target={activeTarget && 'vessel' in activeTarget ? activeTarget : null} page={page} onNavigate={onNavigate} onBack={onBack}
          initialFilter={view.vesselFilter} onFilterChange={value => remember({ vesselFilter: value })} />
      </div>
    </div>
    <div hidden={!(listPage && scope === 'crew') && !crewPage}>
      <div className="grid gap-2.5">
        <CrewExpiryWorkspace key={revision} crew={data.crew} vesselPresets={data.presets} today={today}
          target={activeTarget && 'crewId' in activeTarget ? activeTarget : null} page={page} onNavigate={onNavigate} onBack={onBack}
          initialFilter={view.crewFilter} initialCrewId={view.crewId} onSelectionChange={remember}
          write={update => write(current => ({ ...current, crew: update(current.crew) }))} />
      </div>
    </div>
    {(listPage || maintenance) && <details className="helm-backup">
        <summary><Archive size={15} aria-hidden="true" />백업·복원<ChevronDown size={15} aria-hidden="true" /></summary>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} onClick={() => void backup()}>ZIP 백업</button>
          <label className={secondary + ' inline-flex items-center focus-within:outline'}>ZIP 복원
            <input type="file" accept=".zip,application/zip" aria-label="ZIP 복원" className="sr-only" onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void restore(file);
            }} />
          </label>
        </div>
        {(backupTask || message) && <p role="status" className="mt-2 break-words text-sm">
          {backupTask === 'restore' ? '복원 중…' : backupTask === 'backup' ? '백업 준비 중…' : message}
        </p>}
      </details>}
  </fieldset>;
}

function ExpiryWorkspace({ data, write, today, target, page, onNavigate, onBack, initialFilter, onFilterChange }: {
  data: VesselData; write: Write; today: string; target: VesselTarget | null;
  initialFilter: ExpiryFilter; onFilterChange: (filter: ExpiryFilter) => void;
} & VesselNavigation) {
  const [initial] = useState(() => resolveVesselTarget(data, target));
  const [selection, setSelection] = useState(initial.selection);
  const [openId, setOpenId] = useState(initial.id);
  const [filter, setFilter] = useState<ExpiryFilter>(() => target ? 'all' : initialFilter);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [message, setMessage] = useState('');
  const [presetError, setPresetError] = useState('');
  const focusedItem = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!target) return;
    focusedItem.current?.scrollIntoView({ block: 'nearest' });
    focusedItem.current?.focus({ preventScroll: true });
  }, [target]);
  const matching = data.items.filter(row => row.vessel === selection.vessel && row.category === selection.category);
  const counts = expiryOverview(matching, today);
  const visible = sortExpiry(matching).filter(row => filter === 'all' || ['expired', 'soon'].includes(expiryStatus(row.due, today).kind));

  function commit(update: (current: VesselData) => VesselData, next?: VesselSelection, id = '') {
    try {
      write(current => {
        const updated = update(current);
        return next ? { ...updated, selection: next } : updated;
      });
      if (next) setSelection(next);
      setOpenId(id);
      setEditor(null);
      setMessage('');
      return true;
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : '선박관리 데이터를 저장하지 못했습니다.');
      return false;
    }
  }
  function changeFilter(next: ExpiryFilter) { setFilter(next); onFilterChange(next); }
  function choose(next: VesselSelection) { if (commit(current => current, next)) changeFilter('all'); }
  const duplicates = (fields: ExpiryFields, id?: string) => data.items.some(item =>
    item.id !== id && item.vessel === selection.vessel && item.category === fields.category && item.name === fields.name && item.due === fields.due);
  function saveFields(fields: ExpiryFields, existing?: ExpiryItem) {
    if (!fields.name) { setMessage('관리항목명을 입력해 주세요.'); return; }
    if (duplicates(fields, existing?.id) && !window.confirm('같은 이름과 관리기한의 항목이 있습니다. 별도로 저장할까요?')) return;
    const item = { ...fields, id: existing?.id ?? crypto.randomUUID(), vessel: selection.vessel, history: existing?.history ?? [] };
    if (commit(current => ({ ...current, items: existing ? replaceItem(current.items, existing, item) : [...current.items, item] }),
      { vessel: selection.vessel, category: item.category }, item.id)) changeFilter('all');
  }
  function registerPresets(ids: Set<string>) {
    const repeated = data.presets.some(p => ids.has(p.id) && duplicates({ ...emptyExpiryFields(p.category), name: p.name }));
    if (repeated && !window.confirm('기한이 미설정된 같은 이름의 항목이 있습니다. 별도로 등록할까요?')) return;
    if (commit(current => addExpiryPresets(current, ids, selection.vessel, selection.category))) changeFilter('all');
  }
  const cancel = () => { setEditor(null); setMessage(''); };
  if (page === 'vesselPresets') return <>
    {presetError && <p role="alert" className="break-words text-sm text-red-700">{presetError}</p>}
    <ExpiryPresetEditor presets={data.presets} groups={categories} category={selection.category} defaults={defaultVesselPresets}
      onCancel={onBack} formatList={rows => formatExpiryPresets(rows, data.crew.presets)} onSave={(rows, original) => {
        try {
          write(current => ({ ...current, presets: saveExpiryPresets(current.presets, original, rows) }));
          setPresetError('');
          onBack();
        } catch (error) {
          setPresetError(error instanceof Error ? error.message : '프리셋을 저장하지 못했습니다.');
        }
      }} />
  </>;
  return <>
      <VesselPicker vessel={selection.vessel} onSelect={vessel => choose({ ...selection, vessel })} />
      <div aria-label="관리 분류" role="group" className="grid grid-cols-3 border-b border-slate-200">
        {categories.map(category => <button key={category} className={'min-h-11 border-b-2 text-sm font-semibold ' + (selection.category === category ? 'border-[#173552]' : 'border-transparent')} aria-pressed={selection.category === category} onClick={() => choose({ ...selection, category })}>{category}</button>)}
      </div>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className={expiryColors.red}>만료 <strong className="text-[#173552]">{counts.expired}</strong></span>
        <span className={expiryColors.amber}>임박 <strong className="text-[#173552]">{counts.soon}</strong></span>
        <span className={expiryColors.green}>정상 <strong className="text-[#173552]">{counts.normal}</strong></span>
        {counts.unset > 0 && <span className={expiryColors.muted}>미설정 <strong className="text-[#173552]">{counts.unset}</strong></span>}
      </p>
      <ExpiryToolbar filter={filter} onFilter={changeFilter} onPresets={() => { setPresetError(''); onNavigate('vesselPresets'); }}
        onAdd={() => { setEditor({ mode: 'add' }); setMessage(''); }} />
      {message && <p role="alert" className="break-words text-sm text-red-700">{message}</p>}
      {editor ? <div className="min-w-0 rounded-xl border border-slate-200 p-3">
        <h3 className="mb-2 font-bold">{editor.mode === 'add' ? '관리항목 추가' : editor.item.name}</h3>
        {editor.mode === 'add' && <ExpiryAdd data={data} selection={selection} onDirect={saveFields} onPresets={registerPresets} onCancel={cancel} />}
        {editor.mode === 'edit' && <ExpiryForm initial={editor.item} onSave={fields => saveFields(fields, editor.item)} onCancel={cancel} />}
        {editor.mode === 'renew' && <RenewalForm item={editor.item} today={today} onCancel={cancel} onSave={(due, serviced, note) => commit(current => ({
          ...current, items: replaceItem(current.items, editor.item, renewExpiry(editor.item, due, serviced, note)),
        }), undefined, editor.item.id)} />}
      </div> : <div className="space-y-2">
        {!visible.length && <p className="helm-empty">{filter === 'alert' ? '만료·임박 항목이 없습니다.' : '등록된 항목이 없습니다.'}</p>}
        {visible.map(item => {
          const expanded = openId === item.id;
          return <ExpiryCard key={item.id} item={item} today={today} expanded={expanded}
            buttonRef={target?.id === item.id ? focusedItem : undefined} onToggle={() => setOpenId(expanded ? '' : item.id)}
            summary={<>관리기한 {dateLabel(item.due)}{item.quantity && ` · ${item.quantity}`}</>}>
              <p>최근 교체·검사일 {dateLabel(item.serviced)}</p>
              <p>관리기한 {dateLabel(item.due)}{item.quantity && ` · 수량 ${item.quantity}`}</p>
              {item.note && <p className="whitespace-pre-wrap break-words">{item.note}</p>}
              <RenewalHistory history={item.history} />
              <div className="flex flex-wrap gap-2">
                <button className={secondary} onClick={() => setEditor({ mode: 'edit', item })}>수정</button>
                <button className={primary} onClick={() => setEditor({ mode: 'renew', item })}>기한 갱신</button>
                <button className={secondary + ' text-red-700'} onClick={() => {
                  if (window.confirm(`“${item.name}” 및 갱신 이력 ${item.history.length}건을 삭제할까요?`)) {
                    commit(current => ({ ...current, items: replaceItem(current.items, item) }));
                  }
                }}>삭제</button>
              </div>
          </ExpiryCard>;
        })}
      </div>}
  </>;
}

function VesselPicker({ vessel, onSelect }: { vessel: Vessel; onSelect: (vessel: Vessel) => void }) {
  return <div aria-label="관리 선박" role="group" className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
    <span className="text-sm font-semibold">관리 선박</span>
    <div className="ml-auto flex gap-1.5">
      {vessels.map(value => <button type="button" key={value} className={vessel === value ? selectedTab : secondary}
        aria-pressed={vessel === value} onClick={() => onSelect(value)}>{value}호</button>)}
    </div>
  </div>;
}
