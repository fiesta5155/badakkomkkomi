import {useLayoutEffect} from 'react';

// Presentation only: a keyboard may resize the visual viewport without resizing
// the map's layout viewport. Never resize or fit the map in response.
export function useSearchKeyboardInset(){
 useLayoutEffect(()=>{
  const root=document.documentElement,previous=root.style.getPropertyValue('--search-keyboard-inset');let frame=0;
  const update=()=>{frame=0;const viewport=window.visualViewport,focused=document.activeElement;
   const editing=focused instanceof HTMLElement&&(focused.matches('input:not([type="checkbox"]):not([type="radio"]),textarea')||focused.isContentEditable);
   const inset=editing&&viewport&&viewport.scale===1?Math.max(0,Math.round(innerHeight-viewport.height-viewport.offsetTop)):0;
   const value=inset+'px';if(root.style.getPropertyValue('--search-keyboard-inset')!==value){root.style.setProperty('--search-keyboard-inset',value);window.dispatchEvent(new Event('search-keyboard-inset-change'));}
  };
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update);};
  window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);window.addEventListener('resize',schedule);document.addEventListener('focusin',schedule);document.addEventListener('focusout',schedule);schedule();
  return()=>{cancelAnimationFrame(frame);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);document.removeEventListener('focusin',schedule);document.removeEventListener('focusout',schedule);if(previous)root.style.setProperty('--search-keyboard-inset',previous);else root.style.removeProperty('--search-keyboard-inset');};
 },[]);
}
