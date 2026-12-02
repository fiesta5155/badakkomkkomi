import {calculateMobNavigation} from './mobNavigation.ts';
import {searchFromLocal,searchToLocal,validSearchPlan,type SearchCoordinate,type SearchPlan} from './searchAreaGeometry.ts';

export interface SearchTrackInputs {spacingNm:string;directionDeg:string;speedKn:string}
export interface SearchTrackSettings {spacingNm:number;directionDeg:number;speedKn:number}
export interface SearchTrackLeg {fromIndex:number;toIndex:number;kind:'search'|'connector';distanceNm:number;bearingDeg:number|null;partial:boolean}
export interface SearchTrackPlan extends SearchPlan {
  settings:SearchTrackSettings;
  waypoints:SearchCoordinate[]; // GeoJSON conversion must use [point.lng, point.lat].
  legs:SearchTrackLeg[];
  totalDistanceNm:number;
  estimatedHours:number;
  searchLegCount:number;
  partialFinalLeg:boolean;
  termination:'area-covered'|'boundary';
  geometryKey:string;
}
export type SearchTrackResult={status:'ready';plan:SearchTrackPlan}|{status:'unavailable'|'incomplete'|'invalid';message:string};
// A bounded rendering/computation budget, NOT an operational spacing limit.
// Oversized plans fail as a whole, never silently truncate a parallel pattern.
export const SEARCH_TRACK_MAX_SEGMENTS=2048;
export const EMPTY_SEARCH_TRACK_INPUTS:SearchTrackInputs={spacingNm:'',directionDeg:'',speedKn:''};
const rad=Math.PI/180,EPS=1e-7;
type Point={x:number;y:number};
type LocalLeg={to:Point;kind:'search'|'connector';partial?:boolean};
const dot=(a:Point,b:Point)=>a.x*b.x+a.y*b.y;

function parallel(area:SearchPlan,spacing:number,bearing:number):{start:Point;legs:LocalLeg[];partial:boolean}{
  const u={x:Math.sin(bearing*rad),y:Math.cos(bearing*rad)},n={x:u.y,y:-u.x};
  const corners=area.corners.map(p=>searchToLocal(area.center,p)!);
  const edges=corners.map(p=>({t:dot(p,u),o:dot(p,n)}));
  const min=Math.min(...edges.map(p=>p.o)),max=Math.max(...edges.map(p=>p.o));
  const count=Math.max(1,Math.ceil((max-min)/spacing-1e-10));
  if(!Number.isFinite(count)||2*count-1>SEARCH_TRACK_MAX_SEGMENTS)throw Error('항적이 너무 복잡합니다. 수색 간격을 늘려 주세요.');
  // Exact entered spacing; centre the sweep set instead of changing its pitch.
  const first=(min+max-(count-1)*spacing)/2,legs:LocalLeg[]=[];
  let start:Point|null=null;
  for(let i=0;i<count;i++){
    const offset=first+i*spacing,hits:number[]=[];
    for(let j=0;j<4;j++){
      const a=edges[j],b=edges[(j+1)%4],d=b.o-a.o;
      if(Math.abs(d)<EPS){if(Math.abs(offset-a.o)<EPS)hits.push(a.t,b.t);continue;}
      const t=(offset-a.o)/d;
      if(t>=-1e-10&&t<=1+1e-10)hits.push(a.t+Math.max(0,Math.min(1,t))*(b.t-a.t));
    }
    if(hits.length<2)throw Error('수색구역과 항적의 교차점을 계산할 수 없습니다.');
    const lo=Math.min(...hits),hi=Math.max(...hits);
    if(hi-lo<EPS)throw Error('수색 구간이 너무 짧아 계산할 수 없습니다.');
    const at=(t:number):Point=>({x:u.x*t+n.x*offset,y:u.y*t+n.y*offset});
    const a=at(i%2?hi:lo),b=at(i%2?lo:hi);
    if(!start)start=a;else legs.push({to:a,kind:'connector'});
    legs.push({to:b,kind:'search'});
  }
  return{start:start!,legs,partial:false};
}
function expanding(area:SearchPlan,spacing:number,bearing:number):{start:Point;legs:LocalLeg[];partial:boolean}{
  const angle=area.rotationDeg*rad,c=Math.cos(angle),s=Math.sin(angle);
  const box=(p:Point):Point=>({x:p.x*c-p.y*s,y:p.x*s+p.y*c});
  const start=searchToLocal(area.center,area.referencePoint)!;
  let current=start;
  const legs:LocalLeg[]=[];
  // Clockwise 90-degree turns; lengths s,s,2s,2s,3s,3s,...
  for(let i=0;i<SEARCH_TRACK_MAX_SEGMENTS;i++){
    const a=(bearing+90*(i%4))*rad,length=spacing*(Math.floor(i/2)+1);
    const target={x:current.x+Math.sin(a)*length,y:current.y+Math.cos(a)*length};
    const from=box(current),to=box(target),delta={x:to.x-from.x,y:to.y-from.y};
    let t=1;
    for(const [axis,half]of [['x',area.widthM/2],['y',area.heightM/2]] as const){
      if(delta[axis]>EPS)t=Math.min(t,(half-from[axis])/delta[axis]);
      else if(delta[axis]<-EPS)t=Math.min(t,(-half-from[axis])/delta[axis]);
    }
    t=Math.max(0,Math.min(1,t));
    const end={x:current.x+(target.x-current.x)*t,y:current.y+(target.y-current.y)*t};
    const partial=t<1-1e-10;
    if(Math.hypot(end.x-current.x,end.y-current.y)>EPS)legs.push({to:end,kind:'search',partial});
    if(partial)return{start,legs,partial:!!legs.at(-1)?.partial};
    current=target;
  }
  throw Error('항적이 너무 복잡합니다. 수색 간격을 늘려 주세요.');
}
export function generateSearchTrack(area:SearchPlan|null,raw:SearchTrackInputs,settingsUpdatedAt?:string|null):SearchTrackResult{
  if(!validSearchPlan(area))return{status:'unavailable',message:'유효한 수색구역을 지정하세요.'};
  if(Object.values(raw).some(v=>typeof v!=='string'||!v.trim()))return{status:'incomplete',message:'간격·방향·속력을 입력하세요.'};
  const number=(value:string)=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())?Number(value):NaN;
  const settings={spacingNm:number(raw.spacingNm),directionDeg:number(raw.directionDeg),speedKn:number(raw.speedKn)};
  if(!Number.isFinite(settings.spacingNm)||settings.spacingNm<=0)return{status:'invalid',message:'수색 간격은 0보다 큰 NM 값으로 입력하세요.'};
  if(!Number.isFinite(settings.directionDeg)||settings.directionDeg<0||settings.directionDeg>=360)return{status:'invalid',message:'수색 방향은 0° 이상 360° 미만으로 입력하세요.'};
  if(!Number.isFinite(settings.speedKn)||settings.speedKn<=0)return{status:'invalid',message:'속력은 0보다 큰 kn 값으로 입력하세요.'};
  try{
    const spacing=settings.spacingNm*1852;
    if(!Number.isFinite(spacing)||spacing<EPS)throw Error('수색 간격이 좌표 계산 정밀도보다 작거나 범위를 벗어납니다.');
    const local=area.method==='parallel'?parallel(area,spacing,settings.directionDeg):expanding(area,spacing,settings.directionDeg);
    const points=[local.start,...local.legs.map(l=>l.to)].map(p=>searchFromLocal(area.center,p.x,p.y));
    if(points.some(p=>!p)||local.legs.length===0)throw Error('항적 좌표를 계산할 수 없습니다.');
    const waypoints=points as SearchCoordinate[],legs:SearchTrackLeg[]=[];
    let totalDistanceNm=0;
    for(let i=0;i<local.legs.length;i++){
      const result=calculateMobNavigation(waypoints[i],waypoints[i+1]);
      if(!result||!Number.isFinite(result.distanceNm)||result.distanceNm<=0)throw Error('항적 구간의 거리를 계산할 수 없습니다.');
      totalDistanceNm+=result.distanceNm;
      legs.push({fromIndex:i,toIndex:i+1,kind:local.legs[i].kind,partial:!!local.legs[i].partial,distanceNm:result.distanceNm,bearingDeg:result.bearingDegrees});
    }
    const estimatedHours=totalDistanceNm/settings.speedKn;
    if(!Number.isFinite(estimatedHours)||!Number.isSafeInteger(Math.round(estimatedHours*60)))throw Error('예상 시간을 계산할 수 없습니다.');
    const updatedAt=settingsUpdatedAt&&Date.parse(settingsUpdatedAt)>Date.parse(area.updatedAt)?settingsUpdatedAt:area.updatedAt;
    const geometryKey=JSON.stringify([area.center,area.corners,area.method,settings.spacingNm,settings.directionDeg]);
    return{status:'ready',plan:{...area,updatedAt,settings,waypoints,legs,totalDistanceNm,estimatedHours,searchLegCount:legs.filter(l=>l.kind==='search').length,partialFinalLeg:local.partial,termination:area.method==='parallel'?'area-covered':'boundary',geometryKey}};
  }catch(error){return{status:'invalid',message:error instanceof Error?error.message:'항적을 생성하지 못했습니다.'};}
}
export function formatSearchDuration(hours:number){
  if(!Number.isFinite(hours)||hours<0)return'—';
  const minutes=Math.round(hours*60);if(!Number.isSafeInteger(minutes))return'—';if(minutes===0&&hours>0)return'1분 미만';
  return`${Math.floor(minutes/60)}시간 ${minutes%60}분`;
}
