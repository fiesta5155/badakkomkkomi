import {loadMobRecords,saveMobRecord,removeMobRecord,type MobRecord} from '../services/mobRecord.ts';
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { createMobSupport } from '../services/mobSupport.ts';
import { MOB_GPS_OPTIONS, requestGpsPosition, watchGpsPosition, type GpsFix } from '../services/gpsPositionRequest.ts';
import type { ForegroundGps } from '../services/foregroundGps.ts';

export function useMobSupport(options: { locationSource?: ForegroundGps; accountId?:string|null;inNotebook: boolean; beforeRequest: () => void; onLocation: (fix: GpsFix, center: boolean) => void }) {
  const [controller] = useState(() => createMobSupport({
    latestFix: () => options.locationSource?.getFreshFix() ?? null,
    requestGps: (success, failure) => {
    options.beforeRequest();
    return requestGpsPosition({ geolocation: typeof navigator === 'undefined' ? undefined : navigator.geolocation,
      positionOptions: MOB_GPS_OPTIONS, success, failure });
  }, watchGps: (success, failure) => watchGpsPosition({
    geolocation: typeof navigator === 'undefined' ? undefined : navigator.geolocation, success, failure,
  }) }));
  useLayoutEffect(() => {
    controller.setOnLocation(options.onLocation);
    if (!options.inNotebook) controller.leaveNotebook();
  }, [controller, options.inNotebook, options.onLocation]);
  const source = options.locationSource;
  useLayoutEffect(() => {
    const sync = () => source?.setBlocked('mob', controller.getSnapshot().phase === 'active');
    sync();
    return controller.subscribe(sync);
  }, [controller, source]);
  useEffect(() => () => controller.end(), [controller]);
  const uid=options.accountId??null;
  const [history,setHistory]=useState<MobRecord[]>([]),[storageError,setStorageError]=useState('');
  useLayoutEffect(()=>{
    controller.end();let last:MobRecord|null=null;
    const refresh=()=>{const rows=loadMobRecords(uid,localStorage);setHistory(rows);return rows;};
    try{const rows=refresh(),active=rows.find(row=>row.endedAt===null);if(active)controller.restore(active);setStorageError('');}catch{setHistory([]);setStorageError('MOB 이력을 복원하지 못했습니다.');}
    const store=()=>{const record=controller.getSnapshot().record;if(!record||record===last)return;try{const rows=saveMobRecord(uid,record,localStorage);last=record;setHistory(rows);setStorageError('');}catch{setStorageError('MOB 저장 실패 · 대응 상태를 유지합니다.');}};
    store();return controller.subscribe(store);
  },[controller,uid]);
  const finish=()=>{const record=controller.getSnapshot().record;if(!record)return false;try{const endedAt=Date.now(),rows=saveMobRecord(uid,{...record,endedAt,elapsedMs:Math.max(0,endedAt-record.startedAt)},localStorage);setHistory(rows);setStorageError('');controller.end();return true;}catch{setStorageError('MOB 저장 실패 · 종료하지 않았습니다.');return false;}};
  const removeRecord=(id:string)=>{try{const rows=removeMobRecord(uid,id,localStorage);setHistory(rows);setStorageError('');return true;}catch{setStorageError('MOB 이력을 삭제하지 못했습니다.');return false;}};
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  useEffect(() => {
    if (state.phase !== 'active') return;
    const resume = () => controller.setBackground(document.visibilityState === 'hidden');
    controller.setBackground(document.visibilityState === 'hidden', false);
    document.addEventListener('visibilitychange', resume); window.addEventListener('pageshow', resume);
    return () => { document.removeEventListener('visibilitychange', resume); window.removeEventListener('pageshow', resume); };
  }, [controller, state.phase]);
  return { ...state, history,storageError,finish,removeRecord,setMemo:controller.setMemo, press: controller.press, end: controller.end, cancelArming: controller.cancelArming, startPosition: controller.startPosition,
    selectPosition: controller.selectPosition, cancelPosition: controller.cancelPosition, confirmPosition: controller.confirmPosition, refreshGps: controller.refreshGps };
}

export type MobSupport=ReturnType<typeof useMobSupport>;
