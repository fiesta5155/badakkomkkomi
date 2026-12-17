import {isSearchPlanId} from './searchPlanRecord.ts';
import {gpsSegments,type SearchGpsSession} from './searchGpsModel.ts';
import type {SearchCoordinate} from './searchAreaGeometry.ts';
export interface SearchBounds {south:number;north:number;west:number;east:number}
export interface PerformedAreaData {title?:string;bounds:SearchBounds;date:string;vessel:''|'101'|'103';memo:string}
export interface PerformedArea extends PerformedAreaData {schemaVersion:1;kind:'performed';confirmed:true;id:string;authorUid:string;sourcePlanId:string|null;sourceSessionId:string|null;createdAt:number;updatedAt:number;revision:number}
export interface SharedPerformedArea extends PerformedAreaData {schemaVersion:1;kind:'performed';confirmed:true;id:string;recordId:string;authorUid:string;authorName?:string;authorOfficeId?:string;sourceRevision:number;revision:number;recordStatus:'published'|'deleted';lastOperationId:string;updatedByUid:string;createdAt:{seconds:number;nanoseconds:number};updatedAt:{seconds:number;nanoseconds:number}}
export const performedUid=(uid:unknown):uid is string=>typeof uid==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(uid);
export function validSearchBounds(b:SearchBounds):boolean {return !!b&&Object.keys(b).sort().join(',')==='east,north,south,west'&&[b.south,b.north,b.west,b.east].every(Number.isFinite)&&b.south>-90&&b.north<90&&b.west>=-180&&b.east<=180&&b.north>b.south&&b.east>b.west&&b.east-b.west<180;}
export function boundsCorners(b:SearchBounds):SearchCoordinate[]{return[{lat:b.north,lng:b.west},{lat:b.north,lng:b.east},{lat:b.south,lng:b.east},{lat:b.south,lng:b.west}];}
export function boundsBetween(a:SearchCoordinate,b:SearchCoordinate):SearchBounds|null {const bounds={south:Math.min(a.lat,b.lat),north:Math.max(a.lat,b.lat),west:Math.min(a.lng,b.lng),east:Math.max(a.lng,b.lng)};return validSearchBounds(bounds)?bounds:null;}
export function boundsFromGps(session:SearchGpsSession):SearchBounds|null {const points=session.samples.filter(p=>p.quality==='valid'&&p.lat!==null&&p.lng!==null&&Number.isFinite(p.lat)&&Number.isFinite(p.lng));if(points.length<2)return null;const b={south:Math.min(...points.map(p=>p.lat!)),north:Math.max(...points.map(p=>p.lat!)),west:Math.min(...points.map(p=>p.lng!)),east:Math.max(...points.map(p=>p.lng!))};return validSearchBounds(b)?b:null;}
export const performedGpsPaths=(s:SearchGpsSession)=>gpsSegments(s);
export function performedData(d:PerformedAreaData):PerformedAreaData {
 if(d?.title!==undefined&&(typeof d.title!=='string'||d.title.length>100))throw Error('기록 제목은 100자 이내로 입력하세요.');
 if(!validSearchBounds(d?.bounds)||!['','101','103'].includes(d.vessel)||typeof d.memo!=='string'||d.memo.length>500||typeof d.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!Number.isFinite(Date.parse(d.date+'T00:00:00Z'))||new Date(d.date+'T00:00:00Z').toISOString().slice(0,10)!==d.date)throw Error('수행구역·날짜·선박·메모를 확인하세요.');
 return{...(d.title===undefined?{}:{title:d.title}),bounds:{south:d.bounds.south,north:d.bounds.north,west:d.bounds.west,east:d.bounds.east},date:d.date,vessel:d.vessel,memo:d.memo};
}
export const performedDate=(at=Date.now())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(at);
export function requirePerformedArea(value:unknown):PerformedArea {
 const r=value as PerformedArea,keys=['schemaVersion','kind','confirmed','id','authorUid','sourcePlanId','sourceSessionId','createdAt','updatedAt','revision','bounds','date','vessel','memo'];
 if(!r||keys.some(key=>!Object.hasOwn(r,key))||Object.keys(r).some(key=>!keys.includes(key)&&key!=='title')||r.schemaVersion!==1||r.kind!=='performed'||r.confirmed!==true||!isSearchPlanId(r.id)||!performedUid(r.authorUid)||r.sourcePlanId!==null&&!isSearchPlanId(r.sourcePlanId)||r.sourceSessionId!==null&&(!isSearchPlanId(r.sourceSessionId)||!r.sourcePlanId)||![r.createdAt,r.updatedAt,r.revision].every(v=>Number.isSafeInteger(v)&&v>0)||r.updatedAt<r.createdAt)throw Error('수행구역 기록을 검증할 수 없습니다.');
 return{...r,...performedData(r)};
}
export const performedSharedId=(uid:string,id:string)=>{if(!performedUid(uid)||!isSearchPlanId(id))throw Error('수행구역 식별자가 올바르지 않습니다.');return'area_'+uid+'_'+id;};
export function parseSharedPerformed(id:string,value:unknown):SharedPerformedArea {
 const r=value as SharedPerformedArea,keys=['schemaVersion','kind','confirmed','recordId','authorUid','sourceRevision','revision','recordStatus','lastOperationId','updatedByUid','createdAt','updatedAt','bounds','date','vessel','memo'];
 const stamp=(t:SharedPerformedArea['createdAt'])=>t&&Number.isSafeInteger(t.seconds)&&Number.isInteger(t.nanoseconds)&&t.nanoseconds>=0&&t.nanoseconds<1e9;
 if(!r||keys.some(key=>!Object.hasOwn(r,key))||Object.keys(r).some(key=>!keys.includes(key)&&!['title','authorName','authorOfficeId'].includes(key))||r.schemaVersion!==1||r.kind!=='performed'||r.confirmed!==true||id!==performedSharedId(r.authorUid,r.recordId)||!performedUid(r.updatedByUid)||!isSearchPlanId(r.lastOperationId)||![r.sourceRevision,r.revision].every(v=>Number.isSafeInteger(v)&&v>0)||!['published','deleted'].includes(r.recordStatus)||!stamp(r.createdAt)||!stamp(r.updatedAt))throw Error('공용 수행구역을 검증할 수 없습니다.');
 return{...r,...performedData(r),id};
}
export interface PerformedAreaView {key:string;area:PerformedAreaData;authorUid:string;local?:PerformedArea;shared?:SharedPerformedArea}
export interface PerformedMapItem {id:string;vertices:SearchCoordinate[];center:SearchCoordinate;label:string;planOnly:false;records:PerformedAreaView[]}
export function performedMapLabel(area:PerformedAreaData,now=new Date()):string {
 const year=new Intl.DateTimeFormat('en',{timeZone:'Asia/Seoul',year:'numeric'}).format(now);
 const date=(area.date.startsWith(year+'-')?area.date.slice(5):area.date.slice(2)).replaceAll('-','.');
 return (area.vessel?area.vessel+'호':'선박 미지정')+'\n'+date;
}
export function performedViews(local:readonly PerformedArea[],shared:readonly SharedPerformedArea[]):PerformedAreaView[]{
 const live=shared.filter(r=>r.recordStatus==='published'),views:PerformedAreaView[]=[],used=new Set<string>();
 for(const l of local){const s=live.find(s=>s.authorUid===l.authorUid&&s.recordId===l.id),same=s&&['south','north','west','east'].every(k=>s.bounds[k as keyof SearchBounds]===l.bounds[k as keyof SearchBounds]);if(same)used.add(s.id);const area=same&&s.sourceRevision>=l.revision&&s.updatedAt.seconds*1000+s.updatedAt.nanoseconds/1e6>=l.updatedAt?s:l;views.push({key:l.authorUid+':'+l.id+(s&&!same?':local':''),area,authorUid:l.authorUid,local:l,...(same?{shared:s}:{})});}
 for(const s of live)if(!used.has(s.id))views.push({key:s.authorUid+':'+s.recordId+':shared',area:s,authorUid:s.authorUid,shared:s});return views;
}
export function performedMapItems(views:readonly PerformedAreaView[],vessel:string,source:string):PerformedMapItem[]{
 const matches=(a:PerformedAreaData)=>vessel==='all'||(vessel==='unspecified'?a.vessel==='':a.vessel===vessel);
 return views.flatMap(v=>{const choices=source==='local'?[v.local]:source==='shared'?[v.shared]:[v.area,v.local,v.shared],area=choices.find((a):a is PerformedAreaData=>!!a&&matches(a));if(!area)return[];return[{id:v.key,vertices:boundsCorners(area.bounds),center:{lat:(area.bounds.north+area.bounds.south)/2,lng:(area.bounds.west+area.bounds.east)/2},label:performedMapLabel(area),planOnly:false,records:[{...v,area}]}];});
}
