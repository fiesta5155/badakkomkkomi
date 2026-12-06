import test from 'node:test';import assert from 'node:assert/strict';
import {plan,session} from './sharedSearchFixtures.mjs';
import {searchAreaSnapshot} from '../services/searchPlanRecord.ts';
import {prepareSharedSearch,sharedSearchId,type SharedSearchHistory} from '../services/sharedSearchHistoryModel.ts';
import {buildSearchHistoryMap,historyGeometryKey} from '../services/searchHistoryMapModel.ts';
import {createSharedSearchMapStore,type SharedSearchMapRead} from '../services/sharedSearchMapStore.ts';
import type {SearchHistoryEntry} from '../services/searchHistory.ts';
const flush=async()=>{for(let i=0;i<5;i++)await new Promise<void>(r=>setImmediate(r));};
function fixtures(){const p=plan(),s=session(),entry:SearchHistoryEntry={id:p.id,name:p.name,revision:p.revision,totalDistanceNm:p.plan.totalDistanceNm,createdAt:p.createdAt,updatedAt:p.updatedAt,area:searchAreaSnapshot(p.plan),sessions:[{id:s.id,planId:s.planId,planRevision:s.planRevision,vessel:'101',startedAt:s.startedAt,endedAt:s.endedAt,status:'completed',validPoints:0,area:s.planSnapshot.area}]};const input=prepareSharedSearch(p,[s],s.id);const shared:SharedSearchHistory={...input,id:sharedSearchId('owner',input),authorUid:'owner',updatedByUid:'owner',revision:1,recordStatus:'published',lastOperationId:crypto.randomUUID(),createdAt:{seconds:1,nanoseconds:0},updatedAt:{seconds:1,nanoseconds:0}};return{entry,shared};}
test('common map model merges identical origin+geometry without inventing cloud plans or sessions',()=>{
 const {entry,shared}=fixtures(),before=structuredClone({entry,shared}),map=buildSearchHistoryMap([entry],[shared],1000);assert.equal(map.length,1);assert.equal(map[0].records.length,1);assert.equal(map[0].records[0].source,'local-shared');assert.equal(map[0].records[0].sharedId,shared.id);assert.equal(map[0].records[0].sharedFetchedAt,1000);assert.equal('entry'in map[0],false);assert.deepEqual({entry,shared},before);
});
test('same geometry different sessions remain individual records; changed geometry of the same origin is never merged',()=>{
 const {entry,shared}=fixtures();entry.sessions.push({...entry.sessions[0],id:crypto.randomUUID(),vessel:'103',startedAt:entry.sessions[0].startedAt+1000});let map=buildSearchHistoryMap([entry],[shared],1000);assert.equal(map.length,1);assert.equal(map[0].records.length,2);
 const moved={...shared,vertices:shared.vertices.map(p=>({...p,lat:p.lat+.001})),center:{...shared.center,lat:shared.center.lat+.001}};map=buildSearchHistoryMap([entry],[moved],1000);assert.equal(map.length,2);assert.ok(map.flatMap(p=>p.records).filter(p=>p.sessionId===shared.sourceSessionId).every(p=>p.geometryWarning));
 const near={...shared,vertices:shared.vertices.map(p=>({...p,lat:p.lat+1e-12}))};assert.equal(buildSearchHistoryMap([entry],[near],1000).length,2);
});
test('ship/source/plan filters preserve exact record identity and tombstones never become polygons',()=>{
 const {entry,shared}=fixtures();assert.equal(buildSearchHistoryMap([entry],[shared],1,'103').length,0);assert.equal(buildSearchHistoryMap([entry],[shared],1,'all','shared').length,1);assert.equal(buildSearchHistoryMap([entry],[],1,'all','shared').length,0);assert.equal(buildSearchHistoryMap([],[shared],1,'all','local').length,0);
 assert.equal(buildSearchHistoryMap([],[shared],1)[0].records[0].source,'shared');
 const secondPublisher={...shared,id:'another-publisher',authorUid:'another'};
 assert.equal(buildSearchHistoryMap([entry],[shared,secondPublisher],1).length,1);assert.equal(buildSearchHistoryMap([entry],[shared,secondPublisher],1)[0].records.length,2);
 assert.equal(buildSearchHistoryMap([],[shared,secondPublisher],1).length,1);
 assert.equal(buildSearchHistoryMap([],[{...shared,recordStatus:'deleted'}],1).length,0);
 const only={...shared,sourceType:'plan_only' as const,sourceSessionId:null,sessionPlanRevision:null,startedAt:null,endedAt:null,geometrySource:'saved_plan' as const};assert.equal(buildSearchHistoryMap([],[only],1).length,0);const result=buildSearchHistoryMap([],[only],1,'all','all',true);assert.equal(result.length,1);assert.equal(result[0].records[0].endedAt,null);assert.equal(result[0].records[0].gpsRecorded,false);
 assert.equal(historyGeometryKey(shared.vertices),historyGeometryKey([...shared.vertices.slice(1),shared.vertices[0]].reverse()));
});
test('cloud state reads only ON, refreshes explicitly, and never publishes a late OFF/account response',async()=>{
 const {shared}=fixtures();let reads=0,release!:(v:SharedSearchMapRead)=>void,slow=false;const store=createSharedSearchMapStore(async()=>{reads++;return slow?new Promise(r=>{release=r;}):{records:[shared],invalidCount:0};});
 assert.equal(reads,0);store.setContext(false,'owner');store.refresh();store.invalidate();await flush();assert.equal(reads,0);store.setContext(true,'owner');await flush();assert.equal(reads,1);assert.equal(store.getSnapshot().records.length,1);store.refresh();await flush();assert.equal(reads,2);
 slow=true;store.refresh();store.setContext(false,'owner');release({records:[],invalidCount:3});await flush();assert.equal(store.getSnapshot().records.length,1);assert.equal(store.getSnapshot().invalidCount,0);store.setContext(true,'new-owner');assert.equal(store.getSnapshot().records.length,0);store.setContext(false,null);release({records:[shared],invalidCount:0});await flush();assert.equal(store.getSnapshot().uid,null);assert.equal(store.getSnapshot().records.length,0);
});
test('network/offline retain only the same accounts last good memory; permission denial removes all shared data',async()=>{
 const {shared}=fixtures();let failure:string|null=null,online=true,clock=100;const store=createSharedSearchMapStore(async()=>{if(failure)throw Object.assign(Error('qa'),{code:failure});return{records:[shared],invalidCount:1};},{online:()=>online,now:()=>clock});store.setContext(true,'owner');await flush();assert.equal(store.getSnapshot().status,'partial');assert.equal(store.getSnapshot().fetchedAt,100);
 failure='unavailable';clock=200;store.refresh();await flush();assert.equal(store.getSnapshot().status,'network');assert.equal(store.getSnapshot().records.length,1);assert.equal(store.getSnapshot().fetchedAt,100);assert.equal(store.getSnapshot().stale,true);
 online=false;store.connectivityChanged();assert.equal(store.getSnapshot().status,'offline');store.refresh();assert.equal(store.getSnapshot().fetchedAt,100);online=true;failure='permission-denied';store.refresh();await flush();assert.equal(store.getSnapshot().status,'permission');assert.equal(store.getSnapshot().records.length,0);assert.equal(store.getSnapshot().fetchedAt,null);
 store.setContext(true,'other');assert.equal(store.getSnapshot().records.length,0);
});
test('changes made through management while OFF invalidate memory without triggering a cloud read',async()=>{
 let reads=0;const store=createSharedSearchMapStore(async()=>{reads++;return{records:[],invalidCount:0};});store.setContext(true,'owner');await flush();assert.equal(store.getSnapshot().loaded,true);assert.equal(store.getSnapshot().status,'success');store.setContext(false,'owner');store.invalidate();await flush();assert.equal(reads,1);store.setContext(true,'owner');await flush();assert.equal(reads,2);
});
test('management approval denial purges its account even while OFF and cannot purge another account',async()=>{
 const {shared}=fixtures();let reads=0;const store=createSharedSearchMapStore(async()=>{reads++;return{records:[shared],invalidCount:0};});
 store.setContext(true,'owner');await flush();store.setContext(false,'owner');store.denyAccess('owner');assert.equal(store.getSnapshot().status,'permission');assert.equal(store.getSnapshot().records.length,0);assert.equal(reads,1);
 store.setContext(true,'other');await flush();store.denyAccess('owner');assert.equal(store.getSnapshot().uid,'other');assert.equal(store.getSnapshot().records.length,1);assert.equal(reads,2);
});
test('all search access errors use login/account messages instead of staff approval',async()=>{
 const denied=async()=>{throw Object.assign(Error('denied'),{code:'permission-denied'});};
 const current=createSharedSearchMapStore(denied,{permissionMessage:'계정 확인',loginMessage:'Google 로그인'}),legacy=createSharedSearchMapStore(denied);
 current.setContext(true,null);assert.equal(current.getSnapshot().error,'Google 로그인');current.setContext(true,'owner');await flush();assert.equal(current.getSnapshot().error,'계정 확인');current.denyAccess('owner');assert.equal(current.getSnapshot().error,'계정 확인');legacy.setContext(true,'owner');await flush();assert.match(legacy.getSnapshot().error,/Google 로그인/);assert.doesNotMatch(legacy.getSnapshot().error,/승인/);
});
