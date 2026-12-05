// WGS84 geographic coordinates are the source of truth. A spherical local
// azimuthal-equidistant frame (metres east/north) owns all editing operations.
export interface SearchCoordinate { lat: number; lng: number }
export type SearchMethod = 'parallel' | 'expanding-square';
export interface SearchPlan {
  id: string;
  method: SearchMethod;
  createdAt: string;
  updatedAt: string;
  crs: 'EPSG:4326';
  datum: 'WGS84';
  geoJsonCoordinateOrder: 'longitude-latitude';
  center: SearchCoordinate;
  // Expansion starts here; parallel search uses the geometric centre too.
  referencePoint: SearchCoordinate;
  corners: [SearchCoordinate, SearchCoordinate, SearchCoordinate, SearchCoordinate];
  widthM: number;
  heightM: number;
  rotationDeg: number; // Clockwise from geographic north, NOT magnetic north.
  confirmed: boolean;
  // Planned tracks / recorded GPS tracks will reference id, never this ring.
}
export const SEARCH_DEFAULT_SIDE_M = 1852; // Initial visual size, editable.
// Engineering guards, not operational search-area recommendations. Six-decimal
// coordinate labels resolve ~0.1m; 1m edges remain distinct at that precision.
export const SEARCH_MIN_EDGE_M = 1;
export const SEARCH_EARTH_RADIUS_M = 6371000;
// At angular radius .05rad, transverse scale c/sin(c) differs by <0.042%.
export const SEARCH_MAX_RADIUS_M = SEARCH_EARTH_RADIUS_M * .05;
const rad = Math.PI / 180;
export const normalizeSearchBearing = (v: number) => ((v % 360) + 360) % 360;
export function isSearchCoordinate(p: SearchCoordinate | null | undefined): p is SearchCoordinate {
  return !!p && Number.isFinite(p.lat) && Math.abs(p.lat) < 90 && Number.isFinite(p.lng) && Math.abs(p.lng) <= 180;
}
export function searchToLocal(center: SearchCoordinate, point: SearchCoordinate) {
  if (!isSearchCoordinate(center) || !isSearchCoordinate(point)) return null;
  const a=center.lat*rad,b=point.lat*rad,d=((point.lng-center.lng+540)%360-180)*rad;
  const cosine=Math.max(-1,Math.min(1,Math.sin(a)*Math.sin(b)+Math.cos(a)*Math.cos(b)*Math.cos(d)));
  const c=Math.acos(cosine);
  if(c>.05+1e-10)return null;
  const k=c<1e-10?1:c/Math.sin(c);
  return {x:SEARCH_EARTH_RADIUS_M*k*Math.cos(b)*Math.sin(d),y:SEARCH_EARTH_RADIUS_M*k*(Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(d))};
}
export function searchFromLocal(center: SearchCoordinate, x: number, y: number): SearchCoordinate | null {
  if(!isSearchCoordinate(center)||!Number.isFinite(x)||!Number.isFinite(y))return null;
  const distance=Math.hypot(x,y),c=distance/SEARCH_EARTH_RADIUS_M;
  if(c>.05+1e-10)return null;
  if(distance<1e-8)return {...center};
  const a=center.lat*rad,s=Math.sin(c),v=Math.cos(c);
  const lat=Math.asin(Math.max(-1,Math.min(1,v*Math.sin(a)+y*s*Math.cos(a)/distance)))/rad;
  const lng=((center.lng+Math.atan2(x*s,distance*Math.cos(a)*v-y*Math.sin(a)*s)/rad+540)%360)-180;
  const point={lat,lng};return isSearchCoordinate(point)?point:null;
}
function rotate(x:number,y:number,angle:number) {
  const a=angle*rad;return{x:x*Math.cos(a)+y*Math.sin(a),y:-x*Math.sin(a)+y*Math.cos(a)};
}
export function rebuildSearchPlan(base: SearchPlan, center: SearchCoordinate, widthM:number,heightM:number,rotationDeg:number): SearchPlan | null {
  if(!isSearchCoordinate(center)||![widthM,heightM,rotationDeg].every(Number.isFinite)||widthM<SEARCH_MIN_EDGE_M||heightM<SEARCH_MIN_EDGE_M||Math.hypot(widthM,heightM)/2>SEARCH_MAX_RADIUS_M)return null;
  if(base.method==='expanding-square' && Math.abs(widthM-heightM)>1e-7)return null;
  const corners=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,y])=>{const p=rotate(x*widthM/2,y*heightM/2,rotationDeg);return searchFromLocal(center,p.x,p.y);});
  if(corners.some(p=>!p))return null;
  return {...base,center:{...center},referencePoint:{...center},widthM,heightM,rotationDeg:normalizeSearchBearing(rotationDeg),corners:corners as SearchPlan['corners']};
}
export function createSearchPlan(method:SearchMethod,first:SearchCoordinate,second:SearchCoordinate|null,id:string,at:string):SearchPlan|null {
  const base={id,method,createdAt:at,updatedAt:at,crs:'EPSG:4326',datum:'WGS84',geoJsonCoordinateOrder:'longitude-latitude',confirmed:false} as SearchPlan;
  // New map selection uses one centre. The two-corner constructor remains for
  // existing fixtures/imported calculations; it is not a second UI step.
  if(method==='expanding-square'||!second)return rebuildSearchPlan(base,first,SEARCH_DEFAULT_SIDE_M,SEARCH_DEFAULT_SIDE_M,0);
  const delta=searchToLocal(first,second);if(!delta)return null;
  const center=searchFromLocal(first,delta.x/2,delta.y/2);if(!center)return null;
  const a=searchToLocal(center,first),b=searchToLocal(center,second);if(!a||!b)return null;
  return rebuildSearchPlan(base,center,Math.abs(b.x-a.x),Math.abs(b.y-a.y),0);
}
export function validSearchPlan(plan:SearchPlan|null|undefined):plan is SearchPlan {
  if(!plan||!['parallel','expanding-square'].includes(plan.method)||plan.crs!=='EPSG:4326'||plan.datum!=='WGS84'||plan.geoJsonCoordinateOrder!=='longitude-latitude'||typeof plan.confirmed!=='boolean'||!plan.id||!Number.isFinite(Date.parse(plan.createdAt))||!Number.isFinite(Date.parse(plan.updatedAt)))return false;
  const rebuilt=rebuildSearchPlan(plan,plan.center,plan.widthM,plan.heightM,plan.rotationDeg);
  if(!rebuilt||!Array.isArray(plan.corners)||plan.corners.length!==4||!isSearchCoordinate(plan.referencePoint))return false;
  return plan.corners.every((p,i)=>isSearchCoordinate(p)&&Math.abs(p.lat-rebuilt.corners[i].lat)<1e-9&&Math.abs(p.lng-rebuilt.corners[i].lng)<1e-9)
    && Math.abs(plan.referencePoint.lat-plan.center.lat)<1e-9&&Math.abs(plan.referencePoint.lng-plan.center.lng)<1e-9;
}
export interface SearchCornerFields {lat:string;lng:string}
export type SearchCornersResult={ok:true;corners:SearchPlan['corners']}|{ok:false;error:string};
export function readSearchCornerFields(fields:readonly SearchCornerFields[]):SearchCornersResult {
  if(!Array.isArray(fields)||fields.length!==4)return{ok:false,error:'네 꼭지점의 위도와 경도를 입력하세요.'};
  const corners:SearchCoordinate[]=[];
  for(let i=0;i<4;i++){
    const row=fields[i],values:{lat:number;lng:number}={lat:NaN,lng:NaN};
    for(const key of ['lat','lng'] as const){
      const value=row?.[key];
      if(typeof value!=='string'||!value.trim()||value.length>64||!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))return{ok:false,error:`${'ABCD'[i]} ${key==='lat'?'위도':'경도'}를 숫자로 입력하세요.`};
      values[key]=Number(value);
    }
    if(!isSearchCoordinate(values))return{ok:false,error:`${'ABCD'[i]} 좌표 범위를 확인하세요. 위도는 -90° 초과 90° 미만, 경도는 -180°~180°입니다.`};
    corners.push(values);
  }
  return{ok:true,corners:corners as SearchPlan['corners']};
}
export type SearchCornersPlanResult={ok:true;plan:SearchPlan}|{ok:false;error:string};
export function searchPlanFromCorners(base:SearchPlan,corners:readonly SearchCoordinate[]):SearchCornersPlanResult {
  if(!validSearchPlan(base)||!Array.isArray(corners)||corners.length!==4||![0,1,2,3].every(i=>isSearchCoordinate(corners[i])))return{ok:false,error:'네 꼭지점의 유효한 좌표를 확인하세요.'};
  if(corners.every((p,i)=>p.lat===base.corners[i].lat&&p.lng===base.corners[i].lng))return{ok:true,plan:base};
  // Symmetric AEQD rectangles have equal corner radii. Their mean unit-vector
  // direction recovers the geographic centre without averaging longitudes.
  const vector=corners.reduce((v,p)=>({x:v.x+Math.cos(p.lat*rad)*Math.cos(p.lng*rad),y:v.y+Math.cos(p.lat*rad)*Math.sin(p.lng*rad),z:v.z+Math.sin(p.lat*rad)}),{x:0,y:0,z:0});
  if(Math.hypot(vector.x,vector.y,vector.z)<1e-10)return{ok:false,error:'수색구역의 중심을 계산할 수 없습니다.'};
  const center={lat:Math.atan2(vector.z,Math.hypot(vector.x,vector.y))/rad,lng:Math.atan2(vector.y,vector.x)/rad};
  const local=corners.map(p=>searchToLocal(center,p));
  if(local.some(p=>!p))return{ok:false,error:'좌표가 기존 수색구역 계산 범위를 벗어납니다.'};
  const points=local as {x:number;y:number}[],edges=points.map((p,i)=>({x:points[(i+1)%4].x-p.x,y:points[(i+1)%4].y-p.y})),lengths=edges.map(p=>Math.hypot(p.x,p.y));
  const minimumRoundoff=1e-7; // Metres: only floating-point error at the 1m floor.
  if(lengths.some(v=>!Number.isFinite(v)||v<SEARCH_MIN_EDGE_M-minimumRoundoff))return{ok:false,error:'꼭지점이 중복되거나 변 길이가 1m보다 작습니다.'};
  // Numerical reconstruction only: at most 0.1mm in the local frame. The raw
  // input vertices are NEVER snapped; validSearchPlan's existing geographic
  // tolerance remains the final authority for storage/export compatibility.
  const epsilon=0.0001;
  for(let i=0;i<4;i++){
    const a=edges[i],b=edges[(i+1)%4];
    if(a.x*b.y-a.y*b.x>=0)return{ok:false,error:'A→B→C→D를 기존 순서(시계방향)로 입력하세요. 교차된 구역은 적용할 수 없습니다.'};
    if(Math.abs(a.x*b.x+a.y*b.y)>epsilon*Math.max(lengths[i],lengths[(i+1)%4]))return{ok:false,error:'네 꼭지점이 직각을 이루는 직사각형인지 확인하세요. 좌표를 자동 보정하지 않습니다.'};
  }
  if(Math.abs(lengths[0]-lengths[2])>epsilon||Math.abs(lengths[1]-lengths[3])>epsilon)return{ok:false,error:'서로 마주 보는 변의 길이가 일치하지 않습니다.'};
  let width=(lengths[0]+lengths[2])/2,height=(lengths[1]+lengths[3])/2;
  if(base.method==='expanding-square'){
    if(Math.max(...lengths)-Math.min(...lengths)>epsilon)return{ok:false,error:'확대사각형 수색은 네 변의 길이가 같은 정사각형만 적용할 수 있습니다.'};
    width=height=lengths.reduce((sum,value)=>sum+value,0)/4;
  }
  width=Math.max(SEARCH_MIN_EDGE_M,width);height=Math.max(SEARCH_MIN_EDGE_M,height);
  // Opposite-edge averaging and the longer axis avoid amplifying roundoff in
  // very narrow rectangles. Final raw-vertex validation is unchanged.
  const axis=width>=height?{x:(edges[0].x-edges[2].x)/2,y:(edges[0].y-edges[2].y)/2}:{x:-(edges[1].y-edges[3].y)/2,y:(edges[1].x-edges[3].x)/2};
  const rebuilt=rebuildSearchPlan(base,center,width,height,Math.atan2(-axis.y,axis.x)/rad);
  if(!rebuilt)return{ok:false,error:'변 길이 또는 구역 크기를 확인하세요.'};
  const plan={...rebuilt,corners:corners.map(p=>({...p})) as SearchPlan['corners']};
  if(!validSearchPlan(plan))return{ok:false,error:'좌표 정밀도 또는 직사각형 형상을 확인하세요. 입력 좌표를 자동 보정하지 않습니다.'};
  return{ok:true,plan};
}
export type SearchDrag = 'move' | 'rotate' | 0 | 1 | 2 | 3;
export function dragSearchPlan(base:SearchPlan,action:SearchDrag,start:SearchCoordinate,to:SearchCoordinate):SearchPlan|null {
  if(!validSearchPlan(base))return null;
  const p=searchToLocal(base.center,to),s=searchToLocal(base.center,start);if(!p||!s)return null;
  if(action==='move'){
    const center=searchFromLocal(base.center,p.x-s.x,p.y-s.y);
    return center?rebuildSearchPlan(base,center,base.widthM,base.heightM,base.rotationDeg):null;
  }
  if(action==='rotate'){
    if(Math.hypot(p.x,p.y)<SEARCH_MIN_EDGE_M||Math.hypot(s.x,s.y)<SEARCH_MIN_EDGE_M)return null;
    if(p.x===s.x&&p.y===s.y)return base;
    return rebuildSearchPlan(base,base.center,base.widthM,base.heightM,base.rotationDeg+(Math.atan2(p.x,p.y)-Math.atan2(s.x,s.y))/rad);
  }
  if(p.x===s.x&&p.y===s.y)return base;
  // The visible corner is smaller than its 44px hit target. Preserve the grab
  // offset so touching its edge does not snap the corner under the finger.
  const corner=searchToLocal(base.center,base.corners[action]);if(!corner)return null;
  const adjusted={x:corner.x+(p.x-s.x),y:corner.y+(p.y-s.y)};
  const target=searchFromLocal(base.center,adjusted.x,adjusted.y);if(!target)return null;
  const q=rotate(adjusted.x,adjusted.y,-base.rotationDeg),signs=[[-1,1],[1,1],[1,-1],[-1,-1]],sign=signs[action];
  // A square stays centred; parallel rectangles keep the opposite corner fixed.
  if(base.method==='expanding-square'){
    const side=2*Math.max(q.x*sign[0],q.y*sign[1]);
    return side>=SEARCH_MIN_EDGE_M?rebuildSearchPlan(base,base.center,side,side,base.rotationDeg):null;
  }
  // Use the geographic diagonal midpoint, then size in its rotated metric
  // frame. Both the opposite geographic corner and dragged corner stay fixed
  // instead of drifting as the projection centre moves.
  const opposite=base.corners[(action+2)%4];
  const x=Math.cos(opposite.lat*rad)*Math.cos(opposite.lng*rad)+Math.cos(target.lat*rad)*Math.cos(target.lng*rad);
  const y=Math.cos(opposite.lat*rad)*Math.sin(opposite.lng*rad)+Math.cos(target.lat*rad)*Math.sin(target.lng*rad);
  const z=Math.sin(opposite.lat*rad)+Math.sin(target.lat*rad);
  if(Math.hypot(x,y,z)<1e-10)return null;
  const center={lat:Math.atan2(z,Math.hypot(x,y))/rad,lng:Math.atan2(y,x)/rad};
  const a=searchToLocal(center,opposite),b=searchToLocal(center,target);if(!a||!b)return null;
  const fixed=rotate(a.x,a.y,-base.rotationDeg),moved=rotate(b.x,b.y,-base.rotationDeg);
  return rebuildSearchPlan(base,center,(moved.x-fixed.x)*sign[0],(moved.y-fixed.y)*sign[1],base.rotationDeg);
}

// Transient pointer-gesture state only; never stored on a plan or used by
// coordinate input/import/restore. Compare metric edges, independent of zoom.
export interface SearchResizeSnapState {square:boolean}
export function createSearchResizeSnapState(base:SearchPlan):SearchResizeSnapState {
  return {square:base.method==='parallel'&&Math.abs(base.widthM-base.heightM)/Math.max(base.widthM,base.heightM)<1e-10};
}
function squareWithFixedCorner(raw:SearchPlan,corner:number):SearchPlan|null {
  const anchor=raw.corners[(corner+2)%4],side=(raw.widthM+raw.heightM)/2;
  const signs=[[-1,1],[1,1],[1,-1],[-1,-1]][(corner+2)%4];
  const fixed=rotate(signs[0]*side/2,signs[1]*side/2,raw.rotationDeg);
  let center=raw.center;
  // Shifting the AEQD origin slightly changes geographic orientation. Correct
  // in metres until the opposite geographic corner is fixed, rather than
  // keeping the raw centre and moving both ends when snapping.
  for(let i=0;i<12;i++){
    const actual=searchToLocal(center,anchor);if(!actual)return null;
    const dx=actual.x-fixed.x,dy=actual.y-fixed.y;
    if(Math.hypot(dx,dy)<1e-6)return rebuildSearchPlan(raw,center,side,side,raw.rotationDeg);
    const next=searchFromLocal(center,dx,dy);if(!next)return null;center=next;
  }
  return null;
}
export function dragSearchPlanWithSnap(base:SearchPlan,action:SearchDrag,start:SearchCoordinate,to:SearchCoordinate,snap:SearchResizeSnapState):SearchPlan|null {
  // Always derive raw dimensions from the original grab point. Deriving from
  // the snapped preview would trap the pointer in a square or accumulate drift.
  const raw=dragSearchPlan(base,action,start,to);
  if(!raw||raw===base||typeof action!=='number'||base.method!=='parallel')return raw;
  const gap=Math.abs(raw.widthM-raw.heightM)/Math.max(raw.widthM,raw.heightM);
  const threshold=snap.square ? .12 : .08;
  if(gap>threshold+1e-10){snap.square=false;return raw;}
  // Mean edge length is the nearest square diagonal to the free pointer.
  const squared=squareWithFixedCorner(raw,action);
  snap.square=!!squared;
  return squared??raw;
}
