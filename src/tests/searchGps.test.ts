import test from 'node:test';import assert from 'node:assert/strict';
import {createSearchGpsRecorder} from '../services/searchGpsRecorder.ts';
import {createForegroundGps} from '../services/foregroundGps.ts';
import {gpsDistance,requireGpsSession,SEARCH_GPS_LIMITS,type SearchGpsSession} from '../services/searchGpsModel.ts';
import {searchActualTracks,searchPlansZip} from '../services/searchPlanExport.ts';
import {makeSearchRecord} from '../services/searchPlanRecord.ts';import {createSearchPlan} from '../services/searchAreaGeometry.ts';import {generateSearchTrack} from '../services/searchTracks.ts';
import type {SearchPlanRepository} from '../services/searchPlanRepository.ts';import type {GpsFix,GpsFailure} from '../services/gpsPositionRequest.ts';import {unzipSync as unzipArchive,strFromU8} from 'fflate';
// These regression assertions compare original data payloads; QGIS companions have dedicated coverage.
const unzipSync=(bytes:Uint8Array)=>Object.fromEntries(Object.entries(unzipArchive(bytes)).filter(([name])=>/\.(geojson|json)$/.test(name)));

const id='00000000-0000-4000-8000-000000000001',at=Date.parse('2026-12-01T03:00:00.000Z');
function plan(){const area={...createSearchPlan('expanding-square',{lat:34.82,lng:128.55},null,id,new Date(at).toISOString())!,confirmed:true};const track=generateSearchTrack(area,{spacingNm:'.1',directionDeg:'0',speedKn:'6'});assert.equal(track.status,'ready');if(track.status!=='ready')throw Error();return makeSearchRecord(track.plan,'테스트 수색',id,new Date(at).toISOString());}
const flush=async()=>{for(let i=0;i<5;i++)await new Promise<void>(resolve=>setImmediate(resolve));};
function setup(advancing=false){let clock=at,serial=1,failSave=false;const rows=new Map<string,SearchGpsSession>(),timers=new Map<number,{time:number;fn:()=>void}>(),watches:{ok:(v:GpsFix)=>void;fail:(e:GpsFailure)=>void;live:boolean}[]=[];let timer=0;
 const repository={async saveGps(row:SearchGpsSession,expected:number){if(failSave)throw new DOMException('QA full','QuotaExceededError');assert.equal(rows.get(row.id)?.revision??0,expected);const saved={...requireGpsSession(row),revision:expected+1};rows.set(row.id,saved);return saved;},async recoveryGps(){return[...rows.values()].find(r=>r.status!=='completed')??null;}} as unknown as SearchPlanRepository;
 const controller=createSearchGpsRecorder({repository,now:()=>advancing?clock++:clock,id:()=>`00000000-0000-4000-8000-${String(++serial).padStart(12,'0')}`,watch:(ok,fail)=>{const w={ok,fail,live:true};watches.push(w);return()=>{w.live=false;};},schedule:(fn,ms)=>{const key=++timer;timers.set(key,{time:clock+ms,fn});return()=>{timers.delete(key);};}});
 return{controller,rows,watches,failSave(v:boolean){failSave=v;},time:()=>clock,step(ms:number){clock+=ms;},advance(ms:number){const end=clock+ms;while(true){const pair=[...timers].filter(([,v])=>v.time<=end).sort((a,b)=>a[1].time-b[1].time)[0];if(!pair)break;timers.delete(pair[0]);clock=pair[1].time;pair[1].fn();}clock=end;},fix(lat=34.82,lng=128.55,accuracy=8,timestamp=clock){watches.at(-1)!.ok({lat,lng,accuracy,timestamp,isSimulated:false});}};
}
test('explicit recording start/pause/resume/end keeps one watcher, excludes pause distances and ignores late callbacks',async()=>{
 const q=setup(),c=q.controller;assert.equal(q.watches.length,0);await c.start(plan());await c.start(plan());assert.equal(q.watches.length,1);q.fix();q.step(1000);q.fix(34.8201);const distance=c.getSnapshot().session!.distanceNm;assert.ok(distance>0);c.pause();await flush();assert.equal(q.watches[0].live,false);const before=c.getSnapshot().session!.samples.length;q.watches[0].ok({lat:35,lng:129,accuracy:1,timestamp:q.time()+1,isSimulated:false});assert.equal(c.getSnapshot().session!.samples.length,before);q.step(60_000);await c.resume();q.fix(34.83);q.step(1000);q.fix(34.8301);assert.equal(c.getPaths().length,2);await c.finish();const s=c.getSnapshot().session!;assert.equal(s.status,'completed');assert.equal(q.watches.at(-1)!.live,false);assert.equal(s.elapsedMs,2000);assert.ok(Math.abs(s.distanceNm-distance*2)<1e-6);assert.deepEqual(requireGpsSession([...q.rows.values()][0]),[...q.rows.values()][0]);await c.start(plan());assert.equal(q.rows.size,2);assert.notEqual(c.getSnapshot().session!.id,s.id);c.dispose();await flush();
});
test('poor accuracy, invalid, stale, duplicate timestamps and jumps preserve quality and break paths',async()=>{
 const q=setup(),c=q.controller;await c.start(plan());q.fix();q.step(1000);q.fix(34.8201);const d=c.getSnapshot().session!.distanceNm;q.step(1000);q.fix(34.8202,128.55,500);q.step(1000);q.fix(34.8203);q.step(1000);q.fix(34.8204);q.fix(34.8204);q.step(1000);q.fix(100);q.step(1000);q.fix(34.8205,128.55,8,q.time()-40_000);q.step(1000);q.fix(34.8205);q.step(1000);q.fix(35.8);q.step(1000);q.fix(34.8206);q.step(1000);q.fix(34.8207);
 const samples=c.getSnapshot().session!.samples;for(const quality of ['poor-accuracy','out-of-order','invalid','stale','jump'])assert.ok(samples.some(p=>p.quality===quality),quality);assert.ok(c.getSnapshot().session!.distanceNm<d*5);await c.finish();assert.equal(gpsDistance(samples),c.getSnapshot().session!.distanceNm);assert.ok(c.getPaths().length>=3);c.dispose();
});
test('30-second interruption and GPS errors separate segments without inventing a bridge',async()=>{
 const q=setup(),c=q.controller;await c.start(plan());q.fix();q.step(1000);q.fix(34.8201);q.advance(SEARCH_GPS_LIMITS.gapMs);await flush();assert.match(c.getSnapshot().gpsError,/지연/);q.fix(34.83);q.step(1000);q.fix(34.8301);assert.equal(c.getPaths().length,2);q.watches.at(-1)!.fail('timeout');q.step(1000);q.fix(34.84);q.step(1000);q.fix(34.8401);assert.equal(c.getPaths().length,3);assert.equal(c.getSnapshot().gpsError,'');await c.finish();c.dispose();
});
test('MOB and background pause recording, never auto-resume, and permission denial stops watching',async()=>{
 const q=setup(),c=q.controller;await c.start(plan());q.fix();c.setMobActive(true);await flush();assert.equal(c.getSnapshot().session!.status,'paused');assert.equal(q.watches[0].live,false);c.setMobActive(false);assert.equal(q.watches.length,1);await c.resume();assert.equal(q.watches.length,2);c.background();await flush();assert.equal(c.getSnapshot().session!.status,'paused');await c.resume();q.watches.at(-1)!.fail('denied');await flush();assert.equal(c.getSnapshot().session!.status,'paused');assert.equal(q.watches.at(-1)!.live,false);assert.match(c.getSnapshot().gpsError,/권한/);await c.finish();c.dispose();
});
test('ordinary GPS yields to a recording session and resumes after the recording is saved', async () => {
  const q = setup(), search = q.controller;
  let generalWatches = 0, generalActive = false;
  const gps = createForegroundGps({ now: q.time, watch() {
    assert.ok(q.watches.every(watch => !watch.live));
    generalWatches++;
    generalActive = true;
    return () => { generalActive = false; };
  } });
  const unsubscribe = search.subscribe(() => {
    const record = search.getSnapshot().session;
    gps.setBlocked('recording', !!record && record.status !== 'completed');
  });
  search.setOnFix(gps.acceptExternal);
  gps.setSurface('map', 'notebook');
  gps.setVisible(true);
  assert.equal(generalActive, true);
  await search.start(plan());
  assert.equal(generalActive, false);
  q.fix();
  assert.equal(gps.getSnapshot()?.lat, 34.82);
  search.pause();
  await flush();
  assert.equal(generalActive, false);
  q.step(1000);
  await search.resume();
  q.fix(34.8201);
  await search.finish();
  assert.equal(generalActive, true);
  assert.equal(generalWatches, 2);
  assert.equal(search.getSnapshot().session?.samples.length, 2);
  assert.equal([...q.rows.values()][0].status, 'completed');
  unsubscribe();
  gps.setVisible(false);
  search.dispose();
});
test('periodic checkpoint, crash recovery and explicit resume never imply background GPS recording',async()=>{
 const q=setup(),c=q.controller;await c.start(plan());q.fix();q.advance(1000);q.fix(34.8201);q.advance(15_000);await flush();const saved=[...q.rows.values()][0];assert.equal(saved.samples.length,2);assert.equal(saved.status,'recording');c.dispose();await flush();const fresh=setup();fresh.step(20_000);fresh.rows.set(saved.id,saved);await fresh.controller.initialize();assert.equal(fresh.controller.getSnapshot().recovery!.id,saved.id);assert.equal(fresh.watches.length,0);await fresh.controller.recover();assert.equal(fresh.controller.getSnapshot().session!.status,'interrupted');assert.equal(fresh.watches.length,0);fresh.step(20_000);await fresh.controller.resume();assert.equal(fresh.watches.length,1);fresh.fix(34.83);fresh.step(1000);fresh.fix(34.8301);assert.equal(fresh.controller.getPaths().length,2);await fresh.controller.finish();fresh.controller.dispose();
});
test('quota failure pauses watcher and keeps in-memory GPS data for saving again',async()=>{
 const q=setup(),c=q.controller;await c.start(plan());q.fix();q.step(1000);q.fix(34.8201);q.failSave(true);q.advance(15000);await flush();assert.equal(c.getSnapshot().session!.status,'paused');assert.equal(c.getSnapshot().session!.samples.length,2);assert.match(c.getSnapshot().error,/공간/);assert.equal(q.watches[0].live,false);q.failSave(false);await c.retrySave();await c.finish();assert.equal([...q.rows.values()][0].samples.length,2);c.dispose();
});
test('actual tracks export uninterrupted segments as longitude-first MultiLineString, with no GPS bridge in ZIP',async()=>{
 const q=setup(),c=q.controller;await c.start(plan());q.fix();q.step(1000);q.fix(34.8201);c.pause();await flush();q.step(1000);await c.resume();q.fix(34.83);q.step(1000);q.fix(34.8301);await c.finish();const s=c.getSnapshot().session!,fc=searchActualTracks([s],true);assert.equal(fc.features[0].geometry.type,'MultiLineString');assert.equal(fc.features[0].geometry.coordinates.length,2);assert.deepEqual(fc.features[0].geometry.coordinates[0][0],[128.55,34.82]);assert.equal(fc.features[0].properties.session_id,s.id);assert.equal(fc.features[0].properties.plan_id,id);const files=unzipSync(searchPlansZip([plan()],[s]));assert.equal(Object.keys(files).length,4);assert.equal(JSON.parse(strFromU8(files['actual_tracks.geojson'])).features.length,1);assert.throws(()=>searchActualTracks([s,s]));const bad=structuredClone(s);bad.distanceNm+=100;assert.throws(()=>requireGpsSession(bad));assert.throws(()=>searchActualTracks([bad]));c.dispose();
});
test('a failed initial checkpoint creates no watcher and leaves the original completed view available',async()=>{const q=setup();q.failSave(true);await q.controller.start(plan());assert.equal(q.controller.getSnapshot().session,null);assert.equal(q.watches.length,0);assert.equal(q.rows.size,0);assert.match(q.controller.getSnapshot().error,/공간/);q.failSave(false);await q.controller.start(plan());assert.equal(q.watches.length,1);await q.controller.finish();q.controller.dispose();});
test('a pending lock cannot start GPS after MOB activation or recorder disposal',async()=>{for(const action of ['mob','dispose']){let unlocks=0,resolve!:(fn:()=>void)=>void,watches=0;const gate=new Promise<()=>void>(r=>{resolve=r;}),q=setup(),c=createSearchGpsRecorder({repository:{} as SearchPlanRepository,now:q.time,acquire:()=>gate,watch:()=>{watches++;return()=>{};}});const starting=c.start(plan());if(action==='mob')c.setMobActive(true);else c.dispose();resolve(()=>{unlocks++;});await starting;assert.equal(watches,0);assert.equal(unlocks,1);assert.equal(c.getSnapshot().session,null);c.dispose();}});

test('advancing clock uses one completed timestamp in memory, storage and immediate comparison',async()=>{const q=setup(true),c=q.controller;await c.start(plan());q.fix();q.step(1000);q.fix(34.8201);await c.finish();const memory=c.getSnapshot().session!,stored=q.rows.get(memory.id)!;assert.equal(memory.endedAt,memory.updatedAt);assert.equal(memory.updatedAt,stored.updatedAt);assert.deepEqual(requireGpsSession(memory),stored);c.beginComparison(plan(),[memory],[memory.id]);assert.equal(c.getComparisonRows()[0].id,memory.id);c.dispose();});
test('failed final save preserves completion time and retry stores the exact completed record',async()=>{const q=setup(true),c=q.controller;await c.start(plan());q.fix();q.step(1000);q.fix(34.8201);q.failSave(true);await c.finish();const failed=c.getSnapshot().session!;assert.equal(failed.status,'completed');assert.equal(failed.endedAt,failed.updatedAt);assert.ok(c.getSnapshot().error);assert.equal(q.watches.at(-1)!.live,false);q.step(60000);q.failSave(false);await c.retrySave();const saved=c.getSnapshot().session!;assert.equal(saved.endedAt,failed.endedAt);assert.equal(saved.updatedAt,failed.updatedAt);assert.deepEqual(requireGpsSession(saved),q.rows.get(saved.id));assert.equal(c.getSnapshot().error,'');c.dispose();});

test('pending completed save cannot be discarded by comparison, navigation or a new start',async()=>{const q=setup(true),c=q.controller;await c.start(plan());q.fix();q.failSave(true);await c.finish();const row=c.getSnapshot().session!;c.closeComparison();c.clearView();assert.equal(c.getSnapshot().session!.id,row.id);await c.start(plan());assert.equal(c.getSnapshot().session!.id,row.id);assert.equal(q.watches.length,1);assert.match(c.getSnapshot().error,/저장 재시도/);q.failSave(false);await c.retrySave();assert.equal(c.getSnapshot().session!.endedAt,row.endedAt);c.clearView();assert.equal(c.getSnapshot().session,null);c.dispose();});

test('failed new-session initial save retains the previous completed revision for retry',async()=>{const q=setup(true),c=q.controller;await c.start(plan());await c.finish();const previous=c.getSnapshot().session!;q.failSave(true);await c.start(plan());assert.equal(c.getSnapshot().session!.id,previous.id);q.failSave(false);await c.retrySave();const retried=c.getSnapshot().session!;assert.equal(c.getSnapshot().error,'');assert.equal(retried.endedAt,previous.endedAt);assert.deepEqual(requireGpsSession(retried),q.rows.get(previous.id));await c.start(plan());assert.notEqual(c.getSnapshot().session!.id,previous.id);await c.finish();c.dispose();});

test('new vessel selection is optional, applies only at session start and survives recording/export',async()=>{const q=setup(),c=q.controller;await c.start(plan());assert.equal('vessel' in c.getSnapshot().session!,false);await c.finish();const legacy=c.getSnapshot().session!;c.setNextVessel('101');await c.start(plan());q.fix();q.step(1000);q.fix(34.8201);assert.equal(c.getSnapshot().session!.vessel,'101');c.setNextVessel('103');assert.equal(c.getSnapshot().session!.vessel,'101');await c.finish();const first=c.getSnapshot().session!;assert.equal(q.rows.get(first.id)!.vessel,'101');assert.equal(searchActualTracks([first],true).features[0].properties.vessel,'101');c.setNextVessel('103');await c.start(plan());assert.equal(c.getSnapshot().session!.vessel,'103');await c.finish();assert.equal('vessel' in legacy,false);assert.equal(q.rows.get(first.id)!.vessel,'101');assert.throws(()=>requireGpsSession({...first,vessel:'unknown'}));c.dispose();});
