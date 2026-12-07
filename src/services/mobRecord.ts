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
export interface MobCoordinateDraft {format:MobCoordinateFormat;point:{lat:number;lng:number};fields:Record<'lat'|'lng',MobAxisFields>;edited:Record<'lat'|'lng',boolean>}
export function mobCoordinateDraft(point:{lat:number;lng:number},format:MobCoordinateFormat='DDM'):MobCoordinateDraft{
 if(!validMobCoordinate(point)||point.lat<0||point.lng<0||Object.is(point.lat,-0)||Object.is(point.lng,-0))throw Error('위도(N)·경도(E) 좌표만 입력할 수 있습니다.');
 const field=(value:number,axis:'lat'|'lng')=>{const fields=mobCoordinateFields(value,axis,format);if(format==='DD')return {...fields,degrees:value.toFixed(6)};
 let degrees=Number(fields.degrees),minutes=Number(fields.minutes),seconds=Number(fields.seconds);
 if(format==='DDM'){minutes=Number(minutes.toFixed(4));if(minutes>=60){degrees++;minutes=0;}return {...fields,degrees:String(degrees),minutes:minutes.toFixed(4)};}
 seconds=Number(seconds.toFixed(2));if(seconds>=60){minutes++;seconds=0;}if(minutes>=60){degrees++;minutes=0;}return {...fields,degrees:String(degrees),minutes:String(minutes),seconds:seconds.toFixed(2)};};
 return {format,point:{...point},fields:{lat:field(point.lat,'lat'),lng:field(point.lng,'lng')},edited:{lat:false,lng:false}};
}
export function readMobCoordinateDraft(draft:MobCoordinateDraft){
 const axis=(key:'lat'|'lng')=>draft.edited[key]?readMobAxis({...draft.fields[key],hemisphere:key==='lat'?'N':'E'},key,draft.format):draft.point[key];
 const point={lat:axis('lat'),lng:axis('lng')};if(!validMobCoordinate(point)||point.lat<0||point.lng<0)throw Error('위도(N)·경도(E) 좌표를 확인하세요.');return point;
}
export const changeMobCoordinateFormat=(draft:MobCoordinateDraft,format:MobCoordinateFormat)=>mobCoordinateDraft(readMobCoordinateDraft(draft),format);

export const mobTime=(at:number)=>new Date(at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false});
export const mobElapsed=(ms:number)=>{const seconds=Math.floor(Math.max(0,ms)/1000);return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(v=>String(v).padStart(2,'0')).join(':');};

export function mobDisplayDdm(value:number,axis:'lat'|'lng'){
 const fields=mobCoordinateFields(value,axis,'DDM');let degrees=Number(fields.degrees),minutes=Number(Number(fields.minutes).toFixed(4));if(minutes>=60){degrees++;minutes=0;}return degrees+'° '+minutes.toFixed(4)+'′ '+fields.hemisphere;
}
export function mobDetailTime(at:number){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',year:'2-digit',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(at).map(part=>[part.type,part.value]));return parts.year+'.'+parts.month+'.'+parts.day+' '+parts.hour+':'+parts.minute+':'+parts.second;
}
