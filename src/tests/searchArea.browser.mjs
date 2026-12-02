// Search-area editor: real Leaflet, synthetic Kakao/GPS/Firebase; no production writes.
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
 const state=()=>page.evaluate(()=>window.qaMapProps.searchArea?.getSnapshot());
 const mapClick=(lat,lng)=>page.evaluate(({lat,lng})=>{if(window.qaEngine==='leaflet')window.qaLeafletMap.fire('click',{latlng:{lat,lng},originalEvent:new MouseEvent('click')});else window.qaKakaoMap.qaListeners.click({latLng:{getLat:()=>lat,getLng:()=>lng}});},{lat,lng});
 const mapCenter=()=>page.evaluate(()=>{const m=window.qaEngine==='leaflet'?window.qaLeafletMap:window.qaKakaoMap,c=m.getCenter();return{lat:typeof c.getLat==='function'?c.getLat():c.lat,lng:typeof c.getLng==='function'?c.getLng():c.lng};});
 const isDraggable=()=>page.evaluate(()=>window.qaEngine==='leaflet'?window.qaLeafletMap.dragging.enabled():window.qaKakaoMap.getDraggable());
 const handle=id=>page.locator(`[data-search-action="${id}"]`);
 const drag=async(id,dx,dy,touch=false)=>{
   const box=await handle(id).boundingBox();assert.ok(box);const x=box.x+box.width/2,y=box.y+box.height/2,centerBefore=await mapCenter();
   const session=touch?await context.newCDPSession(page):null;
   if(session)await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});else{await page.mouse.move(x,y);await page.mouse.down();}
   assert.equal(await isDraggable(),false,'shape/handle drag must lock map');
   for(let i=1;i<=5;i++){if(session)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/5,y:y+dy*i/5}]});else await page.mouse.move(x+dx*i/5,y+dy*i/5);await page.waitForTimeout(20);}
   const preview=await page.evaluate(()=>window.qaMapProps.searchArea.getPreview());assert.ok(preview);assert.equal(await page.getByRole('button',{name:'구역 확정',exact:true}).isEnabled(),false);
   if(session){await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await session.detach();}else await page.mouse.up();
   await page.waitForTimeout(50);assert.equal(await isDraggable(),true);
   const shift=await page.evaluate(before=>{const m=window.qaEngine==='leaflet'?window.qaLeafletMap:window.qaKakaoMap;if(window.qaEngine==='leaflet'){const a=m.project(before),b=m.project(m.getCenter());return a.distanceTo(b);}const p=m.getProjection().containerPointFromCoords({getLat:()=>before.lat,getLng:()=>before.lng});const r=m.el.getBoundingClientRect();return Math.hypot(p.x-r.width/2,p.y-r.height/2);},centerBefore);
   assert.ok(shift<1,'map must stay within subpixel layout rounding while dragging');return preview;
 };
 await page.getByRole('button',{name:'수색지원',exact:true}).click();await page.getByRole('region',{name:'수색 방식 선택'}).waitFor();assert.equal(await page.evaluate(()=>window.qaGps.length),0);
 await page.clock.fastForward(5100);await page.getByRole('button',{name:'수색지원',exact:true}).waitFor();await page.getByRole('region',{name:'수색 방식 선택'}).waitFor();
 assert.equal(await page.getByRole('region',{name:'수색 방식 선택'}).getByRole('button',{name:/MOB/}).count(),0);await page.screenshot({path:'.dev/docs/search-area-stage4-1/'+engine+'-'+width+'-menu.png'});
 await page.getByRole('region',{name:'수색 방식 선택'}).getByRole('button',{name:'닫기',exact:true}).click();await page.getByRole('button',{name:'수색지원',exact:true}).click();
 await page.getByRole('button',{name:'평행선 수색',exact:true}).click();assert.equal(await page.getByRole('button',{name:'MOB · 5',exact:true}).count(),0);await page.getByText('지도를 눌러 수색 중심을 선택하세요').waitFor();
 await mapClick(34.815,128.545);assert.equal((await state()).anchor,null);assert.equal((await state()).draft.widthM,1852);await mapClick(34.825,128.559);await page.waitForFunction(()=>!!window.qaMapProps.searchArea.getSnapshot().draft);await page.waitForTimeout(150);
 assert.equal(await page.getByRole('button',{name:'구역 확정',exact:true}).isEnabled(),true);await page.getByText('좌표 · 구역 정보',{exact:true}).click();
 for(const [id,dx,dy]of [[0,-8,-8],[1,8,-8],[2,8,8],[3,-8,8]])await drag(id,dx,dy,width<600&&id===2);
 const beforeMove=(await state()).draft;const preview=await drag('move',16,18);assert.notDeepEqual(preview.center,beforeMove.center);assert.deepEqual((await state()).draft.center,preview.center);
 await drag('rotate',30,14);assert.ok((await state()).draft.rotationDeg>0);
 await page.screenshot({path:'.dev/docs/search-area-stage4-1/'+engine+'-'+width+'-editing.png'});
 const zoomBefore=(await state()).draft;await page.evaluate(()=>{if(window.qaEngine==='leaflet')window.qaLeafletMap.setZoom(window.qaLeafletMap.getZoom()+1,{animate:false});else window.qaKakaoMap.setLevel(window.qaKakaoMap.getLevel()-1);});await page.waitForTimeout(100);assert.deepEqual((await state()).draft,zoomBefore);
 await page.evaluate(()=>{if(window.qaEngine==='leaflet')window.qaLeafletMap.setZoom(window.qaLeafletMap.getZoom()-1,{animate:false});else window.qaKakaoMap.setLevel(window.qaKakaoMap.getLevel()+1);});
 await page.getByRole('button',{name:'구역 확정',exact:true}).click();const saved=(await state()).confirmed;assert.equal(saved.confirmed,true);assert.equal(await handle('move').evaluate(el=>getComputedStyle(el).pointerEvents),'none');
 await page.mouse.move(80,620);await page.mouse.down();await page.mouse.move(100,635,{steps:4});await page.mouse.up();assert.deepEqual((await state()).confirmed,saved,'ordinary map drag cannot change locked geography');
 await page.getByRole('button',{name:'수색지원',exact:true}).click();await page.getByRole('button',{name:'수정',exact:true}).click();await page.getByRole('button',{name:'수색지원',exact:true}).waitFor();await drag('move',-12,-12);await page.getByRole('button',{name:'편집 취소',exact:true}).click();assert.deepEqual((await state()).confirmed,saved);
 await page.getByRole('button',{name:'수정',exact:true}).click();await page.getByRole('button',{name:'다시 지정',exact:true}).click();assert.equal((await state()).draft,null);assert.equal(await page.getByRole('button',{name:'구역 확정',exact:true}).isEnabled(),false);await page.getByRole('button',{name:'편집 취소',exact:true}).click();assert.deepEqual((await state()).confirmed,saved);
 await page.getByRole('button',{name:'수정',exact:true}).click();const switching=(await state()).draft;
 await page.evaluate(()=>{window.qaEngine=window.qaEngine==='leaflet'?'kakao':'leaflet';window.qaMapProps.onMapFocusChange(true);});await page.waitForTimeout(100);await page.evaluate(()=>window.qaMapProps.onMapFocusChange(false));await page.getByLabel('수색구역 편집 지도').waitFor();await page.waitForTimeout(100);assert.deepEqual((await state()).draft,switching);await drag('move',8,10);await page.getByRole('button',{name:'편집 취소',exact:true}).click();
 await page.getByRole('button',{name:'수색지원',exact:true}).click();await page.getByRole('button',{name:'확대사각형 수색',exact:true}).click();await mapClick(34.82,128.552);await page.waitForFunction(()=>window.qaMapProps.searchArea.getSnapshot().draft?.method==='expanding-square');await page.waitForTimeout(150);
 const square=(await state()).draft;await drag(2,20,20,width<600);const expanded=(await state()).draft;assert.equal(expanded.widthM,expanded.heightM);assert.deepEqual(expanded.referencePoint,square.referencePoint);assert.ok(expanded.widthM>square.widthM);await drag('rotate',22,10);await drag('move',10,12);await page.getByRole('button',{name:'구역 확정',exact:true}).click();const squareSaved=(await state()).confirmed;
 await page.getByRole('button',{name:'수정',exact:true}).click();await drag('move',-10,0);
 await page.evaluate(()=>{history.pushState({},'','?screen=navigation');dispatchEvent(new PopStateEvent('popstate'));});await page.waitForTimeout(40);await page.evaluate(()=>{history.pushState({},'','?screen=notebook');dispatchEvent(new PopStateEvent('popstate'));});await page.getByRole('region',{name:'수색구역 설정'}).waitFor();assert.equal((await state()).editing,false);assert.deepEqual((await state()).confirmed,squareSaved);
 await page.getByRole('button',{name:'수정',exact:true}).click();await page.getByRole('button',{name:'수색지원',exact:true}).click();await page.getByRole('button',{name:'MOB · 5',exact:true}).click();await page.getByRole('button',{name:'MOB 활성',exact:true}).waitFor();assert.equal((await state()).editing,false);assert.deepEqual((await state()).confirmed,squareSaved);assert.equal(await page.getByRole('region',{name:'수색 방식 선택'}).count(),0);assert.equal(await page.evaluate(()=>window.qaGps.length),1);
 await page.getByRole('button',{name:'MOB 종료'}).click();await page.getByRole('button',{name:'수색지원',exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);
 await page.screenshot({path:'.dev/docs/search-area-stage4-1/'+engine+'-'+width+'.png'});
 console.log(JSON.stringify({engine,width,menuSurvivesExpiry:true,parallel:true,allCorners:true,squareRatio:true,moveAndRotate:true,dragLocksMap:true,touch:width<600,confirmCancel:true,engineSwitch:true,screenReturn:true,mobExclusive:true,noOverflow:true}));await context.close();
} } finally {await browser.close();}
