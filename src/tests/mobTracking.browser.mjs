// Stage 3: real Leaflet, synthetic Kakao/GPS/Firebase; no production writes.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { fixture, service, loadMapViewFixture } from './mapWorkspaceFixtures.mjs';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin=process.env.QA_ORIGIN??'http://127.0.0.1:5186',mapView=await loadMapViewFixture(origin);
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true});
try { for(const engine of (process.env.QA_ENGINE ? [process.env.QA_ENGINE] : ['leaflet','kakao'])) for(const width of (process.env.QA_WIDTH ? [Number(process.env.QA_WIDTH)] : [320,390,1280])) {
 const context=await browser.newContext({viewport:{width,height:844},hasTouch:width<600,serviceWorkers:'block'}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('Browser error:',e.stack);});page.on('dialog',d=>d.accept());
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
 const mapClick=async(lat,lng)=>page.evaluate(({lat,lng})=>{if(window.qaEngine==='leaflet')window.qaLeafletMap.fire('click',{latlng:{lat,lng},originalEvent:new MouseEvent('click')});else window.qaKakaoMap.qaListeners.click({latLng:{getLat:()=>lat,getLng:()=>lng}});},{lat,lng});
 const line=()=>page.evaluate(()=>{const out=[];if(window.qaEngine==='leaflet')window.qaLeafletMap.eachLayer(l=>{if(l.options?.className==='mob-connection-line')out.push(l.getLatLngs().map(p=>({lat:p.lat,lng:p.lng})));});else for(const shape of window.qaShapes)if(shape.map&&shape.options.strokeStyle==='dash'&&shape.options.zIndex===1250)out.push(shape.options.path.map(p=>({lat:p.getLat(),lng:p.getLng()})));return out;});
 const emit=async(lat,lng,accuracy=8,index=null)=>page.evaluate(({lat,lng,accuracy,index})=>window.qaWatches[index??window.qaWatches.length-1].ok({coords:{latitude:lat,longitude:lng,accuracy},timestamp:Date.now()}),{lat,lng,accuracy,index});
 const watchCount=()=>page.evaluate(()=>window.qaWatches.filter(w=>w.active).length);
 await page.getByRole('button',{name:'수색지원',exact:true}).click();assert.equal(await page.evaluate(()=>window.qaGps.length),0);
 await page.getByRole('button',{name:'MOB · 5',exact:true}).click();assert.equal(await watchCount(),1);assert.deepEqual(await page.evaluate(()=>window.qaWatches[0].options),{enableHighAccuracy:true,maximumAge:0,timeout:10000});
 for(let i=0;i<3;i++)await page.getByRole('button',{name:'MOB 활성',exact:true}).click();assert.equal(await page.evaluate(()=>window.qaWatches.length),1);assert.deepEqual(await line(),[]);
 await page.getByRole('button',{name:'MOB 위치 지정',exact:true}).click();await mapClick(34.81,128.51);await page.getByRole('button',{name:'위치 확정',exact:true}).click();await page.waitForFunction(()=>!!window.qaMapProps.mobState.location);
 assert.equal(await page.getByLabel('MOB 거리와 진방위').count(),0);assert.deepEqual(await line(),[]);
 await page.evaluate(()=>window.qaGps[0].ok({coords:{latitude:34.8,longitude:128.5,accuracy:8},timestamp:Date.now()}));await page.getByLabel('MOB 거리와 진방위').waitFor();
 assert.deepEqual(await line(),[[{lat:34.8,lng:128.5},{lat:34.81,lng:128.51}]]);const fly=await page.evaluate(()=>window.qaMapProps.flyTarget);
 const before=await page.getByLabel('MOB 거리와 진방위').innerText();await page.clock.fastForward(2000);await emit(34.805,128.505);await page.waitForFunction(()=>window.qaMapProps.userLocation.lat===34.805);
 assert.notEqual(await page.getByLabel('MOB 거리와 진방위').innerText(),before);assert.deepEqual(await page.evaluate(()=>window.qaMapProps.flyTarget),fly,'continuous updates must not pan the map');assert.deepEqual((await line())[0][0],{lat:34.805,lng:128.505});
 const measured=await page.evaluate(()=>window.qaMapProps.mobState.origin.timestamp);await page.clock.fastForward(30001);await page.getByText(/GPS 갱신 지연/).waitFor();assert.equal(await page.evaluate(()=>window.qaMapProps.mobState.origin.timestamp),measured);assert.equal(await page.evaluate(()=>window.qaGps.length),1);assert.match(await page.getByLabel('MOB 거리와 진방위').innerText(),/이전 GPS 기준/);
 await page.evaluate(()=>window.qaWatches[0].fail({code:2}));await page.getByText('GPS 수신 실패 · 지도는 이전 위치',{exact:false}).waitFor();assert.equal(await watchCount(),1);
 await emit(34.806,128.506,100);await page.getByText(/GPS 최신/).waitFor();assert.match(await page.getByLabel('MOB 거리와 진방위').innerText(),/정확도 낮음/);assert.equal(await page.evaluate(()=>window.qaMapProps.mobState.previous),false);
 await page.evaluate(()=>{window.qaHidden=true;Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.qaHidden?'hidden':'visible'});document.dispatchEvent(new Event('visibilitychange'));});await page.getByText(/백그라운드/).waitFor();await page.clock.fastForward(31000);
 await page.evaluate(()=>{window.qaHidden=false;document.dispatchEvent(new Event('visibilitychange'));});assert.equal(await page.evaluate(()=>window.qaWatches.length),2);assert.equal(await watchCount(),1);assert.equal(await page.evaluate(()=>window.qaWatches[0].active),false);
 await emit(1,2,1,0);assert.notEqual(await page.evaluate(()=>window.qaMapProps.mobState.origin.lat),1);await emit(34.807,128.507);await page.waitForFunction(()=>window.qaMapProps.userLocation.lat===34.807);
 await page.getByRole('button',{name:'위치 수정',exact:true}).click();await mapClick(34.82,128.52);await page.waitForFunction(()=>!!window.qaMapProps.mobState.draft);assert.deepEqual((await line())[0][1],{lat:34.81,lng:128.51});await page.getByRole('button',{name:'취소',exact:true}).click();assert.deepEqual((await line())[0][1],{lat:34.81,lng:128.51});
 await page.getByRole('button',{name:'위치 수정',exact:true}).click();await mapClick(34.82,128.52);await page.getByRole('button',{name:'위치 확정',exact:true}).click();await page.waitForFunction(()=>window.qaMapProps.mobState.location.lat===34.82);assert.deepEqual((await line())[0][1],{lat:34.82,lng:128.52});
 const move=async screen=>page.evaluate(screen=>{history.pushState({},'', '?screen='+screen);dispatchEvent(new PopStateEvent('popstate'));},screen);
 await move('navigation');await page.waitForTimeout(30);await move('notebook');await page.getByLabel('MOB 거리와 진방위').waitFor();assert.equal(await watchCount(),1);
 await page.evaluate(()=>{window.qaEngine=window.qaEngine==='leaflet'?'kakao':'leaflet';window.qaMapProps.onMapFocusChange(true);});await page.waitForTimeout(100);await page.waitForFunction(()=>!!window.qaMapProps);await page.evaluate(()=>window.qaMapProps.onMapFocusChange(false));assert.deepEqual(await line(),[[{lat:34.807,lng:128.507},{lat:34.82,lng:128.52}]]);assert.equal(await watchCount(),1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:'.dev/docs/mob-stage3/'+engine+'-'+width+'.png'});
 await page.getByRole('button',{name:'MOB 종료'}).click();await page.getByRole('button',{name:'수색지원',exact:true}).waitFor();assert.equal(await watchCount(),0);assert.deepEqual(await line(),[]);await emit(2,3,1,1);assert.equal(await page.evaluate(()=>window.qaMapProps.mobState.origin),null);
 await page.getByRole('button',{name:'수색지원',exact:true}).click();await page.getByRole('button',{name:'MOB · 5',exact:true}).click();assert.equal(await watchCount(),1);assert.deepEqual(await line(),[]);assert.equal(await page.evaluate(()=>window.qaMapProps.mobState.location),null);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({engine,width,continuousGps:true,singleWatcher:true,staleAndRecovery:true,backgroundResume:true,lineUpdates:true,engineSwitch:true,explicitEnd:true,noAutoMob:true,noOverflow:true}));await context.close();
} } finally {await browser.close();}
