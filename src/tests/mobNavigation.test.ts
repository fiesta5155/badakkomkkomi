import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMobNavigation, formatMobBearing, MOB_GPS_STALE_MS, MOB_LOW_ACCURACY_METERS } from '../services/mobNavigation.ts';
import { createMobSupport } from '../services/mobSupport.ts';
import { watchGpsPosition, MOB_GPS_OPTIONS, type GpsFix, type GpsFailure } from '../services/gpsPositionRequest.ts';

test('Haversine keeps raw precision, uses exactly 1852m/NM and handles cardinal true bearings',()=>{
 const origin={lat:0,lng:0};
 for(const [point,bearing]of [[{lat:1,lng:0},0],[{lat:0,lng:1},90],[{lat:-1,lng:0},180],[{lat:0,lng:-1},270]] as const){const r=calculateMobNavigation(origin,point)!;assert.equal(r.bearingDegrees,bearing);assert.ok(Math.abs(r.distanceNm-Math.PI*6371000/180/1852)<1e-10);}
 assert.deepEqual(calculateMobNavigation(origin,origin),{distanceNm:0,bearingDegrees:null});assert.equal(formatMobBearing(null),'—');
 assert.equal(formatMobBearing(359.8),'000° T');assert.equal(formatMobBearing(-.3),'000° T');assert.equal(formatMobBearing(75.4),'075° T');assert.equal(formatMobBearing(NaN),'—');
 const sample=calculateMobNavigation({lat:34.8195,lng:128.552},{lat:34.82,lng:128.56})!;
 // Independently evaluated local haversine reference, not display-rounded output.
 assert.ok(sample.distanceNm>.39&&sample.distanceNm<.41);assert.ok(sample.bearingDegrees!>85&&sample.bearingDegrees!<86);
 assert.notEqual(sample.distanceNm,Number(sample.distanceNm.toFixed(2)));
});
test('dateline, high latitudes, poles, antipodes and malformed coordinates never produce NaN',()=>{
 const crossing=calculateMobNavigation({lat:0,lng:179.9},{lat:0,lng:-179.9})!;assert.ok(crossing.distanceNm>12&&crossing.distanceNm<12.1);assert.equal(crossing.bearingDegrees,90);
 const arctic=calculateMobNavigation({lat:89,lng:0},{lat:89,lng:90})!;assert.ok(arctic.distanceNm>84&&arctic.distanceNm<86);assert.ok(Number.isFinite(arctic.bearingDegrees));
 assert.deepEqual(calculateMobNavigation({lat:90,lng:0},{lat:90,lng:120}),{distanceNm:0,bearingDegrees:null});
 assert.equal(calculateMobNavigation({lat:0,lng:180},{lat:0,lng:-180})?.distanceNm,0);
 const opposite=calculateMobNavigation({lat:0,lng:0},{lat:0,lng:180})!;assert.ok(Number.isFinite(opposite.distanceNm));assert.equal(opposite.bearingDegrees,null);
 for(const bad of [null,{lat:NaN,lng:128},{lat:91,lng:128},{lat:34,lng:181},{lat:34,lng:Infinity}]){assert.equal(calculateMobNavigation(bad,{lat:34,lng:128}),null);assert.equal(calculateMobNavigation({lat:34,lng:128},bad),null);}
});
function setup() {
 let now=Date.parse('2026-11-30T03:00:00Z');const timers=new Set<{at:number;fn:()=>void}>();
 const watchers:{ok:(f:GpsFix)=>void;fail:(e:GpsFailure)=>void;active:boolean}[]=[],requests:{ok:(f:GpsFix)=>void;fail:(e:GpsFailure)=>void;active:boolean}[]=[],locations:{fix:GpsFix;center:boolean}[]=[];
 const mob=createMobSupport({now:()=>now,schedule(fn,ms){const t={at:now+ms,fn};timers.add(t);return()=>{timers.delete(t);};},requestGps(ok,fail){const r={ok,fail,active:true};requests.push(r);return()=>{r.active=false;};},watchGps(ok,fail){const w={ok,fail,active:true};watchers.push(w);return()=>{w.active=false;};}});
 mob.setOnLocation((fix,center)=>locations.push({fix,center}));
 return {mob,watchers,requests,locations,fix:(lat=34.8,accuracy=8):GpsFix=>({lat,lng:128.5,accuracy,timestamp:now,isSimulated:false}),advance(ms:number){const end=now+ms;while(true){const t=[...timers].filter(t=>t.at<=end).sort((a,b)=>a.at-b.at)[0];if(!t)break;now=t.at;timers.delete(t);t.fn();}now=end;},timerCount:()=>timers.size};
}
test('activation has one immediate request and one watcher; repeated clicks/screens do not duplicate it',()=>{
 const s=setup();s.mob.press();assert.equal(s.watchers.length,0);s.mob.press();for(let i=0;i<10;i++)s.mob.press();s.mob.leaveNotebook();assert.equal(s.requests.length,1);assert.equal(s.watchers.length,1);
 s.watchers[0].ok(s.fix());assert.equal(s.requests[0].active,false);assert.equal(s.locations[0].center,true);
 s.advance(5000);s.watchers[0].ok(s.fix(34.81));assert.equal(s.locations[1].center,false);assert.equal(s.mob.getSnapshot().fix?.lat,34.81);
 s.requests[0].fail('timeout');assert.equal(s.mob.getSnapshot().gps,'success');s.mob.end();assert.equal(s.watchers[0].active,false);assert.equal(s.timerCount(),0);
});
test('staleness follows measurement time; errors and low accuracy preserve positions and recover',()=>{
 const s=setup();s.mob.press();s.mob.press();s.mob.startPosition();s.mob.selectPosition(34.9,128.6);s.mob.confirmPosition();const target=s.mob.getSnapshot().location;
 s.watchers[0].ok(s.fix());const measured=s.mob.getSnapshot().fix!.timestamp;s.advance(MOB_GPS_STALE_MS-1);assert.equal(s.mob.getSnapshot().gpsStale,false);s.advance(1);assert.equal(s.mob.getSnapshot().gpsStale,true);assert.equal(s.mob.getSnapshot().fix!.timestamp,measured);
 s.watchers[0].fail('unavailable');assert.equal(s.mob.getSnapshot().phase,'active');assert.equal(s.mob.getSnapshot().location,target);
 s.watchers[0].ok(s.fix(34.82,MOB_LOW_ACCURACY_METERS+20));assert.equal(s.mob.getSnapshot().gpsStale,false);assert.equal(s.mob.getSnapshot().trackingError,null);assert.equal(s.mob.getSnapshot().fix?.accuracy,70);
});
test('older/future samples and duplicate measurement timestamps cannot make GPS look newer',()=>{
 const s=setup();s.mob.press();s.mob.press();const f=s.fix();s.watchers[0].ok(f);s.advance(10000);s.watchers[0].ok(f);assert.equal(s.locations.length,1);
 s.watchers[0].ok({...f,lat:1,timestamp:f.timestamp-1000});assert.equal(s.mob.getSnapshot().fix?.lat,f.lat);
 s.watchers[0].ok({...f,lat:2,timestamp:f.timestamp+100000});assert.equal(s.mob.getSnapshot().fix?.lat,f.lat);
 s.advance(20000);assert.equal(s.mob.getSnapshot().gpsStale,true);assert.equal(s.mob.getSnapshot().fix?.timestamp,f.timestamp);
});
test('foreground recovery/retry clears the old watcher and late callbacks cannot affect a new GPS epoch/session',()=>{
 const s=setup();s.mob.press();s.mob.press();s.watchers[0].ok(s.fix());s.mob.setBackground(true);s.advance(31000);s.mob.setBackground(false);assert.equal(s.watchers.length,2);assert.equal(s.watchers[0].active,false);s.mob.setBackground(false);assert.equal(s.watchers.length,2);
 s.watchers[0].ok(s.fix(1));assert.notEqual(s.mob.getSnapshot().fix?.lat,1);s.watchers[1].ok(s.fix(34.81));s.mob.refreshGps();assert.equal(s.watchers.filter(w=>w.active).length,1);
 s.mob.end();s.mob.press();s.mob.press();s.watchers[2].ok(s.fix(2));assert.equal(s.mob.getSnapshot().fix,null);s.watchers[3].ok(s.fix());assert.equal(s.mob.getSnapshot().gps,'success');s.mob.end();assert.equal(s.watchers.filter(w=>w.active).length,0);
});
test('native watcher uses requested options, survives transient errors, clears ID zero and ignores late callbacks',()=>{
 let ok:PositionCallback=()=>{},fail:PositionErrorCallback|undefined;const values:GpsFix[]=[],errors:GpsFailure[]=[],cleared:number[]=[];
 const stop=watchGpsPosition({geolocation:{watchPosition(a,b,options){ok=a;fail=b??undefined;assert.deepEqual(options,MOB_GPS_OPTIONS);return 0;},clearWatch(id){cleared.push(id);}},success:f=>values.push(f),failure:e=>errors.push(e)});
 fail?.({code:3} as GeolocationPositionError);ok({coords:{latitude:34,longitude:128,accuracy:8},timestamp:Date.now()} as GeolocationPosition);assert.deepEqual(errors,['timeout']);assert.equal(values.length,1);stop();stop();assert.deepEqual(cleared,[0]);ok({coords:{latitude:35,longitude:129,accuracy:5},timestamp:Date.now()} as GeolocationPosition);assert.equal(values.length,1);
 watchGpsPosition({geolocation:undefined,success:()=>assert.fail(),failure:e=>assert.equal(e,'unsupported')})();
});
test('watch support/permission failure remains visible even if the initial one-shot succeeds',()=>{
 const s=setup();s.mob.press();s.mob.press();s.watchers[0].fail('unsupported');s.requests[0].ok(s.fix());
 assert.equal(s.mob.getSnapshot().gps,'success');assert.equal(s.mob.getSnapshot().trackingError,'unsupported');assert.equal(s.mob.getSnapshot().watching,false);
 s.mob.end();s.mob.press();s.mob.press();s.watchers[1].fail('denied');assert.equal(s.mob.getSnapshot().phase,'active');s.mob.setBackground(true);s.mob.setBackground(false);assert.equal(s.watchers.filter(w=>w.active).length,1);
});
