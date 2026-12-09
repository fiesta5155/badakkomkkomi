// Planned search tracks: real Leaflet, synthetic Kakao/GPS/Firebase; no production writes.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { fixture, service, loadMapViewFixture } from './mapWorkspaceFixtures.mjs';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin=process.env.QA_ORIGIN??'http://127.0.0.1:5186',mapView=await loadMapViewFixture(origin);
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true});
try { for(const engine of (process.env.QA_ENGINE ? [process.env.QA_ENGINE] : ['leaflet','kakao'])) for(const width of (process.env.QA_WIDTH ? [Number(process.env.QA_WIDTH)] : [320,390,1280])) {
 const context=await browser.newContext({viewport:{width,height:844},hasTouch:width<600,serviceWorkers:'block'}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error('Browser error:',e.stack);});page.on('dialog',d=>d.accept());

 await page.addInitScript(engine=>{
   window.qaEngine=engine;window.qaGps=[];
   Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(ok,fail,options){window.qaGps.push({ok,fail,options});},watchPosition(ok,fail,options){const watches=window.qaWatches??=[];const id=watches.length;watches.push({ok,fail,options,active:true});return id;},clearWatch(id){window.qaWatches[id].active=false;}}});
 },engine);
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.fallback():r.abort());
 await page.route('**/src/main.tsx*',r=>r.fulfill({contentType:'application/javascript',body:fixture}));
 await page.route('**/src/components/MapView.tsx*',r=>r.fulfill({contentType:'application/javascript',body:mapView}));
 await page.route('**/src/services/activityPermitService.ts*',r=>r.fulfill({contentType:'application/javascript',body:service}));
 await page.route('**/src/services/firebaseClient.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export const getFirebaseClient=()=>({db:{},auth:{currentUser:{uid:"owner"}}});export const firebaseConfigurationError="";'}));
 await page.route('**/src/services/calendarFirestoreService.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export function subscribeCalendar(db,v,m,next){queueMicrotask(()=>next([],false));return()=>{};}export function subscribeCalendarAdmin(db,u,next){queueMicrotask(()=>next(false));return()=>{};}export const saveSharedEntry=async()=>{throw Error("No writes");};export const deleteSharedEntry=saveSharedEntry;'}));
 await page.route('**/src/services/announcementService.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export function subscribeAnnouncementAdmin(db,u,next){queueMicrotask(()=>next(false));return()=>{};}export function subscribeAnnouncements(db,a,next){queueMicrotask(()=>next([],false));return()=>{};}export const saveAnnouncement=()=>{},deleteAnnouncement=()=>{};'}));
 await page.route('**/src/services/rockDockingService.ts*',r=>r.fulfill({contentType:'application/javascript',body:'export function subscribeRockPoints(db,next){queueMicrotask(()=>next([],false));return()=>{};}export function subscribeRockIslands(db,next){queueMicrotask(()=>next([],false));return()=>{};}'}));

 console.log('Starting '+engine);
 await page.goto(origin+'/?screen=notebook',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.qaMapProps);

 await page.getByRole('button',{name:'수색지원',exact:true}).click();await page.getByRole('button',{name:'평행선 수색',exact:true}).click();await page.waitForFunction(()=>!!window.qaMapProps.searchArea);
 const styles=()=>page.evaluate(()=>{if(window.qaEngine==='leaflet')return Object.values(window.qaLeafletMap._layers).filter(l=>['search-planned-track','search-planned-outline'].includes(l.options?.className)).map(l=>({kind:l.options.className.endsWith('outline')?'outline':'track',color:l.options.color,width:l.options.weight,dash:l.options.dashArray,cap:l.options.lineCap,join:l.options.lineJoin,count:l.getLatLngs().length}));const overlay=window.qaOverlays.find(o=>o.map&&o.options.content?.dataset?.searchLayer==='planned');return [...overlay.options.content.querySelectorAll('polyline')].map(l=>({kind:l.dataset.searchPlanned,color:l.getAttribute('stroke'),width:Number(l.getAttribute('stroke-width')),dash:l.getAttribute('stroke-dasharray'),cap:l.getAttribute('stroke-linecap'),join:l.getAttribute('stroke-linejoin'),count:l.getAttribute('points').split(' ').length}));});
 for(const method of ['parallel','expanding-square']){await page.evaluate(method=>{const c=window.qaMapProps.searchArea;c.start(method);c.select(34.82,128.55);if(method==='parallel')c.select(34.83,128.56);c.updateInputs({spacingNm:'.1',directionDeg:'0',speedKn:'5'});c.confirm();window.qaSavedPath=structuredClone(c.getTrack().plan);},method);
 for(const restore of [false,true]){if(restore)await page.evaluate(()=>window.qaMapProps.searchArea.restore(window.qaSavedPath,{focus:false}));for(const zoom of [12,15]){await page.evaluate(({engine,zoom})=>{if(engine==='leaflet')window.qaLeafletMap.setZoom(zoom,{animate:false});else{window.qaKakaoMap.setLevel(19-zoom);window.qaKakaoMap.qaListeners.idle?.();}},{engine,zoom});await page.waitForTimeout(80);const lines=await styles();assert.equal(lines.length,2);for(const line of lines){assert.equal(line.color,line.kind==='track'?'#E8E5D5':'#000000');assert.equal(line.width,line.kind==='track'?3:5);assert.equal(line.dash,'none');assert.equal(line.cap,'round');assert.equal(line.join,'round');assert.ok(line.count>1);}}}}
 assert.deepEqual(errors,[]);console.log(JSON.stringify({engine,width,newAndRestoredBothMethods:true,solidIvory3pxBlack5px:true,zoomStable:true}));await context.close();}}finally{await browser.close();}
