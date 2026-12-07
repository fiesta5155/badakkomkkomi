export const CONTACT_CATEGORIES=['비상연락망','불법행위 신고','지자체·유관기관 선박','내부 연락망','기타 연락망'] as const;
export type ContactVessel='101'|'103';
export interface ContactInput {vessel:ContactVessel;category:typeof CONTACT_CATEGORIES[number];name:string;phone:string;email:string}
export interface DirectoryContact extends ContactInput {id:string;scope:'shared'|'personal';revision:number;displayCategoryId?:string;reportEnabled?:boolean}
export interface ContactCategory {id:string;name:string}
export interface ContactPreferences {personal:DirectoryContact[];hidden:string[];orders:Record<string,string[]>;categoryBooks?:Partial<Record<ContactVessel,ContactCategory[]>>;placements?:Record<string,string>;reportIds?:string[]}
export const EMPTY_CONTACT_PREFERENCES=():ContactPreferences=>({personal:[],hidden:[],orders:{}});
export const isEmergencyContactId=(id:string)=>/^shared:(101|103):emergency-119$/.test(id);
export function validateContact(input:ContactInput):ContactInput {
 const result={vessel:input.vessel,category:input.category,name:input.name.trim(),phone:input.phone.trim(),email:input.email.trim()};
 if(!['101','103'].includes(result.vessel)||!CONTACT_CATEGORIES.includes(result.category)||!result.name||result.name.length>100||/[\r\n]/.test(result.name))throw Error('기관명과 분류를 확인하세요.');
 if(!result.phone&&!result.email)throw Error('전화번호 또는 이메일을 입력하세요.');
 if(result.phone&&!/^\+?[0-9][0-9 ()-]{1,28}[0-9]$/.test(result.phone))throw Error('전화번호를 확인하세요.');
 if(result.email&&(result.email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(result.email)))throw Error('이메일을 확인하세요.');
 return result;
}
export function emergencyContact(vessel:ContactVessel):DirectoryContact{return {id:`shared:${vessel}:emergency-119`,scope:'shared',vessel,category:'비상연락망',name:'해양사고 긴급신고',phone:'119',email:'',revision:1};}
// Verified 2026-12-07: https://www.mois.go.kr/frt/sub/a06/b10/emergencycall/screen.do
// https://www.kcg.go.kr/tongyeongcgs/ad/te/telList.do
// https://www.kcg.go.kr/kcg/si/sub/info.do?mi=2836&num=18&page=2836
export function contactPresets(vessel:ContactVessel):DirectoryContact[]{return [emergencyContact(vessel),
 {id:`shared:${vessel}:tongyeong-situation`,scope:'shared',vessel,category:'비상연락망',name:'통영해양경찰서 종합상황실',phone:'055-647-2242',email:'',revision:1},
 {id:`shared:${vessel}:tongyeong-vts`,scope:'shared',vessel,category:'비상연락망',name:'통영연안 VTS 관제실',phone:'055-647-2550',email:'',revision:1},
 {id:`shared:${vessel}:tongyeong-pollution`,scope:'shared',vessel,category:'비상연락망',name:'통영해경 해양오염방제과',phone:'055-647-2091',email:'',revision:1}];}
export const contactOrderKey=(vessel:ContactVessel,category:string)=>`${vessel}:${category}`;
export const DEFAULT_CATEGORY_IDS=['emergency','illegal','agencies','internal','other'] as const;
export const defaultCategoryId=(category:ContactInput['category'])=>DEFAULT_CATEGORY_IDS[CONTACT_CATEGORIES.indexOf(category)];
export function contactCategories(preferences:ContactPreferences,vessel:ContactVessel):ContactCategory[]{
 const saved=preferences.categoryBooks?.[vessel];
 if(!Array.isArray(saved))return CONTACT_CATEGORIES.map((name,index)=>({id:DEFAULT_CATEGORY_IDS[index],name}));
 const ids=new Set<string>(['emergency']),names=new Set<string>(['비상연락망']);
 return [{id:'emergency',name:'비상연락망'},...saved.filter(row=>{if(!row||typeof row.id!=='string'||!row.id||typeof row.name!=='string'||!row.name.trim()||row.name.length>60||/[\r\n]/.test(row.name)||ids.has(row.id)||names.has(row.name.trim()))return false;ids.add(row.id);names.add(row.name.trim());return true;}).map(row=>({...row,name:row.name.trim()}))];
}
export function categoryFor(row:DirectoryContact,preferences:ContactPreferences){
 if(isEmergencyContactId(row.id))return 'emergency';
 const categories=contactCategories(preferences,row.vessel),valid=(id:string|undefined)=>categories.some(category=>category.id===id);
 const placed=preferences.placements?.[row.id],original=defaultCategoryId(row.category);
 return valid(placed)?placed!:valid(original)?original:categories.find(category=>category.id==='other')?.id??categories.find(category=>category.id!=='emergency')?.id??'emergency';
}
export function updateCategory(preferences:ContactPreferences,vessel:ContactVessel,id:string,name:string):ContactPreferences{
 if(id==='emergency')throw Error('비상연락망은 변경할 수 없습니다.');
 const clean=name.trim(),categories=contactCategories(preferences,vessel);
 if(!clean||clean.length>60||/[\r\n]/.test(clean))throw Error('분류명을 확인하세요.');
 if(categories.some(row=>row.id!==id&&row.name===clean))throw Error('같은 분류명이 있습니다.');
 const next=categories.some(row=>row.id===id)?categories.map(row=>row.id===id?{id,name:clean}:row):[...categories,{id,name:clean}];
 return {...preferences,categoryBooks:{...preferences.categoryBooks,[vessel]:next}};
}
export function placeContact(preferences:ContactPreferences,row:DirectoryContact,categoryId:string):ContactPreferences{
 if(isEmergencyContactId(row.id))throw Error('119는 이동할 수 없습니다.');
 if(!contactCategories(preferences,row.vessel).some(category=>category.id===categoryId))throw Error('분류를 확인하세요.');
 return {...preferences,placements:{...preferences.placements,[row.id]:categoryId},reportIds:[...new Set([...(preferences.reportIds??[]),...(row.category==='불법행위 신고'||row.reportEnabled||categoryId==='illegal'?[row.id]:[])])]};
}
export function deleteCategory(preferences:ContactPreferences,vessel:ContactVessel,id:string,rows:DirectoryContact[],destination?:string):ContactPreferences{
 if(id==='emergency')throw Error('비상연락망은 삭제할 수 없습니다.');
 const categories=contactCategories(preferences,vessel),members=rows.filter(row=>row.vessel===vessel&&categoryFor(row,preferences)===id);
 if(members.length&&(!destination||destination===id||!categories.some(row=>row.id===destination)))throw Error('이동할 분류를 선택하세요.');
 let next=preferences;for(const row of members)next=placeContact(next,row,destination!);
 return {...next,categoryBooks:{...next.categoryBooks,[vessel]:categories.filter(row=>row.id!==id)}};
}
export function moveCategory(preferences:ContactPreferences,vessel:ContactVessel,id:string,direction:1|-1):ContactPreferences{
 const categories=contactCategories(preferences,vessel),from=categories.findIndex(row=>row.id===id),to=from+direction;
 if(from<=0||to<=0||to>=categories.length)return preferences;
 [categories[from],categories[to]]=[categories[to],categories[from]];
 return {...preferences,categoryBooks:{...preferences.categoryBooks,[vessel]:categories}};
}
export function directoryRows(vessel:ContactVessel,shared:DirectoryContact[],preferences:ContactPreferences,includeHidden=false){
 const rows=[emergencyContact(vessel),...shared.filter(row=>!isEmergencyContactId(row.id)&&row.vessel===vessel),...preferences.personal.filter(row=>row.vessel===vessel)].map(row=>({...row,displayCategoryId:categoryFor(row,preferences),reportEnabled:row.category==='불법행위 신고'||preferences.reportIds?.includes(row.id)||categoryFor(row,preferences)==='illegal'}));
 return contactCategories(preferences,vessel).flatMap(category=>{const legacy=DEFAULT_CATEGORY_IDS.indexOf(category.id as typeof DEFAULT_CATEGORY_IDS[number]),order=preferences.orders[contactOrderKey(vessel,category.id)]??(legacy>=0?preferences.orders[contactOrderKey(vessel,CONTACT_CATEGORIES[legacy])]:undefined)??[];const group=rows.filter(row=>row.displayCategoryId===category.id&&(includeHidden||isEmergencyContactId(row.id)||!preferences.hidden.includes(row.id)));const index=(id:string)=>{const i=order.indexOf(id);return i<0?Number.MAX_SAFE_INTEGER:i;};const preset=contactPresets(vessel).map(row=>row.id);const rank=(id:string)=>{const i=preset.indexOf(id);return i<0?Number.MAX_SAFE_INTEGER:i;};return group.sort((a,b)=>isEmergencyContactId(a.id)?-1:isEmergencyContactId(b.id)?1:index(a.id)-index(b.id)||(vessel==='101'&&!order.length?rank(a.id)-rank(b.id):0)||a.id.localeCompare(b.id));});
}
export function moveContact(rows:DirectoryContact[],preferences:ContactPreferences,id:string,direction:1|-1,visibleIds?:ReadonlySet<string>):ContactPreferences {
 const row=rows.find(item=>item.id===id);if(!row||isEmergencyContactId(id))return preferences;
 const full=rows.filter(item=>item.vessel===row.vessel&&categoryFor(item,preferences)===categoryFor(row,preferences)),group=visibleIds?full.filter(item=>visibleIds.has(item.id)):full,index=group.findIndex(item=>item.id===id),next=index+direction;
 if(next<0||next>=group.length||isEmergencyContactId(group[next].id))return preferences;
 const from=full.findIndex(item=>item.id===id),to=full.findIndex(item=>item.id===group[next].id);[full[from],full[to]]=[full[to],full[from]];
 return {...preferences,orders:{...preferences.orders,[contactOrderKey(row.vessel,categoryFor(row,preferences))]:full.map(item=>item.id)}};
}
