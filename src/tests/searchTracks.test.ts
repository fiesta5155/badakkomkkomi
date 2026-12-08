import test from 'node:test';
import assert from 'node:assert/strict';
import {createSearchPlan,rebuildSearchPlan,searchToLocal,searchFromLocal,type SearchPlan} from '../services/searchAreaGeometry.ts';
import {generateSearchTrack,formatSearchDuration,SEARCH_TRACK_MAX_SEGMENTS,type SearchTrackInputs,type SearchTrackPlan} from '../services/searchTracks.ts';
import {createSearchAreaController} from '../services/searchAreaState.ts';
import {bindSearchMapLayers,SEARCH_MAP_LAYERS,KAKAO_SEARCH_MAP_LAYERS,SEARCH_TRACK_STYLE,FUTURE_SEARCH_GPS_STYLE} from '../components/map/searchMapLayers.ts';
const center={lat:34.82,lng:128.55},at='2026-11-30T06:00:00Z';
function area(method:'parallel'|'expanding-square'='parallel',angle=0,width=1852,height=1852){const p=createSearchPlan('expanding-square',center,null,'plan',at)!;return rebuildSearchPlan({...p,method,confirmed:true},center,width,height,angle)!;}
function inputs(spacing=.1,direction=0,speed=6):SearchTrackInputs{return{spacingNm:String(spacing),directionDeg:String(direction),speedKn:String(speed)};}
function ready(a:SearchPlan,raw=inputs()):SearchTrackPlan{const r=generateSearchTrack(a,raw);assert.equal(r.status,'ready');if(r.status!=='ready')throw Error(r.message);return r.plan;}
function inside(a:SearchPlan,p:{lat:number;lng:number}){const q=searchToLocal(a.center,p)!;const t=a.rotationDeg*Math.PI/180,x=q.x*Math.cos(t)-q.y*Math.sin(t),y=q.x*Math.sin(t)+q.y*Math.cos(t);return Math.abs(x)<=a.widthM/2+1e-5&&Math.abs(y)<=a.heightM/2+1e-5;}
test('parallel: exact pitch, alternating search legs, connectors and correct NM/kn totals',()=>{
  const a=area(),p=ready(a);assert.equal(p.searchLegCount,10);assert.equal(p.legs.length,19);assert.equal(p.waypoints.length,20);
  const sweeps=p.legs.filter(l=>l.kind==='search');for(let i=0;i<10;i++){
    const f=searchToLocal(center,p.waypoints[sweeps[i].fromIndex])!,t=searchToLocal(center,p.waypoints[sweeps[i].toIndex])!;
    assert.ok(i%2?t.y<f.y:t.y>f.y);assert.ok(Math.abs(f.x-t.x)<1e-5);
    if(i)assert.ok(Math.abs(f.x-searchToLocal(center,p.waypoints[sweeps[i-1].fromIndex])!.x-185.2)<1e-5);
  }
  assert.ok(Math.abs(p.totalDistanceNm-10.9)<.001);assert.equal(p.estimatedHours,p.totalDistanceNm/6);assert.equal(formatSearchDuration(1.5),'1시간 30분');assert.equal(p.partialFinalLeg,false);
});
test('parallel: arbitrary bearing clips all segments to a rotated boundary, without touching source corners',()=>{
  for(const angle of [0,27,90,179,350])for(const bearing of [0,17,90,181,359]){
    const a=area('parallel',angle,2400,1300),source=structuredClone(a),p=ready(a,inputs(.08,bearing));
    for(let i=0;i<p.waypoints.length;i++){
      assert.equal(inside(a,p.waypoints[i]),true);
      if(i){const f=searchToLocal(center,p.waypoints[i-1])!,t=searchToLocal(center,p.waypoints[i])!;for(const ratio of [.25,.5,.75])assert.equal(inside(a,searchFromLocal(center,f.x+(t.x-f.x)*ratio,f.y+(t.y-f.y)*ratio)!),true);}
    }
    assert.deepEqual(a,source);assert.equal(p.geoJsonCoordinateOrder,'longitude-latitude');
  }
});
test('spacing alters sweep count; one centred transect still works when spacing exceeds area width',()=>{
  const a=area();assert.ok(ready(a,inputs(.05)).searchLegCount>ready(a,inputs(.2)).searchLegCount);
  const p=ready(a,inputs(5));assert.equal(p.searchLegCount,1);assert.equal(p.legs.length,1);assert.ok(Math.abs(searchToLocal(center,p.waypoints[0])!.x)<1e-6);
});
test('expanding square: s,s,2s,2s,... clockwise turns start from reference and stop at boundary',()=>{
  const a=area('expanding-square',0,1000,1000),p=ready(a,inputs(100/1852,0));
  assert.deepEqual(p.waypoints[0],a.referencePoint);
  for(let i=0;i<Math.min(12,p.legs.length);i++){
    const f=searchToLocal(center,p.waypoints[i])!,t=searchToLocal(center,p.waypoints[i+1])!,length=Math.hypot(t.x-f.x,t.y-f.y);
    assert.ok(Math.abs(length-100*(Math.floor(i/2)+1))<1e-5);
    const direction=((Math.atan2(t.x-f.x,t.y-f.y)*180/Math.PI)+360)%360;assert.ok(Math.min(Math.abs(direction-90*(i%4)),360-Math.abs(direction-90*(i%4)))<1e-5);
  }
  assert.equal(p.termination,'boundary');assert.equal(p.partialFinalLeg,true);assert.equal(p.legs.at(-1)!.partial,true);p.waypoints.forEach(v=>assert.ok(inside(a,v)));
});
test('expanding square clips arbitrary heading/rotated square, including partial very first leg',()=>{
  for(const rotation of [0,33,90,203]){
    const a=area('expanding-square',rotation),p=ready(a,inputs(.17,70));p.waypoints.forEach(v=>assert.ok(inside(a,v)));assert.equal(p.searchLegCount,p.legs.length);
  }
  const p=ready(area('expanding-square'),inputs(2));assert.equal(p.legs.length,1);assert.equal(p.partialFinalLeg,true);assert.ok(Math.abs(p.totalDistanceNm-.5)<1e-6);
});
test('moving/resizing/rotating areas and changing true bearing recalculate geographic paths',()=>{
  const a=area(),base=ready(a),movedArea=rebuildSearchPlan(a,searchFromLocal(center,500,300)!,a.widthM,a.heightM,30)!;
  const moved=ready(movedArea);assert.notDeepEqual(moved.waypoints,base.waypoints);assert.notEqual(moved.geometryKey,base.geometryKey);assert.notDeepEqual(ready(a,inputs(.1,90)).waypoints,base.waypoints);
  const resized=ready(rebuildSearchPlan(a,center,3704,1852,0)!);assert.equal(resized.searchLegCount,20);
});
test('invalid/temporary inputs, damaged area, overflow and complexity budgets return no old route',()=>{
  for(const raw of [{...inputs(),spacingNm:''},{...inputs(),spacingNm:'-'},{...inputs(),spacingNm:'0x10'},inputs(0),inputs(-1),inputs(Infinity),inputs(.1,360),inputs(.1,-1),inputs(.1,NaN),inputs(.1,0,0),inputs(.1,0,Infinity),inputs(.1,0,1e-300)])assert.notEqual(generateSearchTrack(area(),raw).status,'ready');
  assert.notEqual(generateSearchTrack({...area(),corners:[]} as unknown as SearchPlan,inputs()).status,'ready');
  for(const method of ['parallel','expanding-square'] as const){const r=generateSearchTrack(area(method),inputs(1e-7));assert.equal(r.status,'invalid');if(r.status==='invalid')assert.match(r.message,/복잡/);}
  assert.equal(formatSearchDuration(Infinity),'—');assert.equal(formatSearchDuration(1e300),'—');assert.equal(formatSearchDuration(.0001),'1분 미만');assert.equal(SEARCH_TRACK_MAX_SEGMENTS,2048);
});
test('controller: initial defaults, cached results, isolated input updates, cancelled draft settings and screen return',()=>{
  let stamp=at;const c=createSearchAreaController({now:()=>stamp,id:()=> 'area'});assert.deepEqual(c.getInputs(),{spacingNm:'0.1',directionDeg:'0',speedKn:'5'});
  c.start('expanding-square');c.select(center.lat,center.lng);c.updateInputs(inputs());c.confirm();const original=c.getTrack();assert.equal(original.status,'ready');assert.equal(c.getTrack(),original);
  let rootUpdates=0;c.subscribe(()=>rootUpdates++);stamp='2026-11-30T06:01:00Z';c.updateInputs({speedKn:'12'});assert.equal(rootUpdates,0);const faster=c.getTrack();assert.equal(faster.status,'ready');if(faster.status==='ready'&&original.status==='ready'){assert.equal(faster.plan.totalDistanceNm,original.plan.totalDistanceNm);assert.equal(faster.plan.estimatedHours,original.plan.estimatedHours/2);assert.equal(faster.plan.updatedAt,stamp);assert.equal(faster.plan.createdAt,at);}
  c.edit();c.updateInputs({spacingNm:'.2',speedKn:'3'});c.cancel();assert.equal(c.getInputs().speedKn,'12');assert.equal(c.getInputs().spacingNm,'0.1');
  c.edit();c.updateInputs({directionDeg:'90'});c.leave();assert.equal(c.getInputs().directionDeg,'0');assert.equal(c.getTrack().status,'ready');
  c.start('parallel');assert.equal(c.getTrack().status,'unavailable');c.cancel();assert.equal(c.getTrack().status,'ready');
});
test('native layer bridge skips speed-only path updates and clears invalid paths; reserved GPS style never renders data',()=>{
  const c=createSearchAreaController({now:()=>at});c.start('expanding-square');c.select(center.lat,center.lng);c.updateInputs(inputs());c.confirm();
  const paths:unknown[]=[];const stop=bindSearchMapLayers(c,()=>{},path=>paths.push(path));assert.equal(paths.length,1);
  c.updateInputs({speedKn:'10'});assert.equal(paths.length,1);c.updateInputs({spacingNm:'0'});assert.deepEqual(paths.at(-1),[]);c.updateInputs({spacingNm:'.2'});assert.equal(paths.length,3);stop();c.updateInputs({directionDeg:'90'});assert.equal(paths.length,3);
  assert.ok(SEARCH_MAP_LAYERS.area<SEARCH_MAP_LAYERS.planned&&SEARCH_MAP_LAYERS.planned<SEARCH_MAP_LAYERS.actualGps&&SEARCH_MAP_LAYERS.actualGps<SEARCH_MAP_LAYERS.mob);
  assert.equal(SEARCH_TRACK_STYLE.color,'#FFD600');assert.equal(SEARCH_TRACK_STYLE.width,3);assert.equal(FUTURE_SEARCH_GPS_STYLE.color,'#E53935');
  assert.ok(KAKAO_SEARCH_MAP_LAYERS.area<KAKAO_SEARCH_MAP_LAYERS.planned&&KAKAO_SEARCH_MAP_LAYERS.planned<KAKAO_SEARCH_MAP_LAYERS.actualGps&&KAKAO_SEARCH_MAP_LAYERS.actualGps<140);
});

test('new and restored expanding-square paths reuse route ivory while parallel paths retain yellow',()=>{
 const c=createSearchAreaController({now:()=>at});
 const rendered:{path:unknown;color:string}[]=[];
 const stop=bindSearchMapLayers(c,()=>{},(path,color)=>rendered.push({path,color}));
 c.start('expanding-square');c.select(center.lat,center.lng);c.updateInputs(inputs());c.confirm();
 const result=c.getTrack();if(result.status!=='ready')throw Error();
 assert.equal(rendered.at(-1)?.color,'#E8E5D5');
 assert.deepEqual(rendered.at(-1)?.path,result.plan.waypoints);
 const restored=createSearchAreaController();const history:{color:string;path:unknown}[]=[];
 const unbind=bindSearchMapLayers(restored,()=>{},(path,color)=>history.push({path,color}));
 assert.equal(restored.restore(result.plan),true);
 assert.equal(history.at(-1)?.color,'#E8E5D5');
 assert.deepEqual(history.at(-1)?.path,result.plan.waypoints);
 c.start('parallel');c.select(center.lat,center.lng);c.select(center.lat+.01,center.lng+.01);c.updateInputs(inputs());c.confirm();
 assert.equal(rendered.at(-1)?.color,'#FFD600');
 assert.deepEqual({...SEARCH_TRACK_STYLE},{color:'#FFD600',outline:'#172033',width:3,outlineWidth:6,dash:'8 6'});
 stop();unbind();
});
