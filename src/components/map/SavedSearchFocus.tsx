import {useEffect} from 'react';
import {consumeSearchMapFocus,type SavedSearchMapFocus} from '../../services/searchMapFocus';
import type {SearchAreaMapAdapter} from './SearchAreaOverlay';
export function SavedSearchFocus({request,adapter}:{request:SavedSearchMapFocus;adapter:SearchAreaMapAdapter}){
 useEffect(()=>{if(adapter.fitRectangle)consumeSearchMapFocus(request,()=>adapter.fitRectangle!(request.vertices));},[request,adapter]);
 return null;
}
