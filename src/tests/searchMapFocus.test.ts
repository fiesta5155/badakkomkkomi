import test from 'node:test';import assert from 'node:assert/strict';
import {consumeSearchMapFocus} from '../services/searchMapFocus.ts';
import {createSearchAreaController} from '../services/searchAreaState.ts';
import {plan} from './sharedSearchFixtures.mjs';
import {loadMapInformationVisibility,MAP_INFORMATION_VISIBILITY_KEY} from '../components/notebook/mapInformationVisibility.ts';
test('first use enables history; explicit OFF and unrelated saved settings are respected',()=>{
 assert.equal(loadMapInformationVisibility({getItem:()=>null}).search_history,true);
 assert.equal(loadMapInformationVisibility({getItem:key=>key===MAP_INFORMATION_VISIBILITY_KEY?' {"search_history":false}':null}).search_history,false);
 const partial=loadMapInformationVisibility({getItem:()=>'{"port_names":false}'});assert.equal(partial.search_history,true);assert.equal(partial.port_names,false);
});
test('camera requests are consumed once across overlay mounts and SDK adapter recreation',()=>{
 const request={},other={};let moves=0;assert.ok(consumeSearchMapFocus(request,()=>moves++));assert.equal(consumeSearchMapFocus(request,()=>moves++),false);assert.equal(moves,1);assert.ok(consumeSearchMapFocus(other,()=>moves++));assert.equal(moves,2);
 const retry={};assert.throws(()=>consumeSearchMapFocus(retry,()=>{throw Error('not ready');}));assert.ok(consumeSearchMapFocus(retry,()=>moves++));
});
test('saved plans and modal return do not replay focus; drawing and explicit focus remain available',()=>{
 const c=createSearchAreaController();c.start('parallel');c.select(34.82,128.55);assert.equal(c.needsMapFocus(),true);const draft=c.getSnapshot().draft!;c.markMapFocused(draft.id,c.getSnapshot().focusRevision);assert.equal(c.needsMapFocus(),false);c.confirm();const ready=c.getTrack();assert.equal(ready.status,'ready');c.suspendForModal();assert.equal(c.needsMapFocus(),false);
 assert.ok(c.restore(plan().plan,{focus:false}));assert.equal(c.needsMapFocus(),false);c.edit();assert.equal(c.needsMapFocus(),false);c.focus();assert.equal(c.needsMapFocus(),true);c.markMapFocused(c.getSnapshot().draft!.id,c.getSnapshot().focusRevision);assert.equal(c.needsMapFocus(),false);c.suspendForModal();assert.equal(c.needsMapFocus(),false);c.cancel();assert.equal(c.needsMapFocus(),false);
 c.start('parallel');c.select(34.83,128.56);assert.equal(c.needsMapFocus(),true);const before=c.getSnapshot().draft;c.suspendForModal();assert.equal(c.needsMapFocus(),false);assert.equal(c.getSnapshot().draft,before);
});
