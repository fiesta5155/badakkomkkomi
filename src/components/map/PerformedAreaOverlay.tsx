import {useEffect,useRef} from 'react';
import {boundsCorners,validSearchBounds,type SearchBounds} from '../../services/performedSearchArea';
import type {SearchCoordinate} from '../../services/searchAreaGeometry';
import type {SearchAreaMapAdapter} from './SearchAreaOverlay';
import type {HistoryGpsTrack} from '../../hooks/usePerformedSearch';
export interface PerformedMapEditor {id:string;locked?:boolean;bounds:SearchBounds|null;anchor:SearchCoordinate|null;onPick:(point:SearchCoordinate)=>void;onChange:(bounds:SearchBounds)=>void}
export function PerformedAreaOverlay({adapter,editor,tracks=[]}:{adapter:SearchAreaMapAdapter;editor?:PerformedMapEditor|null;tracks?:readonly HistoryGpsTrack[]}){
 const root=useRef<SVGSVGElement>(null),fitted=useRef<string|null>(null);
 useEffect(()=>{
  const svg=root.current;if(!svg)return;let drag:{id:number;action:string;start:SearchCoordinate;bounds:SearchBounds;latest:SearchBounds;unlock:()=>void}|null=null;
  const draw=(bounds=drag?.latest??editor?.bounds)=>{
   const shape=svg.querySelector('[data-performed-draft]');shape?.setAttribute('points',bounds?boundsCorners(bounds).map(p=>{const q=adapter.project(p);return q.x+','+q.y;}).join(' '):'');
   svg.querySelectorAll<SVGGElement>('[data-performed-corner]').forEach((node,i)=>{node.style.display=bounds?'':'none';if(bounds){const p=adapter.project(boundsCorners(bounds)[i]);node.setAttribute('transform',`translate(${p.x} ${p.y})`);}});
   const anchor=svg.querySelector<SVGCircleElement>('[data-performed-anchor]');if(anchor){anchor.style.display=editor?.anchor?'':'none';if(editor?.anchor){const p=adapter.project(editor.anchor);anchor.setAttribute('cx',String(p.x));anchor.setAttribute('cy',String(p.y));}}
   const paths=tracks.flatMap(t=>t.paths);
   svg.querySelectorAll<SVGPolylineElement>('[data-history-gps]').forEach((line,i)=>{const path=paths[i];if(path)line.setAttribute('points',path.map(p=>{const q=adapter.project(p);return q.x+','+q.y;}).join(' '));});
  };
  const point=(event:PointerEvent)=>{const r=svg.getBoundingClientRect();return adapter.unproject({x:event.clientX-r.left,y:event.clientY-r.top});};
  const move=(event:PointerEvent)=>{if(!drag||drag.id!==event.pointerId)return;event.preventDefault();event.stopPropagation();try{const p=point(event),dx=p.lng-drag.start.lng,dy=p.lat-drag.start.lat,b={...drag.bounds};if(drag.action==='move'){b.south+=dy;b.north+=dy;b.west+=dx;b.east+=dx;}else{const corner=Number(drag.action);if(corner===0||corner===1)b.north+=dy;else b.south+=dy;if(corner===0||corner===3)b.west+=dx;else b.east+=dx;}if(validSearchBounds(b)){drag.latest=b;draw(b);}}catch{/* An unavailable projection retains the last valid rectangle. */}};
  const end=(commit:boolean)=>{const old=drag;if(!old)return;drag=null;old.unlock();if(svg.hasPointerCapture(old.id))svg.releasePointerCapture(old.id);if(commit)editor?.onChange(old.latest);draw(commit?old.latest:editor?.bounds);};
  const down=(event:PointerEvent)=>{if(drag||editor?.locked||!editor?.bounds||!event.isPrimary||event.button!==0)return;const action=(event.target as Element).closest('[data-performed-action]')?.getAttribute('data-performed-action');if(!action)return;event.preventDefault();event.stopPropagation();try{drag={id:event.pointerId,action,start:point(event),bounds:editor.bounds,latest:editor.bounds,unlock:adapter.lock()};svg.setPointerCapture(event.pointerId);}catch{end(false);}};
  const up=(event:PointerEvent)=>{if(event.pointerId!==drag?.id)return;move(event);end(true);},cancel=()=>end(false),stop=(e:Event)=>e.stopPropagation();
  svg.addEventListener('pointerdown',down);svg.addEventListener('pointermove',move);svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',cancel);svg.addEventListener('lostpointercapture',cancel);svg.addEventListener('click',stop);svg.addEventListener('mousedown',stop);svg.addEventListener('touchstart',stop);window.addEventListener('blur',cancel);const unsubscribe=adapter.subscribe(()=>draw());draw();
  return()=>{end(false);unsubscribe();svg.removeEventListener('pointerdown',down);svg.removeEventListener('pointermove',move);svg.removeEventListener('pointerup',up);svg.removeEventListener('pointercancel',cancel);svg.removeEventListener('lostpointercapture',cancel);svg.removeEventListener('click',stop);svg.removeEventListener('mousedown',stop);svg.removeEventListener('touchstart',stop);window.removeEventListener('blur',cancel);};
 },[adapter,editor,tracks]);
 useEffect(()=>{if(editor?.bounds&&fitted.current!==editor.id){adapter.fitRectangle?.(boundsCorners(editor.bounds));fitted.current=editor.id;}},[adapter,editor?.id,editor?.bounds]);
 return <svg ref={root} aria-label="수색 수행구역 지도" className="pointer-events-none absolute inset-0 z-[900] h-full w-full" style={{touchAction:'none'}}>
  {tracks.flatMap(t=>t.paths.map((_,i)=><polyline key={t.id+':'+i} data-history-gps={t.id} fill="none" stroke="#E53935" strokeWidth="2" pointerEvents="none"/>))}
  {editor&&<><polygon data-performed-draft data-performed-action="move" fill="#64748b" fillOpacity=".12" stroke="#64748b" strokeWidth="2" style={{pointerEvents:editor.bounds?'all':'none',cursor:'move'}}/><circle data-performed-anchor r="5" fill="#64748b"/>{[0,1,2,3].map(i=><g key={i} data-performed-corner={i} data-performed-action={i} style={{pointerEvents:'all',cursor:'nwse-resize'}}><circle r="22" fill="transparent"/><circle r="7" fill="white" stroke="#64748b" strokeWidth="2"/></g>)}</>}
 </svg>;
}
