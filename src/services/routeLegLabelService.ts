/**
 * 항로 구간(Leg) 배지 텍스트 조합 순수 함수 서비스
 * - 지도에 표시되는 구간 배지의 소요시간(분)과 거리(NM) 온오프 조합을 일관되게 생성합니다.
 */

export interface RouteLegLabelParts {
  durationText: string | null;
  distanceText: string | null;
  combinedText: string;
  isHidden: boolean;
}

export function getRouteLegLabelParts(
  durationMinutes: number,
  distanceNm: number,
  showDuration = true,
  showDistance = true,
  distanceUnit: 'NM' | 'km' = 'NM',
): RouteLegLabelParts {
  const safeMins = Number.isFinite(durationMinutes)
    ? Math.max(0, Math.round(durationMinutes))
    : 0;
  const safeNm = Number.isFinite(distanceNm) ? Math.max(0, distanceNm) : 0;

  const durationText = showDuration ? `${safeMins}분` : null;
  const distanceText = showDistance ? distanceUnit === 'NM'
    ? `${safeNm.toFixed(1)}NM` : `${(safeNm * 1.852).toFixed(1)}km` : null;

  const parts = [durationText, distanceText].filter(
    (item): item is string => item !== null,
  );

  return {
    durationText,
    distanceText,
    combinedText: parts.join(' · '),
    isHidden: parts.length === 0,
  };
}

// Presentation only: route geometry, distances and duration calculations remain untouched.
export const ROUTE_LINE_STYLE={color:'#E8E5D5',width:2.5,outline:'#1f2937',outlineWidth:4.5,outlineOpacity:.4} as const;
export type RouteLabelMode='full'|'compact'|'hidden';
export interface RouteLabelCandidate {id:string;from:{x:number;y:number};to:{x:number;y:number};center:{x:number;y:number};fullWidth:number;compactWidth:number;priority?:boolean}
export function layoutRouteLegLabels(candidates:readonly RouteLabelCandidate[],viewport:{width:number;height:number},previous:ReadonlyMap<string,RouteLabelMode>=new Map()){
 const result=new Map<string,RouteLabelMode>(),occupied:{left:number;right:number;top:number;bottom:number}[]=[];
 const length=(row:RouteLabelCandidate)=>Math.hypot(row.to.x-row.from.x,row.to.y-row.from.y);
 const sorted=[...candidates].sort((a,b)=>Number(!!b.priority)-Number(!!a.priority)||length(b)-length(a)||a.id.localeCompare(b.id));
 for(const row of sorted){let mode:RouteLabelMode='hidden';const old=previous.get(row.id)??'hidden',pixels=length(row);
  if(![row.from.x,row.from.y,row.to.x,row.to.y,row.center.x,row.center.y,row.fullWidth,row.compactWidth].every(Number.isFinite)){result.set(row.id,mode);continue;}
  for(const candidate of ['full','compact'] as const){const width=candidate==='full'?row.fullWidth:row.compactWidth,margin=candidate==='full'?(old==='full'?8:18):(old==='hidden'?14:6);
   if(width<=0||pixels<width+margin)continue;
   const rect={left:row.center.x-width/2-3,right:row.center.x+width/2+3,top:row.center.y-14,bottom:row.center.y+14};
   if(rect.right<0||rect.left>viewport.width||rect.bottom<0||rect.top>viewport.height||occupied.some(other=>rect.left<other.right&&rect.right>other.left&&rect.top<other.bottom&&rect.bottom>other.top))continue;
   mode=candidate;occupied.push(rect);break;
  }
  result.set(row.id,mode);
 }
 return result;
}
export interface RouteLegLabelElement {id:string;from:{lat:number;lng:number};to:{lat:number;lng:number};center:{lat:number;lng:number};element:HTMLElement;priority?:boolean}
export function createRouteLegLabelLayout(rows:RouteLegLabelElement[],project:(point:{lat:number;lng:number})=>{x:number;y:number},container:HTMLElement){
 if(!rows.length)return {update(){},destroy(){}};
 let frame=0,stopped=false,previous=new Map<string,RouteLabelMode>();
 const estimate=(text:string)=>Array.from(text).reduce((sum,ch)=>sum+(ch.charCodeAt(0)>127?11:6.5),10);
 const measured=rows.map(row=>{const full=row.element.querySelector<HTMLElement>('[data-route-label-full]'),compact=row.element.querySelector<HTMLElement>('[data-route-label-compact]');return {...row,full,compact,fullWidth:0,compactWidth:0};});
 const render=()=>{frame=0;if(stopped)return;
  for(const row of measured)if(!row.fullWidth){row.fullWidth=row.full?.getBoundingClientRect().width||estimate(row.full?.textContent??'');row.compactWidth=row.compact?.getBoundingClientRect().width||estimate(row.compact?.textContent??'');}
  const layout=layoutRouteLegLabels(measured.map(row=>({...row,from:project(row.from),to:project(row.to),center:project(row.center)})),{width:container.clientWidth,height:container.clientHeight},previous);
  for(const row of measured){const mode=layout.get(row.id)??'hidden';if(row.element.dataset.routeLabelMode===mode)continue;row.element.dataset.routeLabelMode=mode;row.element.style.visibility='visible';row.element.style.display=mode==='hidden'?'none':'block';if(row.full)row.full.style.display=mode==='full'?'inline-block':'none';if(row.compact){row.compact.style.position=mode==='compact'?'static':'absolute';row.compact.style.visibility=mode==='compact'?'visible':'hidden';}}
  previous=layout;
 };
 const update=()=>{if(!stopped&&!frame)frame=requestAnimationFrame(render);};
 const observer=new ResizeObserver(update);observer.observe(container);update();
 return {update,destroy(){stopped=true;cancelAnimationFrame(frame);observer.disconnect();}};
}
