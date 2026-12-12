export const PHOTO_INPUT_ACCEPT = 'image/*,.heic,.heif';

type PhotoMime = 'image/webp' | 'image/jpeg';
type DecodedPhoto = { source: CanvasImageSource; width: number; height: number; release(): void };
type PhotoOptions = {
  types: readonly PhotoMime[];
  sizes: readonly number[];
  qualities: readonly number[];
  maxBytes: number;
  targetBytes?: number;
  maxPixels?: number;
};

export function isHeifPhoto(file: File) {
  return /^(?:image\/(?:heic|heif)(?:-sequence)?)$/i.test(file.type) || /\.(?:heic|heif)$/i.test(file.name);
}

function photoBlob(file: File): Blob {
  if (file.type.startsWith('image/')) return file;
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!extension || !/^(?:jpe?g|png|webp|heic|heif)$/.test(extension)) return file;
  return file.slice(0, file.size, 'image/' + (/^jpe?g$/.test(extension) ? 'jpeg' : extension));
}

export async function decodePhotoImage(blob: Blob): Promise<DecodedPhoto> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch { /* Some browser decoders can only load the file through an image element. */ }
  }

  const url = URL.createObjectURL(blob);
  const image = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(Error('사진을 읽지 못했습니다.'));
      image.src = url;
    });
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  return { source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url) };
}

export function encodePhotoCanvas(canvas: HTMLCanvasElement, type: PhotoMime, quality: number): Promise<Blob | null> {
  return new Promise(resolve => {
    try {
      canvas.toBlob(blob => resolve(blob?.type === type && blob.size > 0 ? blob : null), type, quality);
    } catch { resolve(null); }
  });
}

export function photoCanvas({ source, width, height }: DecodedPhoto, maxSide: number, whiteBackground: boolean) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw Error('사진을 변환하지 못했습니다.');
  if (whiteBackground) {
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function compressBrowserPhoto(file: File, options: PhotoOptions): Promise<{blob: Blob; width: number; height: number}> {
  const image = await decodePhotoImage(photoBlob(file)).catch(() => {
    throw Error(isHeifPhoto(file)
      ? '이 환경에서 HEIC·HEIF 사진을 읽지 못했습니다. JPEG로 변환하거나 카메라를 호환성 우선으로 설정한 뒤 다시 선택해 주세요.'
      : '사진을 읽지 못했습니다. 다른 사진을 선택해 주세요.');
  });
  try {
    if (!image.width || !image.height || image.width * image.height > (options.maxPixels ?? Infinity)) throw Error('사진 크기를 확인해 주세요.');
    for (const type of options.types) {
      let encodingFailed = false;
      let acceptable: {blob:Blob;width:number;height:number}|undefined;
      for (const max of options.sizes) {
        const canvas = photoCanvas(image, max, type === 'image/jpeg');
        try {
          for (const quality of options.qualities) {
            const blob = await encodePhotoCanvas(canvas, type, quality);
            if (!blob) { encodingFailed = true; break; }
            if (blob.size <= options.maxBytes) {
              const result={blob,width:canvas.width,height:canvas.height};
              if(blob.size <= (options.targetBytes ?? options.maxBytes))return result;
              acceptable ??= result;
            }
          }
        } finally {
          canvas.width = canvas.height = 0;
        }
        if (encodingFailed || acceptable) break;
      }
      if(acceptable)return acceptable;
    }
    throw Error('사진을 저장 가능한 형식과 용량으로 변환하지 못했습니다. 다른 사진을 선택해 주세요.');
  } finally { image.release(); }
}

export const SITE_PHOTO_MAX_BYTES = 512000;
function assertSitePhotoInput(file:File) {
  const supported = /^image\/(?:jpeg|png|webp)$/i.test(file.type) || isHeifPhoto(file)
    || (!file.type || file.type === 'application/octet-stream') && /\.(?:jpe?g|png|webp)$/i.test(file.name);
  if (!supported || file.size > 25 * 1024 * 1024) throw Error('25MB 이하 JPEG·PNG·WebP·HEIC·HEIF 사진을 선택해 주세요.');
}

export async function compressSitePhoto(file:File) {
  assertSitePhotoInput(file);
  return compressBrowserPhoto(file, {
    types: ['image/webp', 'image/jpeg'], sizes: [1600, 1280, 960, 640],
    qualities: [.85, .7, .55, .4], maxBytes: SITE_PHOTO_MAX_BYTES, maxPixels: 80_000_000,
  });
}

export async function compressFieldPhoto(file:File) {
  assertSitePhotoInput(file);
  return compressBrowserPhoto(file,{
    types:['image/webp','image/jpeg'],sizes:[1280,1120,960,800,640],
    qualities:[.86,.78,.70,.62,.54,.46],maxBytes:204800,targetBytes:150*1024,maxPixels:80_000_000,
  });
}
