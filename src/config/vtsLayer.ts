import type {MapLayerConfig} from '../types/config.ts';
export const VTS_LAYER_ID='vts';
export const VTS_SOURCE_URL='https://www.data.go.kr/data/15113698/fileData.do';
export const VTS_LAYER:MapLayerConfig={id:VTS_LAYER_ID,name:'VTS 관제구역',visible:false,color:'#83D5E3',url:'/data/vts/vts.full.geojson',description:'국립해양조사원 선박안전교통관제구역 · 2026-02-24 · 전국 40구역 · 공공누리 제1유형(출처표시) · 공식 해도·관제 안내를 대체하지 않는 참고자료',featureCount:40,geometryTypes:['Polygon','MultiPolygon'],style:{strokeColor:'#83D5E3',strokeWidth:1.5,strokeOpacity:1,strokeDash:'solid',fillColor:'#83D5E3',fillOpacity:.06,pointRadius:7,labelField:'callName',showLabels:true,zIndex:15}};
export function withVtsLayer(layers:readonly MapLayerConfig[]):MapLayerConfig[]{return layers.some(l=>l.id===VTS_LAYER_ID)?[...layers]:[...layers,{...VTS_LAYER,style:{...VTS_LAYER.style!}}];}
