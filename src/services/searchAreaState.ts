import {createSearchPlan,isSearchCoordinate,normalizeSearchBearing,searchPlanFromCorners,validSearchPlan,type SearchCoordinate,type SearchDrag,type SearchMethod,type SearchPlan} from './searchAreaGeometry.ts';
import {generateSearchTrack,type SearchTrackInputs,type SearchTrackResult} from './searchTracks.ts';
import {DEFAULT_SEARCH_SETTINGS} from './searchSettingPreferences.ts';
import {searchAreaSnapshot,validatedTrackSnapshot} from './searchPlanRecord.ts';
export interface SearchAreaState {menuOpen:boolean;editing:boolean;method:SearchMethod|null;anchor:SearchCoordinate|null;draft:SearchPlan|null;confirmed:SearchPlan|null;error:string;focusRevision:number;coordinateInputOpen:boolean;mobDraftPending:boolean}
export function createSearchAreaController(options:{now?:()=>string;id?:()=>string;getDefaults?:()=>SearchTrackInputs;getIdentity?:()=>string|null|undefined;onConfirmSettings?:(inputs:SearchTrackInputs)=>void}={}){
  let state:SearchAreaState={menuOpen:false,editing:false,method:null,anchor:null,draft:null,confirmed:null,error:'',focusRevision:0,coordinateInputOpen:false,mobDraftPending:false};
  let preview:SearchPlan|null=null;
  let previewInputs:SearchTrackInputs|null=null,previewInputsAt:string|null=null;
  let inputs={...(options.getDefaults?.()??DEFAULT_SEARCH_SETTINGS)},draftInputs:SearchTrackInputs|null=null,inputsAt:string|null=null,draftInputsAt:string|null=null;
  let draftIdentity=options.getIdentity?.();
  let mobDraft:{state:SearchAreaState;inputs:SearchTrackInputs;draftInputs:SearchTrackInputs|null;inputsAt:string|null;draftInputsAt:string|null}|null=null;
  const trackListeners=new Set<()=>void>();
  let cachedArea:SearchPlan|null|undefined,cachedInputs:SearchTrackInputs|undefined,cachedAt:string|null|undefined,cachedTrack:SearchTrackResult;
  const now=options.now??(()=>new Date().toISOString());
  let fittedRevision=0,fittedDraftId:string|null=null;
  const acknowledgeView=()=>{fittedRevision=state.focusRevision;if(state.draft)fittedDraftId=state.draft.id;};
  const currentArea=()=>preview??(state.editing?state.draft:state.confirmed);
  const emitTrack=()=>trackListeners.forEach(fn=>fn());
  const beginInputs=()=>{draftIdentity=options.getIdentity?.();draftInputs={...inputs};draftInputsAt=inputsAt;};
  const listeners=new Set<()=>void>(),liveListeners=new Set<()=>void>();
  const emitLive=()=>liveListeners.forEach(fn=>fn());
  const publish=(next:SearchAreaState)=>{preview=null;previewInputs=null;previewInputsAt=null;state=next;listeners.forEach(fn=>fn());emitLive();emitTrack();};
  const rotationInputs=(plan:SearchPlan,action?:SearchDrag)=>{
    const selected=draftInputs??inputs;
    if(action!=='rotate'||plan.method!=='expanding-square'||!state.draft||!selected.directionDeg.trim())return null;
    if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(selected.directionDeg.trim()))return null;
    const direction=Number(selected.directionDeg);if(!Number.isFinite(direction)||direction<0||direction>=360)return null;
    const delta=normalizeSearchBearing(plan.rotationDeg-state.draft.rotationDeg);
    if(delta===0)return null;
    return {...selected,directionDeg:String(normalizeSearchBearing(direction+delta))};
  };
  const cancel=()=>{acknowledgeView();draftInputs=null;draftInputsAt=null;publish({...state,menuOpen:false,editing:false,method:null,anchor:null,draft:null,error:'',coordinateInputOpen:false});};
  return {
    getSnapshot:()=>state,
    needsMapFocus:()=>state.focusRevision>fittedRevision||!!state.draft&&state.draft.id!==fittedDraftId,
    markMapFocused(id:string,revision:number){fittedDraftId=id;fittedRevision=revision;},
    subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},
    setCoordinateInputOpen(value:boolean){if(state.coordinateInputOpen!==value)publish({...state,coordinateInputOpen:value});},
    // Covering the workspace is not cancelling its draft. A new snapshot still
    // invalidates a delayed plan-to-GPS intent, without applying edit buffers.
    suspendForModal(){acknowledgeView();publish({...state,menuOpen:false});},
    suspendForMob(){
      if(mobDraft)return;
      // Invalidate delayed plan-to-GPS start intents without touching sent sharing requests.
      if(!state.editing&&!state.coordinateInputOpen){publish({...state,menuOpen:false});return;}
      mobDraft={state:{...state,draft:preview??state.draft},inputs,draftInputs:previewInputs??draftInputs,inputsAt,draftInputsAt:previewInputs?previewInputsAt:draftInputsAt};
      draftInputs=null;draftInputsAt=null;
      publish({...state,menuOpen:false,editing:false,method:null,anchor:null,draft:null,error:'',coordinateInputOpen:false,mobDraftPending:true});
    },
    resolveMobDraft(restore:boolean){
      if(!mobDraft)return;const saved=mobDraft;mobDraft=null;
      if(restore){inputs=saved.inputs;inputsAt=saved.inputsAt;draftInputs=saved.draftInputs;draftInputsAt=saved.draftInputsAt;publish({...saved.state,menuOpen:false,mobDraftPending:false,focusRevision:state.focusRevision+1});}
      else publish({...state,coordinateInputOpen:false,mobDraftPending:false});
    },
    getInputs:()=>previewInputs??draftInputs??inputs,
    restore(value:unknown,options:{focus?:boolean}={}){
      const plan=validatedTrackSnapshot(value);if(!plan)return false;
      fittedDraftId=plan.id;if(options.focus===false)fittedRevision=state.focusRevision;
      inputs={spacingNm:String(plan.settings.spacingNm),directionDeg:String(plan.settings.directionDeg),speedKn:String(plan.settings.speedKn)};inputsAt=plan.updatedAt;draftInputs=null;draftInputsAt=null;
      publish({...state,menuOpen:false,editing:false,method:null,anchor:null,draft:null,confirmed:searchAreaSnapshot(plan),error:'',coordinateInputOpen:false,focusRevision:state.focusRevision+(options.focus===false?0:1)});return true;
    },
    subscribeTrack(fn:()=>void){trackListeners.add(fn);return()=>{trackListeners.delete(fn);};},
    getTrack:()=>{
      const area=currentArea(),selected=previewInputs??draftInputs??inputs,at=previewInputs?previewInputsAt:draftInputs?draftInputsAt:inputsAt;
      if(area!==cachedArea||selected!==cachedInputs||at!==cachedAt){cachedArea=area;cachedInputs=selected;cachedAt=at;cachedTrack=generateSearchTrack(area,selected,at);}
      return cachedTrack;
    },
    updateInputs(patch:Partial<SearchTrackInputs>){
      const selected=draftInputs??inputs,next={...selected};let changed=false;
      for(const key of ['spacingNm','directionDeg','speedKn'] as const){if(typeof patch[key]==='string'&&patch[key]!.length<=64&&patch[key]!==selected[key]){next[key]=patch[key]!;changed=true;}}
      if(!changed)return;
      if(state.editing){draftInputs=next;draftInputsAt=now();}else{inputs=next;inputsAt=now();}
      emitTrack();
    },
    getPreview:()=>preview??(state.editing?state.draft:state.confirmed),
    isPreviewing:()=>preview!==null,
    subscribePreview(fn:()=>void){liveListeners.add(fn);return()=>{liveListeners.delete(fn);};},
    openMenu(){if(!state.menuOpen)publish({...state,menuOpen:true});},
    closeMenu(){if(state.menuOpen)publish({...state,menuOpen:false});},
    focus(){if(currentArea())publish({...state,focusRevision:state.focusRevision+1});},
    start(method:SearchMethod){if(mobDraft)return;beginInputs();draftInputs={...(options.getDefaults?.()??DEFAULT_SEARCH_SETTINGS)};draftInputsAt=null;publish({...state,menuOpen:false,editing:true,method,anchor:null,draft:null,error:'',coordinateInputOpen:false});},
    select(lat:number,lng:number){
      if(!state.editing||state.draft||!isSearchCoordinate({lat,lng}))return;
      const at=(options.now??(()=>new Date().toISOString()))();
      const plan=createSearchPlan(state.method!,{lat,lng},null,(options.id??(()=>crypto.randomUUID()))(),at);
      if(plan)publish({...state,draft:plan,error:''});else publish({...state,error:'크기 또는 좌표를 확인하고 다시 지정하세요.'});
    },
    preview(plan:SearchPlan|null,action?:SearchDrag){preview=state.editing&&state.draft&&plan?.id===state.draft.id&&validSearchPlan(plan)?plan:null;previewInputs=preview?rotationInputs(preview,action):null;previewInputsAt=previewInputs?now():null;emitLive();emitTrack();},
    update(plan:SearchPlan,action?:SearchDrag){if(state.editing&&state.draft&&plan.id===state.draft.id&&validSearchPlan(plan)){const linked=rotationInputs(plan,action);if(linked){draftInputs=linked;draftInputsAt=now();}publish({...state,draft:{...plan,confirmed:false,updatedAt:now()},error:''});}},
    applyCoordinates(basis:SearchPlan,corners:readonly SearchCoordinate[]){
      const current=state.editing?state.draft:state.confirmed;
      if(preview||!current||current!==basis)return{ok:false as const,error:'구역이 변경됐습니다. 취소 후 현재 좌표로 다시 입력하세요.'};
      const result=searchPlanFromCorners(current,corners);if(!result.ok)return result;
      if(result.plan===current)return{ok:true as const};
      if(!state.editing)beginInputs();
      // Coordinate application never calls rotationInputs: heading stays put.
      publish({...state,menuOpen:false,editing:true,method:current.method,anchor:null,draft:{...result.plan,confirmed:false,updatedAt:now()},error:'',focusRevision:state.focusRevision+1});
      return{ok:true as const};
    },
    confirm(){if(preview||!validSearchPlan(state.draft))return;inputs=draftInputs??inputs;inputsAt=draftInputsAt??inputsAt;if(draftIdentity===options.getIdentity?.()&&generateSearchTrack(state.draft,inputs,inputsAt).status==='ready')options.onConfirmSettings?.({...inputs});draftInputs=null;draftInputsAt=null;publish({...state,editing:false,anchor:null,method:null,draft:null,confirmed:{...state.draft,confirmed:true,updatedAt:now()},error:''});},
    edit(){if(state.confirmed){beginInputs();publish({...state,menuOpen:false,editing:true,method:state.confirmed.method,anchor:null,draft:{...state.confirmed,confirmed:false},error:''});}},
    reset(){if(state.editing)publish({...state,anchor:null,draft:null,error:'',coordinateInputOpen:false});},
    cancel,
    leave:cancel,
  };
}
export type SearchAreaController=ReturnType<typeof createSearchAreaController>;
