import {requireSearchRecord,searchPlanSummary,validSearchSummary,SearchRecordError,type StoredSearchPlan,type SearchPlanSummary} from './searchPlanRecord.ts';
import {requireGpsSession,type SearchGpsSession} from './searchGpsModel.ts';
import {requirePerformedArea,type PerformedArea} from './performedSearchArea.ts';
export type LocalDeleteTarget={kind:'plan'|'gps'|'area';id:string;revision:number};
export interface LocalDeleteReview {targets:LocalDeleteTarget[];linkedGps:number;linkedAreas:number;signature:string}
export interface LocalDeleteSnapshot {plans:StoredSearchPlan[];summaries:SearchPlanSummary[];gps:SearchGpsSession[];areas:PerformedArea[]}
export const retainedPlanKey=(id:string)=>'gps-plan:'+id;
/** Pure transaction plan. No authentication or remote service participates in local deletion. */
export function prepareLocalDeletion(raw:LocalDeleteSnapshot,targets:readonly LocalDeleteTarget[],linked=false){
 if(!targets.length)throw Error('삭제할 자료를 선택하세요.');
 const unique=[...new Map(targets.map(t=>[t.kind+':'+t.id,t])).values()];
 const plans=new Set(unique.filter(t=>t.kind==='plan').map(t=>t.id)),gps=new Set(unique.filter(t=>t.kind==='gps').map(t=>t.id)),areas=new Set(unique.filter(t=>t.kind==='area').map(t=>t.id));
 for(const t of unique){const row=t.kind==='plan'?raw.summaries.find(r=>r.id===t.id):t.kind==='gps'?raw.gps.find(r=>r.id===t.id):raw.areas.find(r=>r.id===t.id);if(!row||row.revision!==t.revision)throw new SearchRecordError('conflict','자료가 변경됐습니다. 다시 조회하세요.');if(t.kind==='plan'&&!validSearchSummary(row))throw Error('계획 정보를 확인하세요.');}
 const linkedGps=raw.gps.filter(r=>plans.has(r.planId)),linkedAreas=raw.areas.filter(r=>!!r.sourcePlanId&&plans.has(r.sourcePlanId));
 const relatedGps=raw.gps.filter(r=>gps.has(r.id)||plans.has(r.planId));
 for(const row of relatedGps)if(requireGpsSession(row).status!=='completed')throw new SearchRecordError('conflict','진행 중인 GPS 기록과 연결 계획은 종료 후 삭제하세요.');
 if(linked){linkedGps.forEach(r=>gps.add(r.id));linkedAreas.forEach(r=>areas.add(r.id));}
 const signature=JSON.stringify([unique.slice().sort((a,b)=>(a.kind+a.id).localeCompare(b.kind+b.id)),linkedGps.map(r=>[r.id,r.revision]).sort(),linkedAreas.map(r=>[r.id,r.revision]).sort(),raw.areas.filter(r=>r.sourceSessionId&&gps.has(r.sourceSessionId)).map(r=>[r.id,r.revision]).sort()]);
 const backups:StoredSearchPlan[]=[];
 for(const id of plans)if(raw.gps.some(r=>r.planId===id&&!gps.has(r.id))||raw.areas.some(r=>r.sourcePlanId===id&&!areas.has(r.id))){const record=requireSearchRecord(raw.plans.find(r=>r.id===id));const summary=raw.summaries.find(row=>row.id===id),expected=searchPlanSummary(record);if(!summary||Object.keys(expected).some(key=>expected[key as keyof SearchPlanSummary]!==summary[key as keyof SearchPlanSummary]))throw Error('계획 본문과 목록 정보를 확인하세요.');backups.push(record);}
 const unlink=raw.areas.filter(r=>!areas.has(r.id)&&r.sourceSessionId&&gps.has(r.sourceSessionId)).map(r=>requirePerformedArea({...r,sourceSessionId:null,revision:r.revision+1}));
 return {review:{targets:unique,linkedGps:linkedGps.length,linkedAreas:linkedAreas.length,signature} satisfies LocalDeleteReview,plans:[...plans],gps:[...gps],areas:[...areas],backups,unlink};
}
