import type {SearchHistoryMapRecord} from './searchHistoryMapModel.ts';
import {isSearchPlanId} from './searchPlanRecord.ts';
export interface SearchRecordManagementTarget {planId:string;sessionId:string|null}
export interface SearchRecordManagementRequest {serial:number;target:SearchRecordManagementTarget|null;shared:boolean}
// A remote source ID is never proof that a matching local record exists.
export function searchRecordManagementTarget(record?:Pick<SearchHistoryMapRecord,'source'|'planId'|'sessionId'>):SearchRecordManagementTarget|null{
 if(!record||!['local','local-shared'].includes(record.source)||!isSearchPlanId(record.planId)||record.sessionId!==null&&!isSearchPlanId(record.sessionId))return null;
 return{planId:record.planId,sessionId:record.sessionId};
}
