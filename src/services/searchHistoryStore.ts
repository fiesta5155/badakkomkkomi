import type {SearchHistoryEntry} from './searchHistory.ts';
export interface SearchHistorySnapshot {entries:readonly SearchHistoryEntry[];unreadable:number;loading:boolean;error:string;loaded:boolean}
export function createSearchHistoryStore(read:()=>Promise<{entries:SearchHistoryEntry[];unreadable:number}>){
 let state:SearchHistorySnapshot={entries:[],unreadable:0,loading:false,error:'',loaded:false},enabled=false,dirty=true,running=false,epoch=0;
 const listeners=new Set<()=>void>(),publish=(patch:Partial<SearchHistorySnapshot>)=>{state={...state,...patch};listeners.forEach(fn=>fn());};
 const load=async()=>{if(!enabled||!dirty||running)return;running=true;dirty=false;const token=epoch;publish({loading:true,error:''});try{const result=await read();if(token===epoch)publish({...result,loaded:true});}catch{dirty=true;if(token===epoch)publish({error:'수색이력을 읽지 못했습니다. 기존 기록은 변경하지 않았습니다.'});}finally{running=false;publish({loading:false});if(dirty&&enabled&&!state.error)void load();}};
 return{getSnapshot:()=>state,subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},setEnabled(value:boolean){enabled=value;if(value)void load();},invalidate(){epoch++;dirty=true;if(enabled)queueMicrotask(()=>void load());},refresh(){dirty=true;publish({error:''});void load();}};
}
