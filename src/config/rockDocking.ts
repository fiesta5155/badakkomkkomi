import { SITE_PHOTO_MAX_BYTES } from '../services/photoImage.ts';

export const ROCK_DOCKING_MIN_ZOOM = 12;
export const ROCK_DOCKING_BOUNDARY_CM = 10;
export const ROCK_DOCKING_PHOTO_MAX_BYTES = SITE_PHOTO_MAX_BYTES;
// Storage rules and the approved cross-service IAM role are deployed; browser/CORS validation is manual.
export const ROCK_DOCKING_STORAGE_ENABLED = true;
// The existing KHOA snapshot does not declare either value. Do not infer them.
export const ROCK_DOCKING_TIDE_REFERENCE: { datum: 'DL'; timeZone: 'Asia/Seoul'; source: string } | null = null;

// photo-1..photo-4: fixed UUIDs retain compatibility with the deployed Firestore rules.
// The per-point directory provides uniqueness; both encodings use the same four logical slots.
export const ROCK_DOCKING_PHOTO_IDS = [
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000004',
] as const;

export function rockPhotoMime(id: string, fileName: string): 'image/webp' | 'image/jpeg' | null {
  if (fileName === id + '.webp') return 'image/webp';
  if (fileName === id + '.jpg' && (ROCK_DOCKING_PHOTO_IDS as readonly string[]).includes(id)) return 'image/jpeg';
  return null;
}

export function rockPhotoExtension(type: string) {
  return type === 'image/webp' ? '.webp' : type === 'image/jpeg' ? '.jpg' : null;
}
