import {useEffect,useState,useSyncExternalStore} from 'react';
import {createSearchAreaController} from '../services/searchAreaState';
export function useSearchArea(inNotebook:boolean,blocked:boolean){
  const [controller]=useState(()=>createSearchAreaController());
  const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  useEffect(()=>{if(!inNotebook||blocked)controller.leave();},[controller,inNotebook,blocked]);
  return {controller,state};
}
