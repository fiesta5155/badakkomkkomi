import {chooseSearchAction,confirmSearchAction} from './searchConfirmation';
import {searchPlanRepository} from '../../services/searchPlanRepository';
import type {LocalDeleteTarget} from '../../services/searchLocalDeletion';
export async function deleteLocalSearchRecords(targets:readonly LocalDeleteTarget[]){
 const review=await searchPlanRepository.previewLocalDeletion(targets);
 let linked=false;
 if(review.linkedGps||review.linkedAreas){
  const choice=await chooseSearchAction(`이 기기 자료 ${targets.length}건 · 연결된 GPS ${review.linkedGps}건, 수행구역 ${review.linkedAreas}건`,[{value:'keep',label:'수색계획만 삭제'},{value:'linked',label:'연결된 기록도 함께 삭제'}]);
  if(choice===null)return null;linked=choice==='linked';
 }else if(!await confirmSearchAction(`이 기기 자료 ${targets.length}건을 삭제할까요?`,'삭제'))return null;
 return searchPlanRepository.deleteLocal(targets,linked,review);
}
