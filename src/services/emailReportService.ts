import type { FieldReportData, EmailReportPayload } from '../types/report';
import {zipSync,strToU8} from 'fflate';

/** 현장제보 공유 본문. 사진 수는 실제 공유 파일 수입니다. */
export function buildEmailReportPayload(
  data: FieldReportData,
  attachedPhotoCount = 0,
): EmailReportPayload {
  const targetName = data.pointName ? `[${data.pointId || '포인트'}] ${data.pointName}` : '해상 일반 지점';
  const parts = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(data.createdAt));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === type)?.value;
  const date = `${part('year')}.${part('month')}.${part('day')}.`;
  const reportTime = `${date} ${part('hour')}:${part('minute')}`;
  const subject = `[바다꼼꼬미] 현장제보 (${date})`;

  const mapLinkKakao = `https://map.kakao.com/link/map/${encodeURIComponent('바다꼼꼬미 제보위치')},${data.lat},${data.lng}`;
  const mapLinkGoogle = `https://www.google.com/maps/search/?api=1&query=${data.lat},${data.lng}`;

  const body = `현장제보 내용
제보 대상: ${targetName}
제보 일시: ${reportTime}
제보자: ${data.reporterName?.trim() || '현장 점검 요원'}
GPS 좌표: ${data.lat.toFixed(5)}°N, ${data.lng.toFixed(5)}°E

현장 내용
${data.memo}

위치 확인
카카오맵 바로가기:
${mapLinkKakao}
구글지도 바로가기:
${mapLinkGoogle}${attachedPhotoCount > 0 ? `\n\n첨부사진: ${attachedPhotoCount}장` : ''}`;

  return {
    subject,
    body,
  };
}

/** Shared reports never upload photos to an application server. */
export async function sendFieldReport(data:FieldReportData):Promise<{success:boolean;method:'share'|'download';error?:string}> {
  try {
    // Keep navigator.share in the original tap's activation, including Safari.
    const files=data.photos.slice(0,4).map((photo,index)=>new File([Uint8Array.from(atob(photo.split(',')[1]),char=>char.charCodeAt(0))], `field_report_${index+1}.jpg`, {type:'image/jpeg'}));
    const payload=buildEmailReportPayload(data,files.length);
    const download=()=>{
      const save=(blob:Blob,name:string)=>{const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);};
      return save;
    };
    const saveFallback=async()=>{const entries:Record<string,Uint8Array>={'현장제보.txt':strToU8(payload.subject+'\n\n'+payload.body)};for(const file of files)entries[file.name]=new Uint8Array(await file.arrayBuffer());download()(new Blob([zipSync(entries) as Uint8Array<ArrayBuffer>],{type:'application/zip'}),'현장제보.zip');return {success:true,method:'download' as const};};
    if(typeof navigator.share!=='function')return await saveFallback();
    const shareData:ShareData={title:payload.subject,text:payload.body,...(files.length?{files}:{})};
    if(files.length&&!navigator.canShare?.({files}))return await saveFallback();
    await navigator.share(shareData);
    return {success:true,method:'share'};
  } catch(error) {
    if(error instanceof DOMException&&error.name==='AbortError')return {success:false,method:'share'};
    return {success:false,method:'share',error:'공유하지 못했습니다. 다시 시도해주세요.'};
  }
}
