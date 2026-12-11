import { useEffect, useRef, useState } from 'react';
import {
  activeCrewItems, crewCategories, defaultCrewPresets, expiryDateLabel as dateLabel, expiryStatus, formatExpiryPresets,
  removeCrewMember, renewExpiry, replaceItem, resolveCrewTarget, saveCrewItems, saveExpiryPresets, sortExpiry, vessels,
  type CrewCategory, type CrewData, type CrewFields, type CrewItem, type CrewMember, type CrewTarget, type Preset,
} from '../../services/vesselExpiry';
import {
  CategoryInput, ExpiryCard, ExpiryToolbar, FormActions, input, PresetChoices, primary, RenewalForm, RenewalHistory, secondary, selectedTab,
} from './ExpiryControls';
import { ExpiryPresetEditor } from './ExpiryPresetEditor';
import type { VesselPage } from './helmNavigation';
import type { ExpiryFilter, VesselManagementView } from '../../services/vesselExpiry';

const dateTitles: Record<CrewCategory, string> = { 교육: '이수일', 건강진단: '검진일', '면허·자격': '발급일' };
type WriteCrew = (update: (crew: CrewData) => CrewData) => void;
type Editor = { mode: 'add' } | { mode: 'edit' | 'renew'; item: CrewItem };

function memberLabel(member: CrewMember) {
  return [member.name, member.role, member.vessel && `${member.vessel}호`].filter(Boolean).join(' · ');
}

function MemberSelect({ members, value, onChange, all = false }: {
  members: CrewMember[]; value: string; onChange: (id: string) => void; all?: boolean;
}) {
  return <label className="min-w-0 text-sm font-semibold">선원
    <select className={input} value={value} required={!all} onChange={event => onChange(event.currentTarget.value)}>
      <option value="" disabled={!all}>{all ? '전체 선원' : '선원 선택'}</option>
      {members.map(member => <option key={member.id} value={member.id}>{memberLabel(member)}</option>)}
    </select>
  </label>;
}

function CrewMemberForm({ member, onSave, onCancel }: {
  member: CrewMember | null; onSave: (member: CrewMember) => void; onCancel: () => void;
}) {
  const [name, setName] = useState(member?.name ?? '');
  const [role, setRole] = useState(member?.role ?? '');
  const [vessel, setVessel] = useState<CrewMember['vessel']>(member?.vessel ?? '');
  return <form className="grid gap-2" onSubmit={event => {
    event.preventDefault();
    onSave({ id: member?.id ?? crypto.randomUUID(), archived: member?.archived ?? false, name: name.trim(), role: role.trim(), vessel });
  }}>
    <label className="text-sm font-semibold">성명<input required maxLength={120} className={input} value={name} onChange={event => setName(event.currentTarget.value)} /></label>
    <div className="grid gap-2 min-[370px]:grid-cols-2">
      <label className="min-w-0 text-sm font-semibold">직책<input maxLength={120} className={input} value={role} onChange={event => setRole(event.currentTarget.value)} /></label>
      <label className="min-w-0 text-sm font-semibold">소속 선박
        <select className={input} value={vessel} onChange={event => setVessel(event.currentTarget.value as CrewMember['vessel'])}>
          <option value="">미지정</option>
          {vessels.map(value => <option key={value} value={value}>{value}호</option>)}
        </select>
      </label>
    </div>
    <FormActions onCancel={onCancel} disabled={!name.trim()}>저장</FormActions>
  </form>;
}

function CrewRoster({ crew, commit, onClose }: {
  crew: CrewData; commit: (update: (data: CrewData) => CrewData) => boolean; onClose: () => void;
}) {
  const [editing, setEditing] = useState<CrewMember | 'new' | null>(null);
  const active = crew.members.filter(member => !member.archived);
  const archived = crew.members.filter(member => member.archived);

  function memberRow(member: CrewMember) {
    return <li key={member.id} className="grid min-w-0 gap-1 border-t border-slate-200 py-2">
      <span className="break-words text-sm font-semibold">{memberLabel(member)}</span>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={secondary} onClick={() => setEditing(member)}>수정</button>
        <button type="button" className={secondary} onClick={() => commit(current => ({
          ...current, members: replaceItem(current.members, member, { ...member, archived: !member.archived }),
        }))}>{member.archived ? '복원' : '보관'}</button>
        <button type="button" className={secondary + ' text-red-700'} onClick={() => {
          const items = crew.items.filter(item => item.crewId === member.id);
          const history = items.reduce((total, item) => total + item.history.length, 0);
          if (!window.confirm(`“${member.name}”의 명부, 관리항목 ${items.length}건 및 갱신 이력 ${history}건을 영구 삭제할까요?`)) return;
          commit(current => {
            if (JSON.stringify(current.items.filter(item => item.crewId === member.id)) !== JSON.stringify(items)) {
              throw Error('연결된 관리항목이 변경되었습니다. 삭제할 항목을 다시 확인해 주세요.');
            }
            replaceItem(current.members, member);
            return removeCrewMember(current, member.id);
          });
        }}>영구 삭제</button>
      </div>
    </li>;
  }

  return <div className="space-y-2">
    {editing ? <CrewMemberForm key={editing === 'new' ? 'new' : editing.id} member={editing === 'new' ? null : editing}
      onCancel={() => setEditing(null)} onSave={member => {
        if (commit(current => ({
          ...current, members: editing === 'new' ? [...current.members, member] : replaceItem(current.members, editing, member),
        }))) setEditing(null);
      }} /> : <>
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className={primary} onClick={() => setEditing('new')}>선원 추가</button>
        <button type="button" className={secondary} onClick={onClose}>닫기</button>
      </div>
      {active.length ? <ul>{active.map(memberRow)}</ul> : <p className="text-sm text-slate-600">관리 중인 선원이 없습니다.</p>}
      {archived.length > 0 && <details>
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">보관된 선원 {archived.length}명</summary>
        <ul>{archived.map(memberRow)}</ul>
      </details>}
    </>}
  </div>;
}

function CrewItemForm({ members, presets, initialCrewId, item, onSave, onCancel }: {
  members: CrewMember[]; presets: Preset<CrewCategory>[]; initialCrewId: string; item?: CrewItem;
  onSave: (crewId: string, fields: CrewFields[]) => void; onCancel: () => void;
}) {
  const [crewId, setCrewId] = useState(item?.crewId || initialCrewId);
  const [category, setCategory] = useState<CrewCategory>(item?.category ?? crewCategories[0]);
  const [direct, setDirect] = useState(Boolean(item));
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  const [name, setName] = useState(item?.name ?? '');
  const [serviced, setServiced] = useState(item?.serviced ?? '');
  const [due, setDue] = useState(item?.due ?? '');
  const [note, setNote] = useState(item?.note ?? '');
  const available = presets.filter(preset => preset.category === category);
  const selected = available.filter(preset => ids.has(preset.id));
  const names = direct ? [name.trim()].filter(Boolean) : selected.map(preset => preset.name);
  const active = members.some(member => member.id === crewId);
  return <form className="grid gap-3" onSubmit={event => {
    event.preventDefault();
    if (active && names.length) onSave(crewId, names.map(value => ({ name: value, category, due, serviced, note: note.trim() })));
  }}>
    {!item && <MemberSelect members={members} value={active ? crewId : ''} onChange={setCrewId} />}
    <CategoryInput groups={crewCategories} category={category} onChange={value => { setCategory(value); setIds(new Set()); }} />
    {!item && <div className="flex flex-wrap gap-2">
      <button type="button" className={!direct ? selectedTab : secondary} aria-pressed={!direct} onClick={() => setDirect(false)}>프리셋에서 선택</button>
      <button type="button" className={direct ? selectedTab : secondary} aria-pressed={direct} onClick={() => setDirect(true)}>직접 입력</button>
    </div>}
    {direct ? <label className="text-sm font-semibold">관리항목명<input required maxLength={120} className={input} value={name} onChange={event => setName(event.currentTarget.value)} /></label>
      : <PresetChoices presets={available} ids={ids} onChange={setIds} />}
    <div className="grid gap-2 min-[370px]:grid-cols-2">
      <label className="min-w-0 text-sm font-semibold">최근 {dateTitles[category]}<input type="date" className={input} value={serviced} onChange={event => setServiced(event.currentTarget.value)} /></label>
      <label className="min-w-0 text-sm font-semibold">관리기한<input type="date" className={input} value={due} onChange={event => setDue(event.currentTarget.value)} /></label>
    </div>
    <label className="text-sm font-semibold">메모<textarea rows={2} maxLength={1000} className={input} value={note} onChange={event => setNote(event.currentTarget.value)} /></label>
    <FormActions onCancel={onCancel} disabled={!active || !names.length}>{item ? '저장' : `${names.length}건 등록`}</FormActions>
  </form>;
}

export function CrewExpiryWorkspace({ crew, vesselPresets, write, today, target, page, onNavigate, onBack,
  initialFilter, initialCrewId, onSelectionChange }: {
  crew: CrewData; vesselPresets: Preset[]; write: WriteCrew; today: string; target: CrewTarget | null;
  page: VesselPage; onNavigate: (page: VesselPage) => void; onBack: () => void;
  initialFilter: ExpiryFilter; initialCrewId: string; onSelectionChange: (changes: Pick<Partial<VesselManagementView>, 'crewId' | 'crewFilter'>) => void;
}) {
  const [initial] = useState(() => resolveCrewTarget(crew, target));
  const [selection, setSelection] = useState(target ? initial.crewId : initialCrewId);
  const [openId, setOpenId] = useState(initial.id);
  const [filter, setFilter] = useState<ExpiryFilter>(initial.id ? 'all' : initialFilter);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [message, setMessage] = useState('');
  const focusedItem = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    focusedItem.current?.scrollIntoView({ block: 'nearest' });
    focusedItem.current?.focus({ preventScroll: true });
  }, []);
  const members = crew.members.filter(row => !row.archived);
  const names = new Map(members.map(member => [member.id, member.name]));
  const crewId = names.has(selection) ? selection : '';
  const matching = activeCrewItems(crew, crewId);
  const visible = sortExpiry(matching).filter(item => filter === 'all' || ['expired', 'soon'].includes(expiryStatus(item.due, today).kind));
  const emptyMessage = !members.length ? '관리 중인 선원이 없습니다.' : !matching.length ? '등록된 관리항목이 없습니다.' : '만료·임박 항목이 없습니다.';

  function commit(update: (data: CrewData) => CrewData) {
    try {
      write(update);
      setMessage('');
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '선원 정보를 저장하지 못했습니다.');
      return false;
    }
  }
  function show(next: Editor | null) {
    setEditor(next);
    setMessage('');
  }
  function saveItems(owner: string, fields: CrewFields[], existing?: CrewItem) {
    const repeated = fields.some(field => crew.items.some(item => item.crewId === owner && item.id !== existing?.id &&
      item.name === field.name && item.due === field.due && item.category === field.category));
    if (repeated && !window.confirm('같은 이름과 관리기한의 항목이 있습니다. 별도로 저장할까요?')) return;
    let nextId = '';
    if (!commit(current => {
      const next = saveCrewItems(current, owner, fields, existing);
      nextId = existing?.id ?? (fields.length === 1 ? next.items.at(-1)?.id ?? '' : '');
      return next;
    })) return;
    show(null);
    setSelection(owner);
    setFilter('all');
    onSelectionChange({ crewId: owner, crewFilter: 'all' });
    setOpenId(nextId);
  }

  if (page === 'crewRoster') return <>
    {message && <p role="alert" className="break-words text-sm text-red-700">{message}</p>}
    <CrewRoster crew={crew} commit={commit} onClose={onBack} />
  </>;
  if (page === 'crewPresets') return <>
    {message && <p role="alert" className="break-words text-sm text-red-700">{message}</p>}
    <ExpiryPresetEditor presets={crew.presets} groups={crewCategories} category={crewCategories[0]}
      defaults={defaultCrewPresets} onCancel={onBack} formatList={rows => formatExpiryPresets(vesselPresets, rows)}
      onSave={(rows, original) => {
        if (commit(current => ({ ...current, presets: saveExpiryPresets(current.presets, original, rows) }))) onBack();
      }} />
  </>;
  return <>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
      <MemberSelect members={members} value={crewId} all onChange={id => { setSelection(id); setOpenId(''); show(null); onSelectionChange({ crewId: id }); }} />
      <button type="button" className={secondary} onClick={() => { setMessage(''); onNavigate('crewRoster'); }}>선원 관리</button>
    </div>
    <ExpiryToolbar filter={filter} onFilter={value => { setFilter(value); setOpenId(''); onSelectionChange({ crewFilter: value }); }}
      onPresets={() => { setMessage(''); onNavigate('crewPresets'); }}
      onAdd={() => show({ mode: 'add' })} addDisabled={!members.length} />
    {message && <p role="alert" className="break-words text-sm text-red-700">{message}</p>}
    {editor ? <div className="min-w-0 rounded-xl border border-slate-200 p-3">
      <h3 className="mb-2 break-words font-bold">{'item' in editor ? editor.item.name : '관리항목 추가'}</h3>
      {editor.mode === 'add' && <CrewItemForm members={members} presets={crew.presets} initialCrewId={crewId}
        onSave={saveItems} onCancel={() => show(null)} />}
      {editor.mode === 'edit' && <CrewItemForm key={editor.item.id} members={members} presets={crew.presets} initialCrewId={crewId} item={editor.item}
        onSave={(owner, fields) => saveItems(owner, fields, editor.item)} onCancel={() => show(null)} />}
      {editor.mode === 'renew' && <RenewalForm item={editor.item} today={today} dateTitle={`새 ${dateTitles[editor.item.category]}`}
        onCancel={() => show(null)} onSave={(due, serviced, note) => {
          if (commit(current => {
            if (!current.members.some(member => member.id === editor.item.crewId && !member.archived)) throw Error('보관된 선원의 항목은 갱신할 수 없습니다.');
            return { ...current, items: replaceItem(current.items, editor.item, renewExpiry(editor.item, due, serviced, note)) };
          })) { show(null); setFilter('all'); setOpenId(editor.item.id); onSelectionChange({ crewFilter: 'all' }); }
        }} />}
    </div> : <div className="space-y-2">
      {!visible.length && <p className="helm-empty">{emptyMessage}</p>}
      {visible.map(item => <ExpiryCard key={item.id} item={item} today={today} expanded={item.id === openId}
        buttonRef={item.id === initial.id ? focusedItem : undefined} onToggle={() => setOpenId(item.id === openId ? '' : item.id)}
        summary={<>{names.get(item.crewId)} · {dateLabel(item.due)}</>}>
        <p>관리 분류 {item.category}</p>
        <p>최근 {dateTitles[item.category]} {dateLabel(item.serviced)}</p>
        <p>관리기한 {dateLabel(item.due)}</p>
        {item.note && <p className="whitespace-pre-wrap break-words">{item.note}</p>}
        <RenewalHistory history={item.history} dateTitle={dateTitles[item.category]} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} onClick={() => show({ mode: 'edit', item })}>수정</button>
          <button type="button" className={primary} onClick={() => show({ mode: 'renew', item })}>기한 갱신</button>
          <button type="button" className={secondary + ' text-red-700'} onClick={() => {
            if (window.confirm(`“${item.name}” 및 갱신 이력 ${item.history.length}건을 삭제할까요?`) &&
              commit(current => ({ ...current, items: replaceItem(current.items, item) }))) setOpenId('');
          }}>삭제</button>
        </div>
      </ExpiryCard>)}
    </div>}
  </>;
}
