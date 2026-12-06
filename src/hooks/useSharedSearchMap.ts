import {useContext,useEffect,useState,useSyncExternalStore} from 'react';
import {FirebaseAuthContext} from './useFirebaseAuth';
import {getFirebaseClient} from '../services/firebaseClient';
import {readSharedSearchForMap,subscribeSharedSearchChanges,subscribeSharedSearchDenials,SharedSearchAccessError} from '../services/sharedSearchHistoryService';
import {createSharedSearchMapStore} from '../services/sharedSearchMapStore';
const NO_SHARED:readonly never[]=[];
export function useSharedSearchMap(enabled:boolean){
 const auth=useContext(FirebaseAuthContext),uid=auth?.status==='ready'?auth.user?.uid??null:null;
 const [store]=useState(()=>createSharedSearchMapStore(async(identity,current)=>{const client=getFirebaseClient();if(!client||client.auth?.currentUser?.uid!==identity)throw new SharedSearchAccessError();return readSharedSearchForMap(client.db,identity,current);}));
 const state=useSyncExternalStore(store.subscribe,store.getSnapshot);
 useEffect(()=>{store.setContext(enabled,uid);return()=>store.setContext(false,uid);},[enabled,uid,store]);
 useEffect(()=>subscribeSharedSearchChanges(store.invalidate),[store]);
 useEffect(()=>subscribeSharedSearchDenials(store.denyAccess),[store]);
 useEffect(()=>{const changed=()=>store.connectivityChanged();window.addEventListener('offline',changed);return()=>window.removeEventListener('offline',changed);},[store]);
 // Auth and visibility gate output synchronously, before effects invalidate pending requests.
 const visible=enabled&&uid!==null&&state.uid===uid;
 return visible?{...state,refresh:store.refresh}:{...state,uid,records:NO_SHARED,invalidCount:0,loaded:false,loading:false,fetchedAt:null,stale:false,status:enabled&&!uid?'permission' as const:'idle' as const,error:enabled&&!uid?'공용 수색이력을 조회하려면 Google 로그인이 필요합니다.':'',refresh:store.refresh};
}
