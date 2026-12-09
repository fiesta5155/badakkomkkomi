import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Mail,
  Camera,
  X,
  Share2,
  MapPin,
  Copy,
} from 'lucide-react';
import type { FieldReportData,FieldReportDraft } from '../../types/report';
import { sendFieldReport,buildEmailReportPayload } from '../../services/emailReportService';

interface FieldReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  pointId?: string;
  pointName?: string;
  initialLat: number;
  initialLng: number;
  onPickLocationOnMap: () => void;
  defaultReporterName?: string;
  onChangeReporterName?: (name: string) => void;
  draft?:FieldReportDraft;
  onDraftChange?:(update:(previous:FieldReportDraft)=>FieldReportDraft)=>void;
}

export function FieldReportModal({
  isOpen,
  onClose,
  pointId,
  pointName,
  initialLat,
  initialLng,
  onPickLocationOnMap,
  defaultReporterName = '',
  onChangeReporterName,
  draft,onDraftChange,
}: FieldReportModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [localDraft,setLocalDraft]=useState<FieldReportDraft>({memo:'',photos:[]});
  const {memo,photos}=draft??localDraft,updateDraft=onDraftChange??setLocalDraft;
  const setMemo=(value:string)=>updateDraft(previous=>({...previous,memo:value}));
  const setPhotos=(update:(previous:string[])=>string[])=>updateDraft(previous=>({...previous,photos:update(previous.photos)}));
  const [reporterName, setReporterName] = useState(defaultReporterName);
  const [isSending, setIsSending] = useState(false);
  const [feedback,setFeedback]=useState(''),[fallback,setFallback]=useState(false),[copyFailed,setCopyFailed]=useState(false);
  const reportData=():FieldReportData=>({pointId,pointName,lat:initialLat,lng:initialLng,reporterName,memo,photos,createdAt:new Date().toISOString()});
  const fallbackBody=()=>{const payload=buildEmailReportPayload(reportData());return payload.subject+'\n\n'+payload.body;};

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

  // 사진 업로드 및 Canvas 압축 (최대 1200px)
  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const maxDim = 1200;

          if (width > height && width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);

          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          setPhotos((prev) => [...prev, compressed].slice(0, 4));
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    });
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if(isSending)return;
    if (!memo.trim()) {
      alert('현장 메모 내용을 입력해주세요.');
      return;
    }

    setIsSending(true);setFeedback('');setFallback(false);setCopyFailed(false);

    const res = await sendFieldReport(reportData());
    setIsSending(false);

    if(res.error){setFeedback(res.error);setFallback(true);}
    else if(res.method==='download'){setFeedback('공유 대신 본문과 사진을 파일로 저장했습니다.');setFallback(true);}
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
      aria-labelledby="report-modal-title"
      className="bada-modal-dialog fixed inset-0 z-[1300] m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto overscroll-contain rounded-xl border border-slate-300 bg-white px-4 py-3 text-[#003360] shadow-sm"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 id="report-modal-title" className="flex items-center gap-2 text-base font-bold tracking-tight text-[#003360]">
            <Mail className="h-5 w-5" />
            현장제보
          </h2>
          <button type="button" onClick={onClose} aria-label="제보 창 닫기"
            className="flex h-11 w-11 shrink-0 items-center justify-center text-[#003360] active:scale-95">
            <X size={19} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="mt-3 min-w-0 space-y-3">
          {/* 1. 제보 위치 정보 및 지도 위치 재지정 버튼 */}
          <div className="min-w-0 space-y-1">
            <span className="block text-xs font-bold">제보 위치</span>
            <p className="min-w-0 text-center text-[18px] font-semibold leading-7 text-[#00846c] [overflow-wrap:anywhere]">
              {initialLat.toFixed(5)}°N, {initialLng.toFixed(5)}°E
            </p>
            <button type="button" onClick={onPickLocationOnMap} className="flex min-h-11 w-full items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-[#003360] active:scale-95">
              <MapPin className="h-4 w-4"/><span>지도에서 위치 선택</span>
            </button>
            {pointName ? (
              <p className="mt-1.5 text-sm font-bold text-[#003360]">
                {pointId ? `[${pointId}] ` : ''}
                {pointName}
              </p>
            ) : null}
          </div>

          {/* 2. 제보자 이름 (선택 · 한 번 입력 시 기기에 기억) */}
          <div>
            <label
              htmlFor="report-reporter-name-input"
              className="mb-1 block text-xs font-bold text-[#003360]"
            >
              제보자 이름 / 소속
            </label>
            <input
              id="report-reporter-name-input"
              type="text"
              value={reporterName}
              onChange={(e) => {
                const next = e.target.value;
                setReporterName(next);
                onChangeReporterName?.(next);
              }}
              placeholder="예: 홍길동 주무관"
              className="box-border h-11 w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-[#003360] placeholder-slate-400 focus:border-[#00846c] focus:outline-none"
            />
          </div>

          {/* 3. 현장 메모 (필수) */}
          <div>
            <label
              htmlFor="report-memo-textarea"
              className="mb-1 block text-xs font-bold text-[#003360]"
            >
              현장 메모
            </label>
            <textarea
              id="report-memo-textarea"
              required
              rows={4}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="현장 상황 및 위험·특이사항을 입력하세요."
              className="box-border min-h-28 w-full min-w-0 max-w-full resize-y rounded-lg border border-slate-300 bg-white p-3 text-base text-[#003360] placeholder-slate-400 focus:border-[#00846c] focus:outline-none"
            />
          </div>

          {/* 4. 현장 사진 첨부 */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs"><span className="font-bold">현장 사진</span><span>{photos.length}/4</span></div>
            <div className="flex flex-wrap gap-2">
              {photos.map((src, i) => (
                <div
                  key={i}
                  className="relative h-16 w-16 overflow-hidden rounded-lg border border-slate-300 bg-slate-100"
                >
                  <img src={src} alt={`첨부사진 ${i + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removePhoto(i)}
                    aria-label={`첨부사진 ${i + 1} 삭제`}
                    className="absolute top-0 right-0 flex h-11 w-11 items-center justify-center text-white"
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600"><X className="h-3 w-3" /></span>
                  </button>
                </div>
              ))}

              {photos.length < 4 && (
                <label className="relative flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-lg border border-slate-300 bg-white text-[#00846c] focus-within:outline-2 focus-within:outline-[#00846c]">
                  <Camera className="h-5 w-5" />
                  <span className="mt-1 text-[10px] font-bold">사진 추가</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    capture="environment"
                    onChange={handlePhotoUpload}
                    aria-label="현장 사진 추가"
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </label>
              )}
            </div>
          </div>


          {feedback&&<div role="status" className="min-w-0 text-xs text-[#003360]"><p>{feedback}</p>{fallback&&<div className="flex flex-wrap gap-x-3 gap-y-1">
            <button type="button" className="min-h-11 text-[#00846c] underline" onClick={async()=>{try{await navigator.clipboard.writeText(fallbackBody());setFeedback('제보 내용을 복사했습니다.');setCopyFailed(false);}catch{setFeedback('복사하지 못했습니다. 본문을 저장하세요.');setCopyFailed(true);}}}><Copy className="mr-1 inline h-3.5 w-3.5"/>내용 복사</button>
            {copyFailed&&<a className="inline-flex min-h-11 items-center text-[#00846c] underline" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(fallbackBody())} download="현장제보.txt">본문 저장</a>}
            {photos.map((photo,index)=><a key={index} href={photo} download={'field_report_'+(index+1)+'.jpg'} className="inline-flex min-h-11 items-center text-[#00846c] underline">사진 {index+1} 저장</a>)}
          </div>}</div>}
          {/* 제출 버튼 */}
          <button
            type="submit"
            disabled={isSending}
            className="flex h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#00846c] text-sm font-bold text-white transition enabled:active:scale-[0.96] disabled:opacity-50"
          >
            <Share2 className="h-4 w-4" />
            <span>{isSending ? '공유 준비 중...' : '제보하기'}</span>
          </button>
        </form>
      </div>
    </dialog>
  );
}
