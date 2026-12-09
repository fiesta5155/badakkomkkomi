import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, Minus, Trash2, Calendar, X } from 'lucide-react';
import {FinlessPorpoiseIcon} from './NotebookHeader';
import type { PorpoiseRecord } from '../../types/porpoise';

interface PorpoiseObservationModalProps {
  isOpen: boolean;
  onClose: () => void;
  lat: number;
  lng: number;
  existingRecord?: PorpoiseRecord | null;
  onSave: (record: Omit<PorpoiseRecord, 'id' | 'createdAt'>) => void;
  onUpdate?: (id: string, updates: Partial<PorpoiseRecord>) => void;
  onDelete?: (id: string) => void;
}

export function PorpoiseObservationModal({
  isOpen,
  onClose,
  lat,
  lng,
  existingRecord,
  onSave,
  onUpdate,
  onDelete,
}: PorpoiseObservationModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [observedAt, setObservedAt] = useState(() => {
    if (existingRecord) return existingRecord.observedAt.slice(0, 16);
    const now = new Date();
    const tzOffset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - tzOffset).toISOString().slice(0, 16);
  });
  const [count, setCount] = useState(() => existingRecord?.count ?? 1);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (count < 1) return;

    if (existingRecord && onUpdate) {
      onUpdate(existingRecord.id, {
        observedAt,
        count,
      });
    } else {
      onSave({
        lat,
        lng,
        observedAt,
        count,
      });
    }
    onClose();
  };

  const handleDelete = () => {
    if (existingRecord && onDelete && confirm('이 상괭이 관찰 기록을 삭제하시겠습니까?')) {
      onDelete(existingRecord.id);
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
      aria-labelledby="porpoise-modal-title"
      className="bada-modal-dialog fixed inset-0 z-[1300] m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-xl border border-slate-300 bg-white px-4 py-3 text-[#003360] shadow-sm"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="h-7 w-7 shrink-0 text-[#00846c] [&>svg]:h-full [&>svg]:w-full"><FinlessPorpoiseIcon/></span>
            <div>
              <h2
                id="porpoise-modal-title"
                className="text-base font-bold tracking-tight text-[#003360]"
              >
                {existingRecord ? '상괭이 관찰기록 확인·수정' : '상괭이 목격 기록'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="flex h-11 w-11 shrink-0 items-center justify-center text-[#003360] active:scale-95"
          >
            <X size={19} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-3 min-w-0 space-y-3">
          {/* 1. 목격 위치 GPS 좌표 */}
          <div className="min-w-0">
            <span className="mb-1 block text-xs font-bold text-[#003360]">관찰 위치</span>
            <div className="min-w-0 text-center text-[18px] font-semibold leading-7 text-[#00846c] [overflow-wrap:anywhere]">
              {lat.toFixed(5)}°N, {lng.toFixed(5)}°E
            </div>
          </div>

          {/* 2. 목격 날짜 및 시간 */}
          <div>
            <label
              htmlFor="porpoise-observed-at"
              className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#003360]"
            >
              <Calendar className="h-3.5 w-3.5 text-[#00846c]" />
              <span>관찰 날짜 및 시간</span>
            </label>
            <input
              id="porpoise-observed-at"
              type="datetime-local"
              required
              value={observedAt}
              onChange={(e) => setObservedAt(e.target.value)}
              className="porpoise-observed-at block box-border h-11 w-full min-w-0 max-w-full appearance-none rounded-lg border border-slate-300 bg-white px-3 text-base text-[#003360] focus:border-[#00846c] focus:outline-none"
            />
          </div>

          {/* 3. 발견 개체수 (기본 1마리) */}
          <div>
            <label className="mb-1 block text-xs font-bold text-[#003360]">
              발견 개체수
            </label>
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setCount((prev) => Math.max(1, prev - 1))}
                aria-label="개체수 감소"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-[#003360] active:scale-95"
              >
                <Minus className="h-5 w-5" />
              </button>
              <div className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 text-[#00846c]">
                <strong className="text-xl font-bold">{count}</strong><span className="text-sm font-normal">마리</span>
              </div>
              <button
                type="button"
                onClick={() => setCount((prev) => prev + 1)}
                aria-label="개체수 증가"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-[#003360] active:scale-95"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* 액션 버튼 */}
          <div className="flex gap-2 pt-1">
            {existingRecord && onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                className="flex h-[46px] w-11 shrink-0 items-center justify-center rounded-lg border border-red-300 bg-red-50 text-red-700 active:scale-95"
                title="기록 삭제"
                aria-label="기록 삭제"
              >
                <Trash2 className="h-5 w-5" />
              </button>
            )}
            <button
              type="submit"
              className="flex h-[46px] min-w-0 flex-1 items-center justify-center rounded-lg bg-[#00846c] text-sm font-bold text-white active:scale-95"
            >
              {existingRecord ? '수정 저장' : '상괭이 관찰 저장'}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
