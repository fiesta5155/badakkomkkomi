import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { defaultTbmPresets, type TbmPreset } from '../../services/tbmModel';

const input = 'tbm-input';
const icon = 'tbm-icon';
function moved<T>(rows: T[], index: number, step: number) {
  const next = [...rows];
  [next[index], next[index + step]] = [next[index + step], next[index]];
  return next;
}

export function TbmPresets({ presets, onSave, onBack }: {
  presets: TbmPreset[];
  onSave: (presets: TbmPreset[]) => Promise<void>;
  onBack: () => void;
}) {
  const [draft, setDraft] = useState(() => structuredClone(presets));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const update = (index: number, patch: Partial<TbmPreset>) =>
    setDraft(old => old.map((p, i) => i === index ? { ...p, ...patch } : p));
  const save = async () => {
    if (draft.some(p => !p.title.trim() || p.items.some(item => !item.text.trim()))) {
      setError('분류명과 안전사항을 입력해 주세요.');
      return;
    }
    setBusy(true);
    setError('');
    try { await onSave(draft); }
    catch { setError('프리셋을 저장하지 못했습니다. 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  };
  return <fieldset disabled={busy} className="min-w-0 space-y-3">
    <legend className="sr-only">안전사항 프리셋 관리</legend>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-bold">안전사항 프리셋</h3>
      <button type="button" className="min-h-11 px-2 text-sm" onClick={() => {
        if (window.confirm('편집 중인 프리셋을 기본값으로 바꿀까요?')) setDraft(defaultTbmPresets());
      }}>기본값 복원</button>
    </div>
    {draft.map((p, index) => <details key={p.id} className="rounded-xl border border-slate-200 p-2">
      <summary className="min-h-11 cursor-pointer break-words py-2 text-sm font-bold">{p.title || '새 분류'}</summary>
      <label className="block text-sm">분류명<input className={input} maxLength={80} value={p.title} onChange={e => update(index, { title: e.currentTarget.value })} /></label>
      <label className="block text-sm">안전사항 대제목<input className={input} maxLength={80} value={p.heading ?? ''} onChange={e => update(index, { heading: e.currentTarget.value })} /></label>
      <div className="flex justify-end">
        <button type="button" className={icon} aria-label="분류 위로" disabled={!index} onClick={() => setDraft(moved(draft, index, -1))}><ArrowUp size={16} /></button>
        <button type="button" className={icon} aria-label="분류 아래로" disabled={index === draft.length - 1} onClick={() => setDraft(moved(draft, index, 1))}><ArrowDown size={16} /></button>
        <button type="button" className={icon + ' text-rose-700'} aria-label="분류 삭제" onClick={() => setDraft(draft.filter(x => x.id !== p.id))}><Trash2 size={16} /></button>
      </div>
      {p.items.map((item, j) => <div key={j} className="border-t border-slate-200 pt-2">
        <label className="tbm-label">위험요인<textarea aria-label={'프리셋 위험요인 ' + (j + 1)} rows={2} maxLength={300} className={input + ' py-2'} value={item.risk ?? ''} onChange={e => update(index, { items: p.items.map((x, k) => k === j ? { ...x, risk: e.currentTarget.value, source: 'user' } : x) })} /></label>
        <label className="tbm-label">안전대책<textarea aria-label={'안전사항 ' + (j + 1)} rows={2} maxLength={300} className={input + ' py-2'} value={item.measure ?? item.text} onChange={e => update(index, { items: p.items.map((x, k) => k === j ? { ...x, text: e.currentTarget.value, measure: e.currentTarget.value, source: 'user' } : x) })} /></label>
        <div className="flex justify-end">
          <button type="button" className={icon} disabled={!j} aria-label="안전사항 위로" onClick={() => update(index, { items: moved(p.items, j, -1) })}><ArrowUp size={16} /></button>
          <button type="button" className={icon} disabled={j === p.items.length - 1} aria-label="안전사항 아래로" onClick={() => update(index, { items: moved(p.items, j, 1) })}><ArrowDown size={16} /></button>
          <button type="button" className={icon + ' text-rose-700'} aria-label="안전사항 삭제" onClick={() => update(index, { items: p.items.filter((_, k) => k !== j) })}><Trash2 size={16} /></button>
        </div>
      </div>)}
      <button type="button" className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-bold" disabled={p.items.length >= 30} onClick={() => update(index, { items: [...p.items, { text: '', source: 'user' }] })}><Plus size={16} />안전사항 추가</button>
    </details>)}
    <button type="button" className="min-h-11 px-2 text-sm font-bold" disabled={draft.length >= 30} onClick={() => setDraft([...draft, { id: crypto.randomUUID(), title: '', items: [] }])}>+ 분류 추가</button>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    <div className="grid grid-cols-[1fr_2fr] gap-2">
      <button type="button" className="tbm-secondary" onClick={onBack}>취소</button>
      <button type="button" className="tbm-primary" onClick={() => void save()}>프리셋 저장</button>
    </div>
  </fieldset>;
}
