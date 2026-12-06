import {useEffect,useState,useSyncExternalStore} from 'react';
import {createSearchAreaController} from '../services/searchAreaState';
export function useSearchArea(inNotebook:boolean,blocked:boolean,modalOnly=false){
  const [controller]=useState(()=>createSearchAreaController());
  const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  useEffect(()=>{if(!inNotebook)controller.suspendForModal();else if(blocked){if(modalOnly)controller.suspendForModal();else controller.leave();}},[controller,inNotebook,blocked,modalOnly]);
  return {controller,state};
}
