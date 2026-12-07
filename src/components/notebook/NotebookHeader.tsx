import type {Ref} from 'react';
import {Home,ArrowLeftRight,Layers,Mail,ClipboardList,Radar,LifeBuoy,LoaderCircle} from 'lucide-react';
import {SearchEmergencyControl} from './SearchEmergencyControl';

export function WorkspaceNavigation({active,onHome,onSwitch,headingRef}:{active:'notebook'|'navigation';onHome:()=>void;onSwitch:(screen:'notebook'|'navigation')=>void;headingRef:Ref<HTMLHeadingElement>}){
 return <div className="workspace-navigation pointer-events-auto mx-auto w-full max-w-3xl" aria-label="주요 화면">
  <button type="button" onClick={onHome} aria-label="홈" title="홈 화면으로 이동" className="workspace-nav-button"><Home size={18} aria-hidden="true"/><span>홈</span></button>
  <div className="workspace-page-title"><img src={`${import.meta.env.BASE_URL}images/brand/${active==='notebook'?'icon_notebook_map_alpha.png':'icon_navigation_clock_alpha.png'}`} alt="" aria-hidden="true"/><h1 ref={headingRef} tabIndex={-1}>{active==='notebook'?'꼬미의 바다수첩':'바닷길 콕콕'}</h1></div>
  <button type="button" onClick={()=>onSwitch(active==='notebook'?'navigation':'notebook')} className="workspace-nav-button workspace-switch-button" data-target={active==='notebook'?'navigation':'notebook'}><ArrowLeftRight size={14} aria-hidden="true"/><span>{active==='notebook'?'바닷길 콕콕':'바다수첩'}</span></button>
 </div>;
}

export function FinlessPorpoiseIcon(){
 return <svg viewBox="0 0 32 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-finless-porpoise="">
  <path d="M3 13c0-4 3.7-6.8 8.4-6.8 4.2 0 7.7 2.2 10.7 4.9l2.7 2.3c.6-2.5 2.1-4.1 4.2-4.6-.2 2.7-1.4 4.6-3.2 5.7 2.1.5 3.6 1.9 4 4.2-2.3-.3-4-1.4-5.1-3.4-3.2 2.7-7.3 4.1-12.3 4.1C7.4 19.4 3 17.3 3 13Z"/>
  <path d="M12.3 16.4c-.5 1.8.1 3.5 1.4 4.5 1-1.4 1.4-2.8 1.1-4.4M3.7 14.5c2.3 1 4.4.8 6.2-.2"/><circle cx="7.3" cy="11.4" r=".7"/>
 </svg>;
}

export function EmergencyContactsButton({onClick,disabled=false}:{onClick?:()=>void;disabled?:boolean}){
 return <button type="button" disabled={disabled} onClick={onClick} aria-label="비상연락망" className="notebook-tool-button notebook-siren"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-dome-siren><path d="M5 18v-5a7 7 0 0 1 14 0v5M3 18h18v3H3zM12 2v2M3 4l2 2m14 0 2-2M8 13a4 4 0 0 1 4-4"/></svg></button>;
}

export function NotebookToolbar({blocked,porpoisePending,porpoiseActive,permitActive,layerActive,reportActive,mobPhase,remaining,searchVisible,searchOpen,onLayer,onReport,onPorpoise,onPermit,onSearch,onContacts}:{blocked:boolean;porpoisePending:boolean;porpoiseActive:boolean;permitActive:boolean;layerActive:boolean;reportActive:boolean;mobPhase:'default'|'armed'|'active';remaining:number;searchVisible:boolean;searchOpen:boolean;onLayer:()=>void;onReport:()=>void;onPorpoise:()=>void;onPermit:()=>void;onSearch:()=>void;onContacts?:()=>void}){
 const active=mobPhase==='active';
 return <div className="notebook-tool-grid" role="group" aria-label="바다수첩 기능">
  <button type="button" disabled={blocked} onClick={onLayer} className="notebook-tool-button" data-tool="layer" aria-pressed={layerActive}><Layers aria-hidden="true"/><span>레이어</span></button>
  <button type="button" disabled={blocked} onClick={onReport} className="notebook-tool-button" data-tool="report" aria-pressed={reportActive}><Mail aria-hidden="true"/><span>제보</span></button>
  <button type="button" disabled={blocked||porpoisePending||active} onClick={onPorpoise} className="notebook-tool-button" data-tool="porpoise" aria-pressed={porpoiseActive} aria-busy={porpoisePending}>{porpoisePending?<LoaderCircle aria-hidden="true" className="motion-safe:animate-spin"/>:<FinlessPorpoiseIcon/>}<span>상괭이</span></button>
  <button type="button" disabled={blocked} onClick={onPermit} className="notebook-tool-button" data-tool="permit" aria-pressed={permitActive}><ClipboardList aria-hidden="true"/><span>행위허가</span></button>
  <div className="min-w-0"><SearchEmergencyControl hidden={!searchVisible}><button type="button" onClick={onSearch} aria-pressed={active} aria-expanded={searchOpen} aria-controls="search-support-panel" title={active?'MOB 종료':mobPhase==='armed'?'다시 누르면 MOB 시작':'수색지원'} className="notebook-tool-button w-full" data-tool="search" data-mob-phase={mobPhase}>{active?<LifeBuoy aria-hidden="true"/>:<Radar aria-hidden="true"/>}<span>{active?'MOB':mobPhase==='armed'?`MOB · ${remaining}`:'수색지원'}</span></button></SearchEmergencyControl></div>
  <EmergencyContactsButton disabled={blocked} onClick={onContacts}/>
 </div>;
}
