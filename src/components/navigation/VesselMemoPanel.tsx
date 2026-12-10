import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Camera, ChevronRight, ImagePlus, Plus, Search, X } from 'lucide-react';
import { prepareTbmPhoto } from '../../services/tbmFiles';
import { categories, expiryDateLabel as dateLabel, type Category, type Vessel } from '../../services/vesselExpiry';
import {
  changeVesselMemo, completeVesselMemo, editMemoAction, filterVesselMemos, memoPhotoCount, memoStatuses, memoStatusLabels,
  memoTextLimit, memoTitleLimit, type MemoAction, type MemoActionFields, type MemoFilter, type MemoOriginal, type MemoStatus, type VesselMemo,
} from '../../services/vesselMemo';
import { deleteVesselMemo, readVesselMemos, saveVesselMemo } from '../../services/vesselMemoStorage';
import { confirmSearchAction } from '../notebook/searchConfirmation';
import { CategoryInput, FormActions, input, primary, secondary } from './ExpiryControls';
import type { VesselPage } from './helmNavigation';

const statusTone: Record<MemoStatus, string> = { note: 'text-slate-600', needed: 'text-amber-800', done: 'text-green-800' };
const errorMessage = (error: unknown) => error instanceof Error ? error.message : '정비·관리 메모를 처리하지 못했습니다.';

function MemoImage({ blob, alt, className }: { blob: Blob; alt: string; className: string }) {
  const image = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const element = image.current;
    if (!element) return;
    const url = URL.createObjectURL(blob);
    element.src = url;
    return () => { element.removeAttribute('src'); URL.revokeObjectURL(url); };
  }, [blob]);
  return <img ref={image} alt={alt} className={className} />;
}

function MemoPhotoDialog({ photo, title, onClose }: { photo: Blob; title: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} aria-label={title} className="bada-modal-dialog fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-auto rounded-xl border border-slate-200 bg-white p-2 text-[#173552]"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="flex items-center justify-between gap-2">
      <p className="px-2 text-sm font-semibold">{title}</p>
      <button type="button" aria-label="사진 닫기" className="grid size-11 place-items-center" onClick={onClose}><X size={20} aria-hidden="true" /></button>
    </div>
    <MemoImage blob={photo} alt={title} className="block max-h-[75dvh] w-full object-contain" />
  </dialog>;
}

function MemoPhotos({ title, photos, onRemove }: { title: string; photos: Blob[]; onRemove?: (index: number) => void }) {
  const [expanded, setExpanded] = useState<number | null>(null);
  if (!photos.length) return null;
  return <div className="space-y-1.5">
    <p className="text-sm font-semibold">{title}</p>
    <ul className="grid grid-cols-3 gap-2">{photos.map((photo, index) => <li key={index} className="min-w-0">
      <button type="button" className="block w-full overflow-hidden rounded-lg border border-slate-200"
        aria-label={`${title} ${index + 1} 확대`} onClick={() => setExpanded(index)}>
        <MemoImage blob={photo} alt="" className="aspect-square w-full bg-slate-50 object-contain" />
      </button>
      {onRemove && <button type="button" className="min-h-11 w-full text-sm text-red-700" aria-label={`${title} ${index + 1} 삭제`}
        onClick={() => onRemove(index)}>삭제</button>}
    </li>)}</ul>
    {expanded !== null && photos[expanded] && <MemoPhotoDialog photo={photos[expanded]}
      title={`${title} ${expanded + 1}`} onClose={() => setExpanded(null)} />}
  </div>;
}

function PhotoInputs({ title, photos, onChange, onBusy, onError }: {
  title: string; photos: Blob[]; onChange: (photos: Blob[]) => void; onBusy: (busy: boolean) => void; onError: (message: string) => void;
}) {
  async function add(files: File[]) {
    if (files.length > memoPhotoCount - photos.length) {
      onError('최초 확인사진과 조치 후 사진은 각각 최대 3장입니다.');
      return;
    }
    onBusy(true);
    onError('');
    try {
      const next = [...photos];
      for (const file of files) next.push(await prepareTbmPhoto(file));
      onChange(next);
    } catch (error) { onError(errorMessage(error)); }
    finally { onBusy(false); }
  }
  return <div className="grid gap-1.5">
    <MemoPhotos title={title} photos={photos} onRemove={index => onChange(photos.filter((_, i) => i !== index))} />
    {photos.length < memoPhotoCount && <div role="group" aria-label={title} className="flex flex-wrap gap-2">
      {([true, false] as const).map(camera => <label key={String(camera)}
        className={secondary + ' relative inline-flex cursor-pointer items-center gap-1 focus-within:outline'}>
        {camera ? <Camera size={16} aria-hidden="true" /> : <ImagePlus size={16} aria-hidden="true" />}
        {camera ? '카메라' : '사진 선택'}
        <input type="file" accept="image/*" multiple={!camera} capture={camera ? 'environment' : undefined}
          aria-label={`${title} ${camera ? '카메라' : '사진 선택'}`} className="absolute inset-0 w-full cursor-pointer opacity-0"
          onChange={event => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            if (files.length) void add(files);
          }} />
      </label>)}
    </div>}
  </div>;
}

function ActionFields({ today, current }: { today: string; current?: MemoAction }) {
  return <>
    <label className="text-sm font-semibold">조치일<input name="actionDate" type="date" required defaultValue={current?.date ?? today} className={input} /></label>
    <label className="text-sm font-semibold">조치 결과<textarea name="result" rows={4} maxLength={memoTextLimit} defaultValue={current?.result ?? ''} className={input} /></label>
  </>;
}

const readAction = (fields: FormData, photos: Blob[]): MemoActionFields => ({
  date: String(fields.get('actionDate') ?? ''), result: String(fields.get('result') ?? '').trim(), photos,
});

function MemoForm({ memo, today, busy, onSave, onCancel, onError }: {
  memo?: VesselMemo; today: string; busy: boolean;
  onSave: (fields: MemoOriginal, status: MemoStatus, action?: MemoActionFields) => void;
  onCancel: () => void; onError: (message: string) => void;
}) {
  const [category, setCategory] = useState<Category>(memo?.category ?? '공통');
  const [status, setStatus] = useState<MemoStatus>('note');
  const [photos, setPhotos] = useState(memo?.photos ?? []);
  const [actionPhotos, setActionPhotos] = useState<Blob[]>([]);
  const [processing, setProcessing] = useState(false);
  return <form onSubmit={event => {
    event.preventDefault();
    if (processing || busy) return;
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get('title')).trim();
    if (!title) { onError('제목을 입력해 주세요.'); return; }
    onSave({
      date: String(fields.get('date')), category, title, content: String(fields.get('content')).trim(), photos,
    }, status, !memo && status === 'done' ? readAction(fields, actionPhotos) : undefined);
  }}>
    <fieldset disabled={busy || processing} className="grid min-w-0 gap-3">
      <div className="grid gap-2 min-[370px]:grid-cols-2">
        <label className="min-w-0 text-sm font-semibold">작성일<input name="date" type="date" required defaultValue={memo?.date ?? today} className={input} /></label>
        <CategoryInput groups={categories} category={category} onChange={setCategory} />
      </div>
      <label className="text-sm font-semibold">제목<input name="title" required maxLength={memoTitleLimit} defaultValue={memo?.title ?? ''} className={input} /></label>
      <label className="text-sm font-semibold">내용<textarea name="content" rows={4} maxLength={memoTextLimit} defaultValue={memo?.content ?? ''} className={input} /></label>
      {!memo && <label className="text-sm font-semibold">관리 상태
        <select className={input} value={status} onChange={event => setStatus(event.currentTarget.value as MemoStatus)}>
          {memoStatuses.map(value => <option key={value} value={value}>{memoStatusLabels[value]}</option>)}
        </select>
      </label>}
      <PhotoInputs title="최초 확인사진" photos={photos} onChange={setPhotos} onBusy={setProcessing} onError={onError} />
      {!memo && status === 'done' && <div className="grid gap-3 border-t border-slate-200 pt-3">
        <ActionFields today={today} />
        <PhotoInputs title="조치 후 사진" photos={actionPhotos} onChange={setActionPhotos} onBusy={setProcessing} onError={onError} />
      </div>}
      <FormActions onCancel={onCancel}>저장</FormActions>
    </fieldset>
    {processing && <p role="status" className="mt-2 text-sm text-slate-600">사진 처리 중…</p>}
  </form>;
}

function ActionForm({ today, current, busy, onSave, onCancel, onError }: {
  today: string; current?: MemoAction; busy: boolean; onSave: (action: MemoActionFields) => void;
  onCancel: () => void; onError: (message: string) => void;
}) {
  const [photos, setPhotos] = useState(current?.photos ?? []);
  const [processing, setProcessing] = useState(false);
  return <form onSubmit={event => {
    event.preventDefault();
    if (!busy && !processing) onSave(readAction(new FormData(event.currentTarget), photos));
  }}>
    <fieldset disabled={busy || processing} className="grid min-w-0 gap-3">
      <ActionFields today={today} current={current} />
      <PhotoInputs title="조치 후 사진" photos={photos} onChange={setPhotos} onBusy={setProcessing} onError={onError} />
      <FormActions onCancel={onCancel}>{current ? '저장' : '조치 완료'}</FormActions>
    </fieldset>
    {processing && <p role="status" className="mt-2 text-sm text-slate-600">사진 처리 중…</p>}
  </form>;
}

function MemoDetail({ memo, busy, onEdit, onAction, onStatus, onDelete }: {
  memo: VesselMemo; busy: boolean; onEdit: () => void; onAction: (id?: string) => void;
  onStatus: (status: MemoStatus) => void; onDelete: () => void;
}) {
  return <article className="space-y-4">
    <div>
      <h3 className="break-words font-bold">{memo.title}</h3>
      <p className="text-sm text-slate-600">{dateLabel(memo.date)} · {memo.category} · <strong className={statusTone[memo.status]}>{memoStatusLabels[memo.status]}</strong></p>
    </div>
    {memo.content && <section>
      <h4 className="text-sm font-bold">최초 확인사항</h4>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm">{memo.content}</p>
    </section>}
    <MemoPhotos title="최초 확인사진" photos={memo.photos} />
    <fieldset disabled={busy} className="flex min-w-0 flex-wrap gap-2">
      <button type="button" className={secondary} onClick={onEdit}>최초 기록 수정</button>
      {memo.status === 'needed' && <button type="button" className={primary} onClick={() => onAction()}>조치 완료</button>}
      {memo.status !== 'needed' && <button type="button" className={secondary} onClick={() => onStatus('needed')}>조치 필요로 변경</button>}
      {memo.status !== 'note' && <button type="button" className={secondary} onClick={() => onStatus('note')}>일반 메모로 변경</button>}
    </fieldset>
    {memo.actions.toReversed().map(action => <section key={action.id} className="space-y-2 border-t border-slate-200 pt-3">
      <h4 className="text-sm font-bold">조치 결과</h4>
      <p className="text-sm text-slate-600">{dateLabel(action.date)}</p>
      {action.result && <p className="whitespace-pre-wrap break-words text-sm">{action.result}</p>}
      <MemoPhotos title="조치 후 사진" photos={action.photos} />
      <button type="button" disabled={busy} className={secondary} onClick={() => onAction(action.id)}>조치 결과 수정</button>
    </section>)}
    <button type="button" disabled={busy} className={secondary + ' text-red-700'} onClick={onDelete}>메모 삭제</button>
  </article>;
}

export function VesselMemoPanel({ uid, vessel, today, page, onNavigate, onBack }: {
  uid: string | null; vessel: Vessel; today: string; page: VesselPage; onNavigate: (page: VesselPage) => void; onBack: () => void;
}) {
  const [rows, setRows] = useState<VesselMemo[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<MemoFilter>('all');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const queryRef = useRef<HTMLInputElement>(null);
  const task = useRef(false);
  const active = useRef<{ page: VesselPage; signal: AbortSignal } | null>(null);
  useLayoutEffect(() => {
    const controller = new AbortController();
    active.current = { page, signal: controller.signal };
    return () => { controller.abort(); active.current = null; };
  }, [page, vessel]);
  useEffect(() => {
    let mounted = true;
    void readVesselMemos(uid).then(result => { if (mounted) setRows(result); })
      .catch(cause => { if (mounted) setError(errorMessage(cause)); });
    return () => { mounted = false; };
  }, [uid]);
  useEffect(() => { if (searchOpen) queryRef.current?.focus({ preventScroll: true }); }, [searchOpen]);

  const memo = rows?.find(row => row.vessel === vessel && row.id === selected);
  const action = memo?.actions.find(item => item.id === actionId);
  const list = filterVesselMemos(rows ?? [], vessel, filter, query);
  const needCount = rows?.filter(row => row.vessel === vessel && row.status === 'needed').length;
  function open(next: VesselPage) { setError(''); onNavigate(next); }
  async function run(operation: () => Promise<void>, update: (rows: VesselMemo[]) => VesselMemo[], back: boolean) {
    if (task.current) return;
    task.current = true;
    setBusy(true);
    setError('');
    const origin = active.current;
    try {
      await operation();
      setRows(current => update(current ?? []));
      if (back && origin === active.current) onBack();
    } catch (cause) {
      if (origin === active.current) setError(errorMessage(cause));
    } finally { task.current = false; setBusy(false); }
  }
  function save(next: VesselMemo, expected: string | null, back = true) {
    void run(() => saveVesselMemo(uid, next, expected), rows => [...rows.filter(row => row.id !== next.id), next], back);
  }
  function remove(target: VesselMemo) {
    const origin = active.current;
    void confirmSearchAction(`“${target.title}” 메모와 조치 결과, 사진을 삭제할까요?`, '메모 삭제', '취소',
      { label: '정비·관리 메모 삭제 확인', signal: origin?.signal }).then(confirmed => {
      if (confirmed && origin === active.current) void run(() => deleteVesselMemo(uid, target),
        rows => rows.filter(row => row.id !== target.id), true);
    });
  }
  const unavailable = <p className="helm-empty">{rows ? '메모를 찾을 수 없습니다.' : error ? '메모를 불러오지 못했습니다.' : '메모를 불러오는 중…'}</p>;
  return <section aria-label="정비·관리 메모" className="grid min-w-0 gap-3">
    {error && <p role="alert" className="break-words text-sm text-red-700">{error}</p>}
    {page === 'vesselMemoDetail' ? memo ? <MemoDetail memo={memo} busy={busy} onEdit={() => open('vesselMemoEdit')}
      onAction={id => { setActionId(id); open('vesselMemoAction'); }} onStatus={status => save(changeVesselMemo(memo, { status }), memo.revision, false)}
      onDelete={() => remove(memo)} /> : unavailable
      : page === 'vesselMemoEdit' ? rows && (!selected || memo) ? <MemoForm key={memo?.id ?? 'new'} memo={memo} today={today} busy={busy}
        onCancel={onBack} onError={setError} onSave={(fields, status, completed) => {
          if (memo) save(changeVesselMemo(memo, fields), memo.revision);
          else save({ ...fields, id: crypto.randomUUID(), revision: crypto.randomUUID(), vessel, status,
            createdAt: new Date().toISOString(), actions: completed ? [{ ...completed, id: crypto.randomUUID() }] : [] }, null);
        }} /> : unavailable
      : page === 'vesselMemoAction' ? memo && (!actionId || action) ? <ActionForm key={actionId ?? 'new'} current={action} today={today} busy={busy}
        onCancel={onBack} onError={setError} onSave={fields => save(action ? editMemoAction(memo, action.id, fields) : completeVesselMemo(memo, fields), memo.revision)} /> : unavailable
      : <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">정비·관리 메모</h3>
          <button type="button" disabled={!rows || busy} className={primary + ' inline-flex items-center gap-1'}
            onClick={() => { setSelected(null); open('vesselMemoEdit'); }}><Plus size={16} aria-hidden="true" />메모 추가</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="메모 조회" className="min-h-11 min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-base"
            value={filter} onChange={event => setFilter(event.currentTarget.value as MemoFilter)}>
            <option value="all">전체</option><option value="needed">조치 필요{needCount === undefined ? '' : ` ${needCount}건`}</option>
            <option value="done">조치 완료</option>
          </select>
          <button type="button" className={secondary + ' ml-auto grid w-11 place-items-center px-0'} aria-label={searchOpen ? '메모 검색 닫기' : '메모 검색'}
            aria-expanded={searchOpen} onClick={() => { if (searchOpen) setQuery(''); setSearchOpen(!searchOpen); }}>
            {searchOpen ? <X size={19} aria-hidden="true" /> : <Search size={19} aria-hidden="true" />}
          </button>
        </div>
        {searchOpen && <input ref={queryRef} type="search" aria-label="검색어" placeholder="제목 또는 내용" value={query} className={input}
          onChange={event => setQuery(event.currentTarget.value)} />}
        {rows ? list.length ? <ul className="space-y-2">{list.map(row => <li key={row.id} className="min-w-0 rounded-xl border border-slate-200 bg-white">
          <button type="button" className="grid min-h-12 w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 text-start"
            onClick={() => { setSelected(row.id); open('vesselMemoDetail'); }}>
            <span className="grid min-w-0 gap-1">
              <span className="flex flex-wrap justify-between gap-x-2 text-xs text-slate-600">
                <span>{dateLabel(row.date)} · {row.category}</span>
                <strong className={statusTone[row.status]}>{memoStatusLabels[row.status]}</strong>
              </span>
              <strong className="break-words text-sm">{row.title}</strong>
              {row.content && <span className="line-clamp-2 break-words text-sm text-slate-600">{row.content}</span>}
              {(row.photos.length > 0 || row.actions.some(action => action.photos.length > 0)) &&
                <span className="inline-flex items-center gap-1 text-xs text-slate-600"><ImagePlus size={14} aria-hidden="true" />사진 첨부</span>}
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </li>)}</ul> : <p className="helm-empty">표시할 메모가 없습니다.</p> : !error && <p role="status" className="helm-empty">메모를 불러오는 중…</p>}
      </>}
  </section>;
}
