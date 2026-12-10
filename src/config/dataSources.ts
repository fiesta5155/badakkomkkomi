/**
 * 바다꼼꼬미 (Bada-Kkomkkomi) 외부 데이터 · API · 지도 · 자체 알고리즘 출처 단일 정본 (SSOT)
 * - 정본 문서: docs/DATA_AND_TECH_SOURCES.md & docs/ARCHITECTURE_AND_DESIGN.md
 * - 활용처: WeatherThresholdSettings(출처 센터), HomeScreen, DockingDetailSheet, PhotoGallery,
 *          RouteTimeCalculator, MarineWeatherPanel, LayerControlModal, MapView, PortSelectModal
 */

export type SourceCategoryKey =
  | 'ports_docking'
  | 'marine_weather'
  | 'map_gis'
  | 'route_algorithm'
  | 'qgis_parser'
  | 'brand_ui';

export type SourceGovernanceType =
  | 'public_official'
  | 'global_open_api'
  | 'inhouse_algorithm'
  | 'public_design_oss';

export type SourceOperationMode =
  | 'offline_embedded'
  | 'online_realtime'
  | 'hybrid_fallback';

export interface DataSourceItem {
  id: SourceCategoryKey;
  badgeLabel: string;
  governanceLabel: string;
  governanceType: SourceGovernanceType;
  title: string;
  providerSummary: string;
  operationMode: SourceOperationMode;
  operationModeLabel: string;
  keyPoints: readonly string[];
  plainExplanation: string;
  faqQuestion: string;
  faqAnswer: string;
  technicalSpecs: readonly string[];
  cautionNote?: string;
}

export interface OfflineCapabilityRow {
  featureName: string;
  isOfflineGuaranteed: boolean;
  statusBadge: string;
  detail: string;
}

/**
 * 해상 음영지역(오프라인) 동작 보장 매트릭스 (CS 오해 방지용 · 1줄 핵심 요약)
 */
export const OFFLINE_CAPABILITY_MATRIX: readonly OfflineCapabilityRow[] = [
  {
    featureName: '항·포구 명칭 · 보호구역 · 공원경계',
    isOfflineGuaranteed: true,
    statusBadge: '🟢 100% 오프라인',
    detail: '앱 설치 시 정적 데이터·모식도가 기기에 내장되어 통신 없이 즉시 열람',
  },
  {
    featureName: '바닷길 직선거리 계산 · 초성 검색 · 상괭이 기록',
    isOfflineGuaranteed: true,
    statusBadge: '🟢 100% 오프라인',
    detail: '스마트폰 자체 연산 및 기기 내부 저장소(IndexedDB/localStorage) 직접 처리',
  },
  {
    featureName: 'QGIS 파일(.gpkg/.shp) · 한국 좌표계 변환',
    isOfflineGuaranteed: true,
    statusBadge: '🟢 100% 오프라인',
    detail: '브라우저 내장 파서(proj4)로 기기 안에서만 변환 (외부 서버 전송 0건)',
  },
  {
    featureName: '배경 지도 타일 (카카오맵 · 위성 · 3D 로드뷰)',
    isOfflineGuaranteed: false,
    statusBadge: '🔵 온라인 (열람 해역만 캐시)',
    detail: '열어본 해역 타일은 30일간 캐시되나 미방문 해역·3D 로드뷰는 통신 필요',
  },
  {
    featureName: '실시간 해상 기상 예보 (ECMWF 풍속 · 파고)',
    isOfflineGuaranteed: false,
    statusBadge: '🔵 실시간 전용 (캐시 배제)',
    detail: '해상 안전을 위해 오프라인 시 과거 예보를 숨기고 즉시 "미확인(?)" 표시',
  },
] as const;

/**
 * 6대 핵심 데이터 · API · 지도 · 기술 출처 레지스트리 (요점·가독성 최적화)
 */
export const DATA_SOURCE_REGISTRY: readonly DataSourceItem[] = [
  {
    id: 'ports_docking',
    badgeLabel: '항포구 · 접안지 · 공원경계',
    governanceLabel: '공식 어항 자료 · 공식 보호구역',
    governanceType: 'public_official',
    title: '항·포구 명칭 154곳 · 보호구역 20곳',
    providerSummary: '해양수산부 어촌어항관리시스템 · 환경부/국립공원공단(KNPS)',
    operationMode: 'offline_embedded',
    operationModeLabel: '🟢 앱 내장 (100% 오프라인)',
    keyPoints: [
      '⚓ 항·포구 명칭 154곳 · 운영 접안 0곳',
      '위험정보 0곳 · 기존 접안 55건 별도 보존',
      '📴 바다 위 100% 오프라인 열람',
    ],
    plainExplanation:
      '항·포구 154곳은 어촌어항관리시스템의 지명 참고 자료입니다. 위치 일치 확인은 83곳, 검증 보류는 71곳입니다. 운영 접안정보와 독립 위험정보는 각각 0건입니다. 기존 접안 55건은 출처 미확인 자료로 보존합니다.',
    faqQuestion: '보존 접안 자료를 운영 지도에서 볼 수 없는 이유는?',
    faqAnswer:
      '현장 조사 근거를 확인할 수 없어 안전등급과 수심을 검증된 정보로 취급하지 않습니다. 상세 관리에서 원본을 내려받을 수 있습니다.',
    technicalSpecs: [
      '보존 자료의 수심·등급·시설 좌표는 조사 근거 미확인; 운영 원장과 분리',
      '통영 57곳·거제 97곳의 공식 지도 좌표를 명칭 표시에 사용하며 seaApproach와 경로 계산은 별도로 유지',
      '환경부·국립공원공단 공식 QGIS 특별보호구역 20개소 정밀 폴리곤(EPSG:5181→EPSG:4326) 및 공원 경계 내장 (QGIS 원본 .gpkg/.shp 업로드 시 즉시 추가·교체)',
    ],
  },
  {
    id: 'marine_weather',
    badgeLabel: '실시간 해상 기상',
    governanceLabel: '글로벌 수치모델 오픈 API',
    governanceType: 'global_open_api',
    title: '48시간 해상 풍속(kn) · 유의파고(m) 3단계 판정',
    providerSummary: '유럽중기예보센터(ECMWF IFS·WAM 9km) + Open-Meteo 오픈 API',
    operationMode: 'online_realtime',
    operationModeLabel: '🔵 실시간 전용 (과거 캐시 배제)',
    keyPoints: [
      '🌍 ECMWF 9km 고해상도 모델',
      '⏱️ 48시간 KST 시각 키 1:1 정합',
      '🛡️ 결측·오프라인 시 미확인(?) 처리',
    ],
    plainExplanation:
      '세계적으로 공인된 유럽중기예보센터(ECMWF)의 고해상도 바람(IFS)·파고(WAM) 수치예보를 Open-Meteo API로 실시간 조회합니다.',
    faqQuestion: '기상청 예보와 수치가 조금 다르거나 "미확인(?)"으로 뜨는 이유는?',
    faqAnswer:
      'ECMWF 9km 광역 격자 모델을 단일 고정 호출하므로 국지 예보와 미세한 차이가 있을 수 있으며, 통신 단절·결측 시 안전을 위해 과거 캐시 대신 "미확인(?)"을 표시합니다.',
    technicalSpecs: [
      '해상 10m 풍속: ECMWF IFS HRES (약 9km 격자, knots 단위 고정)',
      '유의파고: ECMWF WAM 해양 파랑 모델 (약 9km 격자, m 단위 고정)',
      '시각 정합: 배열 인덱스가 아닌 한국 표준시(Asia/Seoul) 타임스탬프 Map 1:1 매칭',
    ],
    cautionNote:
      '9km×9km 바다 격자 예보이므로 섬 뒤편·방파제 안쪽의 국지 돌풍·너울은 현장과 다를 수 있습니다. 출항 전 기상청(KMA) 공식 해상특보를 함께 확인하세요.',
  },
  {
    id: 'map_gis',
    badgeLabel: '배경 지도 · 위성 · 3D 로드뷰',
    governanceLabel: '국내 공인 지도 & 자동 폴백',
    governanceType: 'global_open_api',
    title: '해양 배경 지도 · 위성 항공사진 · 360° 3D 현장뷰',
    providerSummary: '카카오맵(국토지리정보원 NGII 기반) 주력 + 오픈스트리트맵(OSM) 폴백',
    operationMode: 'hybrid_fallback',
    operationModeLabel: '🔵 온라인 로드 + 열람 해역 캐시 · 폴백',
    keyPoints: [
      '🗺️ 국토지리정보원(NGII) 위성·지형',
      '🔄 6.5초 장애 시 OSM 자동 전환',
      '👁️ 360° 3D 현장 로드뷰 내장',
    ],
    plainExplanation:
      '국내 섬 지명·항공사진이 가장 정확한 카카오맵을 기본 사용하며, 통신·도메인 제한 시 오픈스트리트맵(OSM)으로 자동 전환됩니다.',
    faqQuestion: '카카오맵 연결이 제한된 환경에서도 지도와 접안지를 볼 수 있나요?',
    faqAnswer:
      '네. 카카오맵 SDK 응답이 지연되면 6.5초 내 OpenStreetMap + Leaflet 엔진으로 자동 전환되며, 55개 접안지와 항로선은 100% 동일하게 표시됩니다.',
    technicalSpecs: [
      '주력 엔진: Kakao Maps Web SDK v3 (일반지도·스카이뷰·하이브리드·지형도·지적편집도·3D 로드뷰)',
      '국내 항공사진·수치지형도 원천: 국토교통부 국토지리정보원(NGII) 및 카카오 공간정보',
      '비상 보조 엔진: OpenStreetMap(ODbL) 타일 + Leaflet 1.9.4 / 제보 링크: 네이버·구글 지도 표준 URL',
    ],
  },
  {
    id: 'route_algorithm',
    badgeLabel: '직선거리 계산 · 초성 검색',
    governanceLabel: '자체 개발 수학·기하 알고리즘',
    governanceType: 'inhouse_algorithm',
    title: '직선거리 기반 예상시간 및 한글 초성 검색',
    providerSummary: '외부 유료 API 없이 앱에서 Haversine 거리와 입력 선속으로 계산',
    operationMode: 'offline_embedded',
    operationModeLabel: '🟢 기기 자체 연산 (100% 오프라인)',
    keyPoints: [
      '🧭 지도 클릭 원좌표를 순서대로 직선 연결',
      '⚠️ 육지 교차 시 경고 표시 (직선은 유지)',
      '🔤 무서버 한글 초성 즉시 검색',
    ],
    plainExplanation:
      '사용자가 지정한 각 지점 사이를 직선으로 연결하고 Haversine 거리와 입력 선속으로 예상시간을 계산합니다. 섬을 자동 우회하지 않으며 육지 교차 시 경고를 표시합니다.',
    faqQuestion: '바닷길 시간계산기는 거리·도착시간을 어떻게 계산하나요?',
    faqAnswer:
      '출발·경유·도착 지점을 선택한 순서대로 직선 연결하고, 각 구간의 Haversine 거리를 해리(NM)로 환산한 뒤 입력 속력(knots)으로 나누어 예상시간을 계산합니다. 육지를 가로지르는 직선은 그대로 표시하되 경고합니다.',
    technicalSpecs: [
      '지점 순서: 사용자가 지정한 출발·경유·도착 좌표를 순서대로 연결하며 자동 변침점을 추가하지 않음',
      '육지 교차: 378개 실측 해안선 폴리곤과 교차 여부만 검사하고 직선 경로는 변경하지 않음',
      '거리·침로·중점: 지구 곡면 Haversine 대권거리(1NM=1.852km), 구면 삼각법 침로(0~359°), 호장 50% 진중점',
      '한글 초성 검색: 유니코드 음절 분해 수식 자체 구현 (예: ㅅㄷㅎ → 삼덕항 즉시 검색)',
    ],
    cautionNote:
      '직선거리·입력 선속 기반 참고용 추정치이며 육지를 가로지를 수 있습니다. 공식 전자해도(ECDIS) 및 선장의 현장 판단을 대체하지 않습니다.',
  },
  {
    id: 'qgis_parser',
    badgeLabel: 'QGIS 파일 · 한국 좌표계 변환',
    governanceLabel: '국제 GIS 규격 & 무서버 로컬 처리',
    governanceType: 'inhouse_algorithm',
    title: '무변환 QGIS 공간파일(.gpkg/.shp) 파서 및 국가좌표계 변환',
    providerSummary: 'OGC/ESRI 공개 규격 자체 파서 + proj4(국가좌표계) + 기기 로컬 보관',
    operationMode: 'offline_embedded',
    operationModeLabel: '🟢 브라우저 직접 처리 (외부 전송 0건)',
    keyPoints: [
      '📂 .gpkg · .shp · .kml 즉시 해독',
      '🌐 한국 좌표계(EPSG:5179/5186) 자동 변환',
      '🔒 외부 서버 전송 0건 (기기 내부 보관)',
    ],
    plainExplanation:
      'QGIS 공간파일을 별도 변환 프로그램이나 외부 서버 업로드 없이 브라우저 안에서 즉시 해독하고, 깨진 한글(CP949)과 한국 공공 좌표계를 자동 변환합니다.',
    faqQuestion: '업로드한 기관 내부 QGIS 파일이나 상괭이 기록이 외부 서버로 유출되지 않나요?',
    faqAnswer:
      '절대 외부로 전송되지 않습니다. 파싱·좌표 변환은 100% 기기 메모리 안에서만 처리되며 기기 내부(IndexedDB/localStorage)에만 보관됩니다.',
    technicalSpecs: [
      '지원 포맷: OGC GeoPackage(.gpkg SQLite3), ESRI Shapefile(.zip/.shp/.dbf/.prj), KML/KMZ, GeoJSON',
      '국가좌표계 자동 변환(proj4): EPSG:5179(UTM-K), 5186(중부), 5187(동부), 5174(베셀) → EPSG:4326(WGS84)',
      '한글 인코딩 복원: 웹 표준 TextDecoder("euc-kr")로 관공서 DBF의 CP949 한글 깨짐 자동 복원',
    ],
  },
  {
    id: 'brand_ui',
    badgeLabel: '브랜드 디자인 · 캐릭터 · 오픈소스',
    governanceLabel: '공공기관 공식 디자인 & 오픈소스',
    governanceType: 'public_design_oss',
    title: '국립공원공단 공식 브랜드 · 깃대종 색채 · 웹 표준 기술',
    providerSummary: '국립공원공단 CI · 한려해상 팔색조(NPIP AS 920) · 디지털정부 KRDS · MIT 오픈소스',
    operationMode: 'offline_embedded',
    operationModeLabel: '🟢 공공 디자인 표준 & 무료 오픈소스',
    keyPoints: [
      '🐻 국립공원 반달이 & 해양레인저 꼬미',
      '🎨 한려해상 팔색조(NPIP AS 920) 10색',
      '☀️ 선박 갑판 주간 고대비(KRDS·WCAG AA)',
    ],
    plainExplanation:
      '햇빛이 강한 바다 위 갑판에서도 선명하게 보이도록 국립공원공단 상징색과 한려해상 깃대종(팔색조) 색채 표준, 디지털정부 UI/UX 가이드라인을 적용했습니다.',
    faqQuestion: '앱의 밝은 바다색 테마와 캐릭터는 어디서 가져온 것인가요?',
    faqAnswer:
      '국립공원공단 공식 마스코트(반달이·꼬미)와 한려해상 깃대종 팔색조("알로", NPIP AS 920) 정품 컬러 팔레트를 행정안전부 디지털정부 가이드라인(KRDS)에 맞춰 설계했습니다.',
    technicalSpecs: [
      '색채 표준: 국립공원공단(KNPS) 공식 CI 3원색 + 한려해상 팔색조(NPIP AS 920) 정품 컬러 토큰(#003360, #00846C, #00A79D, #F7F4EE, #870B41)',
      '접근성 표준: 행정안전부 디지털정부 UI/UX 가이드라인(KRDS) 및 W3C WCAG 2.2 AA 명도 대비·터치 타겟(44~48px+) 준수',
      '오픈소스: React 19, Vite 8, TypeScript 7, Tailwind CSS 4, Leaflet 1.9, proj4, fflate, Lucide, Workbox (전수 무료 오픈소스)',
    ],
  },
] as const;

export interface PhotoAssetClassification {
  kind: 'diagram_svg' | 'field_photo';
  isVectorDiagram: boolean;
  badgeText: string;
  shortLabel: string;
}

/**
 * 접안지 이미지 경로(.svg vs .jpg/.png/.webp)를 분석하여
 * 자체 제작 현장 모식도(다이어그램)인지 실제 촬영 사진인지 정확히 판별하는 순수 함수 (RC-SRC-03)
 */
export function classifyDockingPhotoAsset(rawUrl: string): PhotoAssetClassification {
  const clean = (rawUrl || '').trim().split('?')[0].split('#')[0].toLowerCase();
  if (clean.endsWith('.svg')) {
    return {
      kind: 'diagram_svg',
      isVectorDiagram: true,
      badgeText: '📐 현장 이해용 모식도 (수심·위험 도해)',
      shortLabel: '현장 모식도',
    };
  }
  return {
    kind: 'field_photo',
    isVectorDiagram: false,
    badgeText: '📷 현장 실사 사진',
    shortLabel: '실사 사진',
  };
}

export interface PhotoCollectionSummary {
  totalCount: number;
  diagramCount: number;
  realPhotoCount: number;
  sectionTitle: string;
  hasVectorDiagram: boolean;
}

/**
 * 사진 배열 전체를 분석하여 PhotoGallery 섹션 헤더 제목과 모식도 포함 여부를 반환하는 순수 함수
 */
export function summarizePhotoCollection(
  photos: readonly string[],
): PhotoCollectionSummary {
  let diagramCount = 0;
  let realPhotoCount = 0;
  for (const p of photos) {
    if (classifyDockingPhotoAsset(p).isVectorDiagram) {
      diagramCount++;
    } else {
      realPhotoCount++;
    }
  }

  let sectionTitle = '현장 접안 사진';
  if (diagramCount > 0 && realPhotoCount === 0) {
    sectionTitle = '현장 접안 모식도 (수심·위험 도해)';
  } else if (diagramCount > 0 && realPhotoCount > 0) {
    sectionTitle = '현장 접안 사진 · 모식도';
  }

  return {
    totalCount: photos.length,
    diagramCount,
    realPhotoCount,
    sectionTitle,
    hasVectorDiagram: diagramCount > 0,
  };
}

export interface LayerProvenanceMeta {
  badgeLabel: string;
  sourceDetail: string;
  isBuiltInSchematic: boolean;
}

/**
 * 공간정보 레이어의 ID 및 속성을 기반으로 데이터 출처와 성격을 반환하는 순수 함수 (RC-SRC-05)
 */
export function resolveLayerProvenance(layer: {
  id: string;
  isSystemLayer?: boolean;
  url?: string;
}): LayerProvenanceMeta {
  if (layer.id === 'docking' || layer.isSystemLayer) {
    return {
      badgeLabel: '공단 현장점검 · KHOA 기준 (55개소)',
      sourceDetail:
        '국립공원공단 현장 실측·점검 데이터 및 국립해양조사원·지자체 어항 기준 통합 내장본',
      isBuiltInSchematic: false,
    };
  }
  if (layer.id === 'vts') return {badgeLabel:'국립해양조사원 · 전국 VTS',sourceDetail:'국립해양조사원 선박안전교통관제구역_20260224 (전국 40구역, EPSG:5179 → WGS84). 공공누리 제1유형(출처표시). https://www.data.go.kr/data/15113698/fileData.do · 공식 해도·관제 안내를 대체하지 않는 참고자료',isBuiltInSchematic:false};
  if (layer.id === 'protected_area') {
    return {
      badgeLabel: '국립공원공단 QGIS 정본 내장본 (20개소)',
      sourceDetail:
        '한려해상국립공원 특별보호구역 20개소(한동-01~09, 한려-01~11) QGIS 원본 Shapefile(EPSG:5181 → WGS84) 정밀 컴파일 내장본입니다.',
      isBuiltInSchematic: false,
    };
  }
  if (layer.id === 'national_park') {
    return {
      badgeLabel: '환경부·공단 경량 도식화 내장본 (QGIS 업데이트 슬롯)',
      sourceDetail:
        '공원구역 QGIS 원본(.gpkg/.shp)을 [+ 파일 등록]에서 업로드하거나 배포 시 즉시 정밀 반영되는 슬롯입니다.',
      isBuiltInSchematic: true,
    };
  }
  return {
    badgeLabel: '사용자 직접 등록 (기기 로컬 · 외부 미전송)',
    sourceDetail:
      '브라우저에서 직접 변환되어 현재 기기(IndexedDB)에만 안전하게 보관된 운영 레이어입니다.',
    isBuiltInSchematic: false,
  };
}

/**
 * 대외 보고 및 문의 공유용 출처·버전 요약 클립보드 텍스트 생성 순수 함수
 */
type AppInformationSource = {
  id: string;
  title: string;
  detail: string;
  categories?: readonly SourceCategoryKey[];
  link?: { text: string; url: string };
};

export const APP_INFORMATION_SOURCES: readonly AppInformationSource[] = [
  { id: 'maps', title: '지도·공간정보', categories: ['map_gis'],
    detail: '카카오맵(국토지리정보원 기반)과 Leaflet 배경지도 · © OpenStreetMap 기여자(ODbL). 공원경계·특별보호구역은 환경부·국립공원공단 자료를 사용합니다.',
    link: { text: 'OpenStreetMap 저작권 및 이용조건', url: 'https://www.openstreetmap.org/copyright' } },
  { id: 'ports', title: '항·포구와 접안정보', categories: ['ports_docking'],
    detail: '항·포구 명칭 154곳은 해양수산부 어촌어항관리시스템 지명 참고 자료입니다. 운영 접안·독립 위험 원장은 각각 0건이며, 출처 미확인 접안 55건은 보존 자료로 분리합니다.' },
  { id: 'weather', title: '해양기상', categories: ['marine_weather'],
    detail: '유럽중기예보센터(ECMWF)의 IFS 풍속·달력 날씨와 WAM 파고를 Open-Meteo에서 조회합니다. 출항 전 기상청 공식 해상특보도 확인하세요.',
    link: { text: 'Open-Meteo', url: 'https://open-meteo.com/' } },
  { id: 'tides', title: '조석·물때',
    detail: '날짜 상세의 통영·고현항 고·저조는 국립해양조사원(KHOA) 조석예보입니다. 달력의 물때 명칭은 바다타임 남해 8물식 기준으로 계산한 참고 정보입니다.',
    link: { text: '국립해양조사원 조석예보 API', url: 'https://www.data.go.kr/data/15156018/openapi.do' } },
  { id: 'warnings', title: '항행경보',
    detail: '국립해양조사원(KHOA)의 공식 항행경보 API에서 수집한 자료입니다.',
    link: { text: '국립해양조사원 항행경보 원문', url: 'https://www.khoa.go.kr/nwb/mainPage.do?lang=ko' } },
  { id: 'vts', title: '전국 선박안전교통관제구역(VTS)',
    detail: '국립해양조사원 선박안전교통관제구역_20260224 · 공공누리 제1유형(출처표시).',
    link: { text: '공공데이터포털 원본 자료', url: 'https://www.data.go.kr/data/15113698/fileData.do' } },
  { id: 'tools', title: '직선거리 계산·외부 레이어', categories: ['route_algorithm', 'qgis_parser'],
    detail: '직선거리와 입력 선속으로 예상시간을 계산합니다. 외부 공간파일은 공개 GIS 규격과 proj4를 사용해 기기에서 변환합니다.' },
  { id: 'brand', title: '브랜드·캐릭터', categories: ['brand_ui'],
    detail: '국립공원공단 CI 및 캐릭터(반달이·꼬미), 한려해상 팔색조 색채(NPIP AS 920), 행정안전부 디지털정부 UI/UX 가이드라인(KRDS).' },
];

export const APP_INFORMATION_LICENSES = [
  'MIT · React, Vite, Tailwind CSS, proj4, fflate, jsPDF, Workbox',
  'Apache-2.0 · TypeScript, Firebase',
  'BSD-2-Clause · Leaflet',
  'Hippocratic-2.1 · React Leaflet',
  'ISC · Lucide',
  'SIL OFL 1.1 · PDF 한글 글꼴 나눔고딕',
] as const;

export function buildSourceCitationCopyText(appVersionDisplay: string): string {
  return [
    `[바다꼼꼬미 ${appVersionDisplay} 데이터 · API · 지도 · 기술 출처 요약]`,
    ...APP_INFORMATION_SOURCES.map(({ title, detail, link }) => `${title} — ${detail}${link ? ` ${link.url}` : ''}`),
    '',
    '[오픈소스 및 라이선스]',
    ...APP_INFORMATION_LICENSES,
  ].join('\n');
}
