export const DEFAULT_MAP_INFORMATION_ORDER = ['docking', 'protected_area', 'hazard', 'port_names', 'permits', 'porpoise', 'search_history', 'vts'] as const;
export type MapInformationId = typeof DEFAULT_MAP_INFORMATION_ORDER[number];
// UI preference only: never part of operational layers, GeoJSON or release snapshots.
export const MAP_INFORMATION_ORDER_KEY = 'bada_map_information_ui_order_v1';

export function normalizeMapInformationOrder(value: unknown): MapInformationId[] {
  const valid = Array.isArray(value) ? value.filter((id): id is MapInformationId =>
    DEFAULT_MAP_INFORMATION_ORDER.includes(id)) : [];
  const order = [...new Set([...valid, ...DEFAULT_MAP_INFORMATION_ORDER])];
  // Introduce the new card beside hazard, preserving the relative order of every saved card.
  if (!valid.includes('port_names') && valid.includes('hazard')) {
    order.splice(order.indexOf('port_names'), 1);
    order.splice(order.indexOf('hazard') + 1, 0, 'port_names');
  }
  return order;
}

export function loadMapInformationOrder(storage: Pick<Storage, 'getItem'>): MapInformationId[] {
  try { return normalizeMapInformationOrder(JSON.parse(storage.getItem(MAP_INFORMATION_ORDER_KEY) ?? 'null')); }
  catch { return [...DEFAULT_MAP_INFORMATION_ORDER]; }
}

export function moveMapInformationItem<T extends string>(order: readonly T[], id: T, direction: -1 | 1): T[] {
  const next = [...order], index = next.indexOf(id), target = index + direction;
  if (index < 0 || target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export const MAP_LAYER_LIST_KEY = 'bada_map_layer_list_v1';
export type MapLayerList = {order: string[]; hidden: string[]; off: string[]};

function layerIds(value:unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string' && !!id))] : [];
}

export function loadMapLayerList(storage:Pick<Storage,'getItem'>):MapLayerList {
  const initial={order:loadMapInformationOrder(storage),hidden:[],off:[]};
  try {
    const value=JSON.parse(storage.getItem(MAP_LAYER_LIST_KEY) ?? 'null');
    if(!value) return initial;
    const hidden=layerIds(value.hidden);
    return {order:layerIds(value.order),hidden,off:[...new Set([...layerIds(value.off),...hidden])]};
  } catch {return initial;}
}

export function orderedMapLayers(order:readonly string[], catalog:readonly string[]):string[] {
  const available=new Set(catalog);
  return [...new Set([...order.filter(id=>available.has(id)),...catalog])];
}

export function moveListedMapLayer(order:readonly string[],hidden:readonly string[],id:string,direction:-1|1):string[] {
  const listed=order.filter(candidate=>!hidden.includes(candidate));
  const moved=moveMapInformationItem(listed,id,direction);
  let index=0;
  return order.map(candidate=>hidden.includes(candidate)?candidate:moved[index++]);
}

export function saveMapLayerSelection(state:MapLayerList, hidden:string[], restoreOrder:boolean):MapLayerList {
  return {order:restoreOrder?[]:state.order,hidden,off:[...new Set([...state.off,...hidden])]};
}

export function revealMapLayer(state:MapLayerList,id:string):MapLayerList {
  if(!state.off.includes(id)&&!state.hidden.includes(id))return state;
  return {...state,hidden:state.hidden.filter(value=>value!==id),off:state.off.filter(value=>value!==id)};
}

export function pruneMapLayerList(state:MapLayerList,catalog:readonly string[]):MapLayerList {
  const available=new Set(catalog);
  const next={order:state.order.filter(id=>available.has(id)),hidden:state.hidden.filter(id=>available.has(id)),off:state.off.filter(id=>available.has(id))};
  return next.order.length===state.order.length&&next.hidden.length===state.hidden.length&&next.off.length===state.off.length?state:next;
}
