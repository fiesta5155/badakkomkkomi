import type {SearchTrackPlan} from './searchTracks.ts';
import type {SearchPlanRepository} from './searchPlanRepository.ts';
import {defaultSearchPlanName,makeSearchRecord,SearchRecordError,type StoredSearchPlan} from './searchPlanRecord.ts';
export type RecordingPlanChoice='update'|'new'|'discard';
export function recordingPlanMatches(plan:SearchTrackPlan,saved:StoredSearchPlan){
 return plan.id===saved.id&&plan.geometryKey===saved.plan.geometryKey&&plan.settings.speedKn===saved.plan.settings.speedKn;
}
// null means a choice is required. Merely starting GPS never writes a plan.
export async function prepareRecordingPlan(repository:SearchPlanRepository,plan:SearchTrackPlan,loaded:StoredSearchPlan|null,choice?:RecordingPlanChoice,onChoiceRequired?:(choices:readonly RecordingPlanChoice[])=>void):Promise<StoredSearchPlan|null>{
 let saved:StoredSearchPlan|null=null;
 try{saved=await repository.get(plan.id);}catch(error){if(!(error instanceof SearchRecordError)||error.code!=='not-found')throw error;}
 if(loaded?.id===plan.id&&saved?.revision!==loaded.revision)throw new SearchRecordError('conflict','저장된 계획이 변경됐습니다. 기록함에서 다시 불러오세요.');
 if(saved&&recordingPlanMatches(plan,saved))return saved;
 if(!choice){onChoiceRequired?.(saved&&loaded?.id===plan.id?['update','new','discard']:['new']);return null;}
 if(choice==='new')return repository.create(makeSearchRecord(plan,loaded?.name??defaultSearchPlanName(plan.method),crypto.randomUUID()));
 if(!saved||!loaded||loaded.id!==plan.id)throw new SearchRecordError('conflict','기존 계획을 먼저 불러오거나 새 계획으로 저장하세요.');
 if(choice==='discard')return saved;
 return repository.update(plan,loaded.name,loaded.revision);
}
