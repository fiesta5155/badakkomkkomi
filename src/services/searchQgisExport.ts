import {strFromU8,strToU8} from 'fflate';
import {ROUTE_LINE_STYLE} from './routeLegLabelService.ts';

// Presentation companions only: never rewrite the original GeoJSON or records.
type Geometry = 'Polygon'|'LineString'|'Point';
type ExportFeature = {geometry:{type:string;coordinates:unknown};properties:Record<string,unknown>};
const xml=(value:unknown)=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const option=(name:string,value:unknown)=>`<Option name="${xml(name)}" value="${xml(value)}" type="QString"/>`;
const options=(values:Record<string,unknown>)=>'<Option type="Map">'+Object.entries(values).map(([k,v])=>option(k,v)).join('')+'</Option>';
const buoy='<circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24m5.66 0 4.24-4.24m-4.24 9.9 4.24 4.24m-9.9-4.24-4.24 4.24"/><circle cx="12" cy="12" r="4"/>';
const mobSvg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="white" stroke-width="4">'+buoy+'</g><g stroke="#dc2626" stroke-width="2">'+buoy+'</g></svg>';
const rgba=(hex:string,alpha=255)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).concat(alpha).join(',');
function symbol(index:number,geometry:Geometry,role:string,method:string){
 let kind='SimpleFill',type='fill',values:Record<string,unknown>;
 if(geometry==='Polygon'){
  const color=role==='performed_area'?'#64748b':'#1674B8';
  values={color:rgba(color,45),style:'solid',outline_color:rgba(color),outline_style:'solid',outline_width:'.5',outline_width_unit:'MM',joinstyle:'round'};
 }else if(geometry==='LineString'){
  kind='SimpleLine';type='line';
  const color=role==='actual_track'?'#E53935':method==='expanding-square'?ROUTE_LINE_STYLE.color:'#FFD600';
  values={line_color:rgba(color),line_width:role==='actual_track'?'.53':'.5',line_width_unit:'MM',line_style:'solid',use_custom_dash:'0',joinstyle:'round',capstyle:'round'};
 }else if(role==='mob_estimated_position'){
  kind='SvgMarker';type='marker';
  // QGIS supports inline base64 SVGs; no additional image file/path to relocate.
  values={name:'base64:'+btoa(mobSvg),size:'8',size_unit:'MM',angle:'0',horizontal_anchor_point:'1',vertical_anchor_point:'1'};
 }else{
  kind='SimpleMarker';type='marker';values={name:'circle',color:rgba('#FFD600'),outline_color:rgba('#172033'),outline_width:'.2',outline_width_unit:'MM',size:'1.8',size_unit:'MM'};
 }
 return `<symbol name="${index}" type="${type}" alpha="1"><layer class="${kind}" enabled="1" pass="0">${options(values)}</layer></symbol>`;
}
function style(geometry:Geometry,features:ExportFeature[]){
 const rules=new Map<string,{role:string;method:string}>();
 for(const f of features){const role=String(f.properties.feature_role??''),method=String(f.properties.search_method??'');rules.set(JSON.stringify([role,method]),{role,method});}
 const variants=[...rules.values()];
 const ruleXml=variants.map((v,i)=>{
  const filter=[v.role?`"feature_role" = '${v.role.replace(/'/g,"''")}'`:'TRUE',...(v.method?[`"search_method" = '${v.method.replace(/'/g,"''")}'`]:[])].join(' AND ');
  const label=v.role==='actual_track'?'GPS 실제 항적':v.role==='performed_area'?'수행구역':v.role==='mob_estimated_position'?'MOB':geometry==='LineString'?(v.method==='expanding-square'?'확대사각형 경로':'평행선 경로'):geometry==='Point'?'기준점':'수색구역';
  return `<rule symbol="${i}" label="${xml(label)}" filter="${xml(filter)}"/>`;
 }).join('');
 const renderer='<renderer-v2 type="RuleRenderer" symbollevels="0"><rules>'+ruleXml+'</rules><symbols>'+variants.map((v,i)=>symbol(i,geometry,v.role,v.method)).join('')+'</symbols></renderer-v2>';
 const fields=new Set(features.flatMap(f=>Object.keys(f.properties)));
 const first=(names:string[])=>names.filter(n=>fields.has(n)).map(n=>`nullif(to_string("${n}"), '')`);
 const vessel=first(['vessel']),title=first(['plan_name','title']);
 const date=first(['search_date','started_at','created_at']);
 const vesselExpr=vessel.length?`CASE WHEN ${vessel[0]} IS NOT NULL THEN ${vessel[0]} || CASE WHEN right(${vessel[0]},1) = '호' THEN '' ELSE '호' END ELSE '' END`:"''";
 const name=variants.some(v=>v.role==='mob_estimated_position')?"'MOB'":vessel.length?vesselExpr:title.length?`coalesce(${title.join(',')}, '')`:"''";
 const dateExpr=date.length?`coalesce(format_date(to_datetime(coalesce(${date.join(',')})), 'yyyy.MM.dd'), '')`:"''";
 const mob=variants.some(v=>v.role==='mob_estimated_position');
 const expression=mob?"'MOB'":`${name} || CASE WHEN ${dateExpr} != '' THEN '\\n' || ${dateExpr} ELSE '' END`;
 const labels=geometry==='Polygon'||variants.some(v=>v.role==='mob_estimated_position');
 const labeling=labels?`<labeling type="simple"><settings><text-style fieldName="${xml(expression)}" isExpression="1" fontFamily="sans-serif" fontSize="8" fontSizeUnit="Point" textColor="${mob?'255,255,255,255':'0,51,96,255'}" textOpacity="1"><text-buffer bufferDraw="1" bufferSize=".6" bufferSizeUnits="MM" bufferColor="${mob?'127,29,29,255':'255,255,255,220'}" bufferOpacity=".85"/></text-style><text-format wrapChar=""/><placement placement="${geometry==='Polygon'?'1':'0'}" centroidInside="1" fitInPolygonOnly="1" overlapHandling="PreventOverlap" dist="1" distUnits="MM"/><rendering drawLabels="1" displayAll="0" obstacle="1" minFeatureSize="4" unplacedVisibility="0"/></settings></labeling>`:'';
 return {body:renderer+labeling,labels};
}
const crs='<spatialrefsys><proj4>+proj=longlat +datum=WGS84 +no_defs</proj4><srsid>3452</srsid><srid>4326</srid><authid>EPSG:4326</authid><description>WGS 84</description><projectionacronym>longlat</projectionacronym><ellipsoidacronym>EPSG:7030</ellipsoidacronym><geographicflag>true</geographicflag></spatialrefsys>';

/** Adds same-basename QML and a single portable project (mixed geometries reuse the same source file). */
export function withSearchQgisStyles(source:Record<string,Uint8Array>){
 const files={...source},layers:{id:string;name:string;path:string;geometry:Geometry;body:string;labels:boolean}[]=[];
 let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
 const bounds=(value:unknown):void=>{if(!Array.isArray(value))return;if(typeof value[0]==='number'&&typeof value[1]==='number'){west=Math.min(west,value[0]);east=Math.max(east,value[0]);south=Math.min(south,value[1]);north=Math.max(north,value[1]);}else value.forEach(bounds);};
 for(const [path,bytes] of Object.entries(source)){
  if(!path.endsWith('.geojson'))continue;
  const fc=JSON.parse(strFromU8(bytes)) as {features:ExportFeature[]};if(!fc.features.length)continue;
  const groups=new Map<Geometry,ExportFeature[]>();
  for(const f of fc.features){const g=f.geometry.type.replace(/^Multi/,'') as Geometry;if(!['Polygon','LineString','Point'].includes(g))throw Error('지원하지 않는 반출 도형입니다.');if(!groups.has(g))groups.set(g,[]);groups.get(g)!.push(f);bounds(f.geometry.coordinates);}
  let first=true;
  for(const [geometry,features]of groups){
   const presentation=style(geometry,features),stem=path.slice(0,-8),role=String(features[0].properties.feature_role??'');
   const type=geometry==='Polygon'?(role==='performed_area'?'수행구역':'수색구역'):geometry==='LineString'?(role==='actual_track'?'GPS 실제 항적':'계획 경로'):role==='mob_estimated_position'?'MOB 사고 위치':'수색 기준점';
   const parent=path.split('/').at(-2),title=String(features[0].properties.title??features[0].properties.plan_name??parent??'').slice(0,40),name=(title?title+' · ':'')+type;
   layers.push({id:'bada_search_'+String(layers.length+1).padStart(6,'0'),name,path,geometry,...presentation});
   if(first){files[stem+'.qml']=strToU8(`<?xml version="1.0" encoding="UTF-8"?><qgis version="3.34.0" styleCategories="Symbology|Labeling" labelsEnabled="${Number(presentation.labels)}">${presentation.body}</qgis>`);first=false;}
  }
 }
 if(!layers.length)return files;
 // Points and tracks above translucent areas. OGR filters geometry without copying features.
 layers.sort((a,b)=>['Point','LineString','Polygon'].indexOf(a.geometry)-['Point','LineString','Polygon'].indexOf(b.geometry));
 const uri=(l:typeof layers[number])=>'./'+l.path+'|geometrytype='+l.geometry;
 const tree=layers.map(l=>`<layer-tree-layer id="${l.id}" name="${xml(l.name)}" source="${xml(uri(l))}" providerKey="ogr" checked="Qt::Checked" expanded="0"/>`).join('');
 const maplayers=layers.map(l=>`<maplayer type="vector" geometry="${l.geometry==='LineString'?'Line':l.geometry}" labelsEnabled="${Number(l.labels)}" simplifyDrawingHints="0"><id>${l.id}</id><datasource>${xml(uri(l))}</datasource><layername>${xml(l.name)}</layername><srs>${crs}</srs><provider encoding="UTF-8">ogr</provider>${l.body}</maplayer>`).join('');
 const dx=Math.max((east-west)*.05,.0001),dy=Math.max((north-south)*.05,.0001);
 files['수색자료.qgs']=strToU8(`<?xml version="1.0" encoding="UTF-8"?><qgis version="3.34.0" projectname="수색자료"><title>수색자료</title><homePath path=""/><projectCrs>${crs}</projectCrs><layer-tree-group name="수색자료">${tree}</layer-tree-group><mapcanvas><units>degrees</units><extent><xmin>${west-dx}</xmin><ymin>${south-dy}</ymin><xmax>${east+dx}</xmax><ymax>${north+dy}</ymax></extent><destinationsrs>${crs}</destinationsrs></mapcanvas><ProjectViewSettings><DefaultViewExtent xmin="${west-dx}" ymin="${south-dy}" xmax="${east+dx}" ymax="${north+dy}">${crs}</DefaultViewExtent></ProjectViewSettings><projectlayers>${maplayers}</projectlayers><properties><Paths><Absolute type="bool">false</Absolute></Paths></properties></qgis>`);
 return files;
}
