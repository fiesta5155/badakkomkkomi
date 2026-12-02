import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
// The one existing trigger is moved inside the dialog's focus/pointer boundary.
// Its original geographic-screen position and grid footprint stay unchanged.
export function SearchEmergencyControl({target,children}:{target:HTMLElement|null;children:ReactNode}){
 const anchor=useRef<HTMLSpanElement>(null),[box,setBox]=useState<{left:number;top:number;width:number;height:number}|null>(null);
 useLayoutEffect(()=>{
  if(!target)return;
  const measure=()=>{const r=anchor.current?.getBoundingClientRect();if(r)setBox({left:r.left,top:r.top,width:r.width,height:r.height});};
  measure();window.addEventListener('resize',measure);window.addEventListener('scroll',measure,true);
  return()=>{window.removeEventListener('resize',measure);window.removeEventListener('scroll',measure,true);};
 },[target]);
 return <span ref={anchor} className="inline-flex shrink-0" style={target&&box?{width:box.width,height:box.height}:undefined}>
  {target&&box?createPortal(<div style={{position:'fixed',...box}} className="pointer-events-auto flex">{children}</div>,target):children}
 </span>;
}
