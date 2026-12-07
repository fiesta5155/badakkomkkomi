import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEmailReportPayload, sendFieldReport } from '../services/emailReportService.ts';

const report = { pointId: 'QA-1', pointName: '제보 위치', lat: 34.8195123, lng: 128.5520456,
  reporterName: '홍길동 / 순찰대', memo: '  허가 여부 확인 & 검토 + 50%\r\n현장 사진 📷  ', photos: [], createdAt: '2026-11-20T22:51:00.000Z' };

test('output uses the Korean report date and minute, including midnight, year and leap-day boundaries', () => {
  for (const [createdAt, date, time] of [
    ['2026-11-20T22:51:00.000Z', '2026.11.21.', '07:51'],
    ['2026-11-21T14:59:00.000Z', '2026.11.21.', '23:59'],
    ['2026-11-21T15:00:00.000Z', '2026.11.22.', '00:00'],
    ['2026-12-31T15:00:00.000Z', '2027.01.01.', '00:00'],
    ['2024-02-28T15:00:00.000Z', '2024.02.29.', '00:00'],
    ['2026-11-21T07:51:00+09:00', '2026.11.21.', '07:51'],
  ]) {
    const data = { ...report, createdAt }, before = structuredClone(data);
    const payload = buildEmailReportPayload(data);
    assert.equal(payload.subject, `[바다꼼꼬미] 현장제보 (${date})`);
    assert.ok(payload.body.includes(`제보 일시: ${date} ${time}`));
    assert.deepEqual(data, before);
  }
});

test('plain-text sections preserve the original memo and full link coordinate precision', () => {
  const { body } = buildEmailReportPayload(report);
  assert.equal(body, `현장제보 내용
제보 대상: [QA-1] 제보 위치
제보 일시: 2026.11.21. 07:51
제보자: 홍길동 / 순찰대
GPS 좌표: 34.81951°N, 128.55205°E

현장 내용
${report.memo}

위치 확인
카카오맵 바로가기:
https://map.kakao.com/link/map/${encodeURIComponent('바다꼼꼬미 제보위치')},34.8195123,128.5520456
구글지도 바로가기:
https://www.google.com/maps/search/?api=1&query=34.8195123,128.5520456`);
  const urls = body.split('\n').filter(line => line.startsWith('https://')).map(line => new URL(line));
  assert.equal(decodeURIComponent(urls[0].pathname), `/link/map/바다꼼꼬미 제보위치,${report.lat},${report.lng}`);
  assert.equal(urls[1].searchParams.get('query'), `${report.lat},${report.lng}`);
  assert.ok(!body.includes('PWA'));
  assert.ok(!body.includes('첨부사진'));
  assert.ok(!body.includes('-----'));
  assert.ok(!body.includes('<a'));
  const unnamed = buildEmailReportPayload({ ...report, pointName: undefined, reporterName: undefined });
  assert.ok(unnamed.body.includes('제보 대상: 해상 일반 지점'));
  assert.ok(unnamed.body.includes('제보자: 현장 점검 요원'));
});


test('one share action preserves text and zero through four actual photo files',async()=>{
 const saved=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 try{for(let count=0;count<=4;count++){
  let received:ShareData|undefined;
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{canShare:()=>true,share:async(value:ShareData)=>{received=value;}}});
  const data={...report,photos:Array(count).fill('data:image/jpeg;base64,/9j/2Q==')},before=structuredClone(data);
  assert.deepEqual(await sendFieldReport(data),{success:true,method:'share'});
  assert.equal(received?.title,buildEmailReportPayload(data).subject);assert.equal(received?.text,buildEmailReportPayload(data,count).body);
  assert.equal(received?.files?.length??0,count);assert.deepEqual(data,before);
  for(const file of received?.files??[]){assert.equal(file.type,'image/jpeg');assert.equal(file.size,4);}
 }}finally{if(saved)Object.defineProperty(globalThis,'navigator',saved);else Reflect.deleteProperty(globalThis,'navigator');}
});
test('cancel and failure keep the report and photos without a second share attempt',async()=>{
 const saved=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 try{for(const name of ['AbortError','NotAllowedError']){let calls=0;Object.defineProperty(globalThis,'navigator',{configurable:true,value:{canShare:()=>true,share:async()=>{calls++;throw new DOMException('failed',name);}}});
 const data={...report,photos:['data:image/jpeg;base64,/9j/2Q==']},before=structuredClone(data),result=await sendFieldReport(data);
 assert.equal(result.success,false);assert.equal(calls,1);assert.equal(Boolean(result.error),name!=='AbortError');assert.deepEqual(data,before);
 }}finally{if(saved)Object.defineProperty(globalThis,'navigator',saved);else Reflect.deleteProperty(globalThis,'navigator');}
});
test('unsupported sharing downloads one archive containing text and every photo',async()=>{
 const saved=Object.getOwnPropertyDescriptors(globalThis),blobs:Blob[]=[];const oldCreate=URL.createObjectURL,oldRevoke=URL.revokeObjectURL;
 try{URL.createObjectURL=(blob)=>{blobs.push(blob);return 'blob:qa';};URL.revokeObjectURL=()=>{};
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({click(){}})}});
 for(const canShare of [undefined,()=>false]){Object.defineProperty(globalThis,'navigator',{configurable:true,value:canShare?{share:async()=>{throw Error('must not drop files');},canShare}:{}});assert.equal((await sendFieldReport({...report,photos:['data:image/jpeg;base64,/9j/2Q==']})).method,'download');}
 const {unzipSync,strFromU8}=await import('fflate');for(const blob of blobs){const entries=unzipSync(new Uint8Array(await blob.arrayBuffer()));assert.match(strFromU8(entries['현장제보.txt']),/GPS 좌표:/);assert.equal(entries['field_report_1.jpg'].length,4);}
 }finally{URL.createObjectURL=oldCreate;URL.revokeObjectURL=oldRevoke;for(const k of ['navigator','document']){if(saved[k])Object.defineProperty(globalThis,k,saved[k]);else Reflect.deleteProperty(globalThis,k);}}
});
