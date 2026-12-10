import { useState } from 'react';
import { removeExpiryPresets, type Preset } from '../../services/vesselExpiry';
import { CategoryInput, FormActions, input, secondary, selectedTab } from './ExpiryControls';

export function ExpiryPresetEditor<Group extends string>({ presets, groups, category, defaults, formatList, onSave, onCancel }: {
  presets: Preset<Group>[]; groups: readonly Group[]; category: Group; defaults: () => Preset<Group>[];
  formatList: (rows: Preset<Group>[]) => string; onSave: (rows: Preset<Group>[], original: Preset<Group>[]) => void; onCancel: () => void;
}) {
  const [original] = useState(presets);
  const [rows, setRows] = useState(original);
  const [group, setGroup] = useState(category);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [feedback, setFeedback] = useState('');
  const [manualCopy, setManualCopy] = useState('');
  const visible = rows.filter(row => row.category === group);
  const cleanRows = () => rows.map(row => ({ ...row, name: row.name.trim() }));
  function update(id: string, patch: Partial<Preset<Group>>) {
    setRows(current => current.map(row => row.id === id ? { ...row, ...patch } : row));
  }
  function move(id: string, target: string) {
    setRows(current => {
      const a = current.findIndex(row => row.id === id);
      const b = current.findIndex(row => row.id === target);
      const next = [...current];
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });
  }
  function deleteSelected() {
    if (!window.confirm(`선택한 프리셋 ${selected.size}개를 목록에서 삭제할까요?`)) return;
    setRows(current => removeExpiryPresets(current, selected));
    setSelected(new Set());
    setSelecting(false);
  }
  async function copyList() {
    const text = formatList(cleanRows());
    try {
      await navigator.clipboard.writeText(text);
      setManualCopy('');
      setFeedback('선박·선원 프리셋 목록을 복사했습니다.');
    } catch {
      setManualCopy(text);
      setFeedback('자동 복사를 사용할 수 없습니다. 아래 목록을 직접 복사해 주세요.');
    }
  }
  return <form className="space-y-3" onSubmit={event => {
    event.preventDefault();
    if (!selecting && rows.every(row => row.name.trim())) onSave(cleanRows(), original);
  }}>
    <div className="flex flex-wrap gap-2">
      {groups.map(value => <button key={value} type="button" className={group === value ? selectedTab : secondary}
        aria-pressed={group === value} onClick={() => setGroup(value)}>{value}</button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={secondary} aria-pressed={selecting} onClick={() => {
        setSelecting(value => !value);
        setSelected(new Set());
      }}>{selecting ? '선택 끝내기' : '여러 항목 선택'}</button>
      {selecting && <button type="button" className={secondary + ' text-red-700'} disabled={!selected.size} onClick={deleteSelected}>
        선택 {selected.size}개 삭제
      </button>}
      <button type="button" className={secondary} onClick={() => {
        if (!window.confirm('이 목록을 최신 기본 프리셋으로 바꿀까요? 등록된 항목과 이력은 유지됩니다.')) return;
        setRows(defaults());
        setSelected(new Set());
        setSelecting(false);
      }}>기본값 복원</button>
      <button type="button" className={secondary} disabled={rows.some(row => !row.name.trim())} onClick={() => void copyList()}>전체 목록 복사</button>
    </div>
    {feedback && <p role="status" className="text-sm text-slate-600">{feedback}</p>}
    {manualCopy && <textarea aria-label="복사할 프리셋 목록" readOnly rows={5} className={input} value={manualCopy} onFocus={event => event.currentTarget.select()} />}
    <div className="space-y-2">
      {visible.length === 0 && <p className="text-sm text-slate-600">이 분류에 프리셋이 없습니다.</p>}
      {visible.map((row, index) => <div key={row.id} className="rounded-lg border border-slate-200 p-2">
        {selecting ? <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={selected.has(row.id)} onChange={event => {
            const next = new Set(selected);
            if (event.currentTarget.checked) next.add(row.id); else next.delete(row.id);
            setSelected(next);
          }} />{row.name || '이름 미입력'}
        </label> : <>
          <label className="text-sm">항목명<input required maxLength={120} className={input} value={row.name} onChange={event => update(row.id, { name: event.currentTarget.value })} /></label>
          <div className="mt-1 flex flex-wrap items-end gap-1">
            <CategoryInput groups={groups} category={row.category} onChange={value => update(row.id, { category: value })} />
            <button type="button" className={secondary} disabled={!index} onClick={() => move(row.id, visible[index - 1].id)}>위로</button>
            <button type="button" className={secondary} disabled={index === visible.length - 1} onClick={() => move(row.id, visible[index + 1].id)}>아래로</button>
            <button type="button" className={secondary} onClick={() => setRows(current => removeExpiryPresets(current, new Set([row.id])))}>삭제</button>
          </div>
        </>}
      </div>)}
    </div>
    <div className="flex flex-wrap justify-between gap-2">
      <button type="button" className={secondary} disabled={selecting} onClick={() =>
        setRows(current => [...current, { id: crypto.randomUUID(), name: '', category: group }])}>프리셋 추가</button>
      <FormActions onCancel={onCancel} disabled={selecting || rows.some(row => !row.name.trim())}>저장</FormActions>
    </div>
  </form>;
}
