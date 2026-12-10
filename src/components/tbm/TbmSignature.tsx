import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { X } from 'lucide-react';

export function TbmSignature({ name, onCancel, onSave }: {
  name: string; onCancel: () => void; onSave: (image: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ id: number; x: number; y: number; midX: number; midY: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const position = (event: PointerEvent<HTMLCanvasElement>) => {
    const target = event.currentTarget;
    const rect = target.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * target.width / rect.width, y: (event.clientY - rect.top) * target.height / rect.height };
  };

  return <dialog ref={dialog} className="tbm-signature-dialog" aria-labelledby="tbm-signature-title"
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onCancel(); }}>
    <header className="flex items-center justify-between border-b border-[#d7dee6] ps-3">
      <h3 className="break-all text-base font-semibold" id="tbm-signature-title">{name} 서명</h3>
      <button type="button" className="grid h-11 w-11 shrink-0 place-items-center" aria-label="서명창 닫기" onClick={onCancel}><X size={18} /></button>
    </header>
    <div className="space-y-3 p-3">
      <canvas ref={canvas} aria-label="서명 입력 영역" width={900} height={360} className="block w-full touch-none select-none rounded-lg border border-[#d7dee6] bg-white"
        onPointerDown={event => {
          if (event.button !== 0 || stroke.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const { x, y } = position(event);
          stroke.current = { id: event.pointerId, x, y, midX: x, midY: y };
        }}
        onPointerMove={event => {
          const previous = stroke.current;
          if (!previous || previous.id !== event.pointerId) return;
          const { x, y } = position(event);
          if (Math.hypot(x - previous.x, y - previous.y) < 2) return;
          const ctx = event.currentTarget.getContext('2d');
          if (!ctx) return;
          const midX = (x + previous.x) / 2;
          const midY = (y + previous.y) / 2;
          ctx.strokeStyle = '#173552';
          ctx.lineWidth = 5;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(previous.midX, previous.midY);
          ctx.quadraticCurveTo(previous.x, previous.y, midX, midY);
          ctx.stroke();
          stroke.current = { id: event.pointerId, x, y, midX, midY };
          if (!hasInk) setHasInk(true);
        }}
        onLostPointerCapture={event => { if (stroke.current?.id === event.pointerId) stroke.current = null; }}
      />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="tbm-secondary" onClick={() => {
          const target = canvas.current;
          if (target) target.getContext('2d')?.clearRect(0, 0, target.width, target.height);
          stroke.current = null;
          setHasInk(false);
        }}>다시 쓰기</button>
        <button type="button" className="tbm-primary" disabled={!hasInk} onClick={() => {
          if (hasInk && canvas.current) onSave(canvas.current.toDataURL('image/png'));
        }}>서명 완료</button>
      </div>
    </div>
  </dialog>;
}
