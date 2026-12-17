import { isOfficeId, type OfficeId } from '../config/offices.ts';
import { doc, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';

export interface UserProfile {
  uid: string;
  realName: string;
  officeId?: OfficeId;
}

export const REAL_NAME_HELP = '성과 이름을 모두 입력해 주세요. (예: 정범진)';

export function isValidRealName(value: unknown): value is string {
  return typeof value === 'string' && /^[가-힣]{2,30}$/u.test(value);
}

export function parseUserProfile(value: unknown, uid: string): UserProfile | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<UserProfile>;
  if (candidate.uid !== uid || !isValidRealName(candidate.realName)) return null;
  if (candidate.officeId !== undefined && !isOfficeId(candidate.officeId)) return null;
  return { uid, realName: candidate.realName, ...(candidate.officeId ? { officeId: candidate.officeId } : {}) };
}

export async function loadUserProfile(db: Firestore, uid: string): Promise<UserProfile | null> {
  // 서버 조회 오류를 '프로필 없음'으로 취급해 기존 프로필을 덮어쓰지 않는다.
  const snapshot = await getDocFromServer(doc(db, 'users', uid));
  if (!snapshot.exists()) return null;
  const profile = parseUserProfile(snapshot.data(), uid);
  if (!profile) throw new Error('profile/invalid');
  return profile;
}

export async function saveUserProfile(db: Firestore, uid: string, realName: string, officeId: OfficeId): Promise<UserProfile> {
  if (!isValidRealName(realName)) throw new Error('profile/invalid-name');
  if (!isOfficeId(officeId)) throw new Error('profile/invalid-office');
  const ref = doc(db, 'users', uid);
  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(ref).catch(error => {
      logProfileError('save-read', error);
      throw error;
    });
    if (existing.exists() && !parseUserProfile(existing.data(), uid)) {
      throw new Error('profile/invalid');
    }
    transaction.set(ref, {
      uid,
      realName,
      officeId,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  return { uid, realName, officeId };
}

function errorCode(error: unknown): string {
  return error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
}

export function logProfileError(operation: 'read' | 'save' | 'save-read', error: unknown) {
  // Avoid logging profile values, identity tokens or document paths.
  const validation = error instanceof Error && /^profile\/[a-z-]+$/.test(error.message) ? error.message : undefined;
  console.warn('[user-profile]', { operation, code: errorCode(error) || validation || 'unknown' });
}

export function firebaseErrorMessage(error: unknown, operation?: 'read' | 'save'): string {
  const code = errorCode(error);
  switch (code) {
    case 'auth/popup-closed-by-user': return '로그인을 취소했습니다.';
    case 'auth/cancelled-popup-request': return '이미 로그인 창이 열려 있습니다.';
    case 'auth/popup-blocked': return '로그인 팝업을 허용한 뒤 다시 시도해 주세요. 일반 Chrome 또는 Edge에서도 이용할 수 있습니다.';
    case 'auth/unauthorized-domain': return '이 주소에서는 Google 로그인을 사용할 수 없습니다. 앱의 공식 주소에서 다시 시도해 주세요.';
    case 'auth/operation-not-allowed': return '현재 Google 로그인을 사용할 수 없습니다. 관리자에게 문의해 주세요.';
    case 'auth/network-request-failed':
    case 'unavailable': return '인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
    case 'permission-denied':
      return operation === 'save'
        ? '프로필을 저장할 수 없습니다. 입력 내용은 유지됩니다. 계속되면 관리자에게 문의해 주세요.'
        : '프로필을 불러올 수 없습니다. 다시 확인해 주세요. 계속되면 관리자에게 문의해 주세요.';
    default: return '계정 정보를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
  }
}
