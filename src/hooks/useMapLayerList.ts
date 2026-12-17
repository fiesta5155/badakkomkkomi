import {useCallback,useRef,useState} from 'react';
import {loadMapLayerList,MAP_LAYER_LIST_KEY,type MapLayerList} from '../components/notebook/mapInformationOrder';

export function useMapLayerList() {
  const [preferences,setPreferences]=useState<MapLayerList>(()=>{
    try {return loadMapLayerList(window.localStorage);}
    catch {return {order:[],hidden:[],off:[]};}
  });
  const current=useRef(preferences);
  const [storageError,setStorageError]=useState(false);
  const update=useCallback((change:(previous:MapLayerList)=>MapLayerList)=>{
    const next=change(current.current);
    if(next===current.current)return true;
    try {window.localStorage.setItem(MAP_LAYER_LIST_KEY,JSON.stringify(next));}
    catch {setStorageError(true);return false;}
    current.current=next;
    setPreferences(next);
    setStorageError(false);
    return true;
  },[]);
  return {preferences,update,storageError};
}
