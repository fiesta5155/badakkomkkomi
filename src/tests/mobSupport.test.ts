import test from 'node:test';
import assert from 'node:assert/strict';
import { createMobSupport } from '../services/mobSupport.ts';
import { requestGpsPosition, MOB_GPS_OPTIONS, type GpsFix, type GpsFailure } from '../services/gpsPositionRequest.ts';
const fix: GpsFix = { lat: 34.8, lng: 128.5, accuracy: 12, timestamp: 1796000000000, isSimulated: false };
function clock() {
  let now = 0; const timers = new Set<{ at: number; fn: () => void }>();
  return { now: () => now, schedule(fn: () => void, ms: number) { const timer = { at: now + ms, fn }; timers.add(timer); return () => { timers.delete(timer); }; },
    advance(ms: number) { const end = now + ms; while (true) { const t = [...timers].filter(t => t.at <= end).sort((a,b) => a.at-b.at)[0]; if (!t) break; now=t.at; timers.delete(t); t.fn(); } now=end; }, count: () => timers.size };
}
function setup() {
  const time=clock(), requests: { success: (fix: GpsFix) => void; failure: (reason: GpsFailure) => void; cancelled: boolean }[] = [], locations: GpsFix[]=[];
  const mob=createMobSupport({ ...time, now:()=>fix.timestamp+time.now(), requestGps(success,failure) { const r={success,failure,cancelled:false}; requests.push(r); return () => {r.cancelled=true;}; } });
  mob.setOnLocation(p=>locations.push(p)); return {mob,time,requests,locations};
}
test('first click arms for five seconds with countdown and no GPS, then returns to default',()=>{
 const s=setup();s.mob.press();assert.equal(s.mob.getSnapshot().phase,'armed');assert.equal(s.mob.getSnapshot().remaining,5);assert.equal(s.requests.length,0);
 s.time.advance(4000);assert.equal(s.mob.getSnapshot().remaining,1);s.time.advance(1000);assert.equal(s.mob.getSnapshot().phase,'default');assert.equal(s.time.count(),0);
});
test('second click activates immediately once; timer/repeated clicks cannot end or duplicate it',()=>{
 const s=setup();s.mob.press();s.time.advance(4999);s.mob.press();for(let i=0;i<15;i++)s.mob.press();
 assert.equal(s.requests.length,1);assert.equal(s.mob.getSnapshot().gps,'pending');s.time.advance(20000);assert.equal(s.mob.getSnapshot().phase,'active');
 s.requests[0].success(fix);assert.deepEqual(s.locations,[fix]);assert.equal(s.mob.getSnapshot().fix?.timestamp,fix.timestamp);s.mob.end();assert.equal(s.mob.getSnapshot().phase,'default');
});
test('leaving cancels armed countdown but retains active until explicit end',()=>{
 const s=setup();s.mob.press();s.mob.leaveNotebook();assert.equal(s.mob.getSnapshot().phase,'default');assert.equal(s.time.count(),0);
 s.mob.press();s.mob.press();s.mob.leaveNotebook();assert.equal(s.mob.getSnapshot().phase,'active');s.requests[0].success(fix);assert.deepEqual(s.locations,[fix]);s.mob.end();
});
test('end/unmount and a new activation invalidate success and error from earlier requests',()=>{
 const s=setup();s.mob.press();s.mob.press();s.mob.end();assert.ok(s.requests[0].cancelled);
 s.mob.press();s.mob.press();s.requests[0].success(fix);s.requests[0].failure('denied');assert.equal(s.mob.getSnapshot().gps,'pending');assert.deepEqual(s.locations,[]);
 s.requests[1].failure('timeout');assert.equal(s.mob.getSnapshot().phase,'active');assert.equal(s.mob.getSnapshot().error,'timeout');s.requests[1].success(fix);assert.deepEqual(s.locations,[]);
});
test('all GPS failures retain MOB activation without an invented location',()=>{
 for(const reason of ['denied','unavailable','timeout','unsupported'] as const){const s=setup();s.mob.press();s.mob.press();s.requests[0].failure(reason);assert.equal(s.mob.getSnapshot().phase,'active');assert.equal(s.mob.getSnapshot().gps,'error');assert.equal(s.mob.getSnapshot().fix,null);assert.deepEqual(s.locations,[]);}
 const m=createMobSupport({requestGps(){throw Error('blocked');}});m.press();m.press();assert.equal(m.getSnapshot().error,'unavailable');m.end();
});
test('shared GPS request preserves coordinates, accuracy and timestamp with exact MOB options',()=>{
 const t=clock();let result: GpsFix | undefined;
 requestGpsPosition({schedule:t.schedule,positionOptions:MOB_GPS_OPTIONS,success:p=>{result=p;},failure:()=>assert.fail(),geolocation:{getCurrentPosition(success,_,options){assert.deepEqual(options,{enableHighAccuracy:true,maximumAge:0,timeout:10000});success({coords:{latitude:fix.lat,longitude:fix.lng,accuracy:fix.accuracy},timestamp:fix.timestamp} as GeolocationPosition);}}});
 assert.deepEqual(result,fix);assert.equal(t.count(),0);
});
test('GPS watchdog, cancellation, browser error codes and unavailable service fail safely',()=>{
 const t=clock();let callback: PositionCallback | undefined;const errors: GpsFailure[]=[];
 const cancel=requestGpsPosition({schedule:t.schedule,positionOptions:MOB_GPS_OPTIONS,success:()=>assert.fail(),failure:e=>errors.push(e),geolocation:{getCurrentPosition(s){callback=s;}}});
 t.advance(10000);assert.deepEqual(errors,['timeout']);callback?.({coords:{latitude:34,longitude:128,accuracy:1},timestamp:fix.timestamp} as GeolocationPosition);cancel();
 for(const [code,reason]of [[1,'denied'],[2,'unavailable'],[3,'timeout']] as const)requestGpsPosition({schedule:t.schedule,positionOptions:MOB_GPS_OPTIONS,success:()=>assert.fail(),failure:e=>assert.equal(e,reason),geolocation:{getCurrentPosition(_,fail){fail?.({code} as GeolocationPositionError);}}});
 requestGpsPosition({schedule:t.schedule,positionOptions:MOB_GPS_OPTIONS,success:()=>assert.fail(),failure:e=>assert.equal(e,'unsupported'),geolocation:undefined});
 assert.equal(t.count(),0);
});
test('invalid GPS coordinates/accuracy/timestamp are rejected and cancelled manual requests cannot overwrite MOB',()=>{
 for(const patch of [{latitude:91},{longitude:Infinity},{accuracy:-1},{accuracy:NaN}]) requestGpsPosition({positionOptions:MOB_GPS_OPTIONS,success:()=>assert.fail(),failure:e=>assert.equal(e,'unavailable'),geolocation:{getCurrentPosition(ok){ok({coords:{latitude:34,longitude:128,accuracy:5,...patch},timestamp:fix.timestamp} as GeolocationPosition);}}});
 let late: PositionCallback | undefined;const stop=requestGpsPosition({positionOptions:MOB_GPS_OPTIONS,success:()=>assert.fail(),failure:()=>assert.fail(),geolocation:{getCurrentPosition(ok){late=ok;}}});stop();late?.({coords:{latitude:34,longitude:128,accuracy:5},timestamp:fix.timestamp} as GeolocationPosition);
});

test('MOB activation/GPS success never selects a position; only explicit map selection can create a draft',()=>{
 const s=setup();s.mob.selectPosition(34,128);s.mob.startPosition();assert.equal(s.mob.getSnapshot().location,null);
 s.mob.press();s.mob.press();s.requests[0].success(fix);assert.equal(s.mob.getSnapshot().draft,null);assert.equal(s.mob.getSnapshot().location,null);
 s.mob.startPosition();s.mob.confirmPosition();assert.equal(s.mob.getSnapshot().location,null);
 for(const [lat,lng]of [[NaN,128],[91,128],[34,181],[34,Infinity]])s.mob.selectPosition(lat,lng);
 assert.equal(s.mob.getSnapshot().draft,null);
 s.mob.selectPosition(34.812345678901,128.612345678901);assert.equal(s.mob.getSnapshot().location,null);
 assert.equal(s.mob.getSnapshot().draft?.lat,34.812345678901);s.time.advance(1234);s.mob.confirmPosition();
 assert.deepEqual(s.mob.getSnapshot().location,{lat:34.812345678901,lng:128.612345678901,timestamp:fix.timestamp+1234});
 assert.equal(s.mob.getSnapshot().draft,null);assert.equal(s.mob.getSnapshot().selecting,false);
});
test('editing keeps confirmed position until explicit confirmation and cancel preserves original precision/time',()=>{
 const s=setup();s.mob.press();s.mob.press();s.mob.startPosition();s.mob.selectPosition(34,128);s.mob.confirmPosition();const original=s.mob.getSnapshot().location;
 s.mob.selectPosition(35,129);assert.equal(s.mob.getSnapshot().location,original,'normal map click ignored');
 s.mob.startPosition();s.mob.selectPosition(35,129);assert.equal(s.mob.getSnapshot().location,original);s.mob.cancelPosition();assert.equal(s.mob.getSnapshot().location,original);
 s.mob.startPosition();s.mob.selectPosition(36,130);s.time.advance(50);s.mob.confirmPosition();assert.deepEqual(s.mob.getSnapshot().location,{lat:36,lng:130,timestamp:fix.timestamp+50});
});
test('screen leave drops only unconfirmed edits; GPS failure and return do not erase confirmed MOB location',()=>{
 const s=setup();s.mob.press();s.mob.press();s.mob.startPosition();s.mob.selectPosition(34,128);s.mob.confirmPosition();const original=s.mob.getSnapshot().location;
 s.mob.startPosition();s.mob.selectPosition(35,129);s.mob.leaveNotebook();assert.equal(s.mob.getSnapshot().location,original);assert.equal(s.mob.getSnapshot().draft,null);assert.equal(s.mob.getSnapshot().selecting,false);
 s.requests[0].failure('denied');assert.equal(s.mob.getSnapshot().location,original);assert.equal(s.mob.getSnapshot().phase,'active');s.mob.end();
 assert.equal(s.mob.getSnapshot().location,null);assert.equal(s.mob.getSnapshot().draft,null);assert.equal(s.mob.getSnapshot().selecting,false);
});
