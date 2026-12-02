import test from 'node:test';import assert from 'node:assert/strict';
import {plan,session} from './sharedSearchFixtures.mjs';
import {prepareSharedSearch,sharedSearchId,sharedSearchPayload} from '../services/sharedSearchHistoryModel.ts';
import {requireGpsSession,type SearchGpsSession} from '../services/searchGpsModel.ts';
import {createSearchGpsRecorder} from '../services/searchGpsRecorder.ts';
import type {SearchPlanRepository} from '../services/searchPlanRepository.ts';
test('GPS and plan IDs are deterministic, distinct across users and sessions; sharing excludes private data',()=>{
 const p=plan(),s=session(),gps=prepareSharedSearch(p,[s],s.id),only=prepareSharedSearch(p,[],null,'103');
 assert.equal(sharedSearchId('owner',gps),sharedSearchId('owner',structuredClone(gps)));
 assert.notEqual(sharedSearchId('owner',gps),sharedSearchId('owner',only));assert.notEqual(sharedSearchId('other',gps),sharedSearchId('owner',gps));
 assert.notEqual(sharedSearchId('owner',{...gps,sourceSessionId:'00000000-0000-4000-8000-000000000003'}),sharedSearchId('owner',gps));
 assert.equal(only.startedAt,null);assert.equal(only.endedAt,null);assert.equal(JSON.stringify(gps).includes('samples'),false);assert.equal('name'in gps,false);
 assert.equal('email'in sharedSearchPayload({...gps,email:'private'} as typeof gps),false);
 const unknownShip=structuredClone(s);delete unknownShip.vessel;delete unknownShip.planSnapshot.vessel;
 assert.throws(()=>prepareSharedSearch(p,[unknownShip],unknownShip.id),/선박/);
 assert.equal(prepareSharedSearch(p,[unknownShip],unknownShip.id,'103').vessel,'103');assert.equal(unknownShip.vessel,undefined);
});
test('sharing blocks incomplete/legacy sessions, mismatched plans, missing vessel and plans with GPS',()=>{
 const p=plan(),s=session();assert.throws(()=>prepareSharedSearch(p,[],null),/선박/);assert.throws(()=>prepareSharedSearch(p,[s],null,'101'),/회차별/);
 for(const status of ['recording','paused','interrupted'] as const){const row={...s,status,endedAt:null};assert.throws(()=>prepareSharedSearch(p,[row],row.id));}
 const legacy={...s};delete legacy.planSnapshot;assert.throws(()=>prepareSharedSearch(p,[legacy],s.id),/스냅샷/);legacy.planRevision=2;assert.throws(()=>prepareSharedSearch(p,[legacy],s.id),/버전/);
 for(const patch of [{vertices:[s.planSnapshot.area.corners[0]]},{vessel:'102'},{endedAt:atBefore(s.startedAt)},{method:'invalid'}])assert.throws(()=>sharedSearchPayload({...prepareSharedSearch(p,[s],s.id),...patch} as never));
});
function atBefore(n:number){return n-1;}
test('new recorder snapshots are independent from future plan edits and survive finish/recovery validation',async()=>{
 let clock=Date.now();const rows=new Map<string,SearchGpsSession>();
 const repo={saveGps:async(s:SearchGpsSession,rev:number)=>{const row={...requireGpsSession(s),revision:rev+1};rows.set(s.id,row);return row;}} as SearchPlanRepository;
 const c=createSearchGpsRecorder({repository:repo,now:()=>clock,watch:()=>()=>{},schedule:()=>()=>{}}),p=plan();c.setNextVessel('103');await c.start(p);
 const original=structuredClone(c.getSnapshot().session!.planSnapshot);p.plan.center.lat+=1;p.revision++;
 assert.deepEqual(c.getSnapshot().session!.planSnapshot,original);clock+=1000;await c.finish();const s=[...rows.values()][0];assert.deepEqual(s.planSnapshot,original);
 const newer=plan();newer.revision=2;const input=prepareSharedSearch(newer,[s],s.id);assert.equal(input.sourcePlanRevision,1);assert.deepEqual(input.vertices,original!.area.corners);
 const bad=structuredClone(s);bad.planSnapshot!.revision++;assert.throws(()=>requireGpsSession(bad));c.dispose();
});
