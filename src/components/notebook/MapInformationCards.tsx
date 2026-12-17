import { useState, type ReactNode, type Ref } from 'react';
import { ArrowDown, ArrowUp, List, Settings } from 'lucide-react';
import type { MapLayerConfig } from '../../types/config';
import type { PorpoiseRecord } from '../../types/porpoise';
import { PorpoiseExportButton } from './PorpoiseExportButton';
import type { WarningData } from '../../services/navigationalWarningService';
import { warningLayerStatus } from './warningPresentation';
import { fieldSymbolSvg } from '../../services/fieldLayers';

export interface MapInformationProps {
  layers: readonly MapLayerConfig[];
  onToggleLayer: (id: string) => void;
  showHazardInformation: boolean;
  onToggleHazardInformation: () => void;
  onOpenNavigationalWarnings?: () => void;
  onOpenRockDocking?: () => void;
  onManageSearchRecords?: () => void;
  historyVisible?: boolean;
  onToggleHistory?: () => void;
  historyControls?: ReactNode;
  historyNotices?: ReactNode;
  historyCount?: number;
  rockDockingCount?: number;
  portNamesVisible?: boolean;
  portNamesCount?: number;
  onTogglePortNames?: () => void;
  permitVisible: boolean;
  permitCount: number;
  onTogglePermits?: () => void;
  showPorpoiseLayer: boolean;
  onTogglePorpoiseLayer: () => void;
  porpoiseRecords: readonly PorpoiseRecord[];
  dockingCount: number;
  warningData: WarningData | null;
  protectedCount: number;
  dockingFilters: ReactNode;
  dockingFiltersOpen: boolean;
  onToggleDockingFilters?: () => void;
  dockingCardRef?: Ref<HTMLLIElement>;
}

const iconButton = 'flex h-11 w-11 touch-manipulation items-center justify-center rounded-lg text-[#003360] hover:bg-sky-50 enabled:active:bg-sky-100 disabled:opacity-30';

export type MapInformationItem = {name:string;count:string;checked:boolean;toggle:()=>void;disabled?:boolean;symbol?:ReactNode};

export function buildMapInformationItems(props:MapInformationProps):Record<string,MapInformationItem> {
  const items:Record<string,MapInformationItem> = {
    docking: {
      name: props.onOpenRockDocking ? '갯바위 접안정보' : '갯바위 접안 포인트', count: `${props.rockDockingCount ?? props.dockingCount}곳`,
      checked: props.layers.find(layer => layer.id === 'docking')?.visible ?? false,
      toggle: () => props.onToggleLayer('docking'), disabled: !props.layers.some(layer => layer.id === 'docking'),
    },
    protected_area: {
      name: '특별보호구역', count: `${props.protectedCount}곳`,
      checked: props.layers.find(layer => layer.id === 'protected_area')?.visible ?? false,
      toggle: () => props.onToggleLayer('protected_area'), disabled: !props.layers.some(layer => layer.id === 'protected_area'),
    },
    vts: {name:'VTS 관제구역',count:'40구역',checked:props.layers.find(l=>l.id==='vts')?.visible??false,toggle:()=>props.onToggleLayer('vts'),disabled:!props.layers.some(l=>l.id==='vts')},
    search_history: {name:'수색기록',count:props.historyCount===undefined?'—':props.historyCount+'개 구역',checked:props.historyVisible??false,toggle:()=>props.onToggleHistory?.(),disabled:!props.onToggleHistory},
    hazard: { name: '항행경보', count: warningLayerStatus(props.warningData), checked: props.showHazardInformation, toggle: props.onToggleHazardInformation },
    port_names: { name: '항·포구 명칭', count: `${props.portNamesCount ?? 0}곳`, checked: props.portNamesVisible ?? false, toggle: () => props.onTogglePortNames?.(), disabled: !props.onTogglePortNames },
    permits: { name: '행위허가', count: `${props.permitCount}곳`, checked: props.permitVisible, toggle: () => props.onTogglePermits?.(), disabled: !props.onTogglePermits },
    porpoise: { name: '상괭이 관찰 기록', count: `${props.porpoiseRecords.length}건`, checked: props.showPorpoiseLayer, toggle: props.onTogglePorpoiseLayer },
  };
  for(const layer of props.layers){
    if(Object.hasOwn(items,layer.id))continue;
    items[layer.id]={name:layer.name,count:`${layer.featureCount??0}건`,checked:layer.visible,toggle:()=>props.onToggleLayer(layer.id),
      symbol:layer.fieldSymbol
        ?<span className="shrink-0 [&_svg]:size-5" dangerouslySetInnerHTML={{__html:fieldSymbolSvg(layer.fieldSymbol,layer.color)}}/>
        :<span className="size-3 shrink-0 rounded-full" style={{backgroundColor:layer.color}}/>};
  }
  return items;
}

export function MapInformationCards({items,order,onMove,...props}:MapInformationProps&{
  items:Record<string,MapInformationItem>;order:string[];onMove:(id:string,direction:-1|1)=>boolean;
}) {
  const [message,setMessage]=useState('');
  const move=(id:string,direction:-1|1)=>{
    if(onMove(id,direction))setMessage(`${items[id].name} 항목을 ${order.indexOf(id)+direction+1}번째로 옮겼습니다.`);
  };
  return <div>
    <ol aria-label="지도 정보 목록" className="map-information-cards space-y-1.5">
      {order.map((id, index) => {
        const item = items[id];
        const hasAction = (id === 'docking' && (props.dockingCount > 0 || !!props.onOpenRockDocking)) || id === 'porpoise' || id === 'hazard' || (id === 'search_history' && !!props.onManageSearchRecords);
        return <li key={id} ref={id === 'docking' ? props.dockingCardRef : undefined} data-map-information={id}
          onKeyDown={event => {
            if (id === 'docking' && props.dockingFiltersOpen && event.key === 'Escape') {
              event.preventDefault(); event.stopPropagation(); props.onToggleDockingFilters?.();
              document.getElementById('docking-filter-toggle')?.focus();
            }
          }}
          className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-x-0.5 rounded-xl border border-slate-200 bg-white px-1.5 py-0.5">
            <div className={`map-information-main col-start-1 row-start-1 flex min-h-11 min-w-0 items-center ${hasAction ? '' : 'col-span-2'}`}><label className="map-information-label flex min-h-11 min-w-0 cursor-pointer items-center gap-1.5">
              <span className="flex h-11 w-6 shrink-0 items-center justify-center">
                <input type="checkbox" checked={item.checked} onChange={item.toggle} disabled={item.disabled} aria-label={`${item.name} 표시`}
                  className="h-5 w-5 rounded border-slate-400 bg-white accent-[#00846c]" />
              </span>
              {item.symbol&&<span aria-hidden="true" className="flex shrink-0 items-center">{item.symbol}</span>}
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[13px] leading-4 font-black text-[#003360]">{item.name}</span>
                <span aria-live={id === 'hazard' ? 'polite' : undefined}
                  className="block break-keep text-[11px] leading-4 font-semibold text-[#484843]">{item.count}</span>
              </span>
            </label>{id==='search_history'&&props.historyControls&&<div className="map-information-filters flex min-w-0 flex-1 justify-center" inert={!item.checked} style={{visibility:item.checked?undefined:'hidden'}}>{props.historyControls}</div>}</div>
            {id === 'docking' && <div className="col-start-2 row-start-1 flex gap-1">{props.dockingCount > 0 && <button type="button" id="docking-filter-toggle" aria-label="등급·권역 필터" title="등급·권역 필터"
              aria-expanded={props.dockingFiltersOpen} aria-controls={props.dockingFiltersOpen ? 'docking-color-filter-popover' : undefined}
              disabled={!props.onToggleDockingFilters} onClick={props.onToggleDockingFilters}
              className={`${iconButton} col-start-2 row-start-1`}><Settings className="h-4 w-4" aria-hidden="true" /></button>}
            {props.onOpenRockDocking && <button type="button" onClick={props.onOpenRockDocking} aria-label="갯바위 접안정보 목록" title="갯바위 접안정보 목록" className={iconButton + ' col-start-2 row-start-1'}><List aria-hidden="true" className="h-4 w-4" /></button>}</div>}
            {id === 'search_history' && props.onManageSearchRecords && <button type="button" onClick={props.onManageSearchRecords} aria-label="수색관리함" title="수색관리함" className={`${iconButton} col-start-2 row-start-1`}><List aria-hidden="true" className="h-4 w-4" /></button>}
            {id === 'porpoise' && <PorpoiseExportButton records={props.porpoiseRecords} compact />}
            {id === 'hazard' && <button type="button" onClick={props.onOpenNavigationalWarnings} disabled={!props.onOpenNavigationalWarnings}
              aria-label="항행경보 목록" title="항행경보 목록" className={`${iconButton} col-start-2 row-start-1`}><List aria-hidden="true" className="h-4 w-4" /></button>}
            <button type="button" onClick={() => move(id, -1)} disabled={index === 0} aria-label={`${item.name} 위로`} className={`${iconButton} col-start-3 row-start-1`}><ArrowUp aria-hidden="true" className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={() => move(id, 1)} disabled={index === order.length - 1} aria-label={`${item.name} 아래로`} className={`${iconButton} col-start-4 row-start-1`}><ArrowDown aria-hidden="true" className="h-3.5 w-3.5" /></button>
          {id === 'docking' && props.dockingCount > 0 && props.dockingFiltersOpen && <div className="col-span-full row-start-2 mt-1 min-w-0 border-t border-sky-100 px-1.5 pt-2">{props.dockingFilters}</div>}
        </li>;
      })}
    </ol>
    {props.historyNotices}
    <p role="status" className="mt-2 text-xs font-semibold leading-relaxed text-[#484843]">{message}</p>
  </div>;
}
