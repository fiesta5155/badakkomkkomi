import { useEffect, useRef, useState } from 'react';
import { Camera, ChevronDown, Download, ImagePlus, Plus, Settings2, Upload, X } from 'lucide-react';
import { defaultTbmPresets, newTbmRecord, TBM_FIELDS, type TbmField, type TbmPhoto, type TbmRecord, type TbmVessel } from '../../services/tbmModel';
import { clearTbmDraft, deleteTbmRecord, listTbmRecords, readTbmDraft, readTbmPhotos, readTbmPresets, saveTbmDraft, saveTbmPresets, saveTbmRecord } from '../../services/tbmStorage';
import { backupTbm, prepareTbmPhoto, restoreTbm } from '../../services/tbmFiles';
import { TbmPresets } from './TbmPresets';

const vesselKey = 'bada_tbm_vessel_v1';
const labelClass = 'block min-w-0 space-y-1 text-sm font-bold';
const input = 'block min-h-11 w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-base font-normal';
const secondary = 'inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold hover:bg-sky-50 active:bg-sky-100 disabled:opacity-45';
const primary = 'inline-flex min-h-11 items-center justify-center gap-1 rounded-lg bg-[#00846c] px-3 text-sm font-bold text-white hover:bg-teal-800 active:bg-teal-900 disabled:opacity-45';
type Editor = { record: TbmRecord; photos: TbmPhoto[]; editing: boolean };
function Photo({ photo }: { photo: TbmPhoto }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(photo.blob);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo.blob]);
  return <img ref={image} alt={photo.caption || 'TBM 실시사진'} className="aspect-[4/3] w-full rounded-lg bg-slate-50 object-contain" />;
}

function RecordPhotos({ id }: { id: string }) {
  const [photos, setPhotos] = useState<TbmPhoto[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    void readTbmPhotos(id).then(value => { if (live) setPhotos(value); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [id]);
  if (error) return <p role="alert">사진을 불러오지 못했습니다.</p>;
  return photos.length > 0 && <div className="grid grid-cols-2 gap-2">{photos.map((photo, i) => <figure className="min-w-0" key={i}>
    <Photo photo={photo} /><figcaption className="break-words">{photo.caption}</figcaption>
  </figure>)}</div>;
}

export function TbmPanel() {
  const [vessel, setVessel] = useState<TbmVessel>(() => {
    try { return localStorage.getItem(vesselKey) === '103' ? '103' : '101'; } catch { return '101'; }
  });
  const [records, setRecords] = useState<TbmRecord[]>([]);
  const [presets, setPresets] = useState(defaultTbmPresets);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [pending, setPending] = useState<Editor | null>(null);
  const [screen, setScreen] = useState<'list' | 'edit' | 'presets'>('list');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const draftWrites = useRef<Promise<unknown>>(Promise.resolve());
  const reload = async () => setRecords(await listTbmRecords());
  useEffect(() => {
    let live = true;
    void Promise.all([listTbmRecords(), readTbmPresets(), readTbmDraft()])
      .then(([rows, stored, draft]) => {
        if (!live) return;
        setRecords(rows);
        if (stored) setPresets(stored);
        if (draft) setPending(draft);
        setLoaded(true);
      }).catch(() => { if (live) setError('TBM 자료를 열지 못했습니다. 저장공간을 확인해 주세요.'); });
    return () => { live = false; };
  }, []);

  const chooseVessel = (next: TbmVessel) => {
    setVessel(next);
    setExpanded({});
    try { localStorage.setItem(vesselKey, next); } catch { /* The current tab remains usable. */ }
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setStatus('');
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '작업을 완료하지 못했습니다.'); }
    finally { setBusy(false); }
  };
  const change = (next: Editor) => {
    setEditor(next);
    setPending(next);
    draftWrites.current = saveTbmDraft(next.record, next.photos, next.editing)
      .catch(() => setError('초안을 자동 저장하지 못했습니다. 이 화면에서 기록을 저장해 주세요.'));
  };
  const openEditor = (next: Editor) => {
    setError('');
    change(next);
    setScreen('edit');
  };
  const changeRecord = (patch: Partial<TbmRecord>) => {
    if (editor) change({ ...editor, record: { ...editor.record, ...patch } });
  };

  if (screen === 'presets') return <TbmPresets presets={presets} onBack={() => setScreen('list')} onSave={async next => {
    await saveTbmPresets(next);
    setPresets(next);
    setScreen('list');
  }} />;
  if (screen === 'edit' && editor) {
    const { record, photos } = editor;
    const addPhotos = (files: File[]) => run(async () => {
      const added = [...photos];
      for (const file of files.slice(0, 2 - photos.length)) added.push({ blob: await prepareTbmPhoto(file), caption: '' });
      change({ ...editor, photos: added });
    });
    return <form onSubmit={event => {
      event.preventDefault();
      void run(async () => {
        await draftWrites.current;
        await saveTbmRecord(record, photos);
        setPending(null);
        setEditor(null);
        setExpanded({});
        chooseVessel(record.vessel);
        await reload();
        setScreen('list');
      });
    }}>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <legend className="mb-2 text-base font-bold">{editor.editing ? 'TBM 수정' : 'TBM 작성'}</legend>
        <label className={labelClass}>실시 선박<select aria-label="실시 선박" className={input} value={record.vessel} onChange={e => changeRecord({ vessel: e.currentTarget.value as TbmVessel })}>
          <option value="101">국립공원101호</option><option value="103">국립공원103호</option>
        </select></label>
        <label className={labelClass}>실시 날짜 및 시간<input className={input} type="datetime-local" required value={record.date} onChange={e => changeRecord({ date: e.currentTarget.value })} /></label>
        <label className={labelClass}>작업 유형<select aria-label="작업 유형" className={input} value={record.preset?.id ?? ''} onChange={e => {
          const preset = presets.find(p => p.id === e.currentTarget.value);
          changeRecord({ preset: preset ? structuredClone(preset) : null, task: preset?.title ?? '' });
        }}>
          <option value="">직접 입력</option>
          {record.preset && !presets.some(p => p.id === record.preset?.id) && <option value={record.preset.id}>{record.preset.title}</option>}
          {presets.map(p => <option value={p.id} key={p.id}>{p.id === record.preset?.id ? record.preset.title : p.title}</option>)}
        </select></label>
        <label className={labelClass}>작업 유형명<input className={input} required maxLength={80} value={record.task} onChange={e => changeRecord({ task: e.currentTarget.value })} /></label>
        {Object.entries(TBM_FIELDS).map(([key, label]) => <label className={labelClass} key={key}>{label}
          {key === 'measures' && !!record.preset?.items.length && <span className="block whitespace-pre-wrap rounded-lg bg-sky-50 p-2 text-xs font-normal">{record.preset.items.map(item => '• ' + item.text).join('\n')}</span>}
          <textarea aria-label={label} className={input + ' resize-y py-2'} rows={2} required={key === 'work'} maxLength={4000} value={record[key as TbmField]} onChange={e => changeRecord({ [key]: e.currentTarget.value })} />
        </label>)}
        <div className="flex justify-between text-sm font-bold"><span>TBM 실시사진</span><span>{photos.length}/2</span></div>
        {photos.map((photo, i) => <div key={i} className="flex items-start gap-2 rounded-lg border border-slate-200 p-2">
          <div className="w-20 shrink-0"><Photo photo={photo} /></div>
          <label className={labelClass + ' flex-1'}>사진 {i + 1} 부제<input className={input} maxLength={120} value={photo.caption} onChange={e => change({ ...editor, photos: photos.map((p, j) => j === i ? { ...p, caption: e.currentTarget.value } : p) })} /></label>
          <button type="button" className="grid h-11 w-11 shrink-0 place-items-center" aria-label={'사진 ' + (i + 1) + ' 제거'} onClick={() => change({ ...editor, photos: photos.filter((_, j) => i !== j) })}><X size={17} /></button>
        </div>)}
        {photos.length < 2 && <div className="grid grid-cols-2 gap-2">
          {[false, true].map(camera => <label key={String(camera)} className={secondary + ' relative cursor-pointer focus-within:ring-2 focus-within:ring-sky-600'}>
            {camera ? <Camera size={16} /> : <ImagePlus size={16} />}{camera ? '카메라' : '사진 선택'}
            <input className="absolute inset-0 w-full cursor-pointer opacity-0" aria-label={camera ? '카메라' : '사진 선택'} type="file" accept="image/*" capture={camera ? 'environment' : undefined} multiple={!camera} onChange={e => {
              const files = Array.from(e.currentTarget.files ?? []);
              e.currentTarget.value = '';
              if (files.length) void addPhotos(files);
            }} />
          </label>)}
        </div>}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} onClick={() => void run(async () => { await draftWrites.current; setScreen('list'); })}>목록</button>
          <button type="button" className={secondary} onClick={() => {
            if (window.confirm('작성 중인 내용을 삭제할까요?')) void run(async () => {
              await draftWrites.current;
              await clearTbmDraft();
              setEditor(null); setPending(null); setScreen('list');
            });
          }}>작성 취소</button>
          <button type="submit" className={primary + ' flex-1'}>기록 저장</button>
        </div>
      </fieldset>
    </form>;
  }

  const visible = records.filter(r => r.vessel === vessel).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  return <section aria-label="TBM 실시 기록" aria-busy={busy} className="space-y-3">
    <div role="group" aria-label="실시 선박 선택" className="grid grid-cols-2 gap-2">
      {(['101', '103'] as const).map(id => <button key={id} type="button" aria-pressed={vessel === id} className={secondary + (vessel === id ? ' border-sky-400 bg-sky-50' : '')} onClick={() => chooseVessel(id)}>국립공원{id}호</button>)}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" disabled={!loaded || busy} className={primary} onClick={() => openEditor(pending ?? { record: newTbmRecord(vessel), photos: [], editing: false })}>
        <Plus size={16} />{pending ? '작성 이어가기' : 'TBM 작성하기'}
      </button>
      <button type="button" disabled={!loaded || busy} className={secondary} onClick={() => setScreen('presets')}><Settings2 size={16} />프리셋 관리</button>
    </div>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    <p className="text-sm text-slate-600">실시 기록 {visible.length}건</p>
    {visible.map((record, i) => {
      const open = expanded[record.id] ?? i === 0;
      return <article key={record.id} className="min-w-0 rounded-xl border border-sky-200 bg-white">
        <button aria-expanded={open} type="button" className="flex min-h-11 w-full items-center gap-2 rounded-xl p-3 text-start hover:bg-sky-50" onClick={() => setExpanded(old => ({ ...old, [record.id]: !open }))}>
          <span className="min-w-0 flex-1 break-words text-sm font-bold">{record.task}<span className="block text-xs font-normal text-slate-600">{record.date.replace('T', ' ')}</span></span>
          <ChevronDown size={16} className={open ? 'rotate-180' : ''} />
        </button>
        {open && <div className="space-y-2 px-3 pb-3 text-sm">
          <dl className="space-y-2">{Object.entries(TBM_FIELDS).map(([key, label]) => <div key={key}>
            <dt className="font-bold">{label}</dt>
            <dd className="whitespace-pre-wrap break-words text-slate-700">{record[key as TbmField] || '—'}</dd>
            {key === 'measures' && record.preset && <ul className="list-disc ps-4 text-slate-700">{record.preset.items.map((item, j) => <li className="break-words" key={j}>{item.text}</li>)}</ul>}
          </div>)}</dl>
          <RecordPhotos id={record.id} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} disabled={busy} onClick={() => void run(async () => {
              if (pending && pending.record.id !== record.id) throw Error('작성 중인 TBM을 먼저 저장하거나 취소해 주세요.');
              openEditor(pending ?? { record, photos: await readTbmPhotos(record.id), editing: true });
            })}>수정</button>
            <button type="button" className={secondary} disabled={busy} onClick={() => void run(async () => {
              const { downloadTbmPdf } = await import('../../services/tbmPdf');
              await downloadTbmPdf(record, await readTbmPhotos(record.id));
            })}>PDF 반출</button>
            <button type="button" className={secondary + ' text-rose-700'} disabled={busy} onClick={() => {
              if (window.confirm('이 TBM 기록을 삭제할까요?')) void run(async () => {
                await draftWrites.current;
                await deleteTbmRecord(record.id);
                if (pending?.record.id === record.id) setPending(null);
                await reload();
              });
            }}>삭제</button>
          </div>
        </div>}
      </article>;
    })}
    <details className="border-t border-slate-200 pt-1">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold">백업·복원</summary>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!loaded || busy || !records.length} className={secondary} onClick={() => void run(backupTbm)}><Download size={16} />기록 백업</button>
        <label className={secondary + ' relative cursor-pointer focus-within:ring-2 focus-within:ring-sky-600'}><Upload size={16} />기록 복원
          <input className="absolute inset-0 w-full cursor-pointer opacity-0" aria-label="기록 복원" disabled={!loaded || busy} type="file" accept=".zip,application/zip" onChange={e => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (file) void run(async () => {
              const added = await restoreTbm(file);
              await reload();
              setExpanded({});
              setStatus(added + '건을 복원했습니다. 기존 기록은 유지했습니다.');
            });
          }} />
        </label>
      </div>
      {status && <p role="status" className="mt-2 text-sm">{status}</p>}
    </details>
  </section>;
}
