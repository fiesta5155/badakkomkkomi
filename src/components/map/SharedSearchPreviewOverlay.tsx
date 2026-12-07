import {Users} from 'lucide-react';
import {useEffect,useRef} from 'react';
import type {SharedSearchHistory} from '../../services/sharedSearchHistoryModel';
import type {SearchAreaMapAdapter} from './SearchAreaOverlay';
import {layoutHistoryLabels,type SearchHistoryRenderable} from '../../services/searchHistory';
import {consumeSearchMapFocus} from '../../services/searchMapFocus';

// A disposable view of the shared snapshot; never restores or saves a plan.
export function SharedSearchPreviewOverlay({preview,adapter,historyItems=[]}:{preview:SharedSearchHistory;adapter:SearchAreaMapAdapter;historyItems?:readonly SearchHistoryRenderable[]}){
 const root=useRef<SVGSVGElement>(null);
 const represented=historyItems.some(item=>'sharedIds'in item&&item.sharedIds?.includes(preview.id));
 const date=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit'}).format(new Date(preview.sourceType==='gps_session'?preview.startedAt!:preview.planSavedAt)).replaceAll(' ','').replace(/\.$/,'');
 useEffect(()=>{if(adapter.fitRectangle)consumeSearchMapFocus(preview,()=>adapter.fitRectangle!(preview.vertices));},[preview,adapter]);
 useEffect(()=>{
  const item={storage:'shared' as const,id:'shared-preview:'+preview.id,vertices:preview.vertices,center:preview.center,label:preview.vessel+'호\n'+date,planOnly:true};
  const draw=()=>{const svg=root.current;if(!svg)return;const points=preview.vertices.map(adapter.project),box=svg.getBoundingClientRect();svg.querySelector('polygon')?.setAttribute('points',points.map(p=>p.x+','+p.y).join(' '));const label=layoutHistoryLabels(represented?historyItems:[...historyItems,item],adapter.project,box.width,box.height,row=>row===item?{width:90,height:38}:undefined).find(row=>row.id===item.id),group=svg.querySelector('g');if(group){group.style.display=label?'':'none';if(label)group.setAttribute('transform',`translate(${label.x+label.width/2} ${label.y+label.height/2})`);}};
  const stop=adapter.subscribe(draw);draw();return stop;
 },[preview,adapter,historyItems,date,represented]);
 return <svg ref={root} aria-label="공용 공유본 지도 미리보기" className="pointer-events-none absolute inset-0 z-[900] h-full w-full" data-shared-search-preview>
  {!represented&&<><polygon fill="#93c5fd" fillOpacity=".18" stroke="#2563eb" strokeWidth="2" strokeDasharray="6 4"/>
  <g><rect x="-45" y="-19" width="90" height="38" rx="6" fill="#003360" fillOpacity=".82"/><Users x={-23} y={-13} width={11} height={11} stroke="white" strokeWidth={2} data-history-storage="shared"/><text textAnchor="middle" fill="white"><tspan x="8" y="-4" fontSize="11" fontWeight="700">{preview.vessel}호</tspan><tspan x="0" y="11" fontSize="10">{date}</tspan></text></g></>}
 </svg>;
}
