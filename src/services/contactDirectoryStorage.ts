import {EMPTY_CONTACT_PREFERENCES,contactCategories,validateContact,type DirectoryContact,type ContactPreferences,type ContactVessel} from './contactDirectoryModel.ts';
const key=(uid:string,suffix:string)=>`bada_contacts_v1:${encodeURIComponent(uid)}:${suffix}`;
export function validStoredContact(value:unknown,scope:DirectoryContact['scope']):value is DirectoryContact {
 try{const row=value as DirectoryContact;validateContact(row);return row.scope===scope&&typeof row.id==='string'&&row.id.startsWith(scope+':')&&Number.isSafeInteger(row.revision)&&row.revision>0;}catch{return false;}
}
export function loadContactPreferences(uid:string|null,storage:Pick<Storage,'getItem'>):ContactPreferences {
 if(!uid)return EMPTY_CONTACT_PREFERENCES();
 try{const value=JSON.parse(storage.getItem(key(uid,'personal'))??'null');if(!value)return EMPTY_CONTACT_PREFERENCES();return {personal:Array.isArray(value.personal)?value.personal.filter((row:unknown)=>validStoredContact(row,'personal')):[],hidden:Array.isArray(value.hidden)?value.hidden.filter((id:unknown)=>typeof id==='string'&&!/^shared:(101|103):emergency-119$/.test(id)):[],categoryBooks:Object.fromEntries((['101','103'] as const).filter(vessel=>Array.isArray(value.categoryBooks?.[vessel])).map(vessel=>[vessel,contactCategories(value,vessel)])),placements:Object.fromEntries(Object.entries(value.placements??{}).filter(([id,category])=>typeof category==='string'&&!/^shared:(101|103):emergency-119$/.test(id))),reportIds:Array.isArray(value.reportIds)?value.reportIds.filter((id:unknown)=>typeof id==='string'):[],orders:Object.fromEntries(Object.entries(value.orders??{}).filter(([,order])=>Array.isArray(order)&&order.every(id=>typeof id==='string')))} as ContactPreferences;}catch{return EMPTY_CONTACT_PREFERENCES();}
}
export function saveContactPreferences(uid:string|null,value:ContactPreferences,storage:Pick<Storage,'setItem'>){if(!uid)throw Error('로그인 후 저장하세요.');try{storage.setItem(key(uid,'personal'),JSON.stringify(value));}catch{throw Error('저장하지 못했습니다. 다시 시도하세요.');}}
export function loadContactVessel(uid:string|null,storage:Pick<Storage,'getItem'>):ContactVessel {try{return storage.getItem(key(uid??'guest','vessel'))==='103'?'103':'101';}catch{return '101';}}
export function saveContactVessel(uid:string|null,vessel:ContactVessel,storage:Pick<Storage,'setItem'>){storage.setItem(key(uid??'guest','vessel'),vessel);}
export interface ContactCache {rows:DirectoryContact[];at:number}
export function loadContactCache(uid:string|null,vessel:ContactVessel,storage:Pick<Storage,'getItem'>):ContactCache|null {
 if(!uid)return null;try{const value=JSON.parse(storage.getItem(key(uid,'cache:'+vessel))??'null');return value&&Number.isFinite(value.at)&&Array.isArray(value.rows)&&value.rows.every((row:unknown)=>validStoredContact(row,'shared')&&(row as DirectoryContact).vessel===vessel)?value:null;}catch{return null;}
}
export function saveContactCache(uid:string,vessel:ContactVessel,value:ContactCache,storage:Pick<Storage,'setItem'>){storage.setItem(key(uid,'cache:'+vessel),JSON.stringify(value));}
