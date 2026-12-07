export const CONTACT_CATEGORIES=['비상연락망','불법행위 신고','지자체·유관기관 선박','내부 연락망','기타 연락망'] as const;
export type ContactVessel='101'|'103';
export interface ContactInput {vessel:ContactVessel;category:typeof CONTACT_CATEGORIES[number];name:string;phone:string;email:string}
export interface DirectoryContact extends ContactInput {id:string;scope:'shared'|'personal';revision:number}
export interface ContactPreferences {personal:DirectoryContact[];hidden:string[];orders:Record<string,string[]>}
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
export function directoryRows(vessel:ContactVessel,shared:DirectoryContact[],preferences:ContactPreferences,includeHidden=false){
 const rows=[emergencyContact(vessel),...shared.filter(row=>!isEmergencyContactId(row.id)&&row.vessel===vessel),...preferences.personal.filter(row=>row.vessel===vessel)];
 return CONTACT_CATEGORIES.flatMap(category=>{const order=preferences.orders[contactOrderKey(vessel,category)]??[];const group=rows.filter(row=>row.category===category&&(includeHidden||isEmergencyContactId(row.id)||!preferences.hidden.includes(row.id)));const index=(id:string)=>{const i=order.indexOf(id);return i<0?Number.MAX_SAFE_INTEGER:i;};return group.sort((a,b)=>isEmergencyContactId(a.id)?-1:isEmergencyContactId(b.id)?1:index(a.id)-index(b.id)||a.id.localeCompare(b.id));});
}
export function moveContact(rows:DirectoryContact[],preferences:ContactPreferences,id:string,direction:1|-1,visibleIds?:ReadonlySet<string>):ContactPreferences {
 const row=rows.find(item=>item.id===id);if(!row||isEmergencyContactId(id))return preferences;
 const full=rows.filter(item=>item.vessel===row.vessel&&item.category===row.category),group=visibleIds?full.filter(item=>visibleIds.has(item.id)):full,index=group.findIndex(item=>item.id===id),next=index+direction;
 if(next<0||next>=group.length||isEmergencyContactId(group[next].id))return preferences;
 const from=full.findIndex(item=>item.id===id),to=full.findIndex(item=>item.id===group[next].id);[full[from],full[to]]=[full[to],full[from]];
 return {...preferences,orders:{...preferences.orders,[contactOrderKey(row.vessel,row.category)]:full.map(item=>item.id)}};
}
