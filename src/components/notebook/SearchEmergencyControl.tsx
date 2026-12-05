import {useLayoutEffect,useState,type ReactNode} from 'react';

// Presentation only: native dialogs keep their own top layer and focus boundary.
export function useSearchModalOpen(){
 const [open,setOpen]=useState(false);
 useLayoutEffect(()=>{
  const scan=()=>setOpen([...document.querySelectorAll<HTMLElement>('dialog[open],[role="dialog"][aria-modal="true"]')].some(element=>element.getClientRects().length>0&&getComputedStyle(element).visibility!=='hidden'));
  const observer=new MutationObserver(scan);
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','role','aria-modal','class','style','hidden']});
  window.addEventListener('resize',scan);scan();
  return()=>{observer.disconnect();window.removeEventListener('resize',scan);};
 },[]);
 return open;
}
export function SearchEmergencyControl({hidden=false,children}:{hidden?:boolean;children:ReactNode}){
 return <span data-search-emergency-control hidden={hidden} inert={hidden} className="inline-flex shrink-0" style={{display:hidden?'none':undefined}}>{children}</span>;
}
