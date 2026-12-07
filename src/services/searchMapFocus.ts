import type {SearchCoordinate} from './searchAreaGeometry.ts';
export interface SavedSearchMapFocus {vertices:readonly SearchCoordinate[]}
const consumed=new WeakSet<object>();
// Requests belong to the user action, not an overlay or SDK adapter lifetime.
export function consumeSearchMapFocus(request:object,move:()=>void){if(consumed.has(request))return false;move();consumed.add(request);return true;}
