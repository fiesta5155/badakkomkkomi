import test from 'node:test';
import assert from 'node:assert/strict';
import {createSearchPlan,dragSearchPlan,rebuildSearchPlan,searchToLocal,searchFromLocal,validSearchPlan,SEARCH_MAX_RADIUS_M,SEARCH_MIN_EDGE_M,SEARCH_EARTH_RADIUS_M,type SearchPlan} from '../services/searchAreaGeometry.ts';
import {createSearchAreaController} from '../services/searchAreaState.ts';
import {createMobSupport} from '../services/mobSupport.ts';
const at='2026-11-30T05:00:00Z',center={lat:34.8195,lng:128.552};
const square=()=>createSearchPlan('expanding-square',center,null,'plan-1',at)!;
const distance=(a:{lat:number;lng:number},b:{lat:number;lng:number})=>{const r=Math.PI/180,d=(b.lat-a.lat)*r,e=(b.lng-a.lng)*r;return SEARCH_EARTH_RADIUS_M*2*Math.asin(Math.sqrt(Math.sin(d/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(e/2)**2));};
test('metric projection roundtrips Korea, dateline and high latitudes independently of map/zoom',()=>{
  for(const anchor of [center,{lat:80,lng:179.999},{lat:-60,lng:-179.99}])for(const [x,y]of [[0,0],[1000,2000],[-8000,5000]]){const p=searchFromLocal(anchor,x,y)!;const q=searchToLocal(anchor,p)!;assert.ok(Math.abs(q.x-x)<1e-5);assert.ok(Math.abs(q.y-y)<1e-5);assert.ok(Math.abs(distance(anchor,p)-Math.hypot(x,y))<1e-5);}
  assert.equal(searchFromLocal(center,SEARCH_MAX_RADIUS_M+1,0),null);assert.equal(searchToLocal(center,{lat:0,lng:0}),null);assert.equal(searchFromLocal({lat:90,lng:0},1,1),null);
});
test('two opposite corners make canonical non-crossing geographic rectangle and preserve metadata',()=>{
  const p=createSearchPlan('parallel',center,{lat:34.83,lng:128.57},'parallel',at)!;assert.equal(validSearchPlan(p),true);assert.equal(p.corners.length,4);assert.equal(p.crs,'EPSG:4326');assert.equal(p.geoJsonCoordinateOrder,'longitude-latitude');assert.equal(p.id,'parallel');assert.ok(p.widthM>1600&&p.heightM>1100);assert.equal(p.confirmed,false);
  const q=p.corners.map(c=>searchToLocal(p.center,c)!);assert.ok(q[0].x<q[1].x&&q[0].y>q[3].y);assert.ok(Math.abs(q[0].x-q[3].x)<1e-6);
  assert.equal(createSearchPlan('parallel',center,center,'zero',at),null);assert.equal(createSearchPlan('parallel',{lat:NaN,lng:128},center,'bad',at),null);
});
test('rotation preserves metric side lengths, square ratio and clockwise true-north convention',()=>{
  const p=rebuildSearchPlan(square(),center,2000,2000,90)!;const q=p.corners.map(c=>searchToLocal(center,c)!);assert.ok(Math.abs(q[0].x-1000)<1e-6&&Math.abs(q[0].y-1000)<1e-6);
  for(let i=0;i<4;i++)assert.ok(Math.abs(distance(p.corners[i],p.corners[(i+1)%4])-2000)<.02);
  assert.equal(rebuildSearchPlan(square(),center,100,101,0),null);assert.equal(rebuildSearchPlan(square(),center,100,100,-10)!.rotationDeg,350);
});
test('all four rectangle corners resize without flipping and keep opposite corner within local-frame tolerance',()=>{
  const base=rebuildSearchPlan({...square(),method:'parallel'},center,1000,800,30)!;
  for(const action of [0,1,2,3] as const){const start=base.corners[action],d=searchToLocal(center,start)!;const target=searchFromLocal(center,d.x*1.4,d.y*1.4)!;const next=dragSearchPlan(base,action,start,target)!;assert.equal(validSearchPlan(next),true);assert.ok(next.widthM>base.widthM&&next.heightM>base.heightM);assert.ok(distance(base.corners[(action+2)%4],next.corners[(action+2)%4])<.05);}
  assert.equal(dragSearchPlan(base,0,base.corners[0],base.corners[2]),null);
});
test('square outer handle preserves centre and equal metric sides; move preserves size and orientation',()=>{
  const base=square(),d=searchToLocal(center,base.corners[2])!;const bigger=dragSearchPlan(base,2,base.corners[2],searchFromLocal(center,d.x*2,d.y*1.2)!)!;assert.equal(bigger.widthM,bigger.heightM);assert.deepEqual(bigger.referencePoint,center);assert.deepEqual(bigger.center,center);
  const end=searchFromLocal(center,300,400)!,moved=dragSearchPlan(base,'move',center,end)!;assert.ok(Math.abs(distance(center,moved.center)-500)<1e-6);assert.equal(moved.widthM,base.widthM);assert.equal(moved.rotationDeg,base.rotationDeg);assert.deepEqual(base.center,center);
});
test('rotation drag, bad coordinates, collapsed/huge/tampered geometry cannot produce a confirmed plan',()=>{
  const base=square(),north=searchFromLocal(center,0,2000)!,east=searchFromLocal(center,2000,0)!;
  assert.ok(Math.abs(dragSearchPlan(base,'rotate',north,east)!.rotationDeg-90)<1e-6);
  assert.equal(dragSearchPlan(base,'move',center,{lat:NaN,lng:0}),null);assert.equal(rebuildSearchPlan(base,center,SEARCH_MIN_EDGE_M/2,SEARCH_MIN_EDGE_M/2,0),null);assert.equal(rebuildSearchPlan(base,center,SEARCH_MAX_RADIUS_M*2,SEARCH_MAX_RADIUS_M*2,0),null);
  assert.equal(validSearchPlan({...base,corners:[base.corners[0],base.corners[2],base.corners[1],base.corners[3]]}),false);assert.equal(validSearchPlan({...base,corners:undefined} as unknown as SearchPlan),false);
});
test('confirm/edit/reset/cancel/leave preserve committed area; preview does not rerender map/application',()=>{
  let time=at;const c=createSearchAreaController({id:()=> 'id',now:()=>time});let changes=0,live=0;c.subscribe(()=>changes++);c.subscribePreview(()=>live++);
  c.start('parallel');c.select(center.lat,center.lng);assert.equal(c.getSnapshot().draft!.widthM,1852);c.select(34.83,128.57);assert.deepEqual(c.getSnapshot().draft!.center,center);c.confirm();const confirmed=c.getSnapshot().confirmed!;assert.equal(confirmed.confirmed,true);
  c.edit();const next=rebuildSearchPlan(c.getSnapshot().draft!,center,2000,3000,55)!;const before=changes;c.preview(next);assert.equal(changes,before);assert.equal(c.getPreview(),next);assert.equal(c.getSnapshot().confirmed,confirmed);assert.ok(live>0);
  c.confirm();assert.equal(c.getSnapshot().editing,true);assert.equal(c.getSnapshot().confirmed,confirmed,'cannot confirm an in-flight drag preview');
  c.cancel();assert.equal(c.getPreview(),confirmed);c.edit();time='2026-11-30T05:10:00Z';c.update(next);c.confirm();assert.equal(c.getSnapshot().confirmed!.id,confirmed.id);assert.equal(c.getSnapshot().confirmed!.createdAt,confirmed.createdAt);assert.equal(c.getSnapshot().confirmed!.updatedAt,time);
  const saved=c.getSnapshot().confirmed;c.start('expanding-square');c.select(center.lat,center.lng);c.reset();assert.equal(c.getSnapshot().draft,null);c.confirm();assert.equal(c.getSnapshot().confirmed,saved);c.leave();assert.equal(c.getSnapshot().confirmed,saved);assert.equal(c.getSnapshot().editing,false);
});
test('menu survives MOB five-second expiry; choosing a pattern cancels arming without GPS; active MOB is not cancelled',()=>{
  let now=1000;let tick=()=>{};let requests=0;
  const mob=createMobSupport({now:()=>now,schedule:fn=>{tick=fn;return()=>{};},requestGps:()=>{requests++;return()=>{};}}),c=createSearchAreaController();
  c.openMenu();mob.press();now+=5001;tick();assert.equal(mob.getSnapshot().phase,'default');assert.equal(c.getSnapshot().menuOpen,true);
  mob.press();mob.cancelArming();c.start('parallel');assert.equal(requests,0);assert.equal(mob.getSnapshot().phase,'default');assert.equal(c.getSnapshot().editing,true);
  mob.press();mob.press();mob.cancelArming();assert.equal(mob.getSnapshot().phase,'active');assert.equal(requests,1);mob.end();
});
