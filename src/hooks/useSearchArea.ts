import {useEffect,useLayoutEffect,useState,useSyncExternalStore} from 'react';
import {createSearchAreaController} from '../services/searchAreaState';
import {createSearchSettingsPreferences} from '../services/searchSettingPreferences';
export function useSearchArea(inNotebook:boolean,blocked:boolean,modalOnly=false,uid?:string|null){
  const [binding]=useState(()=>{const preferences=createSearchSettingsPreferences(uid);return {preferences,controller:createSearchAreaController(preferences)};});
  useLayoutEffect(()=>{binding.preferences.setIdentity(uid);},[binding,uid]);
  const controller=binding.controller;
  const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot);
  useEffect(()=>{if(!inNotebook)controller.suspendForModal();else if(blocked){if(modalOnly)controller.suspendForModal();else controller.leave();}},[controller,inNotebook,blocked,modalOnly]);
  return {controller,state};
}
