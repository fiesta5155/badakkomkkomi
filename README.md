# 바다꼼꼬미 (Bada-Kkomkkomi) [v2.4]

항행경보 수집·검증: [API 안내](./docs/NAVIGATIONAL_WARNINGS.md), [단일 Pages 배포 연결](./docs/NAVIGATIONAL_WARNING_DEPLOYMENT.md). 지도 표시는 비활성이고 실제 배포는 수행하지 않았습니다.

국립공원공단 해양국립공원(한려해상·통영·거제) 직원의 해상·도서 현장업무 지원을 위한 오프라인 우선(Offline-First) PWA 웹 애플리케이션입니다.
백엔드 서버나 외부 유료 DB 없이 **순수 정적 데이터(`GeoJSON`, `JSON`, 로컬 이미지) + 인앱 공간정보 운영 저장소(`IndexedDB` / GitHub 자동 커밋)만으로 무상(Zero-cost) 운영 및 자동 배포**되도록 설계되었습니다.

- **라이브 배포 URL (GitHub Pages)**: https://fiesta5155.github.io/badakkomkkomi/
- **GitHub 저장소**: https://github.com/gunnysis/bada-kkomkkomi
- **EGM 아키텍처 블루프린트 (Elephant-Goldfish Model `Hay`)**: [`AGENTS.md`](./AGENTS.md)
- **EGM 서브시스템 계약 인덱스 (`Peanuts`)**: [`docs/designs/SITEMAP.md`](./docs/designs/SITEMAP.md)
- **비개발자 운영자 매뉴얼**: [`DEPLOY_GUIDE.md`](./DEPLOY_GUIDE.md)
- **외부 데이터·API·지도·기술 출처 안내서 (일반인·운영자용)**: [`docs/DATA_AND_TECH_SOURCES.md`](./docs/DATA_AND_TECH_SOURCES.md)
- **아키텍처·구현 설계·트러블슈팅 단일 정본**: [`docs/ARCHITECTURE_AND_DESIGN.md`](./docs/ARCHITECTURE_AND_DESIGN.md)
- **비개발자 이관·클린룸 신규 구축 및 문서 거버넌스 기획·설계서**: [`docs/HANDOVER_AND_DOCS_GOVERNANCE_BRIEF.md`](./docs/HANDOVER_AND_DOCS_GOVERNANCE_BRIEF.md)
- **스트레스 테스트 권고안 및 심층 하드닝 통합 구현 설계서**: [`docs/HANDOVER_HARDENING_IMPLEMENTATION_PLAN.md`](./docs/HANDOVER_HARDENING_IMPLEMENTATION_PLAN.md)
- **비개발자 이관 작업 마스터 플랜 및 실전 안내서**: [`docs/reports/NON_DEVELOPER_HANDOVER_PLAN_AND_GUIDE.md`](./docs/reports/NON_DEVELOPER_HANDOVER_PLAN_AND_GUIDE.md)
- **이관 준비 전사 스트레스 테스트 및 검증 결과 보고서**: [`docs/reports/HANDOVER_STRESS_TEST_AND_VERIFICATION_REPORT.md`](./docs/reports/HANDOVER_STRESS_TEST_AND_VERIFICATION_REPORT.md)

---

## 1. 기술 스택 (Tech Stack)

| 영역 | 기술 및 버전 | 역할 |
| :--- | :--- | :--- |
| **Core** | Vite `8.3` + React `19.3` + TypeScript `7.0` | 초고속 번들링 및 엄격한 정적 타입 시스템 |
| **Styling & Brand Design** | Tailwind CSS `4.3` + Lucide React `1.70` + KNPS & NPIP (`AS 920~923`) Tokens | 국립공원공단(KNPS) 공식 CI · 한려해상 깃대종 팔색조('알로', `AS 920`) 10색 정품 팔레트 및 **한려해상 데이라이트 브리즈(Daylight Breeze)** 라이트 테마 기반 야외 직사광선 고대비 HUD |
| **Map & GIS Engine** | Kakao Maps SDK `v3` (Primary) + Leaflet `1.9.4` (Fallback) + `proj4` + `fflate` | 카카오 일반/순수위성/하이브리드 + 5종 오버레이 + 360° 3D 로드뷰 + QGIS `.gpkg`/`.zip(shp)`/`.kml`/`.geojson` 인앱 파서 & 한국 좌표계(`EPSG:5179`/`5186` 등) 자동 변환 |
| **PWA / Offline** | `vite-plugin-pwa` `2.0` + Workbox `7.4` | 정적 에셋 프리캐시(중복 0건 보장) + 현장 이미지·GeoJSON 런타임 캐시 (기상 API는 실시간 안전을 위해 캐시 배제) |
| **Linter & Integrity** | Oxlint `1.90` + `scripts/verify-integrity.mjs` | 116개 규칙 기반 정적 분석(`0 warnings, 0 errors`) 및 버전·데이터·항로 그래프·SW 프리캐시 자동 무결성 검증 |
| **CI/CD & Hosting** | GitHub Actions (`deploy-pages.yml`) / Cloudflare Pages | `main` 브랜치 Push 시 무상 빌드 및 자동 배포 |

---

## 2. 핵심 도메인 기능 (v2.4)

### 2.0. 국립공원공단(KNPS) 브랜드 디자인 시스템 & 인트로 미션 런치패드 (`HomeScreen` + `useAppRoute`)
- **국립공원공단(KNPS) 한려해상 비오필릭 디자인 시스템**: 국립공원공단 공식 상징 3원색(생태보전 그린 `#00854a`·`#10b981`, 청정 해양 블루 `#0066b3`·`#0ea5e9`, 생명력 태양 앰버 `#f59e0b`)과 한려해상 다도해 파노라마 일러스트, 국립공원 레인저(Ranger) 복장 마스코트, `accent-color` 브랜드 폼 컨트롤 및 `contrast-color()`/`oklch` 폴백 배지를 전 화면에 일관되게 적용했습니다.
- **2×2 포스터 런치패드 (`HomeScreen`)**: 초기 접속 시 무거운 지도 SDK 로드 없이 4대 기능 포스터 카드(`꼬미의 바다수첩`, `바닷길 콕콕`, `꼬미의 달력`, `꼬미의 조타실`)를 즉시 표시하며, 이전 작업 이어하기 배너 및 데이터·기술 출처/설정 진입을 지원합니다.
- **2단 슬림 HUD & 깊이 인식 히스토리 라우터**: 모바일 화면 상단 고정 바 점유율을 12% 미만(`~92px`)으로 압축하고, 인앱 진입 시 `[< 홈]` 클릭이 `window.history.back()`으로 동작하여 뒤로가기 무한 루프(Back-Button Trap)를 방지합니다.

### 2.1. 꼬미의 바다수첩 (`3.1`)
- **A. 운영 자료와 보존 자료 분리**:
  - 현장 확인된 갯바위 접안정보와 독립 위험정보는 각각 **0건**입니다. 기존 접안 55건(등급·수심·SVG 포함)은 조사 근거 미확인 보존 자료로 남기고 운영 지도에서는 제외합니다. 상세 관리에서 원본을 내려받을 수 있습니다.
  - 항·포구 명칭 **154곳**은 어촌어항관리시스템의 지명 참고 레이어입니다. 위치 일치 확인 83곳과 검증 보류 71곳의 공식 지도 좌표를 보존합니다. 명칭과 간결한 점을 표시하며 겹치는 이름은 확대 수준에 따라 줄입니다. 점을 누르면 이름을 확인할 수 있습니다. 해상 접근점이나 경로 계산과 연결하지 않습니다.
  - 기존 접안 필터·상세 컴포넌트는 보존하되, 운영 자료가 없는 동안 필터를 기본 화면에서 숨깁니다. 새 입력·공유 기능은 구현하지 않습니다.
- **B. 지도 정보 관리 (`LayerControlModal` + `spatialFileParser` + `layerStorageService`)**:
  - 기본 화면에서 접안 포인트·특별보호구역·위험정보·항·포구 명칭·행위허가·상괭이 관찰 기록을 압축형 카드(약 58~62px, 간격 8px)로 표시합니다. 접안 필터는 설정 아이콘으로 펼치고 내보내기는 다운로드 아이콘으로 실행합니다. 카드 순서는 기기별 UI 설정에만 저장하며 지도 그리기 순서는 바꾸지 않습니다. 국립공원 경계와 전문 기능은 **상세 관리**에서 접근합니다.
  - **QGIS 실무 파일 무변환 직접 업로드**: `.gpkg` (OGC GeoPackage SQLite3 바이너리), `.zip` / `.shp+.dbf+.prj+.cpg` (ESRI Shapefile), `.geojson`/`.json`, `.kml`/`.kmz` 파일을 브라우저에서 직접 파싱하며, 복수 레이어 포함 시 선택·일괄 반입을 지원합니다.
  - **한국 공공측량 좌표계(`EPSG:5179`, `5186`, `5187`, `5185`, `5181`, `5174`, `3857`) & `CP949`(`EUC-KR`) 인앱 자동 변환**: `proj4`와 `TextDecoder('euc-kr')`를 내장하여 별도의 QGIS 재투영이나 인코딩 변환 없이도 `EPSG:4326`(WGS 84) 및 정상 한글 속성으로 즉시 자동 복원합니다.
  - **전 도형(`Polygon`, `LineString`, `Point`) & 동적 스타일/피처 편집**: 선/면 색상, 두께, 실선/점선, 채우기 투명도, 지도 라벨 표시 속성(`labelField`), 피처 속성값 편집 및 Douglas-Peucker 모바일 경량화를 Kakao Map과 Legacy Leaflet 양쪽에서 동일하게 렌더링합니다.
  - **`[저장 (운영 반영)]` = 즉시 운영 반영**: 상세 관리 화면에서 **`[저장 (운영 반영)]`** 버튼을 누르면 즉시 활성 지도와 기기 영속 저장소(`IndexedDB` + `localStorage`, 최대 12개 버전 스냅샷 및 즉시 롤백 지원)에 운영 본으로 반영되며, 원격 GitHub 토큰 설정 시 `main` 브랜치 원자적 자동 커밋 및 GitHub Pages 배포까지 원클릭으로 수행합니다.
- **C. 현장정보 제보 (`FieldReportModal` + `emailReportService`)**:
  - 접안 포인트 상세창 또는 독립 제보 버튼(**`지도에서 위치 선택`** 지원)을 통해 위경도 좌표·현장 사진·자유 메모를 입력합니다.
  - 본문과 최대 4장 사진을 공유창으로 전달합니다. 카카오맵·구글지도 위치 링크를 포함하며 공유 미지원 환경에서는 본문과 사진을 ZIP으로 저장합니다.
- **D. 개인 상괭이 관찰 기록 (`PorpoiseObservationModal` + `usePorpoiseStorage`)**:
  - 지도 정보 관리의 상괭이 카드 **다운로드 아이콘(관찰기록 내보내기)**에서 현재 기기의 전체 기록을 관찰일시 순으로 UTF-8 BOM CSV(현지 조사표 14열)로 내보냅니다. 실명 등록이 완료된 로그인 프로필의 `realName`을 조사자로 사용하며, 저장된 현지 관찰일시와 기존 저장 키·구조는 그대로 유지합니다. 파일 공유 지원 기기에서는 기본 공유창을, 미지원 환경에서는 다운로드를 사용합니다.
  - 지도에서 상괭이 목격 위치를 탭하면 현재 일시와 기본 개체수(`1마리`)가 자동 입력되며, 기기 내부(`localStorage`)에 저장되어 전용 상괭이 표식으로 렌더링됩니다. (기획 명세에 따라 사진·메모·통계 기능 제외, 개별 조회·수정·삭제 및 레이어 표시/숨김 지원)

### 2.2. 바닷길 콕콕 (`3.2`)
- **A/B. 듀얼 모드 상단 탭**:
  - `바닷길 콕콕` 진입 시 상단 탭에서 **`시간계산 (직선거리·소규모 선착장)`**과 **`기상상태판정`** 독립 화면을 즉시 전환합니다.
- **C. 바닷길 시간계산기 (`RouteTimeCalculator` + `straightRouteService` + `routeGeoService`)**:
  - **자유 직선 그리기**: 지도 위 클릭 좌표를 보정하거나 항구에 맞추지 않고 `지점 1, 2, …`로 순서대로 추가합니다. 인접 지점만 직선으로 연결하며 마지막 점과 첫 점은 자동 연결하지 않습니다. `[되돌리기]`와 `[초기화]`를 제공합니다.
  - **이동경로 이름**: `ports.json`의 섬 이름과 실측 해안선의 이름 있는 도서만 경로 가까이에서 찾아 순서대로 표시합니다. 요약 카드에서는 두 줄로 줄이고 전체 보기에서 모든 이름을 표시합니다.
  - **직선거리 기반 예상시간 계산 (`routeGeoService`)**: 각 구간의 Haversine 거리를 해리(NM)로 환산하고 입력 속력(knots)으로 구간·전체 예상시간을 계산합니다. 섬 자동 우회·A* 탐색·자동 변침점 생성은 시간계산에서 사용하지 않습니다. 직선이 육지를 가로질 경우 실측 해안선 폴리곤으로 경고만 표시합니다. 이 결과는 실제 항해 가능 경로를 뜻하지 않습니다.
  - **직선 구간(`leg.pathPositions`) 및 중점 배지 (`KakaoMapCanvas` · `LegacyLeafletCanvas` · `routeLegLabelService`)**: 선택한 지점 사이의 직선을 3-Tier 폴리라인으로 렌더링하고, 구간 중점(`leg.midLat`, `leg.midLng`)에 **소요시간·거리 캡슐 배지(`약 N분 · X.X NM`)**와 정박지 드래그 마커(🟢출발/🟡경유/🔴도착)를 표시합니다.
  - **편의 제어**: 선박 속도 입력(기본 `15kn`) 및 원터치 프리셋(`10kn`, `15kn`, `20kn`, `28kn`), `[직선 그리기 / 이동만]` 전환, 하단 패널 접기/펼치기를 지원합니다.
- **D. ECMWF 전용 해상 기상상태 판정 (`MarineWeatherPanel` + `ecmwfWeatherService` + `useMarineWeather`)**:
  - **ECMWF 단일 모델 고정 (`ecmwf_ifs` + `ecmwf_wam`)**: Open-Meteo Forecast API(`models=ecmwf_ifs`, 9km 해상도 10m 풍속 `kn`)와 Marine API(`models=ecmwf_wam`, 9km 해상도 유의파고 `m`)를 명시적으로 고정 호출하며, 타 모델이나 Best Match로 임의 폴백하지 않습니다.
  - **타임스탬프(`Map`) 정합 결합 및 안전 실패(`unknown`) 원칙**: 단순 배열 인덱스가 아닌 동일 KST(`Asia/Seoul`) 타임스탬프 기준으로 풍속·파고를 결합하며, 두 값 중 하나라도 결측(`null`/`NaN`)이거나 오프라인/네트워크 오류 시 과거 캐시를 재사용하지 않고 상단 서브탭 배지와 패널 모두 즉시 `미확인(?)` / `판정불가 (?)`로 정직하게 표시합니다.
  - **양방향 항로 브릿지 & 활성 판정 기준치 상시 표기**: 현재 적용 중인 주의/보류 풍속·파고 기준치 요약 바, 48시간 타임라인 `[현재시각으로]` 원터치 복귀, `[+이 해역 경유지 추가]` 역방향 브릿지를 제공합니다.
  - **출처 및 연안 격자 한계 고지**: 화면 하단 `[출처·한계 상세 ⓘ]` 버튼을 통해 `ECMWF IFS HRES 9km · WAM 9km (Open-Meteo)` 원천 명세 및 9km 연안 격자 해상도 한계·안전 안내를 확인할 수 있습니다.

---

## 3. 프로젝트 디렉터리 구조

```text
bada-kkomkkomi/
├── AGENTS.md                          # Google EGM 최상위 아키텍처 블루프린트 (Hay)
├── _agents/skills/
│   └── bada-kkomkkomi-elephant/
│       └── SKILL.md                   # 프로젝트 전용 Elephant 아키텍처 컨텍스트 로더 스킬
├── .github/workflows/
│   └── deploy-pages.yml               # GitHub Pages 자동 빌드·배포 워크플로 (정적 설정·GeoJSON 무결성 검증 포함)
├── docs/
│   ├── ARCHITECTURE_AND_DESIGN.md     # 최종 구현 설계서 · 데이터 사전 · 트러블슈팅 단일 정본
│   ├── DATA_AND_TECH_SOURCES.md       # 외부 데이터 · API · 지도 · 기술 및 에셋 출처 안내서
│   ├── HANDOVER_AND_DOCS_GOVERNANCE_BRIEF.md # 비개발자 이관 · 클린룸 신규 구축 및 문서 거버넌스 통합 기획·설계서
│   ├── HANDOVER_HARDENING_IMPLEMENTATION_PLAN.md # 스트레스 테스트 권고안 및 심층 하드닝 통합 구현 설계서
│   ├── ROUTE_BERTHING_UX_ANALYSIS_REPORT.md # 정박지(출발·도착·경유지) 지정 UX 분석 및 초단순 리팩토링 명세서
│   ├── designs/
│   │   └── SITEMAP.md                 # Google EGM 서브시스템 살아있는 명세서 & 계약 인덱스 (Peanuts)
│   └── reports/
│       ├── HANDOVER_STRESS_TEST_AND_VERIFICATION_REPORT.md # 전사 스트레스 테스트 및 검증 결과 보고서
│       └── NON_DEVELOPER_HANDOVER_PLAN_AND_GUIDE.md        # 비개발자 이관 작업 마스터 플랜 및 실전 안내서
├── scripts/
│   ├── build-coastline-polygons.mjs   # OSM 실측 해안선 폴리곤 추출·단순화 빌드 스크립트
│   ├── sync-qgis-protected-areas.mjs  # 국립공원공단 공식 QGIS 특별보호구역(20개소) EPSG:5181→4326 동기화 스크립트
│   └── verify-integrity.mjs           # 전사 버전·데이터·항로(18,360쌍)·SW·EGM 계약·문서 링크 무결성 검증 게이트
├── public/
│   ├── _headers                       # Cloudflare Pages / 정적 서버 캐시 무효화 헤더 규칙
│   ├── config/
│   │   └── app_config.json            # 운영자 수신 이메일, 기본 해역, 속력·기상 기본값, 공간레이어 정의
│   ├── data/
│   │   ├── docking_points.geojson     # 출처 미확인 접안 보존 자료 55건 (좌표·원본 유지)
│   │   ├── operational/               # 운영 접안 0건 / 독립 위험정보 0건
│   │   ├── ports.json                 # 통영·거제 136개 항포구·선착장 사전 및 300개 해상 변침점 단일 연결 그래프
│   │   └── layers/
│   │       ├── national_park.geojson  # 한려해상국립공원 경계 폴리곤
│   │       └── protected_area.geojson # 한려해상국립공원 특별보호구역 정밀 폴리곤 (공단 공식 QGIS 20개소 전수 내장)
│   ├── icons/                         # PWA 홈 화면 아이콘 (192x192, 512x512, apple-touch-icon)
│   └── images/docking/                # 현장 접안지 사진/일러스트 에셋
├── .env.example                       # Kakao Map JavaScript API 키(KAKAO_MAP_API_KEY) 환경변수 예시
├── src/
│   ├── App.tsx                        # 메인 워크스페이스 오케스트레이터 (2단 슬림 HUD, 도메인 브릿지, 다중 필터)
│   ├── components/
│   │   ├── home/
│   │   │   └── HomeScreen.tsx         # 초기 접속 2×2 인트로 포스터 런치패드 & 이전 작업 이어하기
│   │   ├── calendar/
│   │   │   └── CalendarScreen.tsx     # 선박별 월간 달력·날짜 상세·일정 작성 화면
│   │   ├── MapView.tsx                # 통합 GIS 퍼사드 (Kakao Primary ↔ Legacy Leaflet 전환, 다중 배경지도·3D 독)
│   │   ├── map/
│   │   │   ├── KakaoMapCanvas.tsx     # Kakao Maps SDK v3 렌더링 엔진 (MapTypeId 10종, CustomOverlay, 폴리곤/항로)
│   │   │   ├── LegacyLeafletCanvas.tsx# 레거시 Leaflet + OpenStreetMap 폴백 엔진 (무중단 가용성 보장)
│   │   │   ├── Roadview3DModal.tsx    # 360° 3D 구면 현장 로드뷰 모달 (80m→200m 확장 탐색 및 위성+지형도 폴백)
│   │   │   └── mapMarkerTemplates.ts  # 5색 접안 마커(Hazard Halo)·선착장핀(52x52 히트영역)·상괭이·구간 시간배지·기상핀 HTML 팩토리
│   │   ├── DockingDetailSheet.tsx     # 접안 포인트 하단 슬라이딩 상세 시트 (3D 현장뷰 & 바닷길 계산 브릿지)
│   │   ├── PhotoGallery.tsx           # 현장 사진 전체화면 라이트박스 모달
│   │   ├── notebook/
│   │   │   ├── LayerControlModal.tsx        # 지도 정보 관리 기본 목록 / 전문 파일·레이어·이력 상세 관리
│   │   │   ├── mapInformationData.ts      # 운영 위험정보 파싱·지명 좌표·라벨 겹침 제어
│   │   │   ├── mapInformationVisibility.ts # 별도 UI 표시 설정 (기존 저장소 보존)
│   │   │   ├── MapInformationCards.tsx      # 통합 지도 레이어 표시 카드·접안 필터·관찰기록 내보내기
│   │   │   ├── NavigationalWarningPanel.tsx # 정적 항행경보 목록·원문 상세·수집 상태
│   │   │   ├── mapInformationOrder.ts       # 지도 렌더링과 분리된 기기별 기본 카드 순서
│   │   │   ├── FieldReportModal.tsx         # 현장정보 이메일 제보 & 지도 위치 선택 모달
│   │   │   ├── PorpoiseObservationModal.tsx # 개인 상괭이 관찰 기록 추가/수정/삭제 모달
│   │   │   └── PorpoiseExportButton.tsx # 로그인 실명 확인 및 전체 관찰기록 CSV 공유·다운로드
│   │   └── navigation/
│   │       ├── RouteTimeCalculator.tsx      # 바닷길 시간계산기 패널 (예상시간·이동경로·구간거리·되돌리기)
│   │       ├── PortSelectModal.tsx          # 136개 항구·선착장 초성/별칭/섬/GPS 거리순 검색 모달
│   │       ├── MarineWeatherPanel.tsx       # ECMWF 전용 해상 기상상태 3단계 판정 패널 (항로 해역 칩 연동)
│   │       └── WeatherThresholdSettings.tsx # 기상 판정 기준값(풍속·파고) 설정 및 데이터·기술 출처 센터 모달
│   ├── config/
│   │   ├── appVersion.ts              # 앱 릴리즈 버전(APP_VERSION) 및 데이터셋 버전 단일 정본
│   │   └── dataSources.ts             # 6대 데이터·API·지도·알고리즘 출처 및 오프라인 동작 매트릭스 단일 정본(SSOT)
│   ├── data/
│   │   └── coastlinePolygons.ts       # 한려해상(통영·거제·고성·창원) 378개 실측 해안선·도서 폴리곤(12,794정점) 정본
│   ├── hooks/
│   │   ├── useSearchKeyboardInset.ts # 수색 설정·GPS Dock의 visualViewport 키보드 여백 (지도 fit 없음)
│   │   ├── usePorpoiseLocationPicker.ts # 상괭이 활성 버튼 재클릭 GPS·수동 위치 선택·늦은 응답 차단
│   │   ├── useActivityPermits.ts     # 직원 공유 허가구역·관리자 구독 및 KST 기간 판정
│   │   ├── useCalendarDayConditions.ts # 날짜 상세 전용 조석·정오 날씨 구독 (월간 달력과 분리)
│   │   ├── useFirebaseAuth.ts         # Google 로그인·본인 실명 프로필 상태 및 계정 동작
│   │   ├── useSharedCalendar.ts       # 선박·월·계정별 Firestore 구독 및 정리
│   │   ├── useCalendarWeather.ts      # 캐시 우선 날씨 표시·한국 날짜/3시간 갱신·재진입 구독
│   │   ├── useVesselExpiry.ts         # 계정별 선박관리 로컬 저장 및 알림 갱신
│   │   ├── useAnnouncements.ts        # UID별 공지 관리자 확인·게시 공지 실시간 수신
│   │   ├── useAppRoute.ts             # URL Query 딥링크, Depth-Aware 히스토리 라우터(navigateHome), 프리셋 관리
│   │   ├── useAppConfig.ts            # app_config.json + IndexedDB 레이어 통합 로더 및 즉시 운영 반영
│   │   ├── useMapLayerList.ts         # 기기별 빠른 레이어 목록 설정 및 순서 저장
│   │   ├── useMarineWeather.ts        # ECMWF API 병렬 조회, KST 타임스탬프 매칭 및 3단계 등급 연산
│   │   └── usePorpoiseStorage.ts      # 상괭이 관찰 기록 localStorage 영속화
│   ├── utils/
│   │   └── geojsonMeta.ts             # 초기 부팅용 무의존성 WGS84 GeoJSON 메타데이터·BBox 정규화 유틸리티
│   ├── services/
│   │   ├── porpoiseLocationPicker.ts  # GPS 중복 요청·타임아웃·선택 세대 제어 (관찰 저장과 분리)
│   │   ├── porpoiseExportService.ts   # 현지 조사표 14열 CSV·UTF-8 BOM·기본 파일 공유·다운로드 (저장소 쓰기 없음)
│   │   ├── calendarDayConditions.ts   # KHOA 재사용·IFS/WAM 정오 결합·ENS 강수확률·요청 병합
│   │   ├── activityPermitModel.ts     # 원본 DMS·WGS84·다각형 검증·월 단위 만료·지도 레이어
│   │   ├── activityPermitService.ts   # 작성자 트랜잭션·별도 조사 일정 및 구역 스냅샷
│   │   ├── khoaTideSchema.ts          # KHOA 32일 묶음 검증·갱신 시각·신선도
│   │   ├── khoaTideService.ts         # 날짜 상세 카드용 정적 조석 JSON 검증·조회
│   │   ├── navigationalWarningService.ts # 정적 항행경보 검증·조회·KST 시각·상태
│   │   ├── navigationalWarningMap.ts # 검증된 항행경보 좌표·도형 및 기존 hazard 지도 연결
│   │   ├── firebaseClient.ts          # VITE_FIREBASE_* 기반 SDK 초기화 (설정 누락 시 기존 기능 유지)
│   │   ├── userProfileService.ts      # UID별 실명 프로필 서버 조회·저장 및 한글 두 글자 검증
│   │   ├── pwaInstallation.ts         # 조타실의 기기별 홈 화면 추가 안내 (실제 설치 가능 여부는 브라우저 이벤트 기준)
│   │   ├── calendarRepository.ts      # 기존 로컬 일정 호환 및 선박 선택 저장
│   │   ├── calendarFirestoreService.ts # 공유 일정 실시간 조회·트랜잭션 저장
│   │   ├── calendarWeatherCache.ts    # 지역·날짜별 날씨 캐시·요청 병합·실패 시 보존
│   │   ├── announcementModel.ts       # 공지 형식·정렬·순환·단일 관리자 UID 판별
│   │   ├── announcementService.ts     # 게시 조건 쿼리·공지 실시간 조회·관리자 쓰기 트랜잭션
│   │   ├── sharedCalendarModel.ts     # 공유 형식·한국 날짜·충돌 검사·로컬 백업 읽기
│   │   ├── vesselExpiry.ts            # 선박·선원 항목, 명부, 프리셋과 만료 판정
│   │   ├── engineMaintenance.ts      # 101호 주기관 정비주기·사용시간·정비 이력 계산
│   │   ├── vesselExpiryBackup.ts      # 선박·선원 ZIP 백업과 이전 선박 전용 ZIP 읽기
│   │   ├── vesselMemo.ts              # 선박별 메모·조치 이력과 목록 필터
│   │   ├── vesselMemoStorage.ts       # 계정별 정비·관리 메모 및 사진 IndexedDB
│   │   ├── routeIslandLabels.ts       # 실제 항구·해안선 데이터의 섬 이름을 경로 순서대로 표시
│   │   ├── straightRouteService.ts     # 클릭 좌표 보존·순서 번호·마지막 점 제거
│   │   ├── kakaoMapLoader.ts          # KAKAO_MAP_API_KEY 기반 SDK 동적 로더, 줌 레벨 변환기, 도메인 검증 진단기
│   │   ├── spatialFileParser.ts       # .gpkg, .zip(.shp/.dbf/.prj/.cpg), .geojson, .kml 인앱 파서 & EPSG:5179/CP949 자동 변환
│   │   ├── spatialFeatureEditing.ts   # 지도 피처 속성의 표시와 편집 대상 판정
│   │   ├── layerStorageService.ts     # IndexedDB + localStorage 레이어 영속 저장소 및 12개 버전 스냅샷 롤백
│   │   ├── githubLayerSyncService.ts  # [저장] 시 GitHub Git Data API 기반 원격 main 브랜치 원자적 자동 커밋
│   │   ├── ecmwfWeatherService.ts     # ECMWF IFS(풍속) + WAM(파고) 전용 URL 생성 및 KST 타임스탬프 결합기
│   │   ├── weatherThresholdStorage.ts # 공통 기상 기준 저장·복원 및 구형 기본값 호환 처리
│   │   ├── emailReportService.ts      # 현장제보 본문·사진 공유 및 미지원 환경 ZIP 저장
│   │   ├── searchSettingPreferences.ts # 계정별 마지막 확정 수색 설정 및 내부 증감 규칙
│   │   ├── routeGeoService.ts         # Haversine 직선거리·예상시간 계산 및 실측 해안선 교차 경고
│   │   ├── routeLegLabelService.ts    # 줌 레벨·구간 길이 적응형 지도 구간 배지(시간·NM) 포맷팅 서비스
│   │   ├── routePortSelectionService.ts # 136개 등록 항구 즉시 선택(applyDirectPortSelection)·유효성 검증·편집 후 정규화 서비스
│   │   └── workspaceDraftRepository.ts# 항로·선속·필터·제보자명 localStorage 드래프트 영속화 및 GPS 오류 분류기
│   ├── tests/
│   │   ├── calendarRepository.test.ts # 달력 월 배열·선박 분리·수정·삭제·저장 복원 테스트
│   │   ├── calendarWeatherCache.test.ts # 날씨 복원·갱신·실패·응답 순서·중복 요청 검사
│   │   └── coreServices.test.ts       # 핵심 도메인(해상 항로·즉시 항구 선택·기상·딥링크·워크스페이스·출처·EGM 계약) 단위 테스트
│   └── types/                         # 도메인별 TypeScript 엄격 타입 정의 (kakao, config, spatialLayer, docking, port, route, weather, porpoise, report)
├── DEPLOY_GUIDE.md                    # 비개발자 운영자용 데이터 교체 및 무상 배포 가이드
├── README.md                          # 프로젝트 개요 문서
└── vite.config.ts                     # Vite + Tailwind v4 + Workbox PWA 설정
```

---

## 4. 로컬 개발 및 검증 명령

Google 로그인·실명 등록의 환경변수와 1단계 콘솔 설정은 [Firebase 로그인 설정 안내](docs/FIREBASE_AUTH_SETUP.md)를 참고하세요. 2단계 공유 달력의 코드·로컬 규칙은 구현되었으며 운영 반영은 승인 대기 중입니다. 기존 localStorage 일정은 원본을 보존하고 공유 일정과 분리하며 자동 이전하지 않습니다. 규칙 게시·검증 절차는 [공유 달력 인수인계](HANDOVER.md)를 참고하세요.

```bash
# 의존성 설치
npm install

# 단위 테스트 실행 (Node.js 내장 테스트 러너 · 13개 핵심 도메인 검증)
npm test

# 정적 린트 검사 (oxlint 116개 규칙)
npm run lint

# 프로덕션 빌드 (TypeScript 타입 검증 + Vite 번들링 + Workbox 서비스 워커 생성)
npm run build

# 전사 데이터·버전·항로 그래프·SW 프리캐시 무결성 검증
npm run verify

# 로컬 개발 서버 실행
npm run dev
```


### 갯바위 접안정보

- [src/services/rockDockingModel.ts](src/services/rockDockingModel.ts): 섬 이름·사진·선박 범위 검증과 조위 보간
- [src/services/rockDockingService.ts](src/services/rockDockingService.ts): 공동 지점·메모 및 작성자 리비전 트랜잭션
- [src/services/rockDockingPhotos.ts](src/services/rockDockingPhotos.ts): WebP 우선·JPEG 대체 압축과 인증된 Storage 지연 로딩
- [src/services/rockDockingPhotoPlan.ts](src/services/rockDockingPhotoPlan.ts): 고정 4슬롯 배정·메타데이터 커밋·사진 복구 흐름
- [src/services/photoImage.ts](src/services/photoImage.ts): 브라우저 사진 디코딩, 크기 제한 및 반환 MIME 확인
- [src/services/rockDockingPhotoStorage.ts](src/services/rockDockingPhotoStorage.ts): 인증된 SDK 파일 백업·업로드·교체·삭제 어댑터
- [src/hooks/useRockDocking.ts](src/hooks/useRockDocking.ts): 로그인 UID 범위 지점·공통 섬 구독

[운영 준비 사항](docs/ROCK_DOCKING.md)

### KHOA 날짜별 조위 시계열

- [src/services/khoaTideSeriesSchema.ts](src/services/khoaTideSeriesSchema.ts): 날짜별 288개 × 2지점·다음 자정·공식 검증 미확인 상태 및 신선도
- [src/services/khoaTideSeriesService.ts](src/services/khoaTideSeriesService.ts): 명시적 날짜 요청만 수행하는 중복 방지·LRU 메모리 캐시 접근 서비스

[시계열 수집·캐시 운영](docs/KHOA_TIDE_SERIES.md)

- [src/services/rockDockingTrialTides.ts](src/services/rockDockingTrialTides.ts): 미검증 메타데이터를 유지하는 시험 운영용 5분 보간·참조 지점 비교
- [src/hooks/useRockTrialTides.ts](src/hooks/useRockTrialTides.ts): 갯바위 사용 시에만 날짜 자료를 공유하고 현재 시각을 갱신
- [src/tests/rockDockingTrialTides.test.ts](src/tests/rockDockingTrialTides.test.ts): 시험 보간·날짜 경계·선박별 범위·실패 안전 검증

- [src/services/gpsPositionRequest.ts](src/services/gpsPositionRequest.ts): 기존 GPS·MOB 공통 위치 요청과 응답 취소
- [src/services/foregroundGps.ts](src/services/foregroundGps.ts): 화면·가시성별 일반 위치 갱신과 현재 위치 마커 구독
- [src/services/mobSupport.ts](src/services/mobSupport.ts): MOB 준비·활성·종료 상태 및 요청 수명
- [src/hooks/useMobSupport.ts](src/hooks/useMobSupport.ts): 바다수첩 MOB 상태 구독과 화면 이탈 처리
- [src/tests/mobSupport.test.ts](src/tests/mobSupport.test.ts): MOB 타이머·GPS 실패·늦은 응답 단위 검증
- [src/tests/mobSupport.browser.mjs](src/tests/mobSupport.browser.mjs): 두 지도 엔진 MOB 버튼·GPS·모바일 회귀 검증

- [src/tests/mobPosition.browser.mjs](src/tests/mobPosition.browser.mjs): MOB 임시·확정 위치, 수정 취소, 종료 확인 및 지도 엔진 전환 검증

MOB 1·2단계는 클라이언트 메모리 상태만 사용한다. 지도 터치 임시 위치와 확정 위치를 분리하며 확정 버튼으로만 교체한다. 앱 내 화면 이동 시 확정 위치를 유지하고 미확정 편집은 취소한다. 종료 확인을 취소하면 원래 상태를 보존한다. 새로고침 복원·서버 저장·GPS의 MOB 자동 복사는 구현하지 않는다.

- [src/services/mobNavigation.ts](src/services/mobNavigation.ts): MOB Haversine 거리·초기 진방위 및 신선도/정확도 상수
- [src/tests/mobNavigation.test.ts](src/tests/mobNavigation.test.ts): MOB 계산·GPS 감시·오래됨·세션 수명 검증
- [src/tests/mobTracking.browser.mjs](src/tests/mobTracking.browser.mjs): MOB 지속 GPS·거리·점선·오류 복구·지도 전환 검증

MOB 3단계는 활성 세션당 고정밀 즉시 요청 1개와 watchPosition 감시 1개를 사용한다. timeout은 수신 주기가 아니다. 측정 시각 기준 30초 경과는 갱신 지연으로, 정확도 50m 초과는 별도 참고 경고로 표시한다(안전 기준 아님). GPS 감시 오류 후 후속 수신을 허용하며, 백그라운드 복귀 시 오류/오래됨이면 기존 감시를 정리한 뒤 재시도한다. 종료/앱 종료는 감시와 타이머를 정리하고 늦은 콜백을 무시한다. 웹 백그라운드 추적을 보장하지 않는다. 거리 계산은 반경 6371000m Haversine, 1852m/NM, 초기 진방위 atan2이며 내부 반올림 없이 표시만 정리한다. 점선은 직선 연결이며 안전한 항로나 선수방향 지시가 아니다.


## 수색지원 4-1단계: 구역 편집 (로컬)

- [src/services/searchAreaGeometry.ts](src/services/searchAreaGeometry.ts): WGS84 수색계획 타입과 지역 등거리 투영·이동·크기·회전 계산
- [src/services/searchAreaState.ts](src/services/searchAreaState.ts): 확정·편집·미리보기 상태 분리 및 취소 복원
- [src/hooks/useSearchArea.ts](src/hooks/useSearchArea.ts): 화면 이탈 및 다른 작업 전환 정리
- [src/components/map/SearchAreaOverlay.tsx](src/components/map/SearchAreaOverlay.tsx): 공통 SVG 편집기와 포인터 수명·지도 잠금
- [src/components/notebook/SearchAreaPanel.tsx](src/components/notebook/SearchAreaPanel.tsx): 수색 방식 SVG 선택과 구역 확정·수정 패널
- [src/tests/searchArea.test.ts](src/tests/searchArea.test.ts): 지리 계산·상태·MOB 대기 분리 테스트
- [src/tests/searchArea.browser.mjs](src/tests/searchArea.browser.mjs): 두 지도·터치·확대·엔진 전환·MOB 상호 배제 검증

첫 터치는 기존 MOB 5초 준비와 수색 메뉴를 함께 연다. 시간 만료는 MOB 대기만 종료하며 메뉴는 유지한다. 패턴 선택은 MOB 대기를 취소한다. 활성 MOB에서는 구역 편집을 시작하지 않는다. 확정 구역은 메모리에서 유지하고, 이탈/취소는 미확정 편집안만 버린다. 수색 항적은 아래 4-2단계, 명시적으로 저장한 계획의 새로고침 복원·반출은 4-3단계에서 추가한다. 서버 저장은 사용하지 않는다.

지리 좌표가 원본이며 구면 지역 방위정거도법(AEQD)의 동/북 미터 좌표에서 직사각형과 정사각형을 계산한다. 회전각은 진북 기준 시계 방향이다. 초기 정사각형 한 변 1NM는 편집용 시작값이다. 최소 변 1m는 소수 6자리 좌표 표시(약 0.1m)에서 퇴화/중복 꼭지점을 방지하는 편집 제한이며 운용 기준이 아니다. 중심-꼭지점 반경 0.05rad(약 318.55km) 이하에서 투영 횡축 축척 오차 c/sin(c)-1은 0.042% 미만이다. 이 범위를 넘는 도형과 극점/비정상 좌표는 거부한다. 타원체 정밀 측량 또는 대양 규모 구역에는 별도 지리 모델 검토가 필요하다.

두 SDK는 지리↔화면 투영만 담당한다. [Kakao MapProjection 공식 명세](https://apis.map.kakao.com/web/documentation/#MapProjection)의 containerPointFromCoords/coordsFromContainerPoint와 Leaflet의 대응 API를 사용한다. 드래그는 포인터 캡처·requestAnimationFrame으로 SVG와 좌표 미리보기만 갱신하고 종료 때 편집안을 반영한다. 취소/포인터 유실/엔진 교체는 시작 상태를 보존하며 지도 잠금을 원래 상태로 복구한다. 수색구역은 안전 항로나 실제 수색 항적이 아니다.


## 수색지원 4-2단계: 계획 항적 (로컬)

- [src/services/searchTracks.ts](src/services/searchTracks.ts): 간격·진북 방향 기반 경계 교차, 왕복/확대사각형 항적 및 NM·kn 계산
- [src/components/notebook/SearchTrackSettings.tsx](src/components/notebook/SearchTrackSettings.tsx): 빈 초기 입력, 즉시 요약, 부분 구간·계산 한계 안내
- [src/components/map/searchMapLayers.ts](src/components/map/searchMapLayers.ts): 공통 레이어 순서와 변경 시에만 갱신하는 지도 연결
- [src/components/map/kakaoSearchLayers.ts](src/components/map/kakaoSearchLayers.ts): 기존 CustomOverlay·MapProjection 기반 포인터 투과 SVG 항적
- [src/tests/searchTracks.test.ts](src/tests/searchTracks.test.ts): 경계·회전·증가 규칙·잘못된 입력·거리·시간·설정 복원 테스트
- [src/tests/searchTracks.browser.mjs](src/tests/searchTracks.browser.mjs): 두 지도·320/390/1280px·실시간 미리보기·스타일·캐시 검증

간격(NM)·항적 방향(진북 기준 0° 이상 360° 미만, 소수 지원)·속력(kn)은 빈 값으로 시작하며 운용 권장값이나 선박 프리셋을 제공하지 않는다. 입력 중 결측/잘못된 값 또는 구역 재지정 중에는 기존 계획선을 숨긴다. 편집 중 설정과 형상은 별도 드래프트이며 취소/화면 이탈 시 확정 상태로 복원된다. 확정 상태의 설정 변경은 메모리에 유지된다.

평행선은 지역 AEQD 미터 좌표에서 입력 방향의 법선으로 구역을 투영하고, 정확한 입력 간격으로 대칭 배치한 직선과 네 변의 교차 구간을 왕복 연결한다. 간격을 맞추기 위해 값을 임의로 줄이지 않는다. 연결 구간은 볼록 구역 안의 직선이며 실제 선회반경/항행 가능성은 보장하지 않는다. 확대사각형은 기준점에서 입력 방향으로 s,s,2s,2s,… 길이와 시계 방향 90° 전환을 반복한다. 처음 경계를 넘는 구간을 경계에서 절단한 뒤 종료하고 부분 구간을 표시한다. 구역 회전과 수색 방향은 독립적이다. 방향은 기존 지역 지리 프레임의 진북을 기준으로 한다.

총거리는 연결 구간을 포함한 각 WGS84 경유점 사이의 Haversine 거리를 합산하며 1852m/NM로 환산한다. 시간은 거리(NM)/속력(kn)이고 내부 계산은 반올림하지 않는다. 테스트용 1NM×1NM 구역·간격0.1NM·방향0°·속력6kn은 약10.90NM, 1시간49분, 수색10구간이다(운용 권장값 아님). 데이터는 SearchTrackPlan의 영역·설정·경유점·구간·거리·시간·시각으로 직렬화 가능하며 GeoJSON 순서는 [lng,lat]이다. 저장/반출은 아래 4-3단계에서 제공한다.

전체 연결 구간 2048개는 계산·렌더링 예산이며 운용 제한이 아니다. 초과하면 전체 항적 생성을 실패 처리하고 이전 선을 제거한다. 미리보기 계산 결과는 구역/설정 참조별로 재사용하고, 속력만 바뀌면 지도 경유점을 다시 그리지 않는다. Leaflet은 네이티브 Pane/Polygon/Polyline, Kakao는 기존 CustomOverlay와 포인터 투과 SVG를 사용한다. Leaflet은 구역410 < 계획420 < 향후 실제GPS430 < MOB연결440 < 표식600 순서를 예약한다. Kakao는 기존 지명 표식140·접안 표식230·경보 표식380·내위치1000 아래에 구역100 < 계획110 < 향후 실제GPS120 순서를 사용한다. 실제 GPS 항적은 생성하지 않는다. 노란 #FFD600 3px 점선에 어두운6px 외곽선을 겹친다.

## 수색지원 4-3단계: 기기 저장·QGIS 반출 (로컬)

- [src/services/searchPlanRecord.ts](src/services/searchPlanRecord.ts): 저장 스키마·요약·이름·시각·좌표 및 생성 항적 일관성 검사
- [src/services/searchPlanRepository.ts](src/services/searchPlanRepository.ts): 독립 IndexedDB와 원자적 저장·수정·삭제·활성 계획 관리
- [src/services/performedSearchArea.ts](src/services/performedSearchArea.ts): 명시적으로 확정한 수행 직사각형·메모·GPS 초안 및 로컬/공용 중복 검증
- [src/services/performedSearchSharing.ts](src/services/performedSearchSharing.ts): Google 로그인·프로필 확인 후 수행구역 공유, 작성자 및 기존 calendarAdmins 관리자 쓰기·revision 및 operationId 검증, GPS 원본 비공유
- [src/hooks/usePerformedSearch.ts](src/hooks/usePerformedSearch.ts): 수행구역 초안·저장·공유·기록별 GPS 표시 및 계정별 메모리 상태
- [src/services/searchPlanExport.ts](src/services/searchPlanExport.ts): RFC 7946 GeoJSON 및 기존 fflate 기반 ZIP 반출
- [src/services/searchPlanPresentation.ts](src/services/searchPlanPresentation.ts): 수색 설정 화면과 요약의 거리·크기·좌표 공통 표기
- [src/services/searchPlanSummaryText.ts](src/services/searchPlanSummaryText.ts): ZIP의 `수색계획 요약.txt`에 저장된 계획별 정보를 UTF-8 BOM으로 기록
- [src/hooks/useSearchPlanLibrary.ts](src/hooks/useSearchPlanLibrary.ts): 지연 복원·변경 충돌 방지·갱신/새 계획 저장
- [src/components/notebook/SearchPlanLibraryPanel.tsx](src/components/notebook/SearchPlanLibraryPanel.tsx): 기록함·이름 변경·복제·삭제 확인·다중 선택
- [src/tests/searchPlanLibrary.test.ts](src/tests/searchPlanLibrary.test.ts): 스키마·손상·좌표 폐합·경도 우선·반출·복원 검증
- [src/tests/searchPlanRepository.browser.mjs](src/tests/searchPlanRepository.browser.mjs): 실제 Chrome IndexedDB 트랜잭션·저장 공간 오류·충돌·손상 검증
- [src/tests/searchPlanLibrary.browser.mjs](src/tests/searchPlanLibrary.browser.mjs): 320/390/1280px, 실제 Leaflet·Kakao 대역, 저장/복원/다중 반출 흐름

확정 구역과 유효한 항적이 있을 때 `계획 저장`을 제공한다. 기록함은 설정 패널에서 열며, 복원된 구역이 없는 새 접속에서는 수색지원 메뉴에서도 연다. 저장 후에는 수정 시 기존 계획 갱신 또는 새 계획으로 저장할 수 있다. 복제는 새 UUID를 사용하며 지도에 불러온 원본을 교체하지 않는다. 불러오기로 현재 편집을 바꾸거나 기록을 삭제하기 전 확인한다. 활성 MOB에서는 기록함을 숨기며, GPS/MOB 상태는 저장·복원하지 않는다.

별도 DB `bada_search_plans_v1`(DB 버전 2, 기존 버전 1에서 자동 이전)의 `plans`에는 전체 계획, `summaries`에는 목록용 메타데이터, `meta`에는 마지막 활성 계획 ID를 저장한다. 세 저장소 변경은 하나의 readwrite 트랜잭션으로 커밋하며 완료 이벤트 전에는 성공으로 표시하지 않는다. 기존 공간·달력 저장소는 변경하지 않는다. schemaVersion/generatorVersion은 각각 1이며 미래 버전과 손상 기록은 거부하고 원본을 삭제하지 않는다. revision 비교로 다른 탭의 갱신을 덮어쓰지 않는다. 계획 불러오기·반출 시 좌표 및 설정으로 항적을 재검산해 저장 경유점·거리·시간의 불일치를 차단한다.

새로고침 후 마지막 저장/불러오기 계획을 확정 상태로 복원한다. 저장되지 않은 편집과 MOB/GPS는 자동 복원하지 않는다. DB 응답 전에 사용자가 편집·메뉴·MOB 작업을 시작했거나 화면을 이탈하면 늦은 복원이 현재 상태를 덮어쓰지 않는다. 저장소 권한/공간 오류를 빈 기록으로 간주하지 않으며, 메모리에 있는 확정 계획은 저장 실패 시에도 GeoJSON으로 별도 백업할 수 있다. 브라우저 데이터 삭제·iOS 정리로 기록이 사라질 수 있으므로 중요한 계획은 반출한다. 다른 origin/기기와 자동 공유되지 않는다.

GeoJSON은 WGS84 `[경도, 위도]`이며 Polygon 외곽은 반시계 방향의 폐합된 5개 좌표, 계획 항적은 LineString, 기준점은 Point다. 단일/선택 계획 GeoJSON은 세 종류를 포함한 FeatureCollection이며 QGIS에서 객체 종류별로 구분할 수 있다. ZIP은 `search_areas.geojson`, `planned_tracks.geojson`, `search_points.geojson`의 동종 객체별 FeatureCollection 세 파일이다. 공통 plan_id/plan_name/search_method/created_at/updated_at 및 간격·진방향·kn·NM·시간·회전·크기·부분 구간 속성을 보존한다. 날짜변경선 통과는 현 버전에서 잘못된 장거리 도형으로 반출하지 않고 거부한다.

4-3단계에서는 GPS 기록을 생성하지 않으며 아래 4-4단계에서 추가한다. 여러 GPS 세션이 각 sessionId와 planId로 연결되도록 독립 타입만 준비했다. GeoJSON 다시 가져오기는 이번 단계에서 구현하지 않는다. 추후 세 레이어의 plan_id 결합, 필수 속성·폐합·좌표·항적 재검산, 중복 ID 처리와 트랜잭션 저장을 검증하는 별도 가져오기 흐름이 필요하다. 반출 파일은 공간 분석·백업용이며 임의 외부 GeoJSON을 앱의 신뢰된 계획으로 직접 로드하지 않는다.

## 수색지원 4-4단계: 실제 GPS 항적 (로컬)

- [src/services/searchGpsModel.ts](src/services/searchGpsModel.ts): GPS 회차·품질·중단 구간·거리 검증 및 연속 구간 분리
- [src/services/sharedSearchHistoryModel.ts](src/services/sharedSearchHistoryModel.ts): 직원 공용 수색이력 스키마·공유 전 검증·결정적 ID
- [src/services/sharedSearchHistoryService.ts](src/services/sharedSearchHistoryService.ts): Google 로그인·본인 프로필 및 기존 calendarAdmins 기반 권한 판별, 공유본 트랜잭션·revision·재시도·삭제 표식
- [src/services/searchHistoryMapModel.ts](src/services/searchHistoryMapModel.ts): 가짜 계획·세션 없이 로컬·공용 지도 모델 변환, 정확한 원본/구역 중복 처리와 선박·출처 필터
- [src/services/searchRecordManagement.ts](src/services/searchRecordManagement.ts): 지도 기록에서 검증 가능한 로컬 관리 링크만 선택하며 공용 원본 ID로 로컬 기록을 추정하지 않음
- [src/services/sharedSearchMapStore.ts](src/services/sharedSearchMapStore.ts): 계정별 메모리 전용 공용 지도 조회 상태, OFF/계정 변경 응답 무효화, 마지막 정상 조회 및 오류 구분
- [src/hooks/useSharedSearchMap.ts](src/hooks/useSharedSearchMap.ts): 레이어 ON·로그인 상태 게이트, 명시적 새로고침과 공유본 변경/권한 거부 알림 연결
- 공용 지도는 `수색이력` 레이어가 ON일 때만 서버에서 조회합니다. 실시간 구독·자동 영속 저장은 하지 않으며, 네트워크 오류 시 마지막 정상 조회 시각과 이전 자료임을 표시합니다. 관리자 기록함 조회는 레이어와 독립적입니다.
- 공용 공유본 목록은 문서별로 검증하며, 잘못된 문서는 원본을 유지하고 정상 목록에서 격리합니다. 일반 직원에게는 누락 안내만 표시하고, 수색 관리자에게만 최소 메타데이터와 복구 작업을 제공합니다.
- 불량 문서의 명시적 관리자 삭제는 변경 지문을 재확인한 뒤 원본 삭제와 `sharedSearchHistoryDeletions/{id}` 원장 생성을 한 트랜잭션으로 처리합니다. 원장은 수정·삭제할 수 없으며 동일 ID의 재생성을 차단합니다. 정상 공유본의 기존 논리 삭제는 유지합니다.
- [src/tests/sharedSearchRecovery.test.ts](src/tests/sharedSearchRecovery.test.ts): 개별 격리·안전한 변경 지문·지원 불가 값 검증
- [src/tests/firebaseSearchHistoryRecovery.rules.mjs](src/tests/firebaseSearchHistoryRecovery.rules.mjs): 관리자 복구·원자적 원장·권한 철회·충돌·네트워크·페이지 경계 검증
- [src/tests/sharedSearchRecovery.browser.mjs](src/tests/sharedSearchRecovery.browser.mjs): 직원 상세 비공개·관리자 확인·실패/재시도·계정 전환·정상 목록 유지 검증
- [src/components/notebook/SearchShareControl.tsx](src/components/notebook/SearchShareControl.tsx): 계획·GPS 회차 공유 미리보기와 명시적 확인
- [src/components/notebook/SharedSearchHistoryManager.tsx](src/components/notebook/SharedSearchHistoryManager.tsx): 로컬 기록과 독립적인 공유본 관리
- [src/services/searchGpsRecorder.ts](src/services/searchGpsRecorder.ts): 명시적 시작/일시정지/재개/종료, 세션 수명·중간 저장·복구
- [src/hooks/useSearchGpsRecorder.ts](src/hooks/useSearchGpsRecorder.ts): 기존 고정밀 GPS 서비스·Web Locks·백그라운드 이벤트 연결
- [src/components/notebook/SearchGpsControls.tsx](src/components/notebook/SearchGpsControls.tsx): 작은 기록 컨트롤과 중단 기록 복구
- [src/tests/searchGps.test.ts](src/tests/searchGps.test.ts): GPS 품질·연속 거리·MOB·중단·저장 실패·반출 검증
- [src/tests/searchGps.browser.mjs](src/tests/searchGps.browser.mjs): 실제 Leaflet/Kakao 대역, 320/390/1280px, GPS 대역·새로고침 복구·레이어·반출
- [src/tests/searchGpsRepository.browser.mjs](src/tests/searchGpsRepository.browser.mjs): 실제 Chrome IndexedDB v1→v2 이전·회차 연결·작성 잠금·삭제 보호

확정 구역과 유효한 계획 항적에서 `항적 기록 시작`을 눌러야 기록한다. 시작 시 저장된 계획과 같으면 읽기만 수행한다. 미저장 변경이 있으면 기존 계획 저장·새 계획 저장·변경 취소 후 기존 계획 사용·기록 취소를 명시적으로 선택하며, 저장 실패 시 GPS를 시작하지 않는다. 이후 계획 ID는 고정하고 planRevision/plannedDistanceNm을 회차에 기록하며, 계획 수정으로 이전 GPS 좌표를 변경하지 않는다. 새 회차마다 UUID를 만들고 한 계획에 여러 회차를 연결한다. 기존 계획명 변경·수정·복제·GeoJSON 기능은 유지한다. 연결된 GPS 회차가 있으면 계획 삭제를 차단하며, 해당 회차를 먼저 반출하고 종료된 회차를 개별 확인·삭제한 뒤 계획을 삭제한다.

앱 루트의 별도 기록 컨트롤러가 고정밀 watchPosition 하나만 관리한다. 일반 GPS 변환/오류 처리와 위치 표시를 재사용하지만 MOB watcher와 수명을 섞지 않는다. MOB 활성화의 첫 GPS 요청 전에 일반 기록을 일시정지한다. MOB 종료 후 자동 재개하지 않는다. 앱 내부 메뉴 이동은 기록을 유지하며, 화면 잠금/백그라운드(pagehide/visibilitychange)는 일시정지한다. 종료한 watcher의 늦은 콜백은 epoch 검사로 무시한다. 위치 갱신 주기를 보장하지 않으며, 화면 켜짐 유지·백그라운드 추적·GPS 경로 안내는 추가하지 않는다.

기술적 필터(운용/안전 기준 아님)는 SEARCH_GPS_LIMITS에서 조절한다. 측정 후 30초 이상 지연, 연속 측정 간격 30초 이상, 정확도 100m 초과, 계산 속도 50m/s 초과 점프를 거리/표시에서 제외하거나 새 구간으로 나눈다. 부정 좌표·미래/중복/역순 시각은 유효 점으로 사용하지 않는다. 불확실 점은 가능한 수치와 quality/receivedAt을 보존하고, GPS 오류·일시정지·MOB·복구의 중단 시작/종료 시각과 사유를 남긴다. 유효한 동일 segment 내에서만 Haversine 거리(1852m/NM)를 합산하며 중단 구간을 직선으로 잇지 않는다. elapsedMs는 일시정지를 제외한 기록 가동시간, 시작/종료 시각은 전체 회차의 시간 범위다. 회차당 50,000점은 브라우저 메모리/트랜잭션 크기 보호를 위한 기술 한도이며 도달 시 자동 일시정지한다. 종료·반출 후 새 회차를 사용할 수 있다.

기존 `bada_search_plans_v1` DB는 버전 2로 자동 이전하며 기존 세 저장소를 보존하고 gpsSessions 저장소(planId 인덱스)를 추가한다. GPS schemaVersion은 1이다. 15초마다 및 일시정지/종료 때 원자적으로 저장하고, 저장 공간/권한/충돌 오류 시 watcher를 멈추고 메모리의 점을 보존해 재저장을 제공한다. 정상 저장되지 않은 회차를 완료로 표시하지 않는다. 강제 종료 시 비동기 저장은 보장할 수 없고 마지막 정상 체크포인트 이후 점은 유실될 수 있다. 새로고침 후 미완료 기록은 복구 안내만 제공하며 watcher를 자동 시작하지 않는다. 복구는 중단 상태로 저장하고 직접 재개해야 한다.

동시 탭은 Web Locks와 세션 revision·원자적 gps-current/gps-writer 메타로 보호한다. Web Locks 사용 중이던 문서가 종료되면 새 탭이 배타 잠금 취득을 확인한 후 복구한다. Web Locks 미지원 환경은 45초 lease를 15초 저장 때 갱신하며, 이전 잠금이 만료되기 전에는 복구를 거부할 수 있다. 만료/소유권·revision이 바뀐 이전 기록자는 새 기록을 덮어쓰지 않는다. 브라우저·기기 간 공동 GPS 저장은 없다.

실제 항적은 Leaflet 기존 Pane/Polyline, Kakao 기존 CustomOverlay/투영 SVG를 재사용한다. #E53935 2px 실선이며 계획선 위, MOB/내 위치 표식 아래에 둔다(Leaflet 430, Kakao 120). 좌표 변경 시에만 갱신하고 지도 클릭을 가로채지 않는다. 엔진 전환과 화면 이동 후 동일한 지리 구간을 다시 표시한다.

기록함의 각 계획에서 `GPS 기록`을 열어 여러 회차의 시각·거리·상태를 보고 지도 표시, 회차별/선택 회차 GeoJSON 반출, 종료 회차 삭제를 할 수 있다. 연속 구간이 없는 회차의 단독 반출은 거부한다. GPS 회차가 있는 계획의 ZIP에는 기존 세 파일에 `actual_tracks.geojson`을 추가한다. 회차별 LineString/MultiLineString이며 각 중단 구간은 별도 좌표 배열이다. plan_id/session_id/plan_revision, 시작·종료·상태·NM·가동시간·좌표 수·구간 ID·제외 점 수를 기록한다. geometry에는 유효한 연속 점만 포함하며 WGS84 [경도, 위도]를 사용한다. QGIS 표시 색상은 GeoJSON만으로 자동 보장되지 않는다. feature_role과 식별 속성을 기준으로 추후 .qml을 추가할 수 있지만 이번에는 생성하지 않는다. GPX, 실제 항적 기반 수색구역 수정, 완료율/확률 및 Firebase 저장은 구현하지 않는다.

5B-2에서 GPS 상태·핵심 조작을 [SearchGpsDock](src/components/notebook/SearchGpsDock.tsx)의 하단 고정 영역으로 분리한다. 기존 단일 recorder·저장·복구 정책은 유지하며, GPS 버튼은 최소 48px 높이와 12px 간격을 사용한다. 설정 패널과 이력 상세는 Dock 높이만큼 위로 배치한다. MOB Host가 선택한 실제 native/custom 모달 내부로 Dock을 옮겨 포커스와 터치 경계를 유지한다. 종료 확인의 `계속 기록`은 기록을 유지하고 `종료하고 저장`을 승인한 경우에만 종료한다. MOB 진입은 미승인 종료 확인만 취소하며, 활성 MOB 동안 재개·종료 확인은 비활성화한다. [Dock 브라우저 검증](src/tests/searchGpsDock.browser.mjs)은 두 지도와 5개 화면 폭에서 수행한다.

일반 수색 확인창이 열려 있을 때 GPS 종료를 명시적으로 누르면 아직 승인하지 않은 확인만 닫고 GPS 종료 확인으로 전환한다. 이미 전송한 공유·복구 요청은 취소하거나 재전송하지 않는다.

5B-3은 수색 설정을 기본 접힘 상태로 표시하고 `수색구역 설정 / 계획 항적 / 기록 및 반출`을 각각 펼친다. native details는 자식 입력을 언마운트하지 않으므로 미완성 설정값·A~D 좌표 문자열과 비교 선택을 유지한다. 수색간격·방향은 구역 영역, 속력·계획 요약·비교는 항적 영역에 기존 컨트롤을 나누어 표시한다. 저장·기록함·공용 공유·QGIS 반출은 기록 영역에서 기존 화면으로 진입한다. 접기 자체는 controller·저장소·지도 fit을 호출하지 않으며 `지도에서 구역 확인`은 명시적으로 기존 fit을 실행한다. 비교 화면 진입 시에는 해당 설정 영역을 펼쳐 결과를 드러낸다.

5B-4A는 일반 모달 표시와 편집 취소를 구분한다. 레이어 등의 모달은 controller의 미확정 구역·좌표 입력 의도를 유지하고, 지도 위치 선택 모드나 화면 이탈은 기존 취소 정책을 따른다. 기록함 표시를 닫거나 지도 전체보기를 사용해도 기존 공유 요청 소유자는 유지하여 동일 operationId의 결과·재시도를 보존한다. 숨긴 기록함은 inert 처리하며 활성 모달만 MOB·GPS Host로 등록한다. 저장 화면은 이전 GPS 회차 선택과 분리하고, 미확정 좌표가 열린 계획의 불러오기·비교에는 확인이 필요하다. [소유권 전환 회귀](src/tests/searchOwnership.browser.mjs)는 응답 유실·모달 전환·좌표 문자열 보존을 확인한다. App의 단일 recorder와 속력 필수 검증은 유지한다. 공유 UI 상태는 인증 상태·UID별 세션으로 분리하여 이전 계정의 안내·미리보기·재시도가 새 계정에 남지 않도록 한다.

[useSearchKeyboardInset](src/hooks/useSearchKeyboardInset.ts)은 visualViewport의 키보드 여백만 연결하고, Dock 높이 및 설정 내부 스크롤로 입력칸을 드러낸다. 지도 크기·중심·계산을 바꾸지 않는다. [단계별 설정 브라우저 검증](src/tests/searchSettings.browser.mjs)은 두 지도와 320/390/430/768/1280px에서 접힘 상태·원본 값·좌표 문자열·카메라·GPS·MOB·모의 키보드를 확인한다. 좌표 편집창 재설계와 상단 메뉴 디자인 변경은 포함하지 않는다.

테스트의 GPS/Kakao SDK는 대역이며 실물 아이폰 GPS·Safari 화면 잠금·권한·백그라운드 제한은 별도 현장 검증이 필요하다. 시험 기록의 기기 저장·GeoJSON 백업을 실제 기기에서 확인하기 전에는 현장 추적 신뢰성을 보장하지 않는다.

## 수색지원 4-5단계: 계획·실제 회차 비교 (로컬)

- [src/services/searchComparison.ts](src/services/searchComparison.ts): 회차 정렬·선택·색상·범례·거리/시간 차이와 중단 정보의 읽기 전용 계산
- [src/components/notebook/SearchComparisonPanel.tsx](src/components/notebook/SearchComparisonPanel.tsx): 기존 35dvh 하단 패널 안의 접이식 결과 비교
- [src/tests/searchComparison.test.ts](src/tests/searchComparison.test.ts): 경과/가동시간 구분·표시 선택·현재 빨간 항적 우선·선택 반출 검증
- [src/tests/searchComparison.browser.mjs](src/tests/searchComparison.browser.mjs): 320/390/1280px·실제 Leaflet/Kakao 대역·다중 회차·MOB·엔진 전환·반출 검증

기록함 → 계획의 `GPS 기록`에서 회차를 선택하고 `선택 회차 비교`를 누른다. 각 회차의 `지도에서 보기`는 단일 회차 비교로 연결한다. 저장된 계획을 지도에 복원하기 전에 기존 편집을 바꿔야 한다면 확인한다. 현재 진행 중인 GPS 기록과 다른 계획은 기록 종료 전 비교할 수 없다. 비교를 여는 동작으로 GPS watcher를 만들거나 기존 점을 재수집하지 않는다. 새 수색 방식 지정이나 명시적인 다른 계획 불러오기는 이전 비교 표시를 정리한다. 앱 내부 이동·지도 엔진 변경은 비교 선택을 유지하며 새로고침 후 비교 선택을 자동 복원하지 않는다.

저장된 회차는 파랑·청록·보라·갈색 네 색상을 반복하고, 다섯 번째부터 선 패턴을 달리하며 회차명과 선 범례를 함께 표시한다. 각 회차 체크박스, 단독 표시, 저장 회차 전체 표시/숨기기를 지원한다. 현재 미완료 기록 세션은 자동 일시정지 상태까지 항상 빨간 #E53935 2px 실선으로 최상단 GPS 항적에 표시한다. 저장 회차를 모두 숨겨도 현재 회차는 숨기지 않는다. 모든 GPS 선은 계획선 위·MOB/현재 위치 표식 아래이며 유효한 연속 segment만 사용한다. 중단 구간을 연결하거나 좌표를 보간하지 않는다. 계획 항적만 끄는 토글은 구역 Polygon과 GPS 표시, 원본 설정·경유점에 영향을 주지 않는다.

비교 기준은 불러온 확정 계획의 거리·예상시간·간격·진방향·속력이다. 실제 거리는 저장된 유효 연속 구간의 NM를 재사용한다. 기록 경과시간은 종료시각−시작시각이며 일시정지를 포함한다. 미완료 저장 회차는 마지막 저장 시각까지, 현재 기록 중인 회차는 현재 표시 시각까지 계산한다. 기존 elapsedMs는 일시정지를 제외한 기록 가동시간으로 보존하며 추가 정보에 별도로 표시한다. 경과시간과 가동시간 모두 실제 이동시간/수색 수행시간으로 간주하지 않는다. 정확한 이동시간은 생성하지 않는다.

거리 차이는 회차 거리−계획 거리, 시간 차이는 회차 경과시간−계획 예상시간이다. 선택 거리와 경과 합계는 회차별 수치를 단순 합산한 값으로 반복 통과·중복 기간을 제거하지 않는다. 여러 회차의 합계를 단일 계획 이행률이나 수색률로 환산하지 않으며, 차이는 회차별로 표시한다. GPS·일시정지·MOB·백그라운드·복구·저장 오류의 중단 기록을 구분한다. 중단 기록 건수는 end/resume 관리 이벤트를 제외한 원본 이벤트 수이며 실제 독립된 GNSS 장애 횟수를 추정하지 않는다. 기존 GeoJSON의 gap_count 원본 이벤트 정의는 변경하지 않는다.

현재 편집안이 비교 기준과 다르면 저장 계획 기준이라는 안내를 표시한다. 계획 저장/갱신 시 비교 기준 버전도 갱신하며 회차의 planRevision과 원래 plannedDistanceNm은 수정하지 않는다. 기록 당시와 다른 계획 버전은 구분해서 표시한다. 비교 상태는 앱 메모리에서만 관리하고 기존 DB 버전 2, 계획/GPS schemaVersion 및 원본 품질 데이터를 변경하지 않는다. 비교 메트릭과 지도 경로를 재사용하고 GPS 점이나 선택 변경이 없으면 지도선을 다시 그리지 않는다. 지도 이동·확대로 추가 데이터 요청을 하지 않는다.

기존 반출 동작은 유지한다. 비교 패널의 `선택 회차 GeoJSON` 및 `계획·선택 회차 ZIP`은 선택된 회차만 마지막 정상 저장 자료로 반출한다. ZIP의 search_areas.geojson/planned_tracks.geojson/search_points.geojson/actual_tracks.geojson과 plan_id/session_id, WGS84 [경도, 위도], 중단된 MultiLineString을 유지한다. 현재 메모리의 미저장 점을 저장된 것으로 반출하지 않는다. 다른 탭에서 기준 계획이 변경됐다면 반출을 거부하고 비교를 다시 열도록 한다. .qml 생성, 수색률·확률, GPS 자동 보정·자동 항법·Firebase 공유는 추가하지 않는다.

실제 Kakao SDK·실물 아이폰 검증은 별도이며 모의 GPS 결과를 현장 GPS 수신 검증으로 간주하지 않는다. 이번 단계는 기능 연결만 수행하고 전체 수색지원 화면 통합 정리는 후속 작업으로 남긴다.


### 수색지원 4-6A 핵심 오류 수정

- [src/services/searchRecordingPlan.ts](src/services/searchRecordingPlan.ts): GPS 시작과 분리된 명시적 계획 저장·갱신·취소 정책
- [src/services/searchGpsTime.ts](src/services/searchGpsTime.ts): 잘못된 시간 값을 정상 0으로 숨기지 않는 GPS 시간 표시
- [src/components/notebook/SearchEmergencyControl.tsx](src/components/notebook/SearchEmergencyControl.tsx): 기존 MOB 버튼의 모달 포인터·키보드 접근 유지
- [src/components/notebook/searchConfirmation.ts](src/components/notebook/searchConfirmation.ts): MOB 버튼을 포함할 수 있는 수색 작업 확인 경계. 확인 전 MOB 진입은 미실행 확인만 취소하고 전송된 공유 요청은 보존

수색지원 5B-1은 기존 버튼 한 개를 native dialog의 실제 top layer 및 기록함 포커스 경계로 이동한다. MOB 활성 동안 일반 모달의 표시만 잠시 감추고 컴포넌트·진행 중 요청·operationId·결과를 유지한다. 미확정 구역·좌표 문자열은 메모리에 보존하고 MOB 종료 또는 준비 만료 뒤 명시적으로 복원하거나 버린다. 자동 구역 적용·계획 저장·공유 재전송은 하지 않으며 GPS Dock과 단계별 패널은 후속 단계 범위다.
- [src/tests/searchCoreFixes.test.ts](src/tests/searchCoreFixes.test.ts): 계획 보존·명시적 선택·시간 방어 회귀
- [src/tests/searchCoreFixes.browser.mjs](src/tests/searchCoreFixes.browser.mjs): MOB 접근·계획 ID·저장 실패·완료 비교 및 새로고침 회귀

기록함이 열려도 기존 MOB 버튼 하나를 같은 화면 위치에서 사용할 수 있다. 버튼은 모달의 포인터·키보드 경계 안으로 옮기며, 첫 터치는 모달을 닫고 5초 준비만 시작한다. 진행 중인 저장은 이미 승인한 자료만 보존하고 MOB가 취소한 기록 시작을 뒤늦게 실행하지 않는다. GPS 완료 시각은 메모리·저장본에서 동일하게 유지하며 저장 실패 시 원래 완료 시각을 보존해 재시도한다. 저장 재시도 전 새 회차 시작·화면 전환으로 미저장 완료 기록을 폐기하지 않는다. 시간 필드가 잘못되면 시간 정보 없음 또는 대시로 표시하며 정상 0으로 숨기지 않는다.


### 수색지원 4-6B-1 구역 편집·회전 연동

평행선과 확대사각형 모두 지도에서 중심을 한 번 선택하면 1NM × 1NM 정사각형을 만든다. 이후 지도 터치로 기존 구역을 대체하지 않으며 다시 지정으로 새 중심을 고른다. 평행선은 네 꼭짓점에서 반대쪽 지리 좌표를 고정하고 회전된 로컬 축의 가로·세로를 독립 조절한다. 확대사각형의 네 꼭짓점은 중심과 1:1 비율을 유지한다. 기존 최소 변 1m 및 지역 투영 반경 검증은 운용 권장값이 아닌 편집 계산 보호 기준으로 유지한다.

확대사각형에서 회전 손잡이를 움직일 때만 기존 항적 진방위에 구역 회전량을 더해 [0,360)으로 정규화한다. 미리보기는 별도 입력 스냅샷을 사용하고 놓을 때 한 번 반영한다. 취소·포인터 유실은 미리보기 구역과 입력을 함께 복원한다. 진방위 직접 입력은 항적만 바꾸고 구역 회전을 호출하지 않는다. 평행선의 항적 진방위는 구역 회전과 독립적이다. 아직 입력하지 않았거나 잘못된 방향값은 회전 조작으로 임의 보정하지 않는다.

기존 저장 계획은 좌표·회전·진방위를 그대로 불러온다. 기존 확대사각형도 사용자가 손잡이를 직접 조작한 시점부터 회전량을 더하므로 원래 상대 방향을 유지한다. 새로운 모드 필드나 IndexedDB 마이그레이션은 추가하지 않는다. 좌표 직접 입력은 아래 4-6B-2에서 확장한다. 저장·복제·불러오기·GeoJSON/ZIP 반출에서 소수 진방위를 보존하며 기존 정수 방향의 항적 생성 공식은 동일하다.

- [src/tests/searchAreaEditing.test.ts](src/tests/searchAreaEditing.test.ts): 한 점 생성·네 꼭짓점·직교성·고정 대각점·회전량·취소·기존 계획 및 소수 방향 호환 검증
- [src/tests/searchAreaEditing.browser.mjs](src/tests/searchAreaEditing.browser.mjs): 실제 Leaflet/Kakao 대역, 320/390/430/1280px, 마우스·모의 터치·지도 잠금·저장 및 새로고침 검증


### 수색지원 4-6B-2 꼭짓점 좌표 직접 입력

기존 `좌표 · 구역 정보` 한 곳에서 표시와 입력을 전환한다. 기존 꼭지점 1~4는 A~D에 대응하며 읽기 표시는 소수 6자리 그대로 유지한다. 입력 초기값은 반올림 전 원본 숫자 문자열을 사용한다. 위도·경도(도)를 별도 필드에서 편집하며, 타이핑·입력 취소는 구역이나 항적을 변경하지 않는다. `좌표 적용`만 형상을 검증하여 기존 구역 편집 드래프트에 반영한다. 변경이 없는 적용은 확정 상태도 유지한다.

A→B→C→D는 기존 시계방향 순서를 따른다. 임의 정렬·좌표 스냅·직사각형 보정은 하지 않는다. 지역 AEQD 좌표에서 직각·대변 길이·교차/중복을 검사하고 확대사각형은 네 변이 같은 경우만 허용한다. 중심·크기·회전각은 네 점에서 계산하되 입력 꼭짓점 자체를 그대로 보존한다. 0.1mm의 계산 오차 검사와 기존 validSearchPlan의 1e-9도 검증을 모두 통과해야 하므로, 표시용으로 반올림한 점이 모델의 직사각형을 이루지 않으면 정밀도 오류로 거부될 수 있다. 최소 변 1m 경계에서만 1e-7m 이하 부동소수 계산 오차를 처리하며, 운영상 크기 권장값을 새로 정하지 않는다.

좌표로 회전해도 항적 진방위는 그대로다. 회전 손잡이를 직접 조작하는 4-6B-1 연동만 회전량을 더한다. 적용 성공 시 기존 구역 맞춤을 요청하고, 구역 확정·계획 저장은 별도로 수행한다. 자동 IndexedDB 저장이나 마이그레이션은 없다. 입력 중 지도 편집·계획 불러오기로 원본 구역이 바뀌면 이전 입력의 적용을 거부한다. 잘못된 입력은 기존 구역·확정 계획·항적을 보존한다. GeoJSON은 입력 숫자 정밀도와 [경도, 위도] 순서를 유지한다.

- [src/tests/searchAreaCoordinates.test.ts](src/tests/searchAreaCoordinates.test.ts): 입력·형상·정밀도·취소·방향 독립·저장 및 반출 검증
- [src/tests/searchAreaCoordinates.browser.mjs](src/tests/searchAreaCoordinates.browser.mjs): 기존 단일 좌표 영역·모바일/PC·두 지도·적용/오류/취소·불러오기·MOB 회귀

### 로컬 수색이력 레이어 (4-6B-3)

- [src/services/searchHistory.ts](src/services/searchHistory.ts): 종료 GPS 회차를 계획별로 묶고 선박 필터·회색 Polygon·내부 라벨 충돌을 계산합니다.
- [src/services/searchHistoryStore.ts](src/services/searchHistoryStore.ts), [src/hooks/useSearchHistory.ts](src/hooks/useSearchHistory.ts): 최초 ON에서만 기존 IndexedDB를 읽고 변경 알림으로 갱신합니다. 지도 이동·OFF/ON 재사용 중 재조회하지 않습니다.
- [src/components/notebook/SearchHistoryPanel.tsx](src/components/notebook/SearchHistoryPanel.tsx): 레이어 내부 필터와 겹친 구역/연결 회차 상세정보입니다.
- [src/components/map/SearchHistoryLabels.tsx](src/components/map/SearchHistoryLabels.tsx), [src/components/map/KakaoHistoryLabels.tsx](src/components/map/KakaoHistoryLabels.tsx): 지도 고유 좌표 투영으로 작은 구역·겹친 라벨을 숨기며 지도 터치를 차단하지 않습니다.
- [src/tests/searchHistory.test.ts](src/tests/searchHistory.test.ts), [src/tests/searchHistory.browser.mjs](src/tests/searchHistory.browser.mjs): 기본 OFF·선박 미지정·완료/미완료·중복·캐시·두 지도·320/390/430/1280px 검증입니다.

기존 plans/summaries/gpsSessions 저장소와 버전은 유지하며 별도 폴리곤은 저장하지 않습니다. 새 GPS 기록 시작 시에만 선택 선박(101/103)을 선택적으로 저장합니다. 기존 회차의 누락 선박은 미지정으로 유지하고 수정하지 않습니다. 레이어는 현재 저장 계획 구역이며 실제 수색 완료 면적을 의미하지 않습니다. 계획 변경 전 회차는 상세에서 저장 버전 차이를 표시합니다. 미완료 회차만 있는 계획은 제외하며 GPS가 전혀 없는 계획은 옵션으로 표시합니다. 이 기기·브라우저의 로컬 기록만 조회하며 Firebase 공유는 없습니다. 날짜변경선을 가로지르는 구역과 손상된 기록은 표시하지 않고 원본을 보존합니다.


### 수색지원 4-6B-5B-4B 설정 통합

5B-4B는 수색 설정의 내부 구역·계획 항적 접힘을 하나의 입력 흐름으로 통합한다. 동일 controller의 간격·방향·필수 속력과 읽기 전용 거리·시간 요약, 기존 좌표 상세 입력·편집·지도 확인·비교를 표시한다. 기록 및 반출은 기존 details 진입으로 유지하며 GPS Dock·library·좌표 메모리의 소유자는 이동하지 않는다. 경로 계산·데이터 스키마·Firestore·상단 MOB·레이어 화면은 변경하지 않는다. [통합 설정 브라우저 회귀](src/tests/searchUnifiedSettings.browser.mjs)는 두 지도·5개 폭에서 입력/요약/경로 표시/초안/접기/GPS/MOB/키보드를 검증한다. 기존 searchSettings 브라우저 진입점은 이 회귀를 실행한다.


### 수색지원 4-6B-5B-5A 레이어 기록 관리 연결

5B-5A는 기본 레이어 목록의 수색이력 카드에 기록 관리 버튼을 연결한다. OFF에서도 기존 SearchAreaPanel의 library를 열며 지도 표시·공용 지도 조회를 자동 활성화하지 않는다. 지도 상세의 로컬/병합 기록은 계획 및 GPS 회차 ID를 IndexedDB에서 다시 확인한 뒤 기존 목록을 강조한다. 공용 전용 기록이나 확인 불가 링크는 전체 관리로 이동하며 원본 ID로 로컬 기록을 추정하지 않는다. 조회만으로 계획을 불러오거나 편집 revision을 바꾸지 않고, 명시적 불러오기·비교에서만 지도 상세를 닫는다. GPS 회차 화면은 목록 전환 시 표시만 숨겨 공유 요청 소유자를 유지한다. 기존 수색 설정·기록·반출 진입은 제거하지 않는다.

- [연결 경계 단위 테스트](src/tests/searchRecordManagement.test.ts)
- [레이어 관리 브라우저 회귀](src/tests/searchLayerManagement.browser.mjs)

현재 미저장 계획 반출도 기존처럼 유효한 확정 구역이 필요하며 미적용 좌표 초안은 포함하지 않는다. 현재/저장 계획 GeoJSON은 search_plan.geojson, 저장 계획 ZIP은 search_plans.zip, GPS 회차 단독은 actual_tracks.geojson이다. 기존 생성 로직과 WGS84 좌표 의미를 유지한다.

### 선박별 연락망

- [contactDirectoryModel.ts](src/services/contactDirectoryModel.ts): 연락처 검증·공식 초기값·통합 정렬
- [contactDirectoryStorage.ts](src/services/contactDirectoryStorage.ts): 계정별 개인 연락처·선박·숨김·정렬·오프라인 캐시
- [contactDirectoryService.ts](src/services/contactDirectoryService.ts): 공용 연락처 구독·트랜잭션·최초 등록
- [useContactDirectory.ts](src/hooks/useContactDirectory.ts): 공용 동기화 및 기존 관리자 권한·로컬 상태 연결

- [searchHistoryVisibility.ts](src/services/searchHistoryVisibility.ts): 계정별 개별 수색구역 표시·원본 공유 관계·목록별 전체 선택

- [searchMapFocus.ts](src/services/searchMapFocus.ts): 사용자 지도 확인 요청의 일회성 처리 · 오버레이 갱신과 카메라 이동 분리


### MOB 집중모드와 선별 자료 반출

- [src/services/mobRecord.ts](src/services/mobRecord.ts): 계정별 MOB 로컬 기록·좌표 변환·GPS 신뢰도
- [src/services/searchSelectiveExport.ts](src/services/searchSelectiveExport.ts): 명시적 선택과 직접 연결 ID만 포함하는 GeoJSON·ZIP
- [src/components/notebook/MobPanels.tsx](src/components/notebook/MobPanels.tsx): MOB 집중모드·좌표 수정·이력 조회
- [src/components/notebook/SearchExportPanel.tsx](src/components/notebook/SearchExportPanel.tsx): 계획·수색이력·MOB 통합 선별 반출
- [src/tests/mobRecordExport.test.ts](src/tests/mobRecordExport.test.ts): 좌표·보존·격리·선별 반출 계약
- [src/tests/mobFocusExport.browser.mjs](src/tests/mobFocusExport.browser.mjs): 두 지도 어댑터의 MOB 집중모드·좌표 수정·복원·ZIP 다운로드 검증

구간 거리·시간 라벨은 [routeLegLabelService.ts](src/services/routeLegLabelService.ts)의 화면상 길이·충돌·히스테리시스 기준을 두 지도에서 재사용한다. [표시 계약 테스트](src/tests/routePresentation.test.ts)는 기존 거리·시간 계산 및 이동경로·섬 명칭 표시와 분리한다.
[모바일·PC 지도 UI 검증](src/tests/routePresentation.browser.mjs)은 구간 라벨 전환·표시 OFF·지점 드래그·초기화·화면 전환을 확인한다.


### 로컬 레이어 가져오기·반출

- [spatialImportSafety.ts](src/services/spatialImportSafety.ts): 파일 16 MiB, 선택 합계 32 MiB, ZIP 해제 합계 48 MiB·256개, 원본 레이어 12,000피처·300,000좌표, 작업 45초 제한. 표시용은 4,000피처·80,000좌표를 초과하면 제외합니다.
- [spatialWorkerClient.ts](src/services/spatialWorkerClient.ts) / [spatial.worker.ts](src/workers/spatial.worker.ts): 변환·검사·표시용 경량화·ZIP 생성과 취소. 좌표계가 불명확하거나 도형이 일부 손상된 레이어는 전체를 제외합니다.
- [fieldLayers.ts](src/services/fieldLayers.ts): 개인 Point 레이어·지점 모델, SVG 표식 및 지도 피처
- [fieldLayerArchive.ts](src/services/fieldLayerArchive.ts): 현장 지점 GeoJSON·사진·QGIS 스타일, 분할 ZIP 반출과 v1·v2 반입
- [fieldLayerMerge.ts](src/services/fieldLayerMerge.ts): 원본 ID와 편집 계보를 이용한 병합, 사진 중복 제거 및 충돌 검토
- [layerArchive.ts](src/services/layerArchive.ts): 원본 정밀도 GeoJSON 및 버전 1 설정 manifest를 ZIP으로 왕복합니다. 재등록은 항상 새 ID로 처리합니다.
- [useSpatialDisplayData.ts](src/hooks/useSpatialDisplayData.ts): 저장·편집용 원본과 수명에 따라 해제되는 표시 캐시를 분리합니다. 공식 경계는 원본 좌표를 표시하며, 사용자가 명시적으로 편집한 데이터만 같은 ID의 기기 내 변경으로 보존합니다. 공식 레이어의 로컬 스타일·피처 변경은 원격 반영에서 제외합니다.

일반 저장은 기기 내 IndexedDB에 먼저 확정하며 실패 시 기존 상태를 보존합니다. 원격 반영은 레이어 설정의 명시적 동작으로만 실행합니다. 기존 스냅샷 스키마와 복원 기능은 유지하며 대용량 변경 이력의 실제 기기 용량 검증이 필요합니다.

수색지원 ZIP에는 원본 GeoJSON과 같은 이름의 QML 및 상대경로 QGS 프로젝트를 함께 제공합니다. [searchQgisExport.ts](src/services/searchQgisExport.ts)는 공간정보를 변경하지 않고 QGIS 구역·경로·라벨 스타일만 추가합니다.

[searchLocalDeletion.ts](src/services/searchLocalDeletion.ts)는 로컬 자료 삭제 대상·버전·진행 중 GPS를 검증합니다. 계획만 삭제할 때 기존 meta 저장소에 연결 문맥을 보존하며, 공용 요청과 분리한 단일 트랜잭션으로 확정합니다.

전국 VTS: [vtsLayer.ts](src/services/vtsLayer.ts)는 표시 범위·축척·라벨 충돌을 판단하고, [vtsData.ts](src/services/vtsData.ts)는 활성화 후 정적 자료를 지연 로드하며, [vtsMapRenderer.ts](src/services/vtsMapRenderer.ts)는 두 지도 어댑터의 표시 수명주기를 관리합니다. 변환·출처·검증은 [VTS_LAYER.md](docs/VTS_LAYER.md)에 기록합니다.

TBM은 [tbmModel.ts](src/services/tbmModel.ts), [tbmStorage.ts](src/services/tbmStorage.ts), [tbmFiles.ts](src/services/tbmFiles.ts), [tbmPdf.ts](src/services/tbmPdf.ts)로 모델·기기 저장·이전·PDF를 구성합니다. [tbmDefaults.ts](src/services/tbmDefaults.ts)는 기본 문구, [tbmPdfLayout.ts](src/services/tbmPdfLayout.ts)는 공란·위험쌍·부제, [tbmPdfImages.ts](src/services/tbmPdfImages.ts)는 원본을 보존하는 PDF 사진 크롭·방향 및 서명 여백 처리를 관리합니다. 4단계 작성과 장소·성명/직책 재사용은 기존 로컬 저장소를 이용합니다. [자료 근거](docs/TBM_SOURCES.md)
