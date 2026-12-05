import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';

// App controls visibility; rendering never starts, pauses or ends the recorder.
export function SearchGpsDock({children,visible}:{children:ReactNode;visible:boolean}){
 const [height,setHeight]=useState(0),root=useRef<HTMLElement>(null);
 useLayoutEffect(()=>{if(!visible)return;const element=root.current;if(!element)return;let frame=0;const measure=()=>setHeight(Math.ceil(element.getBoundingClientRect().height)+Math.max(8,Number.parseFloat(getComputedStyle(element).bottom)||0));const resize=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(measure);};const observer=new ResizeObserver(measure);observer.observe(element);window.addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);window.visualViewport?.addEventListener('scroll',resize);document.addEventListener('focusin',resize);document.addEventListener('focusout',resize);return()=>{observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener('resize',resize);window.visualViewport?.removeEventListener('resize',resize);window.visualViewport?.removeEventListener('scroll',resize);document.removeEventListener('focusin',resize);document.removeEventListener('focusout',resize);};},[visible]);
 useLayoutEffect(()=>{document.documentElement.style.setProperty('--search-gps-dock-height',(visible?height:0)+'px');return()=>{document.documentElement.style.removeProperty('--search-gps-dock-height');};},[height,visible]);
 useLayoutEffect(()=>{const update=()=>{const element=root.current;if(visible&&element)setHeight(Math.ceil(element.getBoundingClientRect().height)+Math.max(8,Number.parseFloat(getComputedStyle(element).bottom)||0));};window.addEventListener('search-keyboard-inset-change',update);return()=>window.removeEventListener('search-keyboard-inset-change',update);},[visible]);
 if(!visible)return null;
 return createPortal(<section ref={root} data-search-gps-dock aria-label="GPS 항적 기록" className="pointer-events-auto fixed inset-x-2 z-[1200] mx-auto max-w-xl rounded-2xl border border-sky-200 bg-white px-2 py-1 text-[#003360] shadow-lg" style={{bottom:'max(8px, env(safe-area-inset-bottom), var(--safe-bottom, 0px), calc(var(--search-keyboard-inset, 0px) + 8px))'}}>{children}</section>,document.body);
}
