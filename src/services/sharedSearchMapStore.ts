import type {SharedSearchHistory} from './sharedSearchHistoryModel.ts';
export interface SharedSearchMapRead<T=SharedSearchHistory> {records:T[];invalidCount:number}
export interface SharedSearchMapSnapshot<T=SharedSearchHistory> {uid:string|null;records:readonly T[];invalidCount:number;loading:boolean;loaded:boolean;status:'idle'|'loading'|'success'|'partial'|'network'|'offline'|'permission';error:string;fetchedAt:number|null;stale:boolean}
export function createSharedSearchMapStore<T=SharedSearchHistory>(read:(uid:string,current:()=>boolean)=>Promise<SharedSearchMapRead<T>>,options:{online?:()=>boolean;now?:()=>number;permissionMessage?:string;loginMessage?:string}={}){
 const initial=():SharedSearchMapSnapshot<T>=>({uid:null,records:[],invalidCount:0,loading:false,loaded:false,status:'idle',error:'',fetchedAt:null,stale:false});
 let state=initial(),enabled=false,uid:string|null=null,epoch=0,queued=false;const online=options.online??(()=>typeof navigator==='undefined'||navigator.onLine!==false),now=options.now??Date.now,listeners=new Set<()=>void>();
 const publish=(patch:Partial<SharedSearchMapSnapshot<T>>)=>{state={...state,...patch};listeners.forEach(fn=>fn());};
 const load=async()=>{if(!enabled||!uid)return;const identity=uid,token=++epoch,current=()=>enabled&&uid===identity&&token===epoch;
  if(!online()){publish({status:'offline',loading:false,error:'오프라인 · 공용 기록을 새로 조회하지 못했습니다.',stale:state.loaded});return;}
  publish({loading:true,status:'loading',error:'',stale:state.loaded});
  try{const result=await read(identity,current);if(current())publish({...result,uid:identity,loaded:true,loading:false,status:result.invalidCount?'partial':'success',error:'',fetchedAt:now(),stale:false});}
  catch(error){if(!current())return;const code=error&&typeof error==='object'&&'code'in error?String(error.code):'';
   if(code==='permission-denied'||code==='unauthenticated')publish({...initial(),uid:identity,status:'permission',error:options.permissionMessage??'공용 수색이력 접근 권한을 확인하세요. Google 로그인·계정 정보를 확인하세요.'});
   else publish({loading:false,status:online()?'network':'offline',error:online()?'공용 조회 실패 · 네트워크 상태를 확인한 뒤 새로고침하세요.':'오프라인 · 공용 기록을 새로 조회하지 못했습니다.',stale:state.loaded});
  }
 };
 return{getSnapshot:()=>state,subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},
  setContext(value:boolean,identity:string|null){const changed=uid!==identity;if(changed){epoch++;uid=identity;publish({...initial(),uid});}const was=enabled;enabled=value;
   if(!value){epoch++;publish({loading:false,stale:state.loaded});return;}
   if(!uid){publish({...initial(),status:'permission',error:options.loginMessage??'공용 수색이력을 조회하려면 Google 로그인이 필요합니다.'});return;}
   if(changed||!was)void load();
  },
  refresh(){if(enabled&&uid)void load();},
  denyAccess(identity:string){if(identity!==uid)return;epoch++;publish({...initial(),uid,status:'permission',error:options.permissionMessage??'공용 수색이력 접근 권한을 확인하세요. Google 로그인·계정 정보를 확인하세요.'});},
  invalidate(){epoch++;publish({stale:state.loaded,loading:false});if(enabled&&uid&&!queued){queued=true;queueMicrotask(()=>{queued=false;if(enabled&&uid)void load();});}},
  connectivityChanged(){if(!online()){epoch++;publish({loading:false,status:'offline',error:'오프라인 · 마지막 정상 조회 자료는 최신 정보가 아닐 수 있습니다.',stale:state.loaded});}},
  dispose(){enabled=false;epoch++;listeners.clear();},
 };
}
