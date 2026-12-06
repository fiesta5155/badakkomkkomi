import {installSearchConfirmations} from './browserSearchConfirmations.mjs';
// Real browser UI/IndexedDB; Firebase is stubbed and all external requests blocked.
import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';import {mkdirSync} from 'node:fs';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href),origin=process.env.QA_ORIGIN??'http://127.0.0.1:5186';
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true});
mkdirSync('.dev/docs/search-share4-6b4b',{recursive:true});
const [reactSource,mainSource]=await Promise.all(['/src/components/notebook/SearchShareControl.tsx','/src/main.tsx'].map(async p=>(await fetch(origin+p)).text()));
const reactModule=reactSource.match(/["']([^"']*\/react\.js[^"']*)["']/)?.[1],domModule=mainSource.match(/["']([^"']*\/react-dom_client\.js[^"']*)["']/)?.[1];
if(!reactModule||!domModule)throw Error('QA optimized React module URLs missing');
const main=`
import React from '/node_modules/.vite/deps/react.js';import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
import '/src/index.css';import {FirebaseAuthContext} from '/src/hooks/useFirebaseAuth.ts';import {SearchShareControl} from '/src/components/notebook/SearchShareControl.tsx';
import {SharedSearchHistoryManager} from '/src/components/notebook/SharedSearchHistoryManager.tsx';
import {searchPlanRepository as repo} from '/src/services/searchPlanRepository.ts';import {plan,session} from '/src/tests/sharedSearchFixtures.mjs';
const p=plan();await repo.create(p);window.qaWrites=[];window.qaRole='staff';window.qaRows={};window.qaFail=true;
const root=ReactDOM.createRoot(document.getElementById('root'));const show=(sessionId=null)=>root.render(React.createElement(FirebaseAuthContext.Provider,{value:{status:'ready',user:{uid:'owner'},profile:{uid:'owner',realName:'범진'}}},React.createElement(React.Fragment,null,React.createElement(SearchShareControl,{planId:p.id,sessionId}),React.createElement(SharedSearchHistoryManager))));
window.qaGps=async()=>{let s=session();s.status='recording';s.endedAt=null;s.updatedAt=s.startedAt;s.elapsedMs=0;s.revision=1;const saved=await repo.saveGps(s,0,'qa',true);await repo.saveGps({...saved,status:'completed',endedAt:s.startedAt+1000,updatedAt:s.startedAt+1000,elapsedMs:1000},saved.revision,'qa');show(s.id);};show();window.qaReady=true;`;
const service=`export const readSearchMembership=async()=>window.qaRole;export const readSharedSearch=async(db,id)=>window.qaRows[id]??null;
export const isSharedSearchAccessError=e=>e?.code==='permission-denied';export const listSharedSearchPage=async()=>{const records=Object.values(window.qaRows);return{records,validCount:records.length,invalidCount:0,scannedCount:records.length,nextCursor:null};};export const listInvalidSharedSearch=async()=>{throw Error('관리자 권한 필요');};export const recoverInvalidSharedSearch=async()=>{throw Error('관리자 권한 필요');};
export async function writeSharedSearch(db,c){window.qaWrites.push(c);if(window.qaFail){window.qaFail=false;throw Error('테스트 네트워크 실패');}const old=window.qaRows[c.id];const row={...c.input,id:c.id,authorUid:old?.authorUid??c.uid,updatedByUid:c.uid,revision:(old?.revision??0)+1,createdAt:{seconds:1,nanoseconds:0},updatedAt:{seconds:2,nanoseconds:0},lastOperationId:c.operationId,recordStatus:c.action==='delete'?'deleted':'published'};window.qaRows[c.id]=row;return row;}`;
try{for(const width of (process.argv[2]??'320,390,1280').split(',').map(Number)){
 const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[],dialogs=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});page.on('dialog',d=>{dialogs.push(d.message());return d.accept();});
 await installSearchConfirmations(page,()=>true,message=>dialogs.push(message));
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.fallback():r.abort());
 await page.route('**/src/main.tsx*',r=>r.fulfill({contentType:'application/javascript',body:main.replace('/node_modules/.vite/deps/react.js',reactModule).replace('/node_modules/.vite/deps/react-dom_client.js',domModule)}));
 await page.route('**/src/services/firebaseClient.ts*',r=>r.fulfill({contentType:'application/javascript',body:"export const getFirebaseClient=()=>({db:{},auth:{currentUser:{uid:'owner'}}});"}));
 await page.route('**/src/services/sharedSearchHistoryService.ts*',r=>r.fulfill({contentType:'application/javascript',body:service}));
 page.on('console',m=>{if(m.type()==='error')console.error(m.text());});page.on('requestfailed',r=>console.error('Failed request',r.url(),r.failure()));
 await page.goto(origin,{waitUntil:'domcontentloaded',timeout:60000});await page.waitForFunction(()=>window.qaReady);
 await page.getByRole('button',{name:'공유하기',exact:true}).click();await page.getByRole('region',{name:'수색이력 공유 미리보기'}).waitFor();
 assert.equal(await page.evaluate(()=>window.qaWrites.length),0);assert.equal(await page.getByRole('button',{name:'확인 후 게시'}).isDisabled(),true);
 await page.getByLabel('공유 선박').selectOption('103');await page.getByText(/ · 계획 공유$/).waitFor();await page.getByRole('img',{name:'공유할 수색구역 개략도 · 북쪽 위'}).waitFor();
 if(!process.argv.includes('--no-capture'))await page.screenshot({path:'.dev/docs/search-share4-6b4b/preview-'+width+'.png',fullPage:true});
 await page.getByRole('button',{name:'확인 후 게시'}).click();await page.getByRole('alert').filter({hasText:'네트워크 실패'}).waitFor();assert.equal(await page.getByText('공유됨',{exact:true}).count(),0);
 await page.getByRole('button',{name:'동일 요청 재시도'}).click();await page.getByRole('status').filter({hasText:'공유됨'}).waitFor();
 const writes=await page.evaluate(()=>window.qaWrites);assert.equal(writes.length,2);assert.equal(writes[0].operationId,writes[1].operationId);assert.equal(writes[1].input.vessel,'103');
 await page.getByRole('button',{name:'공용 기록 새로고침',exact:true}).click();await page.getByRole('region',{name:'공용 수색이력 관리',exact:true}).getByRole('listitem').first().waitFor();assert.equal(await page.getByText(/직원 승인|관리자에게 승인을 요청/).count(),0);assert.equal(await page.getByRole('button',{name:'불량 공유본 관리자 복구',exact:true}).count(),0);
 await page.getByRole('button',{name:'공유본 삭제',exact:true}).click();await page.getByText('삭제된 공유본 · 재게시 불가').waitFor();assert.equal(await page.getByRole('button',{name:'공유본 갱신'}).isDisabled(),true);
 await page.getByRole('button',{name:'미리보기 닫기'}).click();await page.evaluate(()=>window.qaGps());await page.getByRole('button',{name:'공유하기',exact:true}).click();await page.getByText('수색 구역 공유 · GPS 항적 제외',{exact:false}).waitFor();
 assert.equal(await page.getByLabel('공유 선박').inputValue(),'101');assert.equal(await page.getByLabel('공유 선박').isDisabled(),true);
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false);assert.deepEqual(errors,[]);assert.equal(dialogs.length,2);
 console.log(JSON.stringify({width,status:'passed',checks:['explicit preview','vessel required','failed publish never succeeds','same-command retry','delete tombstone','GPS snapshot preview','no horizontal overflow']}));await context.close();
}}finally{await browser.close();}
