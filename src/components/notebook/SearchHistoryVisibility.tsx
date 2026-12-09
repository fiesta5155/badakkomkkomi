import {planDisplayKey} from '../../services/searchHistoryVisibility';
import {createContext,useContext,useId,useLayoutEffect,useRef,useSyncExternalStore} from 'react';
import type {createSearchHistoryVisibility} from '../../services/searchHistoryVisibility';
export const SearchHistoryVisibilityContext=createContext<ReturnType<typeof createSearchHistoryVisibility>|null>(null);
export function useHistoryDisplayList(ids:readonly string[],active:boolean,aggregate=false){
 const store=useContext(SearchHistoryVisibilityContext),scope=useId();
 const state=useSyncExternalStore(store?.subscribe??subscribeEmpty,store?.getSnapshot??empty);
 const key=JSON.stringify(active?ids.flatMap(id=>aggregate?state?.groups.get(id)??[id]:[id]):[]);
 useLayoutEffect(()=>{store?.register(scope,JSON.parse(key) as string[]);return()=>store?.register(scope,[]);},[store,scope,key,state?.uid]);
}
const subscribeEmpty=()=>()=>{},empty=()=>null;
export function HistoryDisplayError(){const store=useContext(SearchHistoryVisibilityContext),state=useSyncExternalStore(store?.subscribe??subscribeEmpty,store?.getSnapshot??empty);return state?.error?<p role="alert" className="px-3 text-xs text-rose-700">{state.error}</p>:null;}
export function HistoryDisplayCheckbox({id,name,aggregate=false}:{id:string;name:string;aggregate?:boolean}){
 const store=useContext(SearchHistoryVisibilityContext),state=useSyncExternalStore(store?.subscribe??subscribeEmpty,store?.getSnapshot??empty);
 const ref=useRef<HTMLInputElement>(null),ids=aggregate?state?.groups.get(id)??[id]:[id],selected=ids.filter(key=>!state?.hidden.has(key)).length;
 useLayoutEffect(()=>{if(ref.current)ref.current.indeterminate=selected>0&&selected<ids.length;},[selected,ids.length]);
 return store&&state?<input ref={ref} type="checkbox" aria-label={name+' 지도 표시'} checked={selected===ids.length} onChange={event=>store.setVisible(ids,event.target.checked)} className="h-4 w-4 accent-[#00846c]"/>:null;
}
export function HistoryDisplayAllCheckbox(){
 const store=useContext(SearchHistoryVisibilityContext),state=useSyncExternalStore(store?.subscribe??subscribeEmpty,store?.getSnapshot??empty),ref=useRef<HTMLInputElement>(null);
 const ids=[...new Set([...(state?.scopes.values()??[])].flat())],selected=ids.filter(id=>!state?.hidden.has(id)).length;
 useLayoutEffect(()=>{if(ref.current)ref.current.indeterminate=selected>0&&selected<ids.length;},[selected,ids.length]);
 return store&&state?<label className="flex h-11 w-7 shrink-0 items-center justify-center"><input ref={ref} type="checkbox" aria-label="현재 목록 전체 지도 표시" checked={ids.length>0&&selected===ids.length} disabled={!ids.length} onChange={event=>store.setVisible(ids,event.target.checked)} className="h-4 w-4 accent-[#00846c]"/></label>:null;
}

export function useDisplayedPlans(ids:readonly string[]){
 const store=useContext(SearchHistoryVisibilityContext),state=useSyncExternalStore(store?.subscribe??subscribeEmpty,store?.getSnapshot??empty);
 return ids.filter(id=>!(state?.groups.get(planDisplayKey(id))??[planDisplayKey(id)]).every(key=>state?.hidden.has(key)));
}

export function useCheckedHistoryItems<T extends {displayKey:string;aggregate?:boolean}>(items:readonly T[]){const store=useContext(SearchHistoryVisibilityContext),state=useSyncExternalStore(store?.subscribe??subscribeEmpty,store?.getSnapshot??empty);return state?items.filter(item=>(item.aggregate?state.groups.get(item.displayKey)??[item.displayKey]:[item.displayKey]).every(key=>!state.hidden.has(key))):[];}
