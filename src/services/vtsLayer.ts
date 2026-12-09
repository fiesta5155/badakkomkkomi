import type {SpatialFeature,SpatialFeatureCollection} from '../types/spatialLayer.ts';
export type VtsBounds=[number,number,number,number];
export const vtsLabelsVisible=(zoom:number)=>zoom>=9&&zoom<=12;
export const vtsResolution=(zoom:number)=>zoom>=13?'full':'display';
export function vtsBounds(feature:SpatialFeature):VtsBounds{const box:VtsBounds=[Infinity,Infinity,-Infinity,-Infinity];const visit=(p:unknown)=>{if(!Array.isArray(p))return;if(typeof p[0]==='number'&&typeof p[1]==='number'){box[0]=Math.min(box[0],p[0]);box[1]=Math.min(box[1],p[1]);box[2]=Math.max(box[2],p[0]);box[3]=Math.max(box[3],p[1]);}else p.forEach(visit);};visit(feature.geometry.coordinates);return box;}
export const vtsIntersects=(a:VtsBounds,b:VtsBounds)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
const boxes=new WeakMap<SpatialFeature,VtsBounds>();
export function vtsInView(data:SpatialFeatureCollection,bounds:VtsBounds){return data.features.filter(f=>{let box=boxes.get(f);if(!box){box=vtsBounds(f);boxes.set(f,box);}return vtsIntersects(box,bounds);});}
export function vtsLabel(feature:SpatialFeature,field='callName'){const p=feature.properties;const call=String(p[field]??p.callName??p.name??'');const channels=Array.isArray(p.channels)?p.channels.filter((v:unknown)=>Number.isInteger(v)&&Number(v)>0&&Number(v)<89):[];return channels.length?call+'\nCH '+channels.join(' / '):call;}
export interface VtsLabelBox {id:string;text:string;x:number;y:number;width:number;height:number;point:{lat:number;lng:number}}
function ringContains(ring:number[][],point:{lat:number;lng:number}){let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [x,y]=ring[i],[xx,yy]=ring[j];if((y>point.lat)!==(yy>point.lat)&&point.lng<(xx-x)*(point.lat-y)/(yy-y)+x)inside=!inside;}return inside;}
export function vtsContains(feature:SpatialFeature,point:{lat:number;lng:number}){const parts:number[][][][]=feature.geometry.type==='MultiPolygon'?feature.geometry.coordinates:[feature.geometry.coordinates];return parts.some(rings=>ringContains(rings[0],point)&&!rings.slice(1).some(ring=>ringContains(ring,point)));}
export function layoutVtsLabels(features:readonly SpatialFeature[],project:(p:{lat:number;lng:number})=>{x:number;y:number},width:number,height:number,field='callName',bounds?:VtsBounds,preferred:ReadonlyMap<string,{lat:number;lng:number}>=new Map()){
 const used=new Set<string>(),result:VtsLabelBox[]=[];
 for(const feature of features){const original=feature.properties.labelPoint,text=vtsLabel(feature,field);if(!text||used.has(text))continue;const candidates=[preferred.get(String(feature.id)),original].filter((p):p is {lat:number;lng:number}=>!!p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng));if(bounds){const f=boxes.get(feature)??vtsBounds(feature),b=[Math.max(bounds[0],f[0]),Math.max(bounds[1],f[1]),Math.min(bounds[2],f[2]),Math.min(bounds[3],f[3])];for(const y of [.5,.25,.75])for(const x of [.5,.25,.75]){const point={lng:b[0]+(b[2]-b[0])*x,lat:b[1]+(b[3]-b[1])*y};if(vtsContains(feature,point))candidates.push(point);}}
 for(const point of candidates){const p=project(point),w=Math.max(...text.split('\n').map(line=>Array.from(line).reduce((n,c)=>n+(c.charCodeAt(0)>255?12:7),0)))+8,h=text.includes('\n')?32:18;const box={id:String(feature.id),text,x:p.x-w/2,y:p.y-h/2,width:w,height:h,point};if(box.x<4||box.y<4||box.x+w>width-4||box.y+h>height-4||result.some(r=>box.x<r.x+r.width+8&&box.x+w+8>r.x&&box.y<r.y+r.height+6&&box.y+h+6>r.y))continue;used.add(text);result.push(box);break;}}
 return result;
}
