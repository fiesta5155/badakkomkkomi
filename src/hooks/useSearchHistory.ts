import {useEffect,useState,useSyncExternalStore} from 'react';
import {searchPlanRepository,subscribeSearchPlanChanges} from '../services/searchPlanRepository';
import {createSearchHistoryStore} from '../services/searchHistoryStore';
export function useSearchHistory(enabled:boolean){
 const [store]=useState(()=>createSearchHistoryStore(()=>searchPlanRepository.history()));
 const snapshot=useSyncExternalStore(store.subscribe,store.getSnapshot);
 useEffect(()=>subscribeSearchPlanChanges(store.invalidate),[store]);
 useEffect(()=>{store.setEnabled(enabled);return()=>store.setEnabled(false);},[enabled,store]);
 return{...snapshot,refresh:store.refresh};
}
