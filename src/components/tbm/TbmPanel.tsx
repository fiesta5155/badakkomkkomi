import './tbm.css';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { ChevronDown, Download, Plus, Settings2, Upload } from 'lucide-react';
import { defaultTbmPresets, mergeTbmPresets, newTbmRecord, emptyTbmReuse, rememberTbmInputs, normalizeTbmDraft, signatureStatus, tbmAttendees, TBM_FIELDS, type TbmDraft, type TbmField, type TbmPhoto, type TbmRecord, type TbmVessel } from '../../services/tbmModel';
import { getTbmStorage, type TbmStorage } from '../../services/tbmStorage';
import { backupTbm, restoreTbm } from '../../services/tbmFiles';
import { TbmPresets } from './TbmPresets';
import { TbmEditor, TbmPhotoPreview } from './TbmEditor';

const secondary = 'tbm-secondary';
const primary = 'tbm-primary';

function RecordPhotos({ id, storage }: { id: string; storage: TbmStorage }) {
  const [photos, setPhotos] = useState<TbmPhoto[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    void storage.readTbmPhotos(id).then(value => { if (live) setPhotos(value); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [id, storage]);
  if (error) return <p role="alert">사진을 불러오지 못했습니다.</p>;
  return photos.length > 0 && <div className="grid grid-cols-2 gap-2">{photos.map((photo, i) => <figure className="min-w-0" key={i}>
    <TbmPhotoPreview photo={photo} /><figcaption className="break-words">{photo.caption}</figcaption>
  </figure>)}</div>;
}

export type TbmNavigation = { backToRecords: () => boolean };

export function TbmPanel({ uid, ref }: { uid: string | null; ref?: Ref<TbmNavigation> }) {
  const [storage] = useState(() => getTbmStorage(uid));
  const vesselKey = 'bada_tbm_vessel_v1' + (uid ? ':' + uid : '');
  const { listTbmRecords, readTbmPhotos, readTbmPresets, readTbmDraft, saveTbmDraft, saveTbmPresets,
    clearTbmDraft, saveTbmRecord, deleteTbmRecord, readTbmReuse, rememberTbmRecord } = storage;
  const [reuse, setReuse] = useState(emptyTbmReuse);
  const [saved, setSaved] = useState(false);
  const actionLock = useRef(false);
  const [vessel, setVessel] = useState<TbmVessel>(() => {
    try { return localStorage.getItem(vesselKey) === '103' ? '103' : '101'; } catch { return '101'; }
  });
  const [records, setRecords] = useState<TbmRecord[]>([]);
  const [presets, setPresets] = useState(defaultTbmPresets);
  const [editor, setEditor] = useState<TbmDraft | null>(null);
  const [pending, setPending] = useState<TbmDraft | null>(null);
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
    void Promise.all([listTbmRecords(), readTbmPresets(), readTbmDraft(), readTbmReuse()])
      .then(([rows, stored, draft, remembered]) => {
        if (!live) return;
        setRecords(rows);
        setReuse(remembered.people.length || Object.keys(remembered.places).length ? remembered :
          [...rows].sort((a, b) => a.date.localeCompare(b.date)).reduce(rememberTbmInputs, remembered));
        setPresets(mergeTbmPresets(stored));
        if (draft) setPending(draft);
        setLoaded(true);
      }).catch(() => { if (live) setError('TBM 자료를 열지 못했습니다. 저장공간을 확인해 주세요.'); });
    return () => { live = false; };
  }, [listTbmRecords, readTbmDraft, readTbmPresets, readTbmReuse]);

  const chooseVessel = (next: TbmVessel) => {
    setVessel(next);
    setExpanded({});
    try { localStorage.setItem(vesselKey, next); } catch { /* The current tab remains usable. */ }
  };
  const run = async (action: () => Promise<void>) => {
    if (actionLock.current) return false;
    actionLock.current = true;
    setBusy(true);
    setError('');
    setStatus('');
    try { await action(); return true; }
    catch (reason) { setError(reason instanceof Error ? reason.message : '작업을 완료하지 못했습니다.'); return false; }
    finally { actionLock.current = false; setBusy(false); }
  };
  const change = (next: TbmDraft) => {
    setEditor(next);
    setPending(next);
    setSaved(false);
    setError('');
    const write = saveTbmDraft(next);
    draftWrites.current = write;
    void write.then(() => {
      if (draftWrites.current === write) setSaved(true);
    }).catch(() => {
      if (draftWrites.current === write) setError('임시저장에 실패했습니다. 작성 내용을 유지하고 있습니다.');
    });
  };
  const openEditor = (next: TbmDraft) => {
    change(normalizeTbmDraft(next));
    setScreen('edit');
  };
  const backToRecords = () => {
    if (screen === 'list') return false;
    if (screen === 'presets') setScreen('list');
    else if (editor) void run(async () => {
      try { await saveTbmDraft(editor); }
      catch { throw Error('임시저장에 실패했습니다. 다시 시도해 주세요.'); }
      setScreen('list');
    });
    return true;
  };
  useImperativeHandle(ref, () => ({ backToRecords }));

  if (screen === 'presets') return <TbmPresets presets={presets} onBack={() => setScreen('list')} onSave={async next => {
    await saveTbmPresets(next);
    setPresets(next);
    setScreen('list');
  }} />;
  if (screen === 'edit' && editor) return <TbmEditor key={editor.record.id} draft={editor} presets={presets} reuse={reuse} busy={busy}
    error={error} saved={saved} onChange={change} onAdvance={next => run(async () => {
      try { await saveTbmDraft(next); setReuse(await rememberTbmRecord(next.record, reuse)); }
      catch { throw Error('임시저장에 실패했습니다. 다시 시도해 주세요.'); }
      setEditor(next);
      setPending(next);
      setSaved(true);
    })}
    onList={backToRecords}
    onDiscard={() => {
      if (window.confirm('작성 중인 내용을 삭제할까요?')) void run(async () => {
        await draftWrites.current.catch(() => {});
        await clearTbmDraft();
        setEditor(null);
        setPending(null);
        setScreen('list');
      });
    }}
    onSave={() => void run(async () => {
      await draftWrites.current.catch(() => {});
      await saveTbmRecord(editor.record, editor.photos);
      setReuse(await rememberTbmRecord(editor.record, reuse));
      setPending(null);
      setEditor(null);
      setScreen('list');
      setExpanded({});
      chooseVessel(editor.record.vessel);
      await reload();
    })} />;

  const visible = records.filter(r => r.vessel === vessel).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  return <section aria-label="TBM 실시 기록" aria-busy={busy} className="space-y-3">
    <div role="group" aria-label="실시 선박 선택" className="grid grid-cols-2 gap-2">
      {(['101', '103'] as const).map(id => <button key={id} type="button" aria-pressed={vessel === id} className={secondary + ' tbm-vessel'} onClick={() => chooseVessel(id)}>국립공원{id}호</button>)}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" disabled={!loaded || busy} className={primary} onClick={() => openEditor(pending ?? { record: newTbmRecord(vessel, new Date(), reuse), photos: [], editing: false, flowVersion: 2 })}>
        <Plus size={16} />{pending ? '작성 이어가기' : 'TBM 작성하기'}
      </button>
      <button type="button" disabled={!loaded || busy} className={secondary} onClick={() => setScreen('presets')}><Settings2 size={16} />프리셋 관리</button>
    </div>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {pending && <p className="break-words text-sm text-slate-600">작성 중 · 국립공원{pending.record.vessel}호 · {pending.record.task || 'TBM'}</p>}
    <p className="text-sm text-slate-600">실시 기록 {visible.length}건</p>
    {visible.map((record, i) => {
      const open = expanded[record.id] ?? i === 0;
      const people = tbmAttendees(record);
      const signed = people.filter(person => signatureStatus(record, person) === '서명 완료').length;
      return <article key={record.id} className="min-w-0 rounded-xl border border-[#d7dee6] bg-white">
        <button aria-expanded={open} type="button" className="flex min-h-11 w-full items-center gap-2 rounded-xl p-3 text-start hover:bg-[#f4f6f9]" onClick={() => setExpanded(old => ({ ...old, [record.id]: !open }))}>
          <span className="min-w-0 flex-1 break-words text-sm font-bold">{record.task}<span className="block text-xs font-normal text-slate-600">{record.date.replace('T', ' ')} · 국립공원{record.vessel}호{people.length ? ' · 서명 ' + signed + '/' + people.length : ''}</span></span>
          <ChevronDown size={16} className={open ? 'rotate-180' : ''} />
        </button>
        {open && <div className="space-y-2 px-3 pb-3 text-sm">
          <dl className="space-y-2">{Object.entries(TBM_FIELDS).map(([key, label]) => <div key={key}>
            <dt className="font-bold">{label}</dt>
            <dd className="whitespace-pre-wrap break-words text-slate-700">{record[key as TbmField] || '—'}</dd>
          </div>)}</dl>
          {record.place && <p>TBM 장소 · {record.place}</p>}
          {typeof record.assessment === 'boolean' && <p>위험성평가 · {record.assessment ? '실시' : '미실시'}</p>}
          {!!record.riskPairs?.length && <dl className="space-y-2">{record.riskPairs.map(p => <div key={p.id}>
            <dt className="font-semibold">{p.focus ? '★ ' : ''}{p.risk}</dt><dd className="whitespace-pre-wrap">{p.measure}</dd>
            {p.action && <dd>안전조치 · {p.action === 'done' ? '조치 완료' : '조치 전'}</dd>}
          </div>)}</dl>}
          {!!record.confirmed?.length && <div><h4 className="font-semibold">확인한 안전사항</h4>
            <ul className="list-disc ps-4">{record.confirmed.map((item, j) => <li className="break-words" key={j}>{item}</li>)}</ul>
          </div>}
          {record.confirmed === undefined && !!record.preset?.items.length && <details className="rounded-lg bg-[#f4f6f9] p-2">
            <summary className="cursor-pointer">당시 참고 안전사항</summary>
            <ul className="list-disc ps-4">{record.preset.items.map((item, j) => <li className="break-words" key={j}>{item.text}</li>)}</ul>
          </details>}
          {!!people.length && <ul>{people.map(person => <li className="flex items-center gap-2 border-t border-[#d7dee6] py-1" key={person.id}>
            <span className="min-w-0 flex-1 break-words">{person.position ? person.position + ' · ' : ''}{person.name}</span>
            <span className="text-xs">{signatureStatus(record, person)}</span>
            {signatureStatus(record, person) === '서명 완료' && <img src={person.signature?.image} alt={person.name + ' 서명'} className="h-10 w-20 object-contain" />}
          </li>)}</ul>}
          <RecordPhotos id={record.id} storage={storage} />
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
        <button type="button" disabled={!loaded || busy || !records.length} className={secondary} onClick={() => void run(() => backupTbm(storage))}><Download size={16} />기록 백업</button>
        <label className={secondary + ' relative cursor-pointer focus-within:ring-2 focus-within:ring-[#173552]'}><Upload size={16} />기록 복원
          <input className="absolute inset-0 w-full cursor-pointer opacity-0" aria-label="기록 복원" disabled={!loaded || busy} type="file" accept=".zip,application/zip" onChange={e => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (file) void run(async () => {
              const added = await restoreTbm(file, storage);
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
