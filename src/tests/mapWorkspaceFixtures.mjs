// Synthetic Firebase and Kakao fixtures; Leaflet and application components remain real.
export let fixture = `
import React from '/node_modules/.vite/deps/react.js';
import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
import '/src/index.css';
import {App} from '/src/App.tsx';
import {FirebaseAuthContext} from '/src/hooks/useFirebaseAuth.ts';
const vertex=(a,b)=>({latDms:{degrees:34,minutes:a,seconds:0,hemisphere:'N'},lngDms:{degrees:128,minutes:b,seconds:0,hemisphere:'E'},lat:34+a/60,lng:128+b/60});
const make=(id,number,b,start='2026-11-19',end='2026-11-19')=>({id,permitNumber:'통영양식 제'+number+'호',target:'미역',sourceCrs:'EPSG:4326',vertices:[vertex(48,b),vertex(48,b+1),vertex(49,b+1),vertex(49,b)],startDate:start,endDate:end,notes:'',schemaVersion:1,authorUid:'owner',authorName:'범진',revision:1});
window.qaFixtures=[make('p1',1531,32),make('p2',1532,34),make('p3',1533,36),make('expired',1534,38,'2026-11-01','2026-11-18'),make('future',1535,40,'2026-11-20','2026-11-20')];
window.qaPermitSubscriptions=0;window.qaCamera=[];window.qaShapes=[];window.qaOverlays=[];
const none=async()=>{};
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(FirebaseAuthContext.Provider,{value:{status:'ready',user:{uid:'owner'},profile:{uid:'owner',realName:'범진'},error:'',busy:false,editingName:false,login:none,logout:none,retryProfile:none,saveName:none,editName:none,cancelEditName:none}},React.createElement(App)));
`;
export const service = `
export function subscribePermits(db,next){window.qaPermitSubscriptions++;window.qaEmit=records=>next(records,false);queueMicrotask(()=>next([],false));return()=>{window.qaEmit=undefined;};}
export function subscribeInvestigations(db,vessel,month,next){queueMicrotask(()=>next([],false));return()=>{};}
export const savePermit=async()=>{throw new Error('No writes in map QA');};
export const deletePermit=savePermit,addInvestigations=savePermit,updateInvestigation=savePermit,deleteInvestigation=savePermit;
`;
export const mapView = `
import React from '/node_modules/.vite/deps/react.js';
import L from '/node_modules/.vite/deps/leaflet.js';
const leafletStyles = document.createElement('link');
leafletStyles.rel = 'stylesheet'; leafletStyles.href = '/node_modules/leaflet/dist/leaflet.css'; document.head.append(leafletStyles);
import {LegacyLeafletCanvas} from '/src/components/map/LegacyLeafletCanvas.tsx';
import {KakaoMapCanvas} from '/src/components/map/KakaoMapCanvas.tsx';
const fit=L.Map.prototype.qaOriginalFitBounds??L.Map.prototype.fitBounds;L.Map.prototype.qaOriginalFitBounds=fit;
L.Map.prototype.fitBounds=function(...args){window.qaCamera.push('fitBounds');return fit.apply(this,args);};
const markerAdd=L.Marker.prototype.onAdd;
const mapInitialize=L.Map.prototype.initialize;
L.Map.prototype.initialize=function(...args){mapInitialize.apply(this,args);window.qaLeafletMap=this;};
L.Marker.prototype.onAdd=function(map){
  window.qaLeafletMap=map;
  if(this.options.icon?.options.className==='reference-map-point') (window.qaReferenceMarkers??=[]).push(this);
  return markerAdd.call(this,map);
};
class LatLng{constructor(lat,lng){this.lat=lat;this.lng=lng;}getLat(){return this.lat;}getLng(){return this.lng;}}
class Bounds{constructor(){this.points=[];}extend(p){this.points.push(p);}}
class Map{
 constructor(el,o){this.el=el;this.center=o.center;this.level=o.level;this.draggable=true;this.zoomable=true;window.qaKakaoMap=this;}
 getCenter(){return this.center;}setCenter(p){this.center=p;this.qaListeners?.bounds_changed?.();}
 getLevel(){return this.level;}setLevel(v){this.level=v;this.qaListeners?.zoom_changed?.();this.qaListeners?.bounds_changed?.();}
 setBounds(b,top=0,right=0,bottom=0,left=0){window.qaCamera.push('setBounds');const r=this.el.getBoundingClientRect(),pts=b.points.map(p=>L.CRS.EPSG3857.latLngToPoint(L.latLng(p.getLat(),p.getLng()),18));const min=L.point(Math.min(...pts.map(p=>p.x)),Math.min(...pts.map(p=>p.y))),max=L.point(Math.max(...pts.map(p=>p.x)),Math.max(...pts.map(p=>p.y)));const scale=Math.max((max.x-min.x)/Math.max(1,r.width-left-right),(max.y-min.y)/Math.max(1,r.height-top-bottom));const z=Math.min(17,18-Math.ceil(Math.log2(scale)));this.level=19-z;const p=L.CRS.EPSG3857.pointToLatLng(min.add(max).divideBy(2).add(L.point((right-left)/2,(bottom-top)/2).multiplyBy(2**(18-z))),18);this.center=new LatLng(p.lat,p.lng);this.qaListeners?.bounds_changed?.();}
 getProjection(){const map=this;return{containerPointFromCoords(p){const r=map.el.getBoundingClientRect(),z=19-map.level,c=L.CRS.EPSG3857.latLngToPoint(L.latLng(map.center.lat,map.center.lng),z),q=L.CRS.EPSG3857.latLngToPoint(L.latLng(p.getLat(),p.getLng()),z);return{x:q.x-c.x+r.width/2,y:q.y-c.y+r.height/2};},coordsFromContainerPoint(p){const r=map.el.getBoundingClientRect(),z=19-map.level,c=L.CRS.EPSG3857.latLngToPoint(L.latLng(map.center.lat,map.center.lng),z),q=L.CRS.EPSG3857.pointToLatLng(c.add([p.x-r.width/2,p.y-r.height/2]),z);return new LatLng(q.lat,q.lng);}};}
 setDraggable(v){this.draggable=v;}getDraggable(){return this.draggable;}setZoomable(v){this.zoomable=v;}getZoomable(){return this.zoomable;}
 relayout(){}setMapTypeId(){}addOverlayMapTypeId(){}removeOverlayMapTypeId(){}
}
class Shape{constructor(o){this.options=o;this.map=o.map;window.qaShapes.push(this);}setMap(m){this.map=m;}setPath(path){this.options.path=path;this.qaPathUpdates=(this.qaPathUpdates??0)+1;}setOptions(o){Object.assign(this.options,o);}setPosition(center){this.options.center=center;}setRadius(radius){this.options.radius=radius;}}
class Overlay{constructor(o){this.options=o;this.map=o.map;window.qaOverlays.push(this);}setMap(m){this.map=m;}getPosition(){return this.options.position;}setPosition(p){this.options.position=p;}}
const sdk={LatLng,LatLngBounds:Bounds,Map,Point:class{constructor(x,y){this.x=x;this.y=y;}},Polygon:Shape,Polyline:Shape,Circle:Shape,CustomOverlay:Overlay,MapTypeId:{ROADMAP:1,SKYVIEW:2,HYBRID:3},event:{addListener(target,name,fn){const events=(target.qaEventSets??={});(events[name]??=new Set()).add(fn);(target.qaListeners??={})[name]=(...args)=>events[name].forEach(listener=>listener(...args));},removeListener(target,name,fn){if(fn)target.qaEventSets?.[name]?.delete(fn);else{delete target.qaListeners?.[name];delete target.qaEventSets?.[name];}},preventMap(){}}};
const viewport={lat:34.8195,lng:128.552,zoom:11},overlays=[];
export function MapView(props){window.qaMapProps=props;const Canvas=window.qaEngine==='kakao'?KakaoMapCanvas:LegacyLeafletCanvas;return React.createElement('div',{style:{height:'100dvh'}},React.createElement(Canvas,{...props,kakaoMaps:sdk,baseMapType:'roadmap',overlayMapTypes:overlays,viewport,onViewportChange:()=>{},zoomStepTrigger:null,onMapClickForRoadview:()=>{}}));}
`;

export async function readBrowserFixtureSource(url) {
  for(let attempt=0;attempt<3;attempt++)try{const response=await fetch(url,{headers:{Connection:'close'}});if(!response.ok)throw Error(`Fixture HTTP ${response.status}: ${url}`);return await response.text();}catch(error){if(error?.cause?.code!=='ECONNRESET'||attempt===2)throw error;await new Promise(resolve=>setTimeout(resolve,100));}
}
export async function loadMapViewFixture(origin) {
  const [appSource,mainSource] = await Promise.all(['/src/App.tsx','/src/main.tsx'].map(path => readBrowserFixtureSource(origin+path)));
  const reactModule = appSource.match(/["']([^"']*\/react\.js[^"']*)["']/)?.[1];
  const domModule = mainSource.match(/["']([^"']*\/react-dom_client\.js[^"']*)["']/)?.[1];
  if (!reactModule || !domModule) throw Error('Vite React module URL not found');
  // Use exactly the application's optimized instances, including its cache directory/query.
  // Separate Vite servers/cache generations otherwise create an invalid-hook-call in QA.
  fixture = fixture.replace('/node_modules/.vite/deps/react.js',reactModule).replace('/node_modules/.vite/deps/react-dom_client.js',domModule);
  const canvas = await readBrowserFixtureSource(origin + '/src/components/map/LegacyLeafletCanvas.tsx');
  const leafletModule = canvas.match(/["']([^"']*\/leaflet\.js[^"']*)["']/)?.[1];
  if (!leafletModule) throw Error('Vite Leaflet module URL not found');
  // Instrument the same optimized module instance as the real canvas, including Vite's query.
  return mapView.replace('/node_modules/.vite/deps/leaflet.js',leafletModule).replace('/node_modules/.vite/deps/react.js',reactModule);
}
