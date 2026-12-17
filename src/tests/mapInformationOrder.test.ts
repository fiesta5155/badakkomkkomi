import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_MAP_INFORMATION_ORDER, loadMapInformationOrder, MAP_INFORMATION_ORDER_KEY, moveMapInformationItem, normalizeMapInformationOrder } from '../components/notebook/mapInformationOrder.ts';
import {loadMapLayerList,MAP_LAYER_LIST_KEY,moveListedMapLayer,orderedMapLayers,pruneMapLayerList,revealMapLayer,saveMapLayerSelection} from '../components/notebook/mapInformationOrder.ts';

test('basic map information defaults to the eight cards including local search history, excluding the national park data layer', () => {
  assert.deepEqual(normalizeMapInformationOrder(null), ['docking', 'protected_area', 'hazard', 'port_names', 'permits', 'porpoise', 'search_history', 'vts']);
  for (const value of [null, {}, '', false, 9, []]) assert.deepEqual(normalizeMapInformationOrder(value), DEFAULT_MAP_INFORMATION_ORDER);
});

test('UI order repairs partial, duplicate and unknown preferences without changing any map data', () => {
  const stored = Object.freeze(['porpoise', 'national_park', 'porpoise', 'docking', 'custom', null]);
  assert.deepEqual(normalizeMapInformationOrder(stored), ['porpoise', 'docking', 'protected_area', 'hazard', 'port_names', 'permits', 'search_history', 'vts']);
  assert.equal(stored.length, 6);
  assert.deepEqual(loadMapInformationOrder({ getItem: key => {
    assert.equal(key, MAP_INFORMATION_ORDER_KEY);
    return JSON.stringify(stored);
  } }), ['porpoise', 'docking', 'protected_area', 'hazard', 'port_names', 'permits', 'search_history', 'vts']);
});

test('reordering moves only the UI ID list and persists independently from operational storage', () => {
  const original = Object.freeze([...DEFAULT_MAP_INFORMATION_ORDER]);
  const next = moveMapInformationItem(original, 'hazard', -1);
  assert.deepEqual(next, ['docking', 'hazard', 'protected_area', 'port_names', 'permits', 'porpoise', 'search_history', 'vts']);
  assert.deepEqual(original, DEFAULT_MAP_INFORMATION_ORDER);
  assert.deepEqual(moveMapInformationItem(original, 'docking', -1), original);
  assert.deepEqual(moveMapInformationItem(original, 'vts', 1), original);
  assert.deepEqual(moveMapInformationItem(next, 'hazard', 1), original);
  const values = new Map([[MAP_INFORMATION_ORDER_KEY, JSON.stringify(next)], ['bada_finless_porpoise_records_v1', 'original-records']]);
  assert.deepEqual(loadMapInformationOrder({ getItem: key => values.get(key) ?? null }), next);
  assert.equal(values.get('bada_finless_porpoise_records_v1'), 'original-records');
});

test('missing, malformed and inaccessible UI preference storage use a safe default', () => {
  for (const value of [null, '{bad', '{}', 'false', '123']) {
    assert.deepEqual(loadMapInformationOrder({ getItem: () => value }), DEFAULT_MAP_INFORMATION_ORDER);
  }
  assert.deepEqual(loadMapInformationOrder({ getItem: () => { throw Error('blocked'); } }), DEFAULT_MAP_INFORMATION_ORDER);
});

test('adding port names preserves every previously saved card relation', () => {
  const old = ['porpoise', 'hazard', 'protected_area', 'docking', 'permits'];
  const updated = normalizeMapInformationOrder(old);
  assert.equal(updated.indexOf('port_names'), updated.indexOf('hazard') + 1);
  assert.deepEqual(updated.filter(id => id !== 'port_names' && id !== 'search_history' && id !== 'vts'), old);
});

test('unified list migrates the old order and includes newly added layers', () => {
  const state=loadMapLayerList({getItem:key=>key===MAP_INFORMATION_ORDER_KEY?'["porpoise","docking"]':null});
  assert.deepEqual(orderedMapLayers(state.order,['docking','porpoise','field:1','imported']),['porpoise','docking','field:1','imported']);
  assert.deepEqual(moveListedMapLayer(['porpoise','docking','field:1','imported'],['docking'],'field:1',-1),['field:1','docking','porpoise','imported']);
});

test('restore and re-add preserve the map off state until explicitly revealed', () => {
  const original={order:['field:1','docking'],hidden:[],off:[]};
  const excluded=saveMapLayerSelection(original,['field:1','hazard'],false);
  assert.deepEqual(excluded.off,excluded.hidden);
  const restored=saveMapLayerSelection(excluded,[],true);
  assert.deepEqual(restored,{order:[],hidden:[],off:['field:1','hazard']});
  assert.deepEqual(revealMapLayer(excluded,'field:1'),{...original,hidden:['hazard'],off:['hazard']});
  assert.deepEqual(pruneMapLayerList(restored,['hazard']),{...restored,off:['hazard']});
  assert.deepEqual(loadMapLayerList({getItem:key=>key===MAP_LAYER_LIST_KEY?JSON.stringify(restored):null}),restored);
});
