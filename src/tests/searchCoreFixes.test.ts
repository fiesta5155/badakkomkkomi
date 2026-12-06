import test from 'node:test';import assert from 'node:assert/strict';
import {prepareRecordingPlan} from '../services/searchRecordingPlan.ts';
import {gpsActiveDuration,gpsDurationLabel} from '../services/searchGpsTime.ts';
import {createSearchPlan} from '../services/searchAreaGeometry.ts';
import {generateSearchTrack} from '../services/searchTracks.ts';
import {makeSearchRecord,SearchRecordError,type StoredSearchPlan} from '../services/searchPlanRecord.ts';
import type {SearchPlanRepository} from '../services/searchPlanRepository.ts';
const id='00000000-0000-4000-8000-000000000001',at='2026-12-01T00:00:00.000Z';
function fixture(){
 const area={...createSearchPlan('expanding-square',{lat:34.82,lng:128.55},null,id,at)!,confirmed:true},result=generateSearchTrack(area,{spacingNm:'.1',directionDeg:'0',speedKn:'6'},at);if(result.status!=='ready')throw Error();
 const saved=makeSearchRecord(result.plan,'원본',id,at),draft={...result.plan,settings:{...result.plan.settings,speedKn:7},estimatedHours:result.plan.totalDistanceNm/7};
 const rows=new Map([[id,saved]]);let writes=0,fail=false;
 const repository={async get(key:string){const r=rows.get(key);if(!r)throw new SearchRecordError('not-found','없음');return structuredClone(r);},async create(record:StoredSearchPlan){writes++;if(fail)throw Error('저장 실패');rows.set(record.id,record);return record;},async update(plan:StoredSearchPlan['plan'],name:string,revision:number){writes++;if(fail)throw Error('저장 실패');assert.equal(revision,rows.get(plan.id)?.revision);const record={...saved,plan,name,revision:revision+1};rows.set(plan.id,record);return record;}} as SearchPlanRepository;
 return{saved,draft,rows,repository,writes:()=>writes,fail:()=>{fail=true;}};
}
test('GPS start with an unchanged saved plan reads only and retains revision',async()=>{const q=fixture(),r=await prepareRecordingPlan(q.repository,q.saved.plan,q.saved);assert.equal(r?.id,id);assert.equal(r?.revision,1);assert.equal(q.writes(),0);});
test('unsaved edits and cancelling start never write or replace an existing plan',async()=>{const q=fixture(),before=structuredClone(q.saved);assert.equal(await prepareRecordingPlan(q.repository,q.draft,q.saved),null);assert.equal(q.writes(),0);assert.deepEqual(q.rows.get(id),before);});
test('explicit update keeps plan ID and advances only that plan revision',async()=>{const q=fixture(),r=await prepareRecordingPlan(q.repository,q.draft,q.saved,'update');assert.equal(r?.id,id);assert.equal(r?.revision,2);assert.equal(r?.plan.settings.speedKn,7);assert.equal(q.writes(),1);});
test('explicit save-as creates a new linked plan and preserves the original',async()=>{const q=fixture(),r=await prepareRecordingPlan(q.repository,q.draft,q.saved,'new');assert.notEqual(r?.id,id);assert.equal(r?.plan.id,r?.id);assert.equal(q.rows.size,2);assert.deepEqual(q.rows.get(id),q.saved);});
test('discard chooses the existing saved geometry without any write',async()=>{const q=fixture(),r=await prepareRecordingPlan(q.repository,q.draft,q.saved,'discard');assert.deepEqual(r,q.saved);assert.equal(q.writes(),0);});
test('never-saved plans also require an explicit choice; stale revisions and failed saves reject',async()=>{const q=fixture();q.rows.clear();assert.equal(await prepareRecordingPlan(q.repository,q.draft,null),null);assert.equal(q.writes(),0);await assert.rejects(prepareRecordingPlan(q.repository,q.draft,null,'discard'));const r=await prepareRecordingPlan(q.repository,q.draft,null,'new');assert.ok(r);const p=fixture();p.rows.set(id,{...p.saved,revision:2});await assert.rejects(prepareRecordingPlan(p.repository,p.draft,p.saved,'update'),/변경/);const f=fixture();f.fail();await assert.rejects(prepareRecordingPlan(f.repository,f.draft,f.saved,'new'),/저장 실패/);assert.deepEqual(f.rows.get(id),f.saved);});
test('GPS start offers only applicable choices and never requests a choice for unchanged saved plans',async()=>{
 const q=fixture();let choices:readonly string[]=[];await prepareRecordingPlan(q.repository,q.draft,q.saved,undefined,next=>{choices=next;});assert.deepEqual(choices,['update','new','discard']);assert.equal(q.writes(),0);
 await prepareRecordingPlan(q.repository,q.draft,null,undefined,next=>{choices=next;});assert.deepEqual(choices,['new']);assert.equal(q.writes(),0);
 q.rows.clear();await prepareRecordingPlan(q.repository,q.draft,null,undefined,next=>{choices=next;});assert.deepEqual(choices,['new']);assert.equal(q.writes(),0);
 const unchanged=fixture();await prepareRecordingPlan(unchanged.repository,unchanged.saved.plan,unchanged.saved,undefined,()=>{throw Error('Unchanged plans must not show a choice');});assert.equal(unchanged.writes(),0);
 const stale=fixture();stale.rows.set(id,{...stale.saved,revision:2});await assert.rejects(prepareRecordingPlan(stale.repository,stale.draft,stale.saved,undefined,()=>{throw Error('Stale plans must not offer unsafe choices');}),/변경/);assert.equal(stale.writes(),0);
});
test('GPS time labels reject corrupt data without converting it to normal zero',()=>{
 for(const value of [undefined,null,NaN,Infinity,-1,'0']){assert.equal(gpsActiveDuration(value,'paused',0,null),null);assert.equal(gpsDurationLabel(value as number),'시간 정보 없음');}
 assert.equal(gpsActiveDuration(60000,'recording',120000,60000),120000);assert.equal(gpsDurationLabel(120000),'0시간 2분');
 assert.equal(gpsActiveDuration(60000,'paused',undefined,undefined),60000);assert.equal(gpsActiveDuration(60000,'completed',NaN,null),60000);
 assert.equal(gpsActiveDuration(0,'recording',120000,undefined),null);assert.equal(gpsActiveDuration(0,'recording',undefined,0),null);assert.equal(gpsDurationLabel(0),'0시간 0분');
});
