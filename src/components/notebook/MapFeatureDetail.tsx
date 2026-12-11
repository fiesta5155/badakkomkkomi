import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import type { SpatialFeature } from '../../types/spatialLayer';
import { spatialFeatureDetails } from '../../services/spatialFeatureEditing';

function PropertyRows({ rows, originalKeys = false }: {
  rows: ReturnType<typeof spatialFeatureDetails>['raw'];
  originalKeys?: boolean;
}) {
  return <dl className="divide-y divide-slate-100">
    {rows.map(({ key, label, value }) => <div key={key}
      className="grid grid-cols-[minmax(0,1fr)_minmax(0,3fr)] gap-2.5 py-1.5 [overflow-wrap:anywhere]">
      <dt className="font-semibold">{originalKeys && label !== key ? <>{label} <span className="text-xs font-normal">({key})</span></> : label}</dt>
      <dd className="whitespace-pre-wrap font-normal">{value}</dd>
    </div>)}
  </dl>;
}

export function MapFeatureDetail({ layerId, layerName, feature, onEdit, onClose }: {
  layerId: string;
  layerName: string;
  feature: SpatialFeature;
  onEdit: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const details = spatialFeatureDetails(layerId, feature);
  const context = [details.code, details.status].filter(Boolean).join(' · ');
  return <dialog ref={dialog} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    className="bada-modal-dialog fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none items-end justify-center border-none bg-transparent p-2.5 text-[#003360] sm:items-center">
    <section className="flex max-h-[78dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex shrink-0 items-start justify-between gap-2 border-b border-slate-200 py-1 pr-1 pl-4">
        <div className="min-w-0 py-2 [overflow-wrap:anywhere]">
          {details.heading && <p className="text-xs font-semibold text-slate-600">{layerName} 상세정보</p>}
          <h2 id={titleId} className="text-base font-bold">{details.heading || `${layerName} 상세정보`}</h2>
          {context && <p className="mt-0.5 text-xs text-slate-600">{context}</p>}
        </div>
        <button type="button" aria-label="상세정보 닫기" className="flex h-11 w-11 shrink-0 items-center justify-center" onClick={onClose}><X size={19} /></button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-1.5 text-sm">
        {details.raw.length === 0 ? <p>등록된 속성정보가 없습니다.</p> : <PropertyRows rows={details.primary} />}
        {layerId === 'protected_area' && details.raw.length > 0 && <details className="border-t border-slate-200">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">전체 속성 보기</summary>
          <PropertyRows rows={details.raw} originalKeys />
        </details>}
      </div>
      <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 px-4 py-2">
        <button type="button" className="min-h-11 rounded-xl px-4 text-sm font-bold" onClick={onClose}>닫기</button>
        <button type="button" className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-bold" onClick={onEdit}>수정</button>
      </footer>
    </section>
  </dialog>;
}
