import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Camera, Check, ChevronDown, ImagePlus, Plus, Star, X } from 'lucide-react';
import { normalizeTbmDraft, patchTbmRecord, signatureStatus, tbmAttendees, tbmDateValid, TBM_FIELDS, type TbmAttendee, type TbmDraft, type TbmField, type TbmPhoto, type TbmPreset, type TbmRecord, type TbmReuse, type TbmRiskPair, type TbmVessel } from '../../services/tbmModel';
import { tbmCommon } from '../../services/tbmDefaults';
import { prepareTbmPhoto } from '../../services/tbmFiles';
import { TbmSignature } from './TbmSignature';
import { TBM_PHOTO_CAPTIONS, TBM_PDF_PHOTO } from '../../services/tbmPdfLayout';

const titles = ['실시개요', '위험요인 및 안전대책', '참석자 및 서명', '실시사진'];
function resizeArea(element: HTMLTextAreaElement | null) {
  if (element) { element.style.height = 'auto'; element.style.height = element.scrollHeight + 2 + 'px'; }
}

export function TbmPhotoPreview({ photo }: { photo: TbmPhoto }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(photo.blob);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo.blob]);
  return <img ref={image} alt={photo.caption || 'TBM 실시사진'} style={{ aspectRatio: TBM_PDF_PHOTO.width / TBM_PDF_PHOTO.height }} className="w-full rounded-lg bg-[#f4f6f9] object-cover object-center" />;
}

function TextField({ field, record, onChange }: { field: TbmField; record: TbmRecord; onChange: (patch: Partial<TbmRecord>) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const resize = () => { element.style.height = 'auto'; element.style.height = element.scrollHeight + 2 + 'px'; };
    resize(); window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [record, field]);
  return <label className="tbm-label">{field === 'notes' ? '추가 논의 및 조치사항' : TBM_FIELDS[field]}
    <textarea ref={ref} aria-label={TBM_FIELDS[field]} className="tbm-input py-2" rows={2} maxLength={4000} required={field === 'work'} value={record[field]} onChange={e => onChange({ [field]: e.currentTarget.value })} />
  </label>;
}

function invalidStep(record: TbmRecord, step: number) {
  if (step === 0 && !tbmDateValid(record.date)) return '실시 날짜 및 시간을 확인해 주세요.';
  if (step === 0 && (!record.task.trim() || !record.work.trim())) return '작업 유형과 작업내용을 입력해 주세요.';
  if (step === 2 && tbmAttendees(record).some(p => !p.name.trim())) return '참석자 이름을 입력하거나 빈 항목을 제거해 주세요.';
  return '';
}

export function TbmEditor({ draft: originalDraft, presets, reuse, busy, error, saved, onChange, onAdvance, onList, onDiscard, onSave }: {
  draft: TbmDraft; presets: TbmPreset[]; reuse: TbmReuse; busy: boolean; error: string; saved: boolean;
  onChange: (draft: TbmDraft) => void; onAdvance: (draft: TbmDraft) => Promise<boolean>;
  onList: () => void; onDiscard: () => void; onSave: () => void;
}) {
  const draft = normalizeTbmDraft(originalDraft);
  const { record, photos } = draft;
  const step = draft.step ?? 0, done = draft.completed ?? [];
  const attendees = tbmAttendees(record), pairs = record.riskPairs ?? [];
  const signed = attendees.filter(p => signatureStatus(record, p) === '서명 완료').length;
  const [invalid, setInvalid] = useState('');
  const [signerId, setSignerId] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const headings = useRef<(HTMLButtonElement | null)[]>([]);
  const scrollTo = useRef<number | null>(null);
  const root = useRef<HTMLElement>(null);
  const signer = attendees.find(p => p.id === signerId && p.name.trim());
  const locked = busy || processing;
  useEffect(() => {
    const resize = () => root.current?.querySelectorAll<HTMLTextAreaElement>('textarea.tbm-input').forEach(resizeArea);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  useLayoutEffect(() => {
    if (scrollTo.current !== step) return;
    scrollTo.current = null;
    headings.current[step]?.focus({ preventScroll: true });
    headings.current[step]?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [step]);
  const patch = (changes: Partial<TbmRecord>) => onChange({ ...draft, completed: done.filter(i => i !== step), record: patchTbmRecord(record, changes) });
  const updatePeople = (people: TbmAttendee[]) => patch({ people, attendees: people.map(p => p.name).join(', ') });
  const updatePair = (id: string, changes: Partial<TbmRiskPair>) => patch({ riskPairs: pairs.map(p => p.id === id ? { ...p, ...changes } : p) });
  const addPair = (risk = '', measure = '') => {
    if (pairs.length >= 30 || (measure && pairs.some(p => p.risk.trim() === risk.trim() && p.measure.trim() === measure.trim()))) return;
    patch({ riskPairs: [...pairs, { id: crypto.randomUUID(), risk, measure, focus: false, action: null }] });
  };
  const next = async () => {
    const problem = invalidStep(record, step); setInvalid(problem); if (problem) return;
    scrollTo.current = step + 1;
    if (!await onAdvance({ ...draft, step: step + 1, completed: [...new Set([...done, step])] })) scrollTo.current = null;
  };
  const jump = (target: number) => { setInvalid(''); scrollTo.current = target; onChange({ ...draft, step: target }); };
  const confirmed = record.confirmed ?? [];
  const reference = (title: string, items: readonly string[]) => <details className="rounded-lg bg-[#f4f6f9] px-3 py-1">
    <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">{title}</summary>
    {items.map((item, i) => <label key={i} className="flex min-h-11 items-start gap-2 py-2 text-sm leading-relaxed"><input type="checkbox" className="mt-1 size-4 shrink-0 accent-[#173552]" checked={confirmed.includes(item)} onChange={e => patch({ confirmed: e.currentTarget.checked ? [...confirmed, item] : confirmed.filter(t => t !== item) })} />{item}</label>)}
  </details>;
  const summaries = [record.date.replace('T', ' ') + ' · ' + record.task, pairs.length + '개 위험·대책', signed + '/' + attendees.length + '명 서명', photos.length + '장'];
  const panels = [
    () => <>
      <div className="tbm-two-column">
        <label className="tbm-label">실시일자<input className="tbm-input" type="date" value={record.date.split('T')[0]} onChange={e => patch({ date: e.currentTarget.value + 'T' + (record.date.split('T')[1] ?? '') })} /></label>
        <label className="tbm-label">실시시간<input className="tbm-input" type="time" value={record.date.split('T')[1] ?? ''} onChange={e => patch({ date: record.date.split('T')[0] + 'T' + e.currentTarget.value })} /></label>
        <label className="tbm-label">선박<select className="tbm-input" value={record.vessel} onChange={e => { const vessel = e.currentTarget.value as TbmVessel; patch({ vessel, place: reuse.places[vessel] ?? '' }); }}><option value="101">국립공원101호</option><option value="103">국립공원103호</option></select></label>
        <label className="tbm-label">TBM 장소<input className="tbm-input" maxLength={200} value={record.place ?? ''} onChange={e => patch({ place: e.currentTarget.value })} /></label>
        <label className="tbm-label">작업 유형<select aria-label="작업 유형" className="tbm-input" value={record.preset?.id ?? ''} onChange={e => { const preset = presets.find(p => p.id === e.currentTarget.value); patch({ preset: preset ? structuredClone(preset) : null, task: preset?.title ?? record.task }); }}>
          <option value="">직접 입력</option>
          {record.preset && !presets.some(p => p.id === record.preset?.id) && <option value={record.preset.id}>{record.preset.title}</option>}
          {presets.map(p => <option value={p.id} key={p.id}>{p.id === record.preset?.id ? record.preset.title : p.title}</option>)}
        </select></label>
        <label className="tbm-label">작업명<input className="tbm-input" maxLength={80} value={record.task} onChange={e => patch({ task: e.currentTarget.value })} /></label>
      </div>
      <TextField field="work" record={record} onChange={patch} />
    </>,
    () => <>
      <label className="tbm-label">위험성평가 실시 여부<select className="tbm-input" value={record.assessment === true ? 'yes' : record.assessment === false ? 'no' : ''} onChange={e => patch({ assessment: e.currentTarget.value === '' ? null : e.currentTarget.value === 'yes' })}><option value="">미선택</option><option value="yes">실시</option><option value="no">미실시</option></select></label>
      {!!record.preset?.items.length && <details className="rounded-lg bg-[#f4f6f9] px-3"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">작업 프리셋에서 안전대책 추가</summary>{record.preset.items.map((item, i) => <button key={i} type="button" disabled={pairs.length >= 30} className="tbm-secondary mb-2 w-full text-start" onClick={() => addPair(item.risk ?? '', item.measure ?? item.text)}>{item.measure ?? item.text}<Plus size={16} className="shrink-0" /></button>)}</details>}
      {pairs.map((p, i) => <div key={p.id} className="space-y-2 rounded-lg border border-[#d7dee6] p-2">
        <div className="flex items-center justify-between gap-2"><strong className="text-sm">위험·대책 {i + 1}</strong><div className="flex gap-1">
          <button type="button" className="tbm-secondary" aria-label={'위험 ' + (i + 1) + ' 중점 지정'} aria-pressed={!!p.focus} onClick={() => updatePair(p.id, { focus: !p.focus })}><Star size={16} fill={p.focus ? 'currentColor' : 'none'} />중점</button>
          <button type="button" className="tbm-icon" aria-label={'위험 ' + (i + 1) + ' 삭제'} onClick={() => patch({ riskPairs: pairs.filter(x => x.id !== p.id) })}><X size={16} /></button>
        </div></div>
        <label className="tbm-label">위험요인<textarea ref={resizeArea} onInput={e => resizeArea(e.currentTarget)} className="tbm-input" rows={2} maxLength={1000} value={p.risk} onChange={e => updatePair(p.id, { risk: e.currentTarget.value })} /></label>
        <label className="tbm-label">안전대책<textarea ref={resizeArea} onInput={e => resizeArea(e.currentTarget)} className="tbm-input" rows={2} maxLength={1000} value={p.measure} onChange={e => updatePair(p.id, { measure: e.currentTarget.value })} /></label>
        <label className="tbm-label">안전조치 확인<select className="tbm-input" value={p.action ?? ''} onChange={e => updatePair(p.id, { action: (e.currentTarget.value || null) as TbmRiskPair['action'] })}><option value="">미선택</option><option value="pending">조치 전</option><option value="done">조치 완료</option></select></label>
      </div>)}
      <button type="button" className="tbm-secondary" disabled={pairs.length >= 30} onClick={() => addPair()}><Plus size={16} />위험·대책 추가</button>
      {(record.risks || record.measures) && <details open><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">기존 자유입력 내용</summary><TextField field="risks" record={record} onChange={patch} /><TextField field="measures" record={record} onChange={patch} /></details>}
      {reference('공통 안전사항 · 협의 항목', tbmCommon)}
      {!!confirmed.filter(t => !tbmCommon.includes(t)).length && reference('이전에 확인한 협의사항', confirmed.filter(t => !tbmCommon.includes(t)))}
      <details open={!!record.notes}><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">추가 논의 및 조치사항</summary><TextField field="notes" record={record} onChange={patch} /></details>
    </>,
    () => <>
      {!!reuse.people.length && <details><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">기억된 참석자에서 선택</summary><div className="flex flex-wrap gap-2">{reuse.people.map((person, i) => <button key={i} type="button" className="tbm-secondary" disabled={attendees.length >= 100 || attendees.some(p => p.name === person.name && (p.position ?? '') === person.position)} onClick={() => updatePeople([...attendees, { id: crypto.randomUUID(), ...person }])}>{person.position} {person.name} 추가</button>)}</div></details>}
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{signed}/{attendees.length}명 서명 완료</p><button type="button" className="tbm-secondary" disabled={attendees.length >= 100} onClick={() => updatePeople([...attendees, { id: crypto.randomUUID(), name: '', position: '' }])}><Plus size={16} />참석자 추가</button></div>
      {attendees.map((person, i) => <div className="space-y-2 rounded-lg border border-[#d7dee6] p-2" key={person.id}>
        <div className="tbm-two-column">
          <label className="tbm-label">직책<input className="tbm-input" maxLength={80} value={person.position ?? ''} onChange={e => updatePeople(attendees.map(p => p.id === person.id ? { ...p, position: e.currentTarget.value } : p))} /></label>
          <label className="tbm-label">성명<input className="tbm-input" aria-label={'참석자 ' + (i + 1)} maxLength={80} value={person.name} onChange={e => updatePeople(attendees.map(p => p.id === person.id ? { ...p, name: e.currentTarget.value } : p))} /></label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-1"><span className="text-xs">{signatureStatus(record, person)}</span>
          {signatureStatus(record, person) === '서명 완료' && <img className="h-10 w-20 object-contain" src={person.signature?.image} alt={person.name + ' 서명'} />}
        </div><div className="flex flex-wrap gap-1">
          {[-1, 1].map(direction => <button key={direction} type="button" className="tbm-icon" disabled={!attendees[i + direction]} aria-label={direction < 0 ? '참석자 위로' : '참석자 아래로'} onClick={() => { const reordered = [...attendees]; [reordered[i], reordered[i + direction]] = [reordered[i + direction], reordered[i]]; updatePeople(reordered); }}>{direction < 0 ? <ArrowUp size={16} /> : <ArrowDown size={16} />}</button>)}
          <button type="button" className="tbm-icon" aria-label={'참석자 ' + (i + 1) + ' 제거'} onClick={() => updatePeople(attendees.filter(p => p.id !== person.id))}><X size={16} /></button>
          <button type="button" className="tbm-secondary" disabled={!person.name.trim()} onClick={() => setSignerId(person.id)}>{person.signature ? '다시 서명' : '서명하기'}</button>
        </div></div>
      </div>)}
    </>,
    () => <>
      <p className="text-right text-sm" aria-label="등록 사진 수">{photos.length}/2</p>
      <div className="tbm-photo-columns">{photos.map((photo, i) => <div key={i} className="min-w-0 space-y-2">
        <TbmPhotoPreview photo={photo} />
        <label className="tbm-label">사진 {i + 1} 부제<input className="tbm-input" maxLength={120} placeholder={TBM_PHOTO_CAPTIONS[i]} value={photo.caption} onChange={e => { const caption = e.currentTarget.value; onChange({ ...draft, photos: photos.map((p, j) => j === i ? { ...p, caption } : p), completed: done.filter(x => x !== 3) }); }} /></label>
        <button type="button" className="tbm-secondary" aria-label={'사진 ' + (i + 1) + ' 제거'} onClick={() => onChange({ ...draft, photos: photos.filter((_, j) => j !== i), completed: done.filter(x => x !== 3) })}><X size={16} />제거</button>
      </div>)}</div>
      {photos.length < 2 && <div className="tbm-two-column">{[false, true].map(camera => <label key={String(camera)} className="tbm-secondary relative cursor-pointer focus-within:ring-2">{camera ? <Camera size={16} /> : <ImagePlus size={16} />}{camera ? '카메라' : '사진 선택'}<input className="absolute inset-0 w-full cursor-pointer opacity-0" aria-label={camera ? '카메라' : '사진 선택'} type="file" accept="image/*" capture={camera ? 'environment' : undefined} multiple={!camera} onChange={e => {
        const files = Array.from(e.currentTarget.files ?? []); e.currentTarget.value = ''; if (!files.length) return;
        setProcessing(true); setPhotoError('');
        void (async () => {
          try { const added = [...photos]; for (const file of files.slice(0, 2 - photos.length)) added.push({ blob: await prepareTbmPhoto(file), caption: TBM_PHOTO_CAPTIONS[added.length] ?? '' }); onChange({ ...draft, photos: added, completed: done.filter(i => i !== 3) }); }
          catch (reason) { setPhotoError(reason instanceof Error ? reason.message : '사진을 열지 못했습니다.'); }
          finally { setProcessing(false); }
        })();
      }} /></label>)}</div>}
      {photoError && <p role="alert" className="text-sm text-rose-700">{photoError}</p>}
      <p className="text-sm text-slate-600">{record.date.replace('T', ' ')} · {record.task} · {signed}/{attendees.length}명 서명</p>
    </>,
  ];
  return <section ref={root} aria-label="TBM 작성" aria-busy={locked} className="space-y-2">
    <h3 className="font-semibold">{draft.editing ? 'TBM 수정' : 'TBM 작성'}</h3>
    <div className="flex items-center gap-2 text-xs text-slate-700"><progress className="h-1 min-w-0 flex-1 accent-[#173552]" max={4} value={done.length} aria-label="작성 단계 진행률" /><span>{done.length} / 4 단계 완료</span></div>
    <fieldset disabled={locked || !!signer} className="min-w-0 space-y-2">
      {panels.map((render, i) => <div key={titles[i]} className={'overflow-hidden rounded-lg border ' + (step === i ? 'border-[#173552]' : 'border-[#d7dee6]')}>
        <h4><button ref={el => { headings.current[i] = el; }} type="button" aria-controls={'tbm-step-' + i} aria-expanded={step === i} className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-start text-sm active:bg-[#f4f6f9]" onClick={() => jump(i)}><span className="grid size-5 shrink-0 place-items-center text-xs font-semibold">{done.includes(i) ? <Check size={17} /> : i + 1}</span><span className="min-w-0 flex-1 font-semibold">{titles[i]}{step !== i && done.includes(i) && <span className="block break-words text-xs font-normal text-slate-600">{summaries[i]}</span>}</span><ChevronDown size={16} className={'shrink-0 ' + (step === i ? 'rotate-180' : '')} /></button></h4>
        {step === i && <div id={'tbm-step-' + i} className="tbm-step space-y-3 border-t border-[#d7dee6] p-3">{render()}{invalid && <p role="alert" className="text-sm text-rose-700">{invalid}</p>}{step < 3 ? <button type="button" className="tbm-primary w-full" onClick={() => void next()}>저장 후 다음</button> : <button type="button" className="tbm-primary w-full" onClick={() => { const missing = [0, 2].find(i => invalidStep(record, i)); if (missing === undefined) onSave(); else { jump(missing); setInvalid(invalidStep(record, missing)); } }}>기록 저장</button>}</div>}
      </div>)}
      <div className="flex flex-wrap gap-2"><button type="button" className="tbm-secondary" onClick={onList}>목록</button><button type="button" className="tbm-secondary" onClick={onDiscard}>작성 취소</button></div>
    </fieldset>
    {error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : <p role="status" className="text-xs text-slate-600">{saved ? '임시저장 완료' : '임시저장 중…'}</p>}
    {signer && <TbmSignature name={signer.name} onCancel={() => setSignerId(null)} onSave={image => { const revision = record.revision ?? crypto.randomUUID(); const people = attendees.map(p => p.id === signer.id ? { ...p, signature: { image, revision } } : p); patch({ people, revision }); setSignerId(null); }} />}
  </section>;
}
