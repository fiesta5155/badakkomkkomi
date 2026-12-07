import type {SearchTrackInputs} from './searchTracks.ts';
export const DEFAULT_SEARCH_SETTINGS:SearchTrackInputs={spacingNm:'0.1',directionDeg:'0',speedKn:'5'};
const key=(uid:string)=>`bada_search_settings_v1:${encodeURIComponent(uid)}`;
export function validSearchSettings(value:unknown):value is SearchTrackInputs {
  if(!value||typeof value!=='object')return false;
  const v=value as SearchTrackInputs;
  return [v.spacingNm,v.directionDeg,v.speedKn].every(n=>typeof n==='string'&&n.trim()!==''&&Number.isFinite(Number(n)))&&Number(v.spacingNm)>0&&Number(v.speedKn)>0&&Number(v.directionDeg)>=0&&Number(v.directionDeg)<360;
}
export function loadSearchSettings(uid:string|null|undefined,storage?:Pick<Storage,'getItem'>):SearchTrackInputs {
  try{if(uid){const value:unknown=JSON.parse((storage??globalThis.localStorage)?.getItem(key(uid))??'null');if(validSearchSettings(value))return {...value};}}catch{/* Invalid or unavailable storage uses first-use defaults. */}
  return {...DEFAULT_SEARCH_SETTINGS};
}
export function saveSearchSettings(uid:string|null|undefined,value:SearchTrackInputs,storage?:Pick<Storage,'setItem'>){
  if(!uid||!validSearchSettings(value))return;
  try{(storage??globalThis.localStorage)?.setItem(key(uid),JSON.stringify(value));}catch{/* Preference failure must not affect plan confirmation. */}
}
export function stepSearchSetting(key:keyof SearchTrackInputs,raw:string,direction:1|-1):string {
  const value=raw.trim()&&Number.isFinite(Number(raw))?Number(raw):Number(DEFAULT_SEARCH_SETTINGS[key]);
  if(key==='directionDeg')return String((((direction===1?Math.floor(value/45)+1:Math.ceil(value/45)-1)*45)%360+360)%360);
  const step=key==='spacingNm'?0.1:1;
  return String(Number(Math.max(step,value+direction*step).toFixed(10)));
}
export function createSearchSettingsPreferences(initialUid:string|null|undefined){
  let uid=initialUid;
  return {setIdentity:(value:string|null|undefined)=>{uid=value;},getIdentity:()=>uid,getDefaults:()=>loadSearchSettings(uid),onConfirmSettings:(settings:SearchTrackInputs)=>saveSearchSettings(uid,settings)};
}
export type SearchVesselPreference=''|'101'|'103';
const vesselKey=(uid:string)=>`bada_search_vessel_v1:${encodeURIComponent(uid)}`;
export function loadSearchVessel(uid:string|null|undefined,linkedVessel?:unknown,storage?:Pick<Storage,'getItem'>):SearchVesselPreference {
  if(linkedVessel==='101'||linkedVessel==='103')return linkedVessel;
  try{const value=uid?(storage??globalThis.localStorage)?.getItem(vesselKey(uid)):null;return value==='101'||value==='103'?value:'';}catch{return '';}
}
export function saveSearchVessel(uid:string|null|undefined,value:SearchVesselPreference,storage?:Pick<Storage,'setItem'>){
  if(!uid||!['','101','103'].includes(value))return;
  try{(storage??globalThis.localStorage)?.setItem(vesselKey(uid),value);}catch{/* Selection stays usable without persistence. */}
}
