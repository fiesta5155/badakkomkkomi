const valid=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
export function gpsActiveDuration(elapsedMs:unknown,status:string,clock:unknown,runningSince:unknown):number|null{
 if(!valid(elapsedMs))return null;
 if(status!=='recording')return elapsedMs;
 if(!valid(clock)||!valid(runningSince))return null;
 return elapsedMs+Math.max(0,clock-runningSince);
}
export function gpsDurationLabel(ms:number|null){
 if(ms===null||!valid(ms))return'시간 정보 없음';
 const minutes=Math.floor(ms/60000);return `${Math.floor(minutes/60)}시간 ${minutes%60}분`;
}
