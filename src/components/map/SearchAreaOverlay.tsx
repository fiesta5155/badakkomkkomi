import {useEffect,useRef,useSyncExternalStore} from 'react';
import {createSearchResizeSnapState,dragSearchPlanWithSnap,isSearchCoordinate,type SearchCoordinate,type SearchDrag,type SearchPlan,type SearchResizeSnapState} from '../../services/searchAreaGeometry';
import type {SearchAreaController} from '../../services/searchAreaState';
export interface SearchAreaMapAdapter {
  project(point:SearchCoordinate):{x:number;y:number};
  unproject(point:{x:number;y:number}):SearchCoordinate;
  subscribe(draw:()=>void):()=>void;
  lock():()=>void;
  fit(plan:SearchPlan):void;
  fitRectangle?(corners:readonly SearchCoordinate[]):void;
}
// The same SVG editor is projected by each SDK. Pixel positions are disposable;
// only metric geographic plans leave this component. No React root update per move.
export function SearchAreaOverlay({controller,adapter}:{controller:SearchAreaController;adapter:SearchAreaMapAdapter}){
  const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot),svg=useRef<SVGSVGElement>(null);
  const fitted=useRef<string|null>(null);
  const focused=useRef(0);
  useEffect(()=>{
    const plan=state.draft??(state.focusRevision!==focused.current?state.confirmed:null);
    if(!plan||(fitted.current===plan.id&&state.focusRevision===focused.current))return;let frame=0;
    const fit=()=>{const box=svg.current?.getBoundingClientRect();if(!box||box.width===0||box.height===0){frame=requestAnimationFrame(fit);return;}adapter.fit(plan);fitted.current=plan.id;focused.current=state.focusRevision;};
    frame=requestAnimationFrame(fit);return()=>cancelAnimationFrame(frame);
  },[adapter,state.draft,state.confirmed,state.focusRevision]);
  useEffect(()=>{
    const root=svg.current;if(!root)return;
    type Drag={id:number;action:SearchDrag;start:SearchCoordinate;base:SearchPlan;latest:SearchPlan;snap:SearchResizeSnapState;unlock:()=>void};
    let drag:Drag|null=null,frame=0,pending:{x:number;y:number}|null=null;
    const visible=()=>{const s=controller.getSnapshot();return s.draft??s.confirmed;};
    const draw=(plan:SearchPlan|null=drag?.latest??visible())=>{
      try{
        const anchor=controller.getSnapshot().anchor;
        if(anchor){const p=adapter.project(anchor);root.querySelector('[data-search-anchor]')?.setAttribute('transform',`translate(${p.x} ${p.y})`);}
        const shape=root.querySelector('polygon');
        if(!plan){shape?.setAttribute('points','');return;}
        const points=plan.corners.map(p=>adapter.project(p));
        if(points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return;
        shape?.setAttribute('points',points.map(p=>`${p.x},${p.y}`).join(' '));
        points.forEach((p,i)=>root.querySelector(`[data-search-action="${i}"]`)?.setAttribute('transform',`translate(${p.x} ${p.y})`));
        const center=adapter.project(plan.center),top={x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2};
        const length=Math.hypot(top.x-center.x,top.y-center.y)||1;
        const handle={x:top.x+(top.x-center.x)*42/length,y:top.y+(top.y-center.y)*42/length};
        root.querySelector('[data-search-action="rotate"]')?.setAttribute('transform',`translate(${handle.x} ${handle.y})`);
        root.querySelector('[data-search-center]')?.setAttribute('transform',`translate(${center.x} ${center.y})`);
        const stem=root.querySelector('[data-search-stem]');stem?.setAttribute('x1',String(top.x));stem?.setAttribute('y1',String(top.y));stem?.setAttribute('x2',String(handle.x));stem?.setAttribute('y2',String(handle.y));
      }catch{/* A map projection can be unavailable during an SDK relayout. */}
    };
    const paint=()=>{
      frame=0;if(!drag||!pending)return;
      try{const point=adapter.unproject(pending);if(!isSearchCoordinate(point))return;
        const next=dragSearchPlanWithSnap(drag.base,drag.action,drag.start,point,drag.snap);
        if(next){drag.latest=next;draw(next);controller.preview(next,drag.action);}
      }catch{/* Invalid projection leaves the last valid geographic plan intact. */}
      pending=null;
    };
    const end=(commit:boolean)=>{
      if(!drag)return;
      if(frame){cancelAnimationFrame(frame);frame=0;}if(commit)paint();
      const old=drag;drag=null;pending=null;old.unlock();
      if(root.hasPointerCapture(old.id))root.releasePointerCapture(old.id);
      if(commit)controller.update(old.latest,old.action);else controller.preview(null);
      draw();
    };
    const local=(e:PointerEvent)=>{const r=root.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
    const down=(e:PointerEvent)=>{
      if(drag||!e.isPrimary||e.button!==0)return;
      const s=controller.getSnapshot(),action=(e.target as Element).closest('[data-search-action]')?.getAttribute('data-search-action');
      if(!s.editing||!s.draft||!action)return;
      try{const start=adapter.unproject(local(e));if(!isSearchCoordinate(start))return;
        e.preventDefault();e.stopPropagation();
        const operation:SearchDrag=action==='move'||action==='rotate'?action:Number(action) as 0|1|2|3;
        drag={id:e.pointerId,action:operation,start,base:s.draft,latest:s.draft,snap:createSearchResizeSnapState(s.draft),unlock:adapter.lock()};
        root.setPointerCapture(e.pointerId);
      }catch{end(false);}
    };
    const move=(e:PointerEvent)=>{if(drag?.id!==e.pointerId)return;e.preventDefault();e.stopPropagation();pending=local(e);if(!frame)frame=requestAnimationFrame(paint);};
    const up=(e:PointerEvent)=>{if(drag?.id!==e.pointerId)return;e.preventDefault();e.stopPropagation();pending=local(e);end(true);};
    const cancel=()=>end(false),stop=(e:Event)=>e.stopPropagation();
    root.addEventListener('pointerdown',down);root.addEventListener('pointermove',move);root.addEventListener('pointerup',up);root.addEventListener('pointercancel',cancel);root.addEventListener('lostpointercapture',cancel);
    root.addEventListener('mousedown',stop);root.addEventListener('touchstart',stop);root.addEventListener('click',stop);
    window.addEventListener('blur',cancel);
    const redraw=()=>draw(),unsubscribe=adapter.subscribe(redraw),observer=new ResizeObserver(redraw);observer.observe(root);
    draw();
    return()=>{end(false);unsubscribe();observer.disconnect();window.removeEventListener('blur',cancel);root.removeEventListener('pointerdown',down);root.removeEventListener('pointermove',move);root.removeEventListener('pointerup',up);root.removeEventListener('pointercancel',cancel);root.removeEventListener('lostpointercapture',cancel);root.removeEventListener('mousedown',stop);root.removeEventListener('touchstart',stop);root.removeEventListener('click',stop);};
  },[adapter,controller,state.draft,state.confirmed,state.anchor,state.editing]);
  const editable=state.editing&&!!state.draft;
  return <svg ref={svg} aria-label="수색구역 편집 지도" className="pointer-events-none absolute inset-0 z-[900] h-full w-full overflow-hidden" style={{touchAction:'none'}}>
    {/* Geographic area/track paint lives in native panes BELOW GPS/MOB markers.
        This transparent layer owns only editing hit targets and handles. */}
    <polygon data-search-action="move" points="" fill="transparent" stroke="transparent" style={{pointerEvents:editable?'all':'none',cursor:'move'}}><title>{editable?'구역 전체 이동':'확정된 수색구역'}</title></polygon>
    <g data-search-anchor="" visibility={state.anchor&&!state.draft?'visible':'hidden'}><circle r="7" fill="white" stroke="#2563eb" strokeWidth="2"/></g>
    <line data-search-stem="" visibility={editable?'visible':'hidden'} stroke="#2563eb" strokeWidth="1.5"/>
    {[0,1,2,3,'rotate'].map((id)=><g key={id} data-search-action={id} visibility={editable?'visible':'hidden'} style={{pointerEvents:editable?'all':'none',cursor:id==='rotate'?'grab':'nwse-resize'}}>
      <title>{id==='rotate'?'회전 손잡이':`모서리 ${Number(id)+1} 크기 조절`}</title>
      <circle r="22" fill="transparent"/><circle r={id==='rotate'?12:7} fill="white" stroke="#2563eb" strokeWidth="2"/>
      {id==='rotate'&&<path d="M-6 2a6 6 0 1 1 8 4M-7-2l1 4 4-1" fill="none" stroke="#2563eb" strokeWidth="1.5"/>}
    </g>)}
  </svg>;
}
