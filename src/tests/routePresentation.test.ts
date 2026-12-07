import test from 'node:test';import assert from 'node:assert/strict';
import {layoutRouteLegLabels,ROUTE_LINE_STYLE,type RouteLabelCandidate} from '../services/routeLegLabelService.ts';
import {buildRouteWaypointSpec,buildRouteLegBadgeSpec} from '../components/map/mapMarkerTemplates.ts';
const row=(id:string,length:number,x=150,y=150):RouteLabelCandidate=>({id,from:{x:x-length/2,y},to:{x:x+length/2,y},center:{x,y},fullWidth:90,compactWidth:36}),viewport={width:390,height:844};
test('route leg labels adapt to projected segment length and remain stable near size thresholds',()=>{
 assert.equal(layoutRouteLegLabels([row('long',160)],viewport).get('long'),'full');assert.equal(layoutRouteLegLabels([row('short',70)],viewport).get('short'),'compact');assert.equal(layoutRouteLegLabels([row('tiny',30)],viewport).get('tiny'),'hidden');
 assert.equal(layoutRouteLegLabels([row('leg',100)],viewport,new Map([['leg','full']])).get('leg'),'full');assert.equal(layoutRouteLegLabels([row('leg',100)],viewport,new Map([['leg','compact']])).get('leg'),'compact');
 assert.equal(layoutRouteLegLabels([row('leg',45)],viewport,new Map([['leg','compact']])).get('leg'),'compact');assert.equal(layoutRouteLegLabels([row('leg',45)],viewport).get('leg'),'hidden');
});
test('overlapping labels compact or hide without moving any route geometry; explicit selection takes priority',()=>{
 const rows=[row('a',180,120),row('b',160,195),row('c',140,125)],before=structuredClone(rows),result=layoutRouteLegLabels(rows,viewport);
 assert.equal(result.get('a'),'full');assert.equal(result.get('b'),'compact');assert.equal(result.get('c'),'hidden');assert.deepEqual(rows,before);
 assert.equal(layoutRouteLegLabels([{...rows[2],priority:true},...rows.slice(0,2)],viewport).get('c'),'full');
});
test('off-screen labels hide, return when panned into view and reject malformed projections',()=>{
 assert.equal(layoutRouteLegLabels([row('off',150,-200)],viewport).get('off'),'hidden');assert.equal(layoutRouteLegLabels([row('off',150,200)],viewport,new Map([['off','hidden']])).get('off'),'full');assert.equal(layoutRouteLegLabels([{...row('bad',150),center:{x:NaN,y:0}}],viewport).get('bad'),'hidden');
});
test('route badges honor time/distance switches in both full and compact markup with neutral styling',()=>{
 const full=buildRouteLegBadgeSpec(6,2.1,0,'N',{showDuration:true,showDistance:true});assert.match(full.html,/6분 · 2.1 NM/);assert.ok(!full.html.includes('약 '));assert.ok(!full.html.includes('box-shadow'));assert.match(full.html,/rgba\(232,229,213/);
 const distance=buildRouteLegBadgeSpec(6,2.1,0,'N',{showDuration:false,showDistance:true});assert.ok(!distance.html.includes('6분'));assert.match(distance.html,/2.1 NM/);
 const time=buildRouteLegBadgeSpec(6,2.1,0,'N',{showDuration:true,showDistance:false});assert.ok(!time.html.includes('NM'));assert.match(time.html,/6분/);
 assert.ok(buildRouteLegBadgeSpec(6,2.1,0,'N',{showDuration:false,showDistance:false}).html.includes('display:none'));
});
test('muted route waypoint symbols keep centered 44px drag targets and all legs use one ivory line style',()=>{
 for(const [type,color,size]of [['start','#4C9B87',12],['waypoint','#E8E5D5',8],['end','#C96969',12]] as const){const icon=buildRouteWaypointSpec(type,'지점',1);assert.equal(icon.width,44);assert.equal(icon.height,44);assert.equal(icon.anchorX,22);assert.equal(icon.anchorY,22);assert.ok(icon.html.includes(color));assert.ok(icon.html.includes('width:'+size+'px'));assert.ok(!icon.html.includes('box-shadow'));}
 assert.equal(ROUTE_LINE_STYLE.color,'#E8E5D5');assert.equal(ROUTE_LINE_STYLE.width,2.5);
});
