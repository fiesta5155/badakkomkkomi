import {useContext,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {FirebaseAuthContext} from './useFirebaseAuth';
import {getFirebaseClient} from '../services/firebaseClient';
import {subscribeCalendarAdmin} from '../services/calendarFirestoreService';
import {directoryRows,contactCategories,categoryFor,updateCategory,deleteCategory,moveCategory,placeContact,contactOrderKey,isEmergencyContactId,moveContact,validateContact,type ContactPreferences,type ContactInput,type DirectoryContact,type ContactVessel} from '../services/contactDirectoryModel';
import {loadContactPreferences,loadContactVessel,saveContactPreferences,saveContactVessel,loadContactCache,saveContactCache,type ContactCache} from '../services/contactDirectoryStorage';
import {deleteSharedContact,saveSharedContact,seedContactBook,subscribeContacts} from '../services/contactDirectoryService';
export function useContactDirectory(active:boolean){
 const auth=useContext(FirebaseAuthContext),uid=auth?.status==='ready'?auth.user?.uid??null:null;
 const initial=useMemo(()=>({uid,preferences:loadContactPreferences(uid,localStorage),vessel:loadContactVessel(uid,localStorage)}),[uid]);
 const [local,setLocal]=useState(initial),current=local.uid===uid?local:initial,{vessel,preferences}=current;
 const cached=useMemo(()=>loadContactCache(uid,vessel,localStorage),[uid,vessel]);
 const [remote,setRemote]=useState<{uid:string|null;vessel:ContactVessel;cache:ContactCache|null;error:string;cacheOnly:boolean}|null>(null);
 const cloud=remote?.uid===uid&&remote.vessel===vessel?remote:{uid,vessel,cache:cached,error:'',cacheOnly:true};
 const [adminState,setAdmin]=useState<{uid:string|null;value:boolean}>({uid:null,value:false}),admin=adminState.uid===uid&&adminState.value;
 const [errorState,setError]=useState<{uid:string|null;message:string}>({uid:null,message:''}),[busy,setBusy]=useState(false),lock=useRef(false),identity=useRef(uid);
 const [online,setOnline]=useState(()=>navigator.onLine);
 useEffect(()=>{const update=()=>setOnline(navigator.onLine);window.addEventListener('online',update);window.addEventListener('offline',update);return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};},[]);
 useLayoutEffect(()=>{identity.current=uid;},[uid]);
 const fail=(message:string)=>setError({uid,message});
 useEffect(()=>{if(!active||!uid)return;const client=getFirebaseClient();if(!client)return;let live=true;
 const stop=subscribeCalendarAdmin(client.db,uid,value=>{if(live)setAdmin({uid,value});},()=>{if(live)setAdmin({uid,value:false});});return()=>{live=false;stop();setAdmin({uid,value:false});};
 },[active,uid]);
 useEffect(()=>{if(!active||!uid)return;const client=getFirebaseClient();if(!client)return;let live=true;
 const stop=subscribeContacts(client.db,vessel,(rows,fromCache)=>{if(!live)return;if(fromCache){setRemote(old=>({uid,vessel,cache:old?.uid===uid&&old.vessel===vessel?old.cache:cached,error:'',cacheOnly:true}));return;}const cache={rows,at:Date.now()};try{saveContactCache(uid,vessel,cache,localStorage);}catch{setError({uid,message:'연락망을 오프라인 저장하지 못했습니다.'});}setRemote({uid,vessel,cache,error:'',cacheOnly:false});},cause=>{if(!live)return;const denied=(cause as {code?:string})?.code==='permission-denied';setRemote(old=>({uid,vessel,cache:old?.uid===uid&&old.vessel===vessel?old.cache:cached,cacheOnly:true,error:denied?'공용 연락망 조회 권한이 없습니다.':'연락망을 갱신하지 못했습니다.'}));});return()=>{live=false;stop();};
 },[active,uid,vessel,cached]);
 useEffect(()=>{if(!active||!uid||!admin)return;const client=getFirebaseClient();if(!client)return;let live=true;void seedContactBook(client.db,uid,vessel).catch(()=>{if(live)setError({uid,message:'기본 연락망을 등록하지 못했습니다.'});});return()=>{live=false;};},[active,uid,vessel,admin]);
 const shared=cloud.cache?.rows??[];
 const rows=directoryRows(vessel,shared,preferences),allRows=directoryRows(vessel,shared,preferences,true);
 const persist=(next:ContactPreferences)=>{saveContactPreferences(uid,next,localStorage);setLocal({...current,preferences:next});};
 useEffect(()=>{if(!cloud.cache||!uid)return;const valid=new Set(allRows.map(row=>row.id)),orders={...preferences.orders};let changed=false;
 for(const category of new Set(allRows.map(row=>row.displayCategoryId!))){const key=contactOrderKey(vessel,category),ids=allRows.filter(row=>row.displayCategoryId===category).map(row=>row.id),old=orders[key]??[],next=[...old.filter(id=>ids.includes(id)),...ids.filter(id=>!old.includes(id))];if(JSON.stringify(old)!==JSON.stringify(next)){orders[key]=next;changed=true;}}
 for(const key of Object.keys(orders).filter(key=>key.startsWith(vessel+':'))){const next=orders[key].filter(id=>valid.has(id));if(next.length!==orders[key].length){orders[key]=next;changed=true;}}
 const hidden=preferences.hidden.filter(id=>!id.startsWith('shared:'+vessel+':')||valid.has(id));if(hidden.length!==preferences.hidden.length)changed=true;
 if(changed){try{saveContactPreferences(uid,{...preferences,orders,hidden},localStorage);setLocal({...current,preferences:{...preferences,orders,hidden}});}catch{/* Keep usable in-memory ordering on restricted storage. */}}
 },[cloud.cache,uid,vessel,preferences,current,allRows]);
 const run=async(action:()=>Promise<void>|void)=>{if(lock.current)return false;lock.current=true;setBusy(true);setError({uid,message:''});try{await action();return identity.current===uid;}catch(cause){if(identity.current===uid)fail((cause as {code?:string})?.code==='permission-denied'?'공용 연락처 변경 권한이 없습니다.':cause instanceof Error?cause.message:'저장하지 못했습니다.');return false;}finally{lock.current=false;setBusy(false);}};
 return {uid,vessel,admin:active&&admin,busy,rows,allRows,hidden:preferences.hidden,error:errorState.uid===uid&&errorState.message||cloud.error,cacheAt:cloud.cache?.at??null,stale:!!cloud.cache&&(!online||!!cloud.error||cloud.cacheOnly),
  selectVessel(value:ContactVessel){try{saveContactVessel(uid,value,localStorage);setLocal({...current,vessel:value});}catch{fail('선박 선택을 저장하지 못했습니다.');}},
  categories:contactCategories(preferences,vessel),
  categoriesFor:(target:ContactVessel)=>contactCategories(preferences,target),
  addCategory:async(name:string,target:ContactVessel=vessel)=>{const id='custom:'+crypto.randomUUID();return await run(()=>persist(updateCategory(preferences,target,id,name)))?id:null;},
  renameCategory:(id:string,name:string)=>run(()=>persist(updateCategory(preferences,vessel,id,name))),
  deleteCategory:(id:string,destination?:string)=>run(()=>persist(deleteCategory(preferences,vessel,id,allRows,destination))),
  moveCategory:(id:string,direction:1|-1)=>run(()=>persist(moveCategory(preferences,vessel,id,direction))),
  place:(row:DirectoryContact,id:string)=>run(()=>persist(placeContact(preferences,row,id))),
  save:(input:ContactInput,scope:DirectoryContact['scope'],expected?:DirectoryContact,categoryId?:string)=>run(async()=>{
   const clean=validateContact(input);if(!uid)throw Error('로그인 후 저장하세요.');
   const selected=categoryId??(expected?categoryFor(expected,preferences):'emergency');
   if(!contactCategories(preferences,clean.vessel).some(row=>row.id===selected))throw Error('분류를 확인하세요.');
   if(scope==='shared'){
    if(!admin)throw Error('공용 연락처 변경 권한이 없습니다.');const client=getFirebaseClient();if(!client)throw Error('연결을 확인하세요.');
    // Persist the local placement before writing remotely: a storage failure must not create a duplicate on retry.
    const rawId=expected?expected.id.slice(('shared:'+expected.vessel+':').length):crypto.randomUUID(),id='shared:'+clean.vessel+':'+rawId;
    persist(placeContact(preferences,{...clean,id,scope,revision:1,reportEnabled:expected?.reportEnabled},selected));
    await saveSharedContact(client.db,uid,expected?{...clean,category:expected.category}:clean,expected,rawId);
   }else{
    if(expected&&!preferences.personal.some(row=>row.id===expected.id&&row.revision===expected.revision))throw Error('연락처가 변경됐습니다.');
    const row:DirectoryContact={...clean,scope,id:expected?.id??'personal:'+crypto.randomUUID(),revision:(expected?.revision??0)+1};
    persist(placeContact({...preferences,personal:expected?preferences.personal.map(item=>item.id===row.id?row:item):[...preferences.personal,row]},row,selected));
   }
  }),
  remove:(row:DirectoryContact)=>run(async()=>{if(isEmergencyContactId(row.id))throw Error('119는 삭제할 수 없습니다.');if(row.scope==='personal')persist({...preferences,personal:preferences.personal.filter(item=>item.id!==row.id)});else{if(!uid||!admin)throw Error('공용 연락처 변경 권한이 없습니다.');const client=getFirebaseClient();if(!client)throw Error('연결을 확인하세요.');await deleteSharedContact(client.db,row);}}),
  hide:(row:DirectoryContact)=>run(()=>{if(row.scope!=='shared'||isEmergencyContactId(row.id))return;persist({...preferences,hidden:preferences.hidden.includes(row.id)?preferences.hidden.filter(id=>id!==row.id):[...preferences.hidden,row.id]});}),
  move:(id:string,direction:1|-1,includeHidden=false)=>run(()=>persist(moveContact(allRows,preferences,id,direction,includeHidden?undefined:new Set(rows.map(row=>row.id))))),
 };
}
export type ContactDirectory=ReturnType<typeof useContactDirectory>;
