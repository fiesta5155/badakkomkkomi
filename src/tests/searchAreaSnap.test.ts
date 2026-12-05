import test from 'node:test';
import assert from 'node:assert/strict';
import {createSearchPlan,createSearchResizeSnapState,dragSearchPlan,dragSearchPlanWithSnap,rebuildSearchPlan,searchFromLocal,searchToLocal,validSearchPlan,type SearchCoordinate,type SearchPlan} from '../services/searchAreaGeometry.ts';
import {createSearchAreaController} from '../services/searchAreaState.ts';

const center={lat:34.82,lng:128.55},at='2026-12-05T00:00:00.000Z';
const base=(rotation=0,origin=center,width=2000,height=1000)=>rebuildSearchPlan(createSearchPlan('parallel',origin,null,'snap-test',at)!,origin,width,height,rotation)!;
const rotated=(x:number,y:number,angle:number)=>{const a=angle*Math.PI/180;return{x:x*Math.cos(a)+y*Math.sin(a),y:-x*Math.sin(a)+y*Math.cos(a)};};
function pointer(plan:SearchPlan,corner:0|1|2|3,width:number,height:number){
 const anchor=searchToLocal(plan.center,plan.corners[(corner+2)%4])!,sign=[[-1,1],[1,1],[1,-1],[-1,-1]][corner],delta=rotated(sign[0]*width,sign[1]*height,plan.rotationDeg);
 return searchFromLocal(plan.center,anchor.x+delta.x,anchor.y+delta.y)!;
}
const distance=(a:SearchCoordinate,b:SearchCoordinate)=>{const p=searchToLocal(a,b)!;return Math.hypot(p.x,p.y);};

test('parallel snapping enters at 8%, holds to 12%, releases and can re-enter without chatter',()=>{
 const plan=base(),snap=createSearchResizeSnapState(plan),start=plan.corners[2];
 for(const [height,square] of [[919,false],[921,true],[900,true],[881,true],[879,false],[900,false],[921,true]] as const){
  const next=dragSearchPlanWithSnap(plan,2,start,pointer(plan,2,1000,height),snap)!;
  assert.ok(validSearchPlan(next));assert.equal(snap.square,square);
  assert.equal(next.widthM===next.heightM,square);
  assert.ok(distance(plan.corners[0],next.corners[0])<1e-4);
 }
});

test('all corners snap in a rotated metric frame, retaining opposite corner, heading and nearest mean size',()=>{
 for(const origin of [center,{lat:70,lng:179.99}])for(const rotation of [0,30,90,180,359])for(const corner of [0,1,2,3] as const)for(const side of [100,2000,200000]){
  const plan=base(rotation,origin,side,side*.7),to=pointer(plan,corner,side,side*.95),raw=dragSearchPlan(plan,corner,plan.corners[corner],to)!;
  assert.ok(raw);const snapped=dragSearchPlanWithSnap(plan,corner,plan.corners[corner],to,createSearchResizeSnapState(plan))!;
  assert.ok(validSearchPlan(snapped));assert.equal(snapped.widthM,snapped.heightM);
  assert.equal(snapped.rotationDeg,rotation);assert.ok(Math.abs(snapped.widthM-(raw.widthM+raw.heightM)/2)<1e-7);
  assert.ok(distance(plan.corners[(corner+2)%4],snapped.corners[(corner+2)%4])<1e-4);
 }
});

test('grab offset is preserved; a click or rotation/move does not snap a near-square rectangle',()=>{
 const plan=base(33,center,1000,950),snap=createSearchResizeSnapState(plan);
 assert.equal(snap.square,false);
 assert.equal(dragSearchPlanWithSnap(plan,1,plan.corners[1],plan.corners[1],snap),plan);
 for(const action of ['move','rotate'] as const){
  const start=plan.corners[1],to=searchFromLocal(plan.center,800,600)!;
  assert.deepEqual(dragSearchPlanWithSnap(plan,action,start,to,snap),dragSearchPlan(plan,action,start,to));
  assert.equal(snap.square,false);
 }
 const start=searchToLocal(plan.center,plan.corners[1])!,to=searchToLocal(plan.center,pointer(plan,1,1200,1150))!;
 const offsetStart=searchFromLocal(plan.center,start.x+12,start.y-7)!,offsetTo=searchFromLocal(plan.center,to.x+12,to.y-7)!;
 const a=dragSearchPlanWithSnap(plan,1,plan.corners[1],searchFromLocal(plan.center,to.x,to.y)!,createSearchResizeSnapState(plan))!;
 const b=dragSearchPlanWithSnap(plan,1,offsetStart,offsetTo,createSearchResizeSnapState(plan))!;
 assert.ok(distance(a.center,b.center)<1e-4);assert.ok(Math.abs(a.widthM-b.widthM)<1e-4);
});

test('square resizing stays centred and square; rotation preserves dimensions for both methods',()=>{
 const square=createSearchPlan('expanding-square',center,null,'square-test',at)!;
 for(const corner of [0,1,2,3] as const){
  const plan=rebuildSearchPlan(square,center,1852,1852,35)!,p=searchToLocal(center,plan.corners[corner])!;
  const resized=dragSearchPlanWithSnap(plan,corner,plan.corners[corner],searchFromLocal(center,p.x*1.2,p.y*1.1)!,createSearchResizeSnapState(plan))!;
  assert.equal(resized.widthM,resized.heightM);assert.deepEqual(resized.center,center);
 }
 for(const plan of [square,base(30,center,2500,1700)]){
  const start=plan.corners[0],p=searchToLocal(center,start)!,to=rotated(p.x,p.y,45);
  const next=dragSearchPlanWithSnap(plan,'rotate',start,searchFromLocal(center,to.x,to.y)!,createSearchResizeSnapState(plan))!;
  assert.equal(next.widthM,plan.widthM);assert.equal(next.heightM,plan.heightM);assert.ok(Math.abs(next.rotationDeg-(plan.rotationDeg+45))<1e-7);
 }
});

test('near-square direct coordinates and saved-plan restore retain exact vertices and dimensions',()=>{
 const c=createSearchAreaController();c.start('parallel');c.select(center.lat,center.lng);c.updateInputs({spacingNm:'.1',directionDeg:'25',speedKn:'6'});
 const original=c.getSnapshot().draft!,entered=rebuildSearchPlan(original,center,1000,950,33)!;
 assert.ok(c.applyCoordinates(original,entered.corners).ok);
 assert.deepEqual(c.getPreview()!.corners,entered.corners);assert.ok(Math.abs(c.getPreview()!.widthM-c.getPreview()!.heightM)>49);
 c.confirm();const track=c.getTrack();assert.equal(track.status,'ready');if(track.status!=='ready')throw Error();
 const restored=createSearchAreaController();assert.equal(restored.restore(track.plan),true);
 assert.deepEqual(restored.getTrack(),track);
});

test('snap preview updates coordinates and planned track; cancellation discards it and a fresh gesture resets hysteresis',()=>{
 const c=createSearchAreaController();c.start('parallel');c.select(center.lat,center.lng);c.updateInputs({spacingNm:'.1',directionDeg:'25',speedKn:'6'});
 const plan=base(25),original=c.getSnapshot().draft!;c.update({...plan,id:original.id});const basis=c.getSnapshot().draft!;
 const snap=createSearchResizeSnapState(basis),next=dragSearchPlanWithSnap(basis,2,basis.corners[2],pointer(basis,2,1000,940),snap)!;
 c.preview(next,2);assert.deepEqual(c.getPreview()!.corners,next.corners);
 const preview=c.getTrack();assert.equal(preview.status,'ready');if(preview.status!=='ready')throw Error();assert.deepEqual(preview.plan.corners,next.corners);
 c.preview(null);assert.equal(c.getPreview(),basis);assert.equal(createSearchResizeSnapState(basis).square,false);
 c.update(next,2);c.confirm();assert.deepEqual(c.getSnapshot().confirmed!.corners,next.corners);
});
