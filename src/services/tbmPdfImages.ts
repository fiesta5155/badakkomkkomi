import type { jsPDF } from 'jspdf';
import { TBM_PDF_PHOTO } from './tbmPdfLayout.ts';

/** Centred source rectangle that keeps one full dimension. */
export function tbmCoverCrop(width: number, height: number, frameWidth: number, frameHeight: number) {
  if (![width, height, frameWidth, frameHeight].every(n => Number.isFinite(n) && n > 0)) throw Error('사진 크기를 확인해 주세요.');
  const ratio = frameWidth / frameHeight;
  const cropWidth = Math.min(width, height * ratio);
  const cropHeight = Math.min(height, width / ratio);
  return { x: (width - cropWidth) / 2, y: (height - cropHeight) / 2, width: cropWidth, height: cropHeight };
}

/** Ignore transparent and near-white background; retain antialiased ink and one pixel of padding. */
export function tbmInkBounds(data: Uint8ClampedArray, width: number, height: number) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    if (data[i + 3] > 8 && Math.min(data[i], data[i + 1], data[i + 2]) < 248) {
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
  }
  if (right < left) return null;
  left = Math.max(0, left - 1); top = Math.max(0, top - 1);
  right = Math.min(width - 1, right + 1); bottom = Math.min(height - 1, bottom + 1);
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** In-memory PDF preparation only. Never writes to the record or creates preview files. */
export async function trimTbmSignature(source: string): Promise<string | null> {
  const image = new Image(); image.src = source; await image.decode();
  const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw Error('서명 이미지를 처리하지 못했습니다.');
  ctx.drawImage(image, 0, 0);
  const bounds = tbmInkBounds(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  if (!bounds) return null;
  const cropped = document.createElement('canvas'); cropped.width = bounds.width; cropped.height = bounds.height;
  const target = cropped.getContext('2d'); if (!target) throw Error('서명 이미지를 처리하지 못했습니다.');
  target.drawImage(canvas, bounds.x, bounds.y, bounds.width, bounds.height, 0, 0, bounds.width, bounds.height);
  return cropped.toDataURL('image/png');
}

export function tbmJpegOrientation(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes[0] !== 255 || bytes[1] !== 216) return 1;
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 255) {
    const marker = bytes[offset + 1]; if (marker === 218 || marker === 217) break;
    const length = view.getUint16(offset + 2); if (length < 2 || offset + 2 + length > bytes.length) break;
    if (marker === 225 && length >= 16 && String.fromCharCode(...bytes.subarray(offset + 4, offset + 10)) === 'Exif\0\0') {
      const start = offset + 10, end = offset + 2 + length;
      const little = view.getUint16(start) === 0x4949;
      if (!little && view.getUint16(start) !== 0x4d4d) return 1;
      if (view.getUint16(start + 2, little) !== 42) return 1;
      const directory = start + view.getUint32(start + 4, little);
      if (directory < start || directory + 2 > end) return 1;
      const count = view.getUint16(directory, little);
      for (let i = 0; i < count; i++) {
        const entry = directory + 2 + i * 12; if (entry + 12 > end) break;
        if (view.getUint16(entry, little) === 274 && view.getUint16(entry + 2, little) === 3 && view.getUint32(entry + 4, little) === 1) {
          const value = view.getUint16(entry + 8, little); return value >= 1 && value <= 8 ? value : 1;
        }
      }
    }
    offset += 2 + length;
  }
  return 1;
}

async function tbmPdfPhotoBytes(blob: Blob): Promise<Uint8Array> {
  // Browser decoding applies EXIF orientation before sizing and drawing.
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image(); image.src = url; await image.decode();
    const { naturalWidth, naturalHeight } = image;
    const crop = tbmCoverCrop(naturalWidth, naturalHeight, TBM_PDF_PHOTO.width, TBM_PDF_PHOTO.height);
    if (Math.abs(crop.x) < 1e-8 && Math.abs(crop.y) < 1e-8) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (tbmJpegOrientation(bytes) === 1) return bytes;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(crop.width + 1e-8));
    canvas.height = Math.max(1, Math.floor(crop.height + 1e-8));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('사진을 크롭하지 못했습니다.');
    ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
    const copy = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .95));
    if (!copy) throw Error('사진을 크롭하지 못했습니다.');
    return new Uint8Array(await copy.arrayBuffer());
  } finally { URL.revokeObjectURL(url); }
}

export async function addTbmPdfPhoto(pdf: Pick<jsPDF, 'addImage'>, blob: Blob, x: number, y: number) {
  const bytes = await tbmPdfPhotoBytes(blob);
  pdf.addImage(bytes, 'JPEG', x, y, TBM_PDF_PHOTO.width, TBM_PDF_PHOTO.height);
}
