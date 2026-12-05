import {openSearchRecordManagement} from './browserSearchSettings.mjs';
import {installSearchConfirmations} from './browserSearchConfirmations.mjs';
// Planned search tracks: real Leaflet, synthetic Kakao/GPS/Firebase; no production writes.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { fixture, service, loadMapViewFixture } from './mapWorkspaceFixtures.mjs';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin=process.env.QA_ORIGIN??'http://127.0.0.1:5186',mapView=await loadMapViewFixture(origin);
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true});
try { for(const engine of (process.env.QA_ENGINE ? [process.env.QA_ENGINE] : ['leaflet','kakao'])) for(const width of (process.env.QA_WIDTH ? [Number(process.env.QA_WIDTH)] : [320,390,1280])) {
 const context=await browser.newContext({viewport:{width,height:844},hasTouch:width<600,serviceWorkers:'block'}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('Browser error:',e.stack);});let acceptDialog=true;page.on('dialog',d=>acceptDialog?d.accept():d.dismiss());
 await page.clock.install({time:new Date('2026-11-30T03:00:00Z')});
 await page.addInitScript(engine=>{
   window.qaEngine=engine;window.qaGps=[];
   Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(ok,fail,options){window.qaGps.push({ok,fail,options});},watchPosition(ok,fail,options){const watches=window.qaWatches??=[];const id=watches.length;watches.push({ok,fail,options,active:true});return id;},clearWatch(id){window.qaWatches[id].active=false;}}});
 },engine);
 await installSearchConfirmations(page,()=>acceptDialog);
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.fallback():r.abort());
 await page.route('**/src/main.tsx*',r=>r.fulfill({contentType:'application/javascript',body:fixture.replace('React.createElement(App)', 'React.createElement(React.StrictMode,null,React.createElement(App))')}));
 await page.route('**/src/components/MapView.tsx*',r=>r.fulfill({contentType:'application/javascript',body:mapView}));
 await page.route('**/src/services/activityPermitService.ts*',r=>r.fulfill({contentType:'application/javascript',body:service}));
 await page.route('**/src/services/firebaseClient.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export const getFirebaseClient=()=>({db:{}});export const firebaseConfigurationError="";'}));
 await page.route('**/src/services/calendarFirestoreService.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export function subscribeCalendar(db,v,m,next){queueMicrotask(()=>next([],false));return()=>{};}export function subscribeCalendarAdmin(db,u,next){queueMicrotask(()=>next(false));return()=>{};}export const saveSharedEntry=async()=>{throw Error("No writes");};export const deleteSharedEntry=saveSharedEntry;'}));
 await page.route('**/src/services/announcementService.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export function subscribeAnnouncementAdmin(db,u,next){queueMicrotask(()=>next(false));return()=>{};}export function subscribeAnnouncements(db,a,next){queueMicrotask(()=>next([],false));return()=>{};}export const saveAnnouncement=()=>{},deleteAnnouncement=()=>{};'}));
 await page.route('**/src/services/rockDockingService.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export function subscribeRockPoints(db,next){queueMicrotask(()=>next([],false));return()=>{};}export function subscribeRockIslands(db,next){queueMicrotask(()=>next([],false));return()=>{};}'}));

 await page.goto(origin+'/?screen=notebook',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.qaMapProps);
 const result=()=>page.evaluate(()=>window.qaMapProps.searchArea?.getTrack());
 const mapClick=(lat,lng)=>page.evaluate(({lat,lng})=>{if(window.qaEngine==='leaflet')window.qaLeafletMap.fire('click',{latlng:{lat,lng},originalEvent:new MouseEvent('click')});else window.qaKakaoMap.qaListeners.click({latLng:{getLat:()=>lat,getLng:()=>lng}});},{lat,lng});
 const row=id=>page.locator(`[data-search-record-id="${id}"]`),dialog=()=>page.locator('[role="dialog"][aria-modal="true"]');
 const entries=()=>page.evaluate(async()=>{const {searchPlanRepository:r}=await import('/src/services/searchPlanRepository.ts');return(await r.list()).entries;});
 await page.getByRole('button',{name:'수색지원',exact:true}).click();await page.getByRole('button',{name:'평행선 수색',exact:true}).click();await mapClick(34.815,128.545);await mapClick(34.825,128.559);
 for(const[name,value]of [['수색 간격 NM','.1'],['수색 방향 °T','27'],['수색 속력 kn','6']])await page.getByRole('spinbutton',{name,exact:true}).fill(value);
 await page.getByRole('button',{name:'구역 확정',exact:true}).click();const original=(await result()).plan;
 await page.getByRole('button',{name:'계획 저장',exact:true}).click();await page.getByRole('textbox',{name:'계획명',exact:true}).fill('소매물도 훈련 & <구역> 😀');await dialog().getByRole('button',{name:'저장',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('[data-search-record-id]').length===1);let list=await entries();const id=list[0].id;assert.notEqual(id,original.id);assert.equal((await result()).plan.id,id);assert.deepEqual((await result()).plan.waypoints,original.waypoints);
 await row(id).getByRole('button',{name:'이름 변경'}).click();await page.getByRole('textbox',{name:'계획명',exact:true}).fill('수색계획 '+ '긴 이름 '.repeat(10));await dialog().getByRole('button',{name:'저장',exact:true}).click();await row(id).waitFor();assert.equal((await entries())[0].revision,2);
 await row(id).getByRole('button',{name:'복제',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('[data-search-record-id]').length===2);list=await entries();const copyId=list.find(r=>r.id!==id).id;
 acceptDialog=false;await row(copyId).getByRole('button',{name:'삭제',exact:true}).click();assert.equal((await entries()).length,2);acceptDialog=true;
 await page.getByRole('checkbox',{name:/전체 선택/}).check();
 const downloadZip=page.waitForEvent('download');await page.getByRole('button',{name:'ZIP 반출',exact:true}).click();const zip=await downloadZip;await zip.saveAs(`.dev/docs/search-library-stage4-3/${engine}-${width}.zip`);
 const {readFile}=await import('node:fs/promises'),{unzipSync,strFromU8}=await import('fflate'),files=unzipSync(await readFile(await zip.path()));assert.deepEqual(Object.keys(files).sort(),['planned_tracks.geojson','search_areas.geojson','search_points.geojson']);for(const bytes of Object.values(files)){const fc=JSON.parse(strFromU8(bytes));assert.equal(fc.features.length,2);assert.deepEqual(new Set(fc.features.map(f=>f.properties.plan_id)),new Set([id,copyId]));}
 const downloadJson=page.waitForEvent('download');await page.getByRole('button',{name:'GeoJSON 반출',exact:true}).click();const json=await downloadJson;const fc=JSON.parse(await readFile(await json.path(),'utf8'));assert.equal(fc.features.length,6);assert.equal(fc.features[0].geometry.coordinates[0].length,5);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:`.dev/docs/search-library-stage4-3/${engine}-${width}-records.png`});
 await row(copyId).getByRole('button',{name:'삭제',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('[data-search-record-id]').length===1);
 await page.getByRole('button',{name:'수색기록함 닫기',exact:true}).click();await page.getByRole('button',{name:'수정',exact:true}).click();await page.getByRole('spinbutton',{name:'수색 속력 kn',exact:true}).fill('12');
 await openSearchRecordManagement(page);acceptDialog=false;await row(id).getByRole('button',{name:'불러오기',exact:true}).click();await page.getByRole('button',{name:'수색기록함 닫기',exact:true}).waitFor({state:'visible'});assert.equal((await result()).plan.settings.speedKn,12);acceptDialog=true;
 await row(id).getByRole('button',{name:'불러오기',exact:true}).click();await dialog().waitFor({state:'hidden'});assert.equal((await result()).plan.settings.speedKn,6);assert.equal((await result()).plan.confirmed,true);
 await page.getByRole('button',{name:'수정',exact:true}).click();await page.getByRole('spinbutton',{name:'수색 속력 kn',exact:true}).fill('9');await page.getByRole('button',{name:'구역 확정',exact:true}).click();await page.getByRole('button',{name:'계획 저장',exact:true}).click();assert.equal(await page.getByRole('radio',{name:'기존 계획 갱신',exact:true}).isChecked(),true);await dialog().getByRole('button',{name:'저장',exact:true}).click();await row(id).waitFor();assert.equal((await entries())[0].revision,3);assert.equal((await entries()).length,1);
 await page.getByRole('button',{name:'수색기록함 닫기',exact:true}).click();const saved=(await result()).plan;await page.reload();await page.waitForFunction(id=>window.qaMapProps?.searchArea?.getTrack()?.plan?.id===id,id);assert.deepEqual((await result()).plan.waypoints,saved.waypoints);assert.equal((await result()).plan.settings.speedKn,9);assert.equal(await page.evaluate(()=>window.qaGps.length),0);assert.equal(await page.getByRole('button',{name:'수정',exact:true}).count(),1);
 await page.getByRole('button',{name:'계획 저장',exact:true}).click();await page.getByRole('radio',{name:'새 계획으로 저장',exact:true}).check();await dialog().getByRole('button',{name:'저장',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('[data-search-record-id]').length===2);assert.notEqual((await result()).plan.id,id);assert.equal((await entries()).length,2);
 await page.getByRole('button',{name:'수색기록함 닫기',exact:true}).click();await page.screenshot({path:`.dev/docs/search-library-stage4-3/${engine}-${width}-restored.png`});
 // Clear only the isolated QA active pointer: saved records remain accessible
 // through the search menu even when no area is restored after reload.
 await page.evaluate(async()=>{const {SEARCH_PLAN_DB}=await import('/src/services/searchPlanRepository.ts');await new Promise((resolve,reject)=>{const r=indexedDB.open(SEARCH_PLAN_DB);r.onsuccess=()=>{const db=r.result,tx=db.transaction('meta','readwrite');tx.objectStore('meta').delete('active');tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>reject(tx.error);};});});
 await page.reload();await page.waitForFunction(()=>!!window.qaMapProps);await page.getByRole('button',{name:'수색지원',exact:true}).click();await openSearchRecordManagement(page);await row(id).waitFor();await row(id).getByRole('button',{name:'불러오기',exact:true}).click();await dialog().waitFor({state:'hidden'});assert.equal((await result()).plan.id,id);assert.equal(await page.evaluate(()=>window.qaGps.length),0);
 if(engine==='leaflet'&&width===390){
  const beforeQuota=await entries();await page.getByRole('button',{name:'계획 저장',exact:true}).click();await page.getByRole('radio',{name:'새 계획으로 저장',exact:true}).check();
  await page.evaluate(()=>{window.qaOriginalAdd=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(...args){if(this.name==='summaries')throw new DOMException('QA quota','QuotaExceededError');return window.qaOriginalAdd.apply(this,args);};});
  await dialog().getByRole('button',{name:'저장',exact:true}).click();await page.getByRole('alert').filter({hasText:'저장 공간이 부족'}).waitFor();await page.evaluate(()=>{IDBObjectStore.prototype.add=window.qaOriginalAdd;});assert.deepEqual(await entries(),beforeQuota);assert.equal((await result()).plan.id,id);await page.getByRole('button',{name:'수색기록함 닫기',exact:true}).click();
  await page.getByRole('spinbutton',{name:'수색 속력 kn',exact:true}).fill('');await openSearchRecordManagement(page);acceptDialog=false;await row(id).getByRole('button',{name:'불러오기',exact:true}).click();await page.getByRole('button',{name:'수색기록함 닫기',exact:true}).waitFor();assert.equal((await result()).status,'incomplete');acceptDialog=true;await row(id).getByRole('button',{name:'불러오기',exact:true}).click();await dialog().waitFor({state:'hidden'});assert.equal((await result()).status,'ready');
  // Delay a real saved-record read across a new editor action. The late
  // startup restore must never overwrite the new unconfirmed plan.
  await page.route('**/src/services/searchPlanRepository.ts*',async r=>{const response=await r.fetch(),body=await response.text();await r.fulfill({response,body:body+'\nconst qaGet=searchPlanRepository.get;let qaDelayed=false;searchPlanRepository.get=async(...args)=>{if(!qaDelayed){qaDelayed=true;await new Promise(resolve=>window.qaResolveAuto=resolve);}return qaGet(...args);};'});});
  await page.reload();await page.waitForFunction(()=>!!window.qaResolveAuto);await page.getByRole('button',{name:'수색지원',exact:true}).click();await page.getByRole('button',{name:'확대사각형 수색',exact:true}).click();await mapClick(34.821,128.553);const draft=()=>page.evaluate(()=>window.qaMapProps.searchArea.getSnapshot().draft),newId=(await draft()).id;await page.evaluate(()=>window.qaResolveAuto());await page.waitForTimeout(150);assert.equal((await draft()).id,newId);assert.equal((await draft()).confirmed,false);await page.getByRole('button',{name:'편집 취소',exact:true}).click();
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({engine:engine==='kakao'?'Kakao mock':'Leaflet native',width,status:'passed',checks:'save/rename/duplicate/delete confirmation/multi-export/load cancellation/update/save-as/reload/strict-mode/menu access'}));await context.close();
}}finally{await browser.close();}
