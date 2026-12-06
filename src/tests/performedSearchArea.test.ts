import test from 'node:test';import assert from 'node:assert/strict';
import {boundsFromGps,boundsBetween,boundsCorners,requirePerformedArea,performedSharedId,parseSharedPerformed,performedViews,performedMapItems,performedGpsPaths,performedMapLabel,type PerformedArea} from '../services/performedSearchArea.ts';
import type {SearchGpsSession,SearchGpsSample} from '../services/searchGpsModel.ts';
import {performedSharePayload} from '../services/performedSearchSharing.ts';
const id='00000000-0000-4000-8000-000000000001',op='00000000-0000-4000-8000-000000000002',bounds={south:34.8,north:34.9,west:128.5,east:128.6};
const local=():PerformedArea=>({schemaVersion:1,kind:'performed',confirmed:true,id,authorUid:'owner',bounds:{...bounds},date:'2026-12-05',vessel:'101',memo:'북쪽 일부 시계 불량',sourcePlanId:null,sourceSessionId:null,createdAt:1,updatedAt:1,revision:1});
test('map labels use performed date only, KST year and no fabricated creation/share time',()=>{
 const area=local(),now=new Date('2026-12-06T00:00:00Z');assert.equal(performedMapLabel(area,now),'101호\n12.05');assert.equal(performedMapLabel({...area,date:'2025-12-05'},now),'101호\n25.12.05');assert.equal(performedMapLabel({...area,vessel:''},now),'선박 미지정\n12.05');assert.equal(performedMapLabel(area,new Date('2026-12-31T15:00:00Z')),'101호\n26.12.05');
});
test('optional performed title preserves legacy records and rejects invalid metadata',()=>{
 const old=local();assert.deepEqual(requirePerformedArea(old),old);const named={...old,title:'남쪽 순찰'};assert.equal(requirePerformedArea(named).title,named.title);
 for(const title of [null,42,'x'.repeat(101)])assert.throws(()=>requirePerformedArea({...old,title}));
 const remote=shared();const {id:sharedId,...raw}=remote;assert.equal(parseSharedPerformed(sharedId,{...raw,title:'공용 순찰'}).title,'공용 순찰');
 const pending=performedViews([{...named,revision:2,vessel:'103',date:'2026-12-04'}],[{...remote,sourceRevision:1,updatedAt:{seconds:9999999999,nanoseconds:0}}]);assert.equal(pending[0].area.title,named.title);assert.equal(performedMapItems(pending,'103','local').length,1);assert.equal(performedMapItems(pending,'all','all')[0].label,'103호\n12.04');
});
const shared=()=>{const l=local(),input=performedSharePayload({uid:l.authorUid,recordId:l.id,sourceRevision:1,input:l,operationId:op,expected:null,action:'save'});return parseSharedPerformed(performedSharedId(l.authorUid,l.id),{...input,revision:1,recordStatus:'published',lastOperationId:op,updatedByUid:l.authorUid,createdAt:{seconds:1,nanoseconds:0},updatedAt:{seconds:1,nanoseconds:0}});};
const point=(lat:number,lng:number,segment:number|null=1,quality:SearchGpsSample['quality']='valid'):SearchGpsSample=>({lat,lng,segment,quality,accuracy:8,timestamp:1,receivedAt:1});
test('GPS extrema produce an unrotated draft without mutating raw tracks or interpreting completion',()=>{
 const s={samples:[point(34.8,128.6),point(34.9,128.5),point(70,10,null,'poor-accuracy')],status:'paused'} as SearchGpsSession,before=structuredClone(s);
 assert.deepEqual(boundsFromGps(s),bounds);assert.deepEqual(boundsCorners(bounds),[{lat:34.9,lng:128.5},{lat:34.9,lng:128.6},{lat:34.8,lng:128.6},{lat:34.8,lng:128.5}]);assert.deepEqual(s,before);
});
test('missing, collinear and dateline GPS data require manual designation; manual corners are axis aligned',()=>{
 for(const samples of [[],[point(34,128)],[point(34,128),point(34,129)],[point(34,179.9),point(35,-179.9)]])assert.equal(boundsFromGps({samples} as SearchGpsSession),null);
 assert.deepEqual(boundsBetween({lat:34.9,lng:128.5},{lat:34.8,lng:128.6}),bounds);assert.equal(boundsBetween({lat:91,lng:128},{lat:34,lng:129}),null);
});
test('only explicitly confirmed performed documents validate; legacy plans never become performed areas',()=>{
 assert.deepEqual(requirePerformedArea(local()),local());for(const patch of [{confirmed:false},{kind:'plan_only'},{bounds:{...bounds,east:NaN}},{bounds:{...bounds,west:bounds.east}},{memo:'x'.repeat(501)},{date:'2026-02-30'},{samples:[]}])assert.throws(()=>requirePerformedArea({...local(),...patch}));
 assert.throws(()=>requirePerformedArea({schemaVersion:1,plan:{},sessions:[]}));
});
test('same origin/rectangle is displayed once, unrelated records and divergent rectangles remain distinct',()=>{
 const l=local(),s=shared();assert.equal(performedViews([l],[s]).length,1);assert.ok(performedViews([l],[s])[0].local);assert.ok(performedViews([l],[s])[0].shared);
 assert.equal(performedViews([{...l,id:op}],[s]).length,2);assert.equal(performedViews([l],[{...s,bounds:{...bounds,north:35}}]).length,2);
 const v=performedViews([l],[s]);assert.equal(performedMapItems(v,'103','all').length,0);assert.equal(performedMapItems(v,'101','shared').length,1);assert.equal(performedMapItems(v,'all','local')[0].label,performedMapLabel(l));
 const pending=performedViews([{...l,updatedAt:3000,memo:'로컬 수정'}],[{...s,memo:'공유 메모',vessel:'103'}]);assert.equal(pending.length,1);assert.equal(pending[0].area.memo,'로컬 수정');assert.equal(performedMapItems(pending,'103','shared')[0].records[0].area.memo,'공유 메모');assert.equal(performedMapItems(pending,'101','local')[0].records[0].area.memo,'로컬 수정');
});
test('GPS display preserves original disconnected paths, including points outside edited rectangle',()=>{
 const s={samples:[point(34,128),point(35,129),point(0,0,null,'invalid'),point(36,130,2),point(37,131,2)]} as SearchGpsSession;
 assert.deepEqual(performedGpsPaths(s),[[{lat:34,lng:128},{lat:35,lng:129}],[{lat:36,lng:130},{lat:37,lng:131}]]);
});
test('shared payload excludes GPS/private source links and rejects forged ownership commands',()=>{
 const l=local(),payload=performedSharePayload({uid:'owner',recordId:id,input:{...l,sourceSessionId:op} as PerformedArea,sourceRevision:1,operationId:op,expected:null,action:'save'});
 assert.equal('sourceSessionId'in payload,false);assert.equal('sourcePlanId'in payload,false);assert.equal('samples'in payload,false);assert.equal(payload.memo,l.memo);
 assert.throws(()=>performedSharePayload({uid:'other',recordId:id,input:l,sourceRevision:1,operationId:op,expected:shared(),action:'save'}));
 const adminPayload=performedSharePayload({uid:'admin',authorUid:'owner',recordId:id,input:l,sourceRevision:1,operationId:op,expected:shared(),action:'save'});assert.equal(adminPayload.authorUid,'owner');assert.throws(()=>performedSharePayload({uid:'admin',authorUid:'owner',recordId:id,input:l,sourceRevision:1,operationId:op,expected:null,action:'save'}));
 const s=shared();const {id:ignored,...raw}=s;void ignored;assert.throws(()=>parseSharedPerformed(s.id,{...raw,samples:[]}));
});
