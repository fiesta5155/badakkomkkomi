import {ROUTE_LINE_STYLE} from '../../services/routeLegLabelService.ts';
import type {SearchGpsRecorder} from '../../services/searchGpsRecorder';
// Native engine layers share this order. No actual GPS track is created here.
import type {SearchAreaController} from '../../services/searchAreaState';
import type {SearchCoordinate,SearchPlan} from '../../services/searchAreaGeometry';
export const SEARCH_MAP_LAYERS={area:410,planned:420,actualGps:430,mob:440} as const;
// Kakao's existing reference-point overlays start at 140 (rock points 230,
// warnings 380, own GPS 1000). Keep the same relative order BELOW them.
export const KAKAO_SEARCH_MAP_LAYERS={area:100,planned:110,actualGps:120} as const;
export const SEARCH_TRACK_STYLE={color:'#FFD600',outline:'#172033',width:3,outlineWidth:6,dash:'8 6'} as const;
export const searchTrackColor=(method:SearchPlan['method']|undefined)=>method==='expanding-square'?ROUTE_LINE_STYLE.color:SEARCH_TRACK_STYLE.color;
export const FUTURE_SEARCH_GPS_STYLE={color:'#E53935',width:2,layer:SEARCH_MAP_LAYERS.actualGps,kakaoLayer:KAKAO_SEARCH_MAP_LAYERS.actualGps} as const;
export function bindSearchMapLayers(controller:SearchAreaController,areaChanged:(plan:SearchPlan|null,editing:boolean)=>void,pathChanged:(path:readonly SearchCoordinate[],color:string)=>void,gps?:SearchGpsRecorder|null){
  let previousArea:SearchPlan|null|undefined,previousEditing:boolean|undefined,previousPath:string|null|undefined;
  const update=()=>{
    const state=controller.getSnapshot(),area=controller.getPreview()??state.confirmed,editing=state.editing&&!!state.draft;
    if(area!==previousArea||editing!==previousEditing){previousArea=area;previousEditing=editing;areaChanged(area,editing);}
    const result=controller.getTrack(),comparison=gps?.getSnapshot().comparison,visible=!comparison||comparison.plan.id!==area?.id||comparison.showPlan,key=result.status==='ready'&&visible?result.plan.geometryKey:null;
    // A speed-only change updates the summary, never tears down map paths.
    if(key!==previousPath){previousPath=key;pathChanged(result.status==='ready'&&visible?result.plan.waypoints:[],searchTrackColor(area?.method));}
  };
  const unsubscribe=[controller.subscribe(update),controller.subscribePreview(update),controller.subscribeTrack(update),...(gps?[gps.subscribe(update)]:[])];update();
  return()=>unsubscribe.forEach(fn=>fn());
}
