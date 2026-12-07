import {validMobCoordinate,MOB_GPS_STALE_MS,MOB_LOW_ACCURACY_METERS} from './mobNavigation.ts';
import type {GpsFix} from './gpsPositionRequest.ts';
export type MobSource='지도 지정'|'GPS'|'수동 입력'|'해양경찰 전달'|'신고자 전달'|'유관기관 전달';
export interface MobLocation {lat:number;lng:number;timestamp:number;source:MobSource}
export interface MobRecord {schemaVersion:1;id:string;startedAt:number;endedAt:number|null;elapsedMs?:number;initialGps:GpsFix|null;initialLocation:MobLocation|null;location:MobLocation|null;changes:MobLocation[];memo:string}
export function requireMobRecord(value:unknown):MobRecord{
 const r=value as MobRecord,stamp=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 const point=(p:MobLocation)=>validMobCoordinate(p)&&stamp(p.timestamp)&&['지도 지정','GPS','수동 입력','해양경찰 전달','신고자 전달','유관기관 전달'].includes(p.source);
 if(r?.elapsedMs!==undefined&&(!Number.isFinite(r.elapsedMs)||r.elapsedMs<0||r.endedAt!==null&&r.elapsedMs!==r.endedAt-r.startedAt))throw Error('MOB 대응 시간을 확인하세요.');
 if(!r||r.schemaVersion!==1||typeof r.id!=='string'||!r.id||!stamp(r.startedAt)||r.endedAt!==null&&(!stamp(r.endedAt)||r.endedAt<r.startedAt)||typeof r.memo!=='string'||r.memo.length>1000||!Array.isArray(r.changes)||!r.changes.every(point)||r.initialLocation!==null&&!point(r.initialLocation)||r.location!==null&&!point(r.location)||r.initialGps!==null&&(!validMobCoordinate(r.initialGps)||!stamp(r.initialGps.timestamp)||!Number.isFinite(r.initialGps.accuracy)||r.initialGps.accuracy<0))throw Error('MOB 기록을 읽을 수 없습니다.');
 return structuredClone(r);
}
export const mobGpsUsable=(fix:GpsFix|null|undefined,now=Date.now())=>!!fix&&validMobCoordinate(fix)&&!fix.isSimulated&&Number.isFinite(fix.accuracy)&&fix.accuracy>=0&&fix.accuracy<=MOB_LOW_ACCURACY_METERS&&fix.timestamp<=now+1000&&now-fix.timestamp<MOB_GPS_STALE_MS;
const key=(uid:string|null)=>'bada_mob_records_v1:'+encodeURIComponent(uid??'guest');
export function loadMobRecords(uid:string|null,storage:Pick<Storage,'getItem'>):MobRecord[]{
 const raw=storage.getItem(key(uid));if(raw===null)return[];
 const rows=JSON.parse(raw);if(!Array.isArray(rows))throw Error('MOB 이력을 읽을 수 없습니다.');return rows.map(requireMobRecord).sort((a,b)=>b.startedAt-a.startedAt);
}
export function saveMobRecord(uid:string|null,record:MobRecord,storage:Pick<Storage,'getItem'|'setItem'>){const checked=requireMobRecord(record),rows=loadMobRecords(uid,storage);const next=[checked,...rows.filter(row=>row.id!==checked.id)].sort((a,b)=>b.startedAt-a.startedAt);storage.setItem(key(uid),JSON.stringify(next));return next;}
export function removeMobRecord(uid:string|null,id:string,storage:Pick<Storage,'getItem'|'setItem'>){const rows=loadMobRecords(uid,storage);if(rows.some(row=>row.id===id&&row.endedAt===null))throw Error('진행 중인 대응은 삭제할 수 없습니다.');const next=rows.filter(row=>row.id!==id);storage.setItem(key(uid),JSON.stringify(next));return next;}
export type MobCoordinateFormat='DDM'|'DMS'|'DD';
export interface MobAxisFields {hemisphere:string;degrees:string;minutes:string;seconds:string}
export function mobCoordinateFields(value:number,axis:'lat'|'lng',format:MobCoordinateFormat):MobAxisFields{
 const absolute=Math.abs(value),degrees=Math.floor(absolute),minutes=(absolute-degrees)*60,wholeMinutes=Math.floor(minutes);
 // Keep enough digits for a format switch; the editor retains the canonical coordinate until a user actually edits.
 return {hemisphere:value<0?(axis==='lat'?'S':'W'):(axis==='lat'?'N':'E'),degrees:format==='DD'?String(absolute):String(degrees),minutes:format==='DMS'?String(wholeMinutes):String(Number(minutes.toFixed(10))),seconds:String(Number(((minutes-wholeMinutes)*60).toFixed(8)))};
}
export function readMobAxis(fields:MobAxisFields,axis:'lat'|'lng',format:MobCoordinateFormat):number{
 const number=(s:string)=>{if(!/^\d+(?:\.\d+)?$/.test(s.trim()))throw Error('좌표 숫자를 확인하세요.');return Number(s);};
 const d=number(fields.degrees),m=format==='DD'?0:number(fields.minutes),s=format==='DMS'?number(fields.seconds):0,limit=axis==='lat'?90:180;
 if(!(axis==='lat'?['N','S']:['E','W']).includes(fields.hemisphere)||d>limit||m>=60||s>=60||(format!=='DD'&&!Number.isInteger(d))||(format==='DMS'&&!Number.isInteger(m))||d===limit&&(m!==0||s!==0))throw Error('좌표 범위를 확인하세요.');
 const value=d+m/60+s/3600;return ['S','W'].includes(fields.hemisphere)?-value:value;
}
export function parseMobCoordinates(text:string):{lat:number;lng:number}{
 const value=text.trim(),dd=value.match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
 if(dd){const point={lat:Number(dd[1]),lng:Number(dd[2])};if(!validMobCoordinate(point))throw Error('좌표 범위를 확인하세요.');return point;}
 const normalized=value.replace(/[°º′'″"]/g,' ').replace(/,/g,' ').replace(/\s+/g,' ').trim().toUpperCase();
 const match=normalized.match(/^([NS])\s*([\d. ]+)\s+([EW])\s*([\d. ]+)$/)??normalized.match(/^([\d. ]+)\s*([NS])\s+([\d. ]+)\s*([EW])$/)?.map((v,i,a)=>i===1?a[2]:i===2?a[1]:i===3?a[4]:i===4?a[3]:v);
 if(!match)throw Error('위도·경도와 N/S, E/W를 확인하세요.');
 const parse=(hemi:string,raw:string,axis:'lat'|'lng')=>{const parts=raw.trim().split(/\s+/);if(parts.length<1||parts.length>3)throw Error('좌표 형식을 확인하세요.');return readMobAxis({hemisphere:hemi,degrees:parts[0],minutes:parts[1]??'0',seconds:parts[2]??'0'},axis,parts.length===1?'DD':parts.length===2?'DDM':'DMS');};
 return {lat:parse(match[1],match[2],'lat'),lng:parse(match[3],match[4],'lng')};
}

export const mobTime=(at:number)=>new Date(at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false});
export const mobElapsed=(ms:number)=>{const seconds=Math.floor(Math.max(0,ms)/1000);return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(v=>String(v).padStart(2,'0')).join(':');};
