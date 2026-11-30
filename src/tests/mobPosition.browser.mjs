// Stage 2: real Leaflet and synthetic Kakao, GPS/Firebase doubles; no production writes.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { fixture, service, loadMapViewFixture } from './mapWorkspaceFixtures.mjs';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin=process.env.QA_ORIGIN??'http://127.0.0.1:5186',mapView=await loadMapViewFixture(origin);
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true});
try { for(const engine of ['leaflet','kakao']) for(const width of [320,390,1280]) {
 const context=await browser.newContext({viewport:{width,height:844},hasTouch:width<600,serviceWorkers:'block'}),page=await context.newPage(),errors=[];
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
 let acceptEnd=true;page.removeAllListeners('dialog');page.on('dialog',d=>acceptEnd?d.accept():d.dismiss());
 const clickMap=async(lat,lng)=>page.evaluate(({lat,lng})=>{
   if(window.qaEngine==='leaflet')window.qaLeafletMap.fire('click',{latlng:{lat,lng},originalEvent:new MouseEvent('click')});
   else window.qaKakaoMap.qaListeners.click({latLng:{getLat:()=>lat,getLng:()=>lng}});
 },{lat,lng});
 const markers=()=>page.evaluate(()=>{
   const output=[];if(window.qaEngine==='leaflet'){window.qaLeafletMap.eachLayer(l=>{const html=l.options?.icon?.options?.html;if(html?.includes('data-mob-marker'))output.push({kind:html.match(/data-mob-marker="([^"]+)"/)[1],lat:l.getLatLng().lat,lng:l.getLatLng().lng});});}
   else for(const o of window.qaOverlays){if(!o.map)continue;const el=o.options.content?.matches?.('[data-mob-marker]')?o.options.content:o.options.content?.querySelector?.('[data-mob-marker]');if(el)output.push({kind:el.dataset.mobMarker,lat:o.options.position.getLat(),lng:o.options.position.getLng()});}
   return output;
 });
 await page.getByRole('button',{name:'수색지원',exact:true}).click();await page.getByRole('button',{name:'MOB · 5',exact:true}).click();
 await page.evaluate(()=>window.qaGps[0].fail({code:1}));await page.getByRole('button',{name:'MOB 위치 지정',exact:true}).waitFor();assert.deepEqual(await markers(),[]);
 await clickMap(34,128);assert.equal(await page.evaluate(()=>window.qaMapProps.mobState.location),null);
 const first={lat:34.812345678901,lng:128.612345678901},second={lat:34.845678912345,lng:128.645678912345};
 await page.getByRole('button',{name:'MOB 위치 지정',exact:true}).click();assert.equal(await page.getByRole('button',{name:'위치 확정',exact:true}).isDisabled(),true);
 assert.equal(await page.getByRole('group',{name:'바다수첩 기능'}).getByRole('button').first().isDisabled(),true);
 if(engine==='leaflet'&&width===390){await page.touchscreen.tap(180,440);await page.waitForFunction(()=>!!window.qaMapProps.mobState.draft);assert.equal(await page.evaluate(()=>window.qaMapProps.mobState.location),null);}
 await clickMap(first.lat,first.lng);await page.waitForFunction(()=>!!window.qaMapProps.mobState.draft);assert.equal(await page.evaluate(()=>window.qaMapProps.mobState.location),null);
 assert.deepEqual(await markers(),[{kind:'temporary',...first}]);await page.clock.fastForward(1000);await page.getByRole('button',{name:'위치 확정',exact:true}).click();
 await page.waitForFunction(()=>!!window.qaMapProps.mobState.location);const confirmed=await page.evaluate(()=>window.qaMapProps.mobState.location);assert.equal(confirmed.lat,first.lat);assert.equal(confirmed.lng,first.lng);assert.ok(confirmed.timestamp);
 assert.deepEqual(await markers(),[{kind:'confirmed',...first}]);
 await clickMap(second.lat,second.lng);assert.deepEqual(await page.evaluate(()=>window.qaMapProps.mobState.location),confirmed);
 await page.getByRole('button',{name:'위치 수정',exact:true}).click();await clickMap(second.lat,second.lng);await page.waitForFunction(()=>!!window.qaMapProps.mobState.draft);
 assert.deepEqual(await page.evaluate(()=>window.qaMapProps.mobState.location),confirmed);assert.equal((await markers()).length,2);
 await page.getByRole('button',{name:'취소',exact:true}).click();assert.deepEqual(await page.evaluate(()=>window.qaMapProps.mobState.location),confirmed);assert.equal((await markers()).length,1);
 await page.getByRole('button',{name:'위치 수정',exact:true}).click();await clickMap(second.lat,second.lng);await page.waitForFunction(()=>!!window.qaMapProps.mobState.draft);
 // Replace the real canvas while keeping App and its MOB store mounted.
 await page.evaluate(()=>{window.qaEngine=window.qaEngine==='leaflet'?'kakao':'leaflet';window.qaMapProps.onMapFocusChange(true);});
 await page.waitForTimeout(100);await page.evaluate(()=>window.qaMapProps.onMapFocusChange(false));
 assert.deepEqual(await page.evaluate(()=>window.qaMapProps.mobState.location),confirmed);assert.equal(await page.evaluate(()=>window.qaMapProps.mobState.draft.lat),second.lat);assert.equal((await markers()).length,2);
 acceptEnd=false;await page.getByRole('button',{name:'MOB 종료'}).click();assert.equal(await page.evaluate(()=>window.qaMapProps.mobState.selecting),true);assert.deepEqual(await page.evaluate(()=>window.qaMapProps.mobState.location),confirmed);
 await page.getByRole('button',{name:'위치 확정',exact:true}).click();await page.waitForFunction(()=>window.qaMapProps.mobState.location.lat>34.84);assert.deepEqual(await markers(),[{kind:'confirmed',...second}]);
 const final=await page.evaluate(()=>window.qaMapProps.mobState.location);
 await page.evaluate(()=>{if(window.qaEngine==='leaflet'){window.qaLeafletMap.panTo([34.86,128.66]);window.qaLeafletMap.setZoom(13);}else{window.qaKakaoMap.setLevel(6);window.qaKakaoMap.qaListeners.idle?.();}});assert.deepEqual(await page.evaluate(()=>window.qaMapProps.mobState.location),final);
 const move=async screen=>page.evaluate(screen=>{history.pushState({},'', '?screen='+screen);dispatchEvent(new PopStateEvent('popstate'));},screen);
 await move('navigation');await page.waitForTimeout(30);await move('notebook');await page.getByRole('button',{name:'위치 수정',exact:true}).waitFor();assert.deepEqual(await page.evaluate(()=>window.qaMapProps.mobState.location),final);
 assert.equal(await page.evaluate(()=>window.qaGps.length),1,'position editing never requests/copies GPS');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:'.dev/docs/mob-stage2/'+engine+'-'+width+'.png'});
 acceptEnd=true;await page.getByRole('button',{name:'MOB 종료'}).click();await page.getByRole('button',{name:'수색지원',exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.qaMapProps.mobState.location),null);assert.deepEqual(await markers(),[]);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({engine,width,explicitMapSelection:true,precisionPreserved:true,confirmAndCancel:true,exitConfirmation:true,engineSwitch:true,screenReturn:true,gpsIndependent:true,noOverflow:true}));await context.close();
} } finally {await browser.close();}
