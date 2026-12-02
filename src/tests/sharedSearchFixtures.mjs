import {createSearchPlan} from '../services/searchAreaGeometry.ts';
import {generateSearchTrack} from '../services/searchTracks.ts';
import {makeSearchRecord,searchAreaSnapshot} from '../services/searchPlanRecord.ts';
export const planId='00000000-0000-4000-8000-000000000001',sessionId='00000000-0000-4000-8000-000000000002',at=Date.parse('2026-12-01T03:00:00Z');
export function plan(){const area={...createSearchPlan('expanding-square',{lat:34.82,lng:128.55},null,planId,new Date(at).toISOString()),confirmed:true};const track=generateSearchTrack(area,{spacingNm:'.1',directionDeg:'0',speedKn:'6'});if(track.status!=='ready')throw Error();return makeSearchRecord(track.plan,'테스트 수색',planId,new Date(at).toISOString());}
export function session(){const p=plan();return{schemaVersion:1,id:sessionId,planId,planRevision:1,planSnapshot:{planId,revision:1,area:searchAreaSnapshot(p.plan),vessel:'101'},vessel:'101',plannedDistanceNm:p.plan.totalDistanceNm,startedAt:at,endedAt:at+1000,updatedAt:at+1000,status:'completed',samples:[],gaps:[],distanceNm:0,elapsedMs:1000,revision:2};}
