import {strToU8} from 'fflate';
import {fieldDigest,fieldPhotoDigest,type FieldImportGroup} from './fieldLayerArchive.ts';
import type {FieldLayer,FieldPoint} from './fieldLayers.ts';

export const fieldOrigin=(item:{id:string;originId?:string})=>item.originId??item.id;
const bounded=(hashes:string[])=>[...new Set(hashes)].slice(0,12);
const hashes=async(photos:Blob[])=>{
  const result:string[]=[];
  for(const blob of photos)result.push(await fieldPhotoDigest(blob));
  return result;
};

export async function fieldPointDigest(point:FieldPoint) {
  const photos=[...new Set(await hashes(point.photos))].sort();
  const bytes=strToU8(JSON.stringify([point.name,point.memo,point.lat,point.lng,photos]));
  return fieldDigest(new Uint8Array(bytes).buffer);
}

export async function recordFieldEdit(previous:FieldPoint|undefined, updated:FieldPoint):Promise<FieldPoint> {
  if(!previous)return updated;
  const [before,after]=await Promise.all([fieldPointDigest(previous),fieldPointDigest(updated)]);
  return {...updated,originId:previous.originId,transferSource:previous.transferSource,ancestors:before===after?previous.ancestors:bounded([before,...(previous.ancestors??[])])};
}

async function uniquePhotos(photos:Blob[]) {
  const result=new Map<string,Blob>();
  for(const photo of photos){
    const hash=await fieldPhotoDigest(photo);
    if(!result.has(hash))result.set(hash,photo);
  }
  return [...result.values()];
}

export const fieldMergeTargets=(layers:FieldLayer[],group:FieldImportGroup)=>layers.filter(layer=>
  layer.transfers?.includes(group.key)||fieldOrigin(layer)===fieldOrigin(group.layer)||layer.id===group.layer.id);

export type FieldMergeChoice={kind:'copy'|'new'|'skip'}|{kind:'merge';layerId:string};
interface PointConflict {key:string;local:FieldPoint;incoming:FieldPoint;resolved:FieldPoint;preservesOnlyLocalPhotos:boolean}
export interface FieldMergePlan {
  layers:FieldLayer[];
  counts:{added:number;same:number;changed:number;conflicts:number};
  conflicts:PointConflict[];
  changes:{local:FieldPoint;incoming:FieldPoint}[];
}

function updatedPoint(local:FieldPoint,incoming:FieldPoint,photos:Blob[],prior:string,received:string) {
  return {...incoming,id:local.id,originId:local.originId,transferSource:local.transferSource,createdAt:local.createdAt,photos,
    ancestors:bounded([received,prior,...(incoming.ancestors??[]),...(local.ancestors??[])])};
}

export async function planFieldMerge(current:FieldLayer[],groups:FieldImportGroup[],choices:ReadonlyMap<string,FieldMergeChoice>):Promise<FieldMergePlan> {
  const layers=current.map(layer=>({...layer,points:[...layer.points]}));
  const counts={added:0,same:0,changed:0,conflicts:0},conflicts:PointConflict[]=[],changes:FieldMergePlan['changes']=[];
  // Match canonical points globally so a point previously moved by the receiver remains in place.
  const pointIds=new Set<string>();
  const memberships=new Map<string,FieldLayer>(), byId=new Map<string,FieldLayer>(),copies=new Map<string,{layer:FieldLayer;pointId:string}>();
  for(const layer of layers){
    byId.set(layer.id,layer);
    for(const point of layer.points){
      pointIds.add(point.id);
      if(fieldOrigin(point)===point.id)memberships.set(point.id,layer);
      if(point.transferSource)copies.set(point.transferSource+':'+fieldOrigin(point),{layer,pointId:point.id});
    }
  }
  const contested=new Set<string>();
  for(const group of groups){
    const choice=choices.get(group.key);
    if(!choice||choice.kind==='skip')continue;
    const {layer:source}=group;
    let target=layers.find(layer=>layer.transfers?.includes(group.key));
    if(!target&&choice.kind==='merge')target=byId.get(choice.layerId);
    if(!target&&choice.kind==='new')target=byId.get(source.id);
    if(!target){
      if(choice.kind==='merge')throw Error('합칠 레이어를 다시 선택해 주세요.');
      const id=choice.kind==='copy'||byId.has(source.id)?crypto.randomUUID():source.id;
      const suffix=' (사본)';
      target={...source,id,originId:fieldOrigin(source),points:[],name:id===source.id?source.name:source.name.slice(0,120-suffix.length)+suffix};
      layers.push(target);byId.set(id,target);
    }
    target.transfers=[...new Set([...(target.transfers??[]),group.key])];
    const canonical=fieldOrigin(target)===target.id;
    const positions=new Map(target.points.map((point,index)=>[fieldOrigin(point),index]));
    for(const incoming of source.points){
      const origin=fieldOrigin(incoming);
      let owner=target,index=positions.get(origin)??-1;
      const copyKey=group.key+':'+origin;
      const existingCopy=copies.get(copyKey);
      if(index<0&&existingCopy){owner=existingCopy.layer;index=owner.points.findIndex(point=>point.id===existingCopy.pointId);}
      if(index<0&&canonical){
        const existing=memberships.get(origin);
        if(existing){owner=existing;index=existing.points.findIndex(point=>point.id===origin);}
      }
      if(index<0){
        const id=canonical&&!pointIds.has(origin)?origin:crypto.randomUUID();
        const point={...incoming,id,originId:origin,...(id!==origin?{transferSource:group.key}:{}),photos:await uniquePhotos(incoming.photos)};
        pointIds.add(id);
        if(id===origin)memberships.set(id,target);
        else copies.set(copyKey,{layer:target,pointId:id});
        positions.set(origin,target.points.push(point)-1);counts.added++;
        continue;
      }
      const local=owner.points[index];
      const [prior,received]=await Promise.all([fieldPointDigest(local),fieldPointDigest(incoming)]);
      if(prior===received||local.ancestors?.includes(received)){counts.same++;continue;}
      if(contested.has(local.id))throw Error('여러 ZIP이 같은 지점을 다르게 변경했습니다. 자료 묶음별로 불러와 주세요.');
      contested.add(local.id);
      const photos=await uniquePhotos([...incoming.photos,...local.photos]);
      if(incoming.ancestors?.includes(prior)&&photos.length<=4){
        owner.points[index]=updatedPoint(local,incoming,photos,prior,received);changes.push({local,incoming});counts.changed++;continue;
      }
      const preservesOnlyLocalPhotos=photos.length>4;
      conflicts.push({key:local.id,local,incoming,preservesOnlyLocalPhotos,
        resolved:updatedPoint(local,incoming,preservesOnlyLocalPhotos?local.photos:photos,prior,received)});
      counts.conflicts++;
    }
  }
  return {layers,counts,conflicts,changes};
}

export function resolveFieldMerge(plan:FieldMergePlan,useIncoming:ReadonlySet<string>) {
  const chosen=new Map(plan.conflicts.filter(row=>useIncoming.has(row.key)).map(row=>[row.key,row.resolved]));
  return plan.layers.map(layer=>({...layer,points:layer.points.map(point=>chosen.get(point.id)??point)}));
}
