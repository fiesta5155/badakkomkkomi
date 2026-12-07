import type {SharedSearchHistory} from './sharedSearchHistoryModel.ts';
import type {PerformedAreaView} from './performedSearchArea.ts';
export const planDisplayKey=(id:string)=>'plan:'+id;
export const sessionDisplayKey=(id:string)=>'session:'+id;
export const performedDisplayKey=(view:Pick<PerformedAreaView,'authorUid'|'local'|'shared'>)=>'performed:'+view.authorUid+':'+(view.local?.id??view.shared!.recordId);
export function sharedDisplayKey(row:Pick<SharedSearchHistory,'authorUid'|'sourcePlanId'|'sourceSessionId'|'id'>){return row.sourceSessionId?sessionDisplayKey(row.sourceSessionId):planDisplayKey(row.sourcePlanId);}
type Snapshot={uid:string|null;hidden:ReadonlySet<string>;scopes:ReadonlyMap<string,readonly string[]>;groups:ReadonlyMap<string,readonly string[]>;error:string};
const storageKey=(uid:string|null)=>'bada_search_history_visibility_v1:'+encodeURIComponent(uid??'guest');
export function createSearchHistoryVisibility(uid:string|null,storage:Pick<Storage,'getItem'|'setItem'>){
 const load=(actor:string|null):Set<string>=>{try{const values:unknown=JSON.parse(storage.getItem(storageKey(actor))??'[]');return new Set(Array.isArray(values)?values.filter((id):id is string=>typeof id==='string'&&/^(plan|session|shared|performed):/.test(id)&&id.length<1024):[]);}catch{return new Set();}};
 let state:Snapshot={uid,hidden:load(uid),scopes:new Map(),groups:new Map(),error:''};const listeners=new Set<()=>void>();
 const publish=(next:Snapshot)=>{state=next;listeners.forEach(fn=>fn());};
 const persist=(hidden:Set<string>)=>{try{storage.setItem(storageKey(state.uid),JSON.stringify([...hidden]));publish({...state,hidden,error:''});}catch{publish({...state,error:'지도 표시 설정을 저장하지 못했습니다.'});}};
 return {getSnapshot:()=>state,subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},
  setIdentity(actor:string|null){if(actor!==state.uid)publish({uid:actor,hidden:load(actor),scopes:new Map(),groups:new Map(),error:''});},
  setGroups(groups:ReadonlyMap<string,readonly string[]>){if(JSON.stringify([...groups])!==JSON.stringify([...state.groups]))publish({...state,groups:new Map(groups)});},
  setVisible(ids:readonly string[],visible:boolean){const next=new Set(state.hidden);for(const id of ids){if(visible)next.delete(id);else next.add(id);}persist(next);},
  register(scope:string,ids:readonly string[]){if(JSON.stringify(state.scopes.get(scope)??[])===JSON.stringify(ids))return;const scopes=new Map(state.scopes);if(ids.length)scopes.set(scope,[...ids]);else scopes.delete(scope);publish({...state,scopes});},
  prune(known:ReadonlySet<string>){const hidden=new Set([...state.hidden].filter(id=>known.has(id)));if(hidden.size!==state.hidden.size)persist(hidden);},
 };
}
