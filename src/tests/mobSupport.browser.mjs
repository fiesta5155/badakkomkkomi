// Isolated browser GPS/Firebase/Kakao doubles; real App and Leaflet. No writes.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { fixture, service, loadMapViewFixture } from './mapWorkspaceFixtures.mjs';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin=process.env.QA_ORIGIN??'http://127.0.0.1:5186',mapView=await loadMapViewFixture(origin);
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true});
try { for(const engine of ['leaflet','kakao']) for(const width of [320,390,1280]) {
 const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.clock.install({time:new Date('2026-11-30T03:00:00Z')});
 await page.addInitScript(engine=>{
   window.qaEngine=engine;window.qaGps=[];
   Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(ok,fail,options){window.qaGps.push({ok,fail,options});},watchPosition(ok,fail,options){const watches=window.qaWatches??=[];const id=watches.length;watches.push({ok,fail,options,active:true});return id;},clearWatch(id){window.qaWatches[id].active=false;}}});
 },engine);
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.fallback():r.abort());
 await page.route('**/src/main.tsx*',r=>r.fulfill({contentType:'application/javascript',body:fixture}));
 await page.route('**/src/components/MapView.tsx*',r=>r.fulfill({contentType:'application/javascript',body:mapView}));
 await page.route('**/src/services/activityPermitService.ts*',r=>r.fulfill({contentType:'application/javascript',body:service}));
 await page.route('**/src/services/firebaseClient.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export const getFirebaseClient=()=>({db:{}});export const firebaseConfigurationError="";'}));
 await page.route('**/src/services/calendarFirestoreService.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export function subscribeCalendar(db,v,m,next){queueMicrotask(()=>next([],false));return()=>{};}export function subscribeCalendarAdmin(db,u,next){queueMicrotask(()=>next(false));return()=>{};}export const saveSharedEntry=async()=>{throw Error("No writes");};export const deleteSharedEntry=saveSharedEntry;'}));
 await page.route('**/src/services/announcementService.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export function subscribeAnnouncementAdmin(db,u,next){queueMicrotask(()=>next(false));return()=>{};}export function subscribeAnnouncements(db,a,next){queueMicrotask(()=>next([],false));return()=>{};}export const saveAnnouncement=()=>{},deleteAnnouncement=()=>{};'}));
 await page.route('**/src/services/rockDockingService.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export function subscribeRockPoints(db,next){queueMicrotask(()=>next([],false));return()=>{};}export function subscribeRockIslands(db,next){queueMicrotask(()=>next([],false));return()=>{};}'}));
 await page.goto(origin+'/?screen=notebook',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.qaMapProps);
 const support=()=>page.getByRole('button',{name:'수색지원',exact:true});
 await support().click();assert.equal(await page.evaluate(()=>window.qaGps.length),0);await page.getByRole('button',{name:'MOB · 5',exact:true}).waitFor();
 await page.clock.fastForward(5001);await support().waitFor();assert.equal(await page.evaluate(()=>window.qaGps.length),0);
 // Existing manual GPS request is superseded when MOB starts.
 await page.evaluate(()=>window.qaMapProps.onRequestGps());
 await support().click();await page.getByRole('button',{name:'MOB · 5',exact:true}).click();
 await page.getByRole('button',{name:'MOB 활성',exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.qaGps.length),2);
 assert.deepEqual(await page.evaluate(()=>window.qaGps[1].options),{enableHighAccuracy:true,maximumAge:0,timeout:10000});
 await page.evaluate(()=>window.qaGps[0].ok({coords:{latitude:1,longitude:2,accuracy:8},timestamp:Date.now()}));
 assert.equal(await page.evaluate(()=>window.qaMapProps.userLocation),null);
 await page.getByRole('button',{name:'MOB 활성',exact:true}).click();assert.equal(await page.evaluate(()=>window.qaGps.length),2);
 await page.evaluate(()=>window.qaGps[1].ok({coords:{latitude:34.9,longitude:128.6,accuracy:15},timestamp:Date.now()}));
 await page.getByText(/GPS 최신/).waitFor();
 const location=await page.evaluate(()=>window.qaMapProps.userLocation);assert.equal(location.lat,34.9);assert.equal(location.lng,128.6);assert.equal(location.accuracy,15);assert.ok(location.timestamp);assert.equal(location.isSimulated,false);
 await page.clock.fastForward(6000);await page.getByRole('button',{name:'MOB 활성',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.qaMapProps.rockPoints.length),0);assert.equal(await page.locator('[data-mob-marker]').count(),0);
 // Real GPS marker only, using each engine's existing rendering.
 if(engine==='leaflet')assert.ok(await page.locator('.bada-gps-pulse-ring').count()>0);
 const move=async screen=>page.evaluate(screen=>{history.pushState({},'', '?screen='+screen);dispatchEvent(new PopStateEvent('popstate'));},screen);
 await move('navigation');await page.waitForTimeout(50);await move('notebook');await page.getByRole('button',{name:'MOB 활성',exact:true}).waitFor();
 await page.getByRole('button',{name:'MOB 종료'}).click();await support().waitFor();
 await support().click();await move('navigation');await move('notebook');await support().waitFor();
 // Explicit termination invalidates a late callback, including a new session.
 await support().click();await page.getByRole('button',{name:'MOB · 5',exact:true}).click();
 await page.getByRole('button',{name:'MOB 종료'}).click();
 await page.evaluate(()=>window.qaGps[2].ok({coords:{latitude:12,longitude:13,accuracy:1},timestamp:Date.now()}));
 assert.equal(await page.evaluate(()=>window.qaMapProps.userLocation.lat),34.9);
 await support().click();await page.getByRole('button',{name:'MOB · 5',exact:true}).click();
 await page.evaluate(()=>window.qaGps[3].fail({code:1}));await page.getByText('위치 권한 거부 · 지도는 이전 위치',{exact:true}).waitFor();
 await page.getByRole('button',{name:'MOB 활성',exact:true}).waitFor();
 const group=await page.getByRole('group',{name:'바다수첩 기능'}).boundingBox(),status=await page.getByRole('status').filter({hasText:'위치 권한 거부'}).boundingBox();assert.ok(status.y>=group.y+group.height,'GPS status must sit below the existing button group');
 const box=await page.getByRole('button',{name:'MOB 활성',exact:true}).boundingBox();assert.ok(box.height>=44);assert.ok(box.x>=0&&box.x+box.width<=width);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:'.dev/docs/mob-stage1/'+engine+'-'+width+'.png'});
 await page.getByRole('button',{name:'MOB 종료'}).click();
 await support().click();await page.getByRole('button',{name:'MOB · 5',exact:true}).click();await page.clock.fastForward(10001);await page.getByText('GPS 요청 시간 초과 · 지도는 이전 위치',{exact:true}).waitFor();await page.getByRole('button',{name:'MOB 활성',exact:true}).waitFor();
 await page.getByRole('button',{name:'MOB 종료'}).click();
 await page.evaluate(()=>window.qaMapProps.onRequestGps());
 assert.deepEqual(await page.evaluate(()=>window.qaGps.at(-1).options),{enableHighAccuracy:true,timeout:6000,maximumAge:10000});
 await page.evaluate(()=>window.qaGps.at(-1).ok({coords:{latitude:34.91,longitude:128.61,accuracy:20},timestamp:Date.now()}));
 await page.waitForFunction(()=>window.qaMapProps.userLocation?.lat===34.91);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({engine,width,armedExpiry:true,freshGps:true,lateCallbacksIgnored:true,accuracyAndTimestamp:true,explicitEndOnly:true,noMobMarker:true,previousFixLabel:true,noOverflow:true,legacyGps:true}));await context.close();
} } finally {await browser.close();}
