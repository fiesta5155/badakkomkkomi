export const recordAction='search-record-action inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg bg-sky-50 px-2 text-xs font-bold text-[#003360] disabled:opacity-40';
export const recordTime=(at:number|string)=>new Date(at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
export const recordMethod=(method:string)=>method==='parallel'?'평행선 수색':'확대사각형 수색';
export const recordDistance=(nm:number)=>`${nm<.01?'<0.01':nm.toFixed(2)} NM`;
