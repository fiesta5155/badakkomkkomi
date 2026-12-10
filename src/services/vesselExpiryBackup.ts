import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { mergeVesselBackup, type VesselData } from './vesselExpiry.ts';

const entryName = 'bada-vessel-expiry.json';
const dataLimit = 5 * 1024 * 1024;
export const expiryBackupSizeLimit = dataLimit + 4 * 1024;

export function encodeExpiryBackup(data: VesselData) {
  const raw = strToU8(JSON.stringify(data));
  if (raw.length > dataLimit) throw Error('백업 용량 한도를 초과했습니다.');
  return zipSync({ [entryName]: raw });
}

export function restoreExpiryBackup(current: VesselData, bytes: Uint8Array) {
  if (bytes.length > expiryBackupSizeLimit) throw Error('백업 파일이 너무 큽니다.');
  let count = 0;
  const files = unzipSync(bytes, { filter: entry => {
    if (entry.name !== entryName || entry.originalSize > dataLimit || ++count > 1) throw Error('선박관리 백업 파일을 선택해 주세요.');
    return true;
  } });
  const raw = files[entryName];
  if (!raw || raw.length > dataLimit) throw Error('선박관리 백업 파일을 확인해 주세요.');
  return mergeVesselBackup(current, JSON.parse(strFromU8(raw)));
}
