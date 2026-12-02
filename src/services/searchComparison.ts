import {gpsSegments,type SearchGpsSession} from './searchGpsModel.ts';
import {gpsActiveDuration} from './searchGpsTime.ts';
import type {StoredSearchPlan} from './searchPlanRecord.ts';
export const SEARCH_SESSION_COLORS=['#0284c7','#0f766e','#7c3aed','#b45309'] as const;
export interface SearchComparison {plan:StoredSearchPlan;rows:SearchGpsSession[];selected:string[];showPlan:boolean}
export interface SearchDisplayTrack {sessionId:string;label:string;color:string;dash:string|null;live:boolean;paths:ReturnType<typeof gpsSegments>}
const segments=new WeakMap<SearchGpsSession['samples'],ReturnType<typeof gpsSegments>>();
export function cachedGpsSegments(row:SearchGpsSession){let paths=segments.get(row.samples);if(!paths){paths=gpsSegments(row);segments.set(row.samples,paths);}return paths;}
export function comparisonRows(comparison:SearchComparison,current:SearchGpsSession|null){const rows=comparison.rows.map(row=>current?.id===row.id?current:row);if(current&&current.planId===comparison.plan.id&&!rows.some(row=>row.id===current.id))rows.push(current);return rows.sort((a,b)=>a.startedAt-b.startedAt||a.id.localeCompare(b.id));}
export const ongoing=(row:SearchGpsSession|null)=>!!row&&row.status!=='completed';
export function selectedComparisonRows(comparison:SearchComparison,current:SearchGpsSession|null){return comparisonRows(comparison,current).filter(row=>comparison.selected.includes(row.id)||ongoing(current)&&row.id===current?.id);}
export function savedSessionStyle(ordinal:number){return{color:SEARCH_SESSION_COLORS[ordinal%SEARCH_SESSION_COLORS.length],dash:[null,'6 3','2 3'][Math.floor(ordinal/SEARCH_SESSION_COLORS.length)%3]};}
export function comparisonDisplayTracks(comparison:SearchComparison,current:SearchGpsSession|null):SearchDisplayTrack[]{return comparisonRows(comparison,current).flatMap((row,i)=>{const live=ongoing(current)&&row.id===current?.id;if(!live&&!comparison.selected.includes(row.id))return[];return[{sessionId:row.id,label:(i+1)+'차 수색'+(live?' · 현재 기록':''),...savedSessionStyle(i),...(live?{color:'#E53935',dash:null}:{}),live,paths:cachedGpsSegments(row)}];}).sort((a,b)=>Number(a.live)-Number(b.live));}
export function sessionComparison(plan:StoredSearchPlan,row:SearchGpsSession,clock?:number,runningSince:number|null=null){
 // elapsedMs is recorder uptime, NOT measured travel/search time. Wall elapsed
 // includes pauses; incomplete archived records stop at their saved horizon.
 const end=row.endedAt??Math.max(row.updatedAt,clock??row.updatedAt),elapsedMs=Number.isFinite(row.startedAt)&&Number.isFinite(end)&&end>=row.startedAt?end-row.startedAt:NaN,activeMs=gpsActiveDuration(row.elapsedMs,row.status==='recording'&&runningSince===null?'paused':row.status,clock??row.updatedAt,runningSince)??NaN,planMs=plan.plan.estimatedHours*3_600_000;
 const interruptions=row.gaps.filter(g=>g.reason!=='end'&&g.reason!=='resume'),counts={gps:0,pause:0,mob:0,background:0,recovery:0,storage:0,other:0};
 for(const gap of interruptions){if(gap.reason==='MOB')counts.mob++;else if(gap.reason==='pause')counts.pause++;else if(['background','closed'].includes(gap.reason))counts.background++;else if(gap.reason==='recovered')counts.recovery++;else if(gap.reason==='storage-error')counts.storage++;else if(gap.reason.startsWith('gps-')||['timeout','poor-accuracy','invalid','stale','out-of-order','jump'].includes(gap.reason))counts.gps++;else counts.other++;}
 return{distanceNm:row.distanceNm,elapsedMs,activeMs,deltaNm:row.distanceNm-plan.plan.totalDistanceNm,deltaMs:elapsedMs-planMs,segments:cachedGpsSegments(row).length,interruptions:interruptions.length,counts,changedPlan:row.planRevision!==plan.revision||Math.abs(row.plannedDistanceNm-plan.plan.totalDistanceNm)>1e-9};
}
export function comparisonDuration(ms:number,signed=false){if(!Number.isFinite(ms))return'—';const abs=Math.abs(ms),sign=signed&&ms!==0?(ms>0?'+':'−'):'';if(abs>0&&abs<60_000)return sign+'1분 미만';const minutes=Math.round(abs/60_000);return sign+(minutes>=60?Math.floor(minutes/60)+'시간 ':'')+(minutes%60)+'분';}
export function comparisonDistance(nm:number,signed=false){if(!Number.isFinite(nm))return'—';const sign=signed&&nm!==0?(nm>0?'+':'−'):'';return sign+(Math.abs(nm)>0&&Math.abs(nm)<.01?'<0.01':Math.abs(nm).toFixed(2))+' NM';}
