import type {SearchPlan,SearchCoordinate} from './searchAreaGeometry.ts';
import type {SearchGpsSession} from './searchGpsModel.ts';
import type {MapLayerConfig} from '../types/config.ts';
import type {SpatialFeatureCollection} from '../types/spatialLayer.ts';
export const SEARCH_HISTORY_LAYER_ID='local_search_history';
export type SearchHistoryVessel=''|'101'|'103';
export type SearchHistoryFilter='all'|'101'|'103'|'unspecified';
export interface SearchHistorySession {id:string;planId:string;planRevision:number;vessel:SearchHistoryVessel;startedAt:number;endedAt:number|null;status:SearchGpsSession['status'];validPoints:number;area?:SearchPlan}
export interface SearchHistoryEntry {id:string;name:string;revision:number;totalDistanceNm:number;createdAt:string;updatedAt:string;area:SearchPlan;sessions:SearchHistorySession[];unreadableSessions?:number;archivedPlan?:boolean}
export interface SearchHistoryItem {entry:SearchHistoryEntry;date:number;vessel:SearchHistoryVessel;label:string;planOnly:boolean;storage?:'local'|'shared';sharedIds?:readonly string[]}
export const EMPTY_SEARCH_HISTORY:readonly SearchHistoryItem[]=[];
export interface SearchHistoryGeometryItem {id:string;vertices:readonly SearchCoordinate[];center:SearchCoordinate;label:string;planOnly:boolean}
export type SearchHistoryRenderable=SearchHistoryItem|SearchHistoryGeometryItem;
export const historyRenderId=(item:SearchHistoryRenderable)=>'entry'in item?item.entry.id:item.id;
export const historyRenderVertices=(item:SearchHistoryRenderable)=>'entry'in item?item.entry.area.corners:item.vertices;
export const historyRenderCenter=(item:SearchHistoryRenderable)=>'entry'in item?item.entry.area.center:item.center;
export const historyVesselName=(v:SearchHistoryVessel)=>v?v+'호':'선박 미지정';
const dateFormatter=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit'});
export const historyDate=(at:number)=>dateFormatter.format(at).replace(/\s/g,'').replace(/\.$/,'');
export function selectSearchHistory(entries:readonly SearchHistoryEntry[],filter:SearchHistoryFilter,includePlans:boolean):SearchHistoryItem[]{
 return entries.flatMap(entry=>{
  const matches=(v:SearchHistoryVessel)=>filter==='all'||(filter==='unspecified'?v==='':v===filter);
  const completed=entry.sessions.filter(s=>s.status==='completed'&&s.endedAt!==null&&matches(s.vessel)).sort((a,b)=>b.startedAt-a.startedAt||a.id.localeCompare(b.id));
  const planOnly=entry.sessions.length===0&&!entry.unreadableSessions;
  if(!completed.length&&!(includePlans&&planOnly&&matches('')))return[];
  const vessel=completed[0]?.vessel??'',date=completed[0]?.startedAt??Date.parse(entry.createdAt);
  return[{entry,date,vessel,planOnly,label:historyVesselName(vessel)+' · '+historyDate(date)}];
 }).sort((a,b)=>b.date-a.date||a.entry.id.localeCompare(b.entry.id));
}
export function historyContains(corners:readonly SearchCoordinate[],point:SearchCoordinate){
 // Unwrap around the query longitude, including small dateline-crossing areas.
 const p=corners.map(c=>({x:((c.lng-point.lng+540)%360)-180,y:c.lat-point.lat}));let inside=false;
 for(let i=0,j=p.length-1;i<p.length;j=i++){
  const a=p[i],b=p[j],cross=a.x*b.y-a.y*b.x;
  if(Math.abs(cross)<1e-12&&Math.min(a.x,b.x)<=0&&Math.max(a.x,b.x)>=0&&Math.min(a.y,b.y)<=0&&Math.max(a.y,b.y)>=0)return true;
  if((a.y>0)!==(b.y>0)&&0<(b.x-a.x)*(-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
export function historyInterior(area:Pick<SearchPlan,'corners'|'center'>):SearchCoordinate|null {
 if(historyContains(area.corners,area.center))return area.center;
 for(let i=1;i<area.corners.length-1;i++){const points=[area.corners[0],area.corners[i],area.corners[i+1]],ref=points[0].lng,p={lat:points.reduce((n,c)=>n+c.lat,0)/3,lng:ref+points.reduce((n,c)=>n+((c.lng-ref+540)%360-180),0)/3};p.lng=((p.lng+540)%360)-180;if(historyContains(area.corners,p))return p;}
 return null;
}
export function searchHistoryLayer(visible:boolean):MapLayerConfig{return{id:SEARCH_HISTORY_LAYER_ID,name:'수색이력',description:'이 기기 및 명시적으로 공유한 수색구역 · GPS 항적 제외',visible,color:'#64748b',style:{strokeColor:'#cbd5e1',strokeWidth:2,strokeOpacity:.95,strokeDash:'solid',fillColor:'#64748b',fillOpacity:.6,pointRadius:0,showLabels:false,zIndex:20}};}
export function searchHistoryFeatures(items:readonly SearchHistoryRenderable[]):SpatialFeatureCollection{
 const boxes=items.map(item=>{const corners=historyRenderVertices(item);return{planOnly:item.planOnly,minX:Math.min(...corners.map(p=>p.lng)),maxX:Math.max(...corners.map(p=>p.lng)),minY:Math.min(...corners.map(p=>p.lat)),maxY:Math.max(...corners.map(p=>p.lat))};});
 const overlaps=boxes.map(a=>boxes.reduce((n,b)=>n+Number(a.planOnly===b.planOnly&&a.minX<=b.maxX&&a.maxX>=b.minX&&a.minY<=b.maxY&&a.maxY>=b.minY),0));
 return{type:'FeatureCollection',features:items.map((item,i)=>{const ring=historyRenderVertices(item).map(p=>[p.lng,p.lat]);ring.push([...ring[0]]);return{type:'Feature',properties:{historyId:historyRenderId(item),historyPlanOnly:item.planOnly,historyFill:(item.planOnly?.18:.6)/overlaps[i]},geometry:{type:'Polygon',coordinates:[ring]}};})};
}
export interface HistoryPixel {x:number;y:number}
export function layoutHistoryLabels(items:readonly SearchHistoryRenderable[],project:(p:SearchCoordinate)=>HistoryPixel,width:number,height:number,labelSize?:(item:SearchHistoryRenderable)=>{width:number;height:number}|undefined){
 const labels:{id:string;label:string;x:number;y:number;width:number;height:number;storage?:'local'|'shared'}[]=[];
 const contains=(polygon:HistoryPixel[],p:HistoryPixel)=>{let inside=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;}return inside;};
 for(const item of items){try{const corners=historyRenderVertices(item),anchor=historyInterior({corners:corners as SearchPlan['corners'],center:historyRenderCenter(item)});if(!anchor)continue;const p=project(anchor),polygon=corners.map(project),lines=item.label.split('\n'),size=labelSize?.(item),w=size?.width??Math.max(...lines.map((line,index)=>Array.from(line).reduce((sum,char)=>sum+(char.charCodeAt(0)>255?11:6),0)+(index===0&&'storage'in item&&item.storage?16:0)))+16,h=size?.height??(lines.length>1?38:24);
  if(![p,...polygon].every(q=>Number.isFinite(q.x)&&Number.isFinite(q.y)))continue;
  const box={id:historyRenderId(item),label:item.label,x:p.x-w/2,y:p.y-h/2,width:w,height:h,storage:'storage'in item?item.storage:undefined};
  if(box.x<0||box.y<0||box.x+w>width||box.y+h>height)continue;
  if(![{x:box.x,y:box.y},{x:box.x+w,y:box.y},{x:box.x+w,y:box.y+h},{x:box.x,y:box.y+h}].every(q=>contains(polygon,q)))continue;
  if(labels.some(b=>box.x<b.x+b.width+6&&box.x+w+6>b.x&&box.y<b.y+b.height+6&&box.y+h+6>b.y))continue;labels.push(box);
 }catch{/* A relayout may temporarily make map projection unavailable. */}}
 return labels;
}
