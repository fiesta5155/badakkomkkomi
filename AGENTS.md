# 바다꼼꼬미 (Bada-Kkomkkomi) Blueprint

EGM artifact directory: .dev/docs

## System Overview
바다꼼꼬미(`bada-kkomkkomi`)는 국립공원공단 한려해상국립공원동부사무소 내부 직원(현장 해상순찰대원, 해양자원·상괭이 조사원, 공원시설 관리담당자, 행정실무자)을 위한 무서버 해양공간 통합 지원 PWA 웹 애플리케이션입니다.
정적 공간데이터(`public/data/*.json`, `*.geojson`), 자체 2계층 하이브리드 해상 항로 탐색 엔진(`src/services/routeGeoService.ts`), 무변환 QGIS 공간파일 파서(`src/services/spatialFileParser.ts`), ECMWF 전용 해상 기상 판정기(`src/services/ecmwfWeatherService.ts`), 그리고 브라우저 영속 저장소(`IndexedDB` / `localStorage`)를 결합하여 백엔드 서버 비용 0원으로 동작합니다.

## Subdirectories & System Boundaries
- `src/components`: [시스템 계약](./docs/designs/SITEMAP.md#1-uiux-workspace--modals-srccomponents) - 인트로 미션 런치패드(`HomeScreen`), 통합 지도 퍼사드(`MapView`), 카카오/Leaflet 듀얼 캔버스, 바다수첩 상세/제보/레이어/상괭이 모달, 바닷길 시간계산기(`RouteTimeCalculator`) 및 기상 판정 패널(`MarineWeatherPanel`)을 제공합니다.
- `src/services`: [시스템 계약](./docs/designs/SITEMAP.md#2-core-domain-services-srcservices) - 해상 실항로 계산(`routeGeoService`), 등록 항구 즉시 선택·불변식 검증(`routePortSelectionService`), 구간 배지 포맷팅(`routeLegLabelService`), QGIS 파일 파싱·좌표 변환(`spatialFileParser`), 레이어 영속화(`layerStorageService`), 드래프트 저장(`workspaceDraftRepository`), ECMWF 기상 결합(`ecmwfWeatherService`)을 담당합니다.
- `src/hooks`: [시스템 계약](./docs/designs/SITEMAP.md#3-state--ssot-hooks-srchooks) - URL 딥링크·히스토리 라우터(`useAppRoute`), Always-Fresh 공간레이어 단일 진실 공급원(`useAppConfig`), 실시간 해상기상 조회(`useMarineWeather`), 상괭이 기록 스토리지(`usePorpoiseStorage`)를 관리합니다.
- `src/config` & `src/data`: [시스템 계약](./docs/designs/SITEMAP.md#4-configuration--static-geodata-srcconfig--srcdata--publicdata) - 앱 버전(`appVersion.ts`), 6대 데이터·기술 출처 SSOT(`dataSources.ts`), OSM 378개 실측 해안선 폴리곤(`coastlinePolygons.ts`) 및 `public/data/` 정적 원장을 보유합니다.
- `scripts` & `src/tests`: [시스템 계약](./docs/designs/SITEMAP.md#5-build--integrity-pipeline-scripts--srctests) - QGIS 특별보호구역 동기화(`sync-qgis-protected-areas.mjs`), 해안선 폴리곤 컴파일(`build-coastline-polygons.mjs`), 전사 무결성·드리프트 검증(`verify-integrity.mjs`), 핵심 도메인 단위 테스트(`coreServices.test.ts`)를 수행합니다.
- `docs`: [설계 인덱스](./docs/designs/SITEMAP.md) - 마스터 아키텍처 정본([`docs/ARCHITECTURE_AND_DESIGN.md`](./docs/ARCHITECTURE_AND_DESIGN.md))과 데이터·기술 출처 명세서([`docs/DATA_AND_TECH_SOURCES.md`](./docs/DATA_AND_TECH_SOURCES.md))를 관리합니다.
- `_agents/skills/bada-kkomkkomi-elephant`: [Elephant 스킬](./_agents/skills/bada-kkomkkomi-elephant/SKILL.md) - Google EGM 워크플로에서 프로젝트 컨텍스트와 불변식을 로드합니다.

## Global Invariants
- **좌표계 및 공간데이터 정합 불변식**: 모든 런타임/정적 GeoJSON은 `EPSG:4326`(`WGS84`) `[lng, lat]` 순서를 따릅니다. QGIS 구 중부원점(`EPSG:5181`, `False_Northing=500,000m`)과 신 중부원점(`EPSG:5186`, `False_Northing=600,000m`)의 100km 위도 차이를 `.prj` WKT 파라미터로 구분합니다. `public/data/ports.json`(보존 사전 136개·300개 변침점)과 `public/data/docking_points.geojson`(출처 미확인 보존 접안 자료 55개)은 동일 ID 간 좌표 오차 `1e-5` 이내를 유지하며, 378개 해안선 폴리곤(`src/data/coastlinePolygons.ts`) 내부 육지를 침범하지 않습니다.
- **자유 직선 그리기·초기 빈 경로 불변식**: 페이지 신규 접속 시 `routeWaypoints`는 `localStorage`의 이전 경로를 자동 복원하지 않고 빈 배열(`[]`)로 시작합니다. `시간계산` 화면에서 지도 클릭은 좌표를 그대로 순서대로 추가하며, `straightRouteService.ts`는 이를 `지점 1, 2, …`로 번호 붙입니다. 인접한 점만 직선 연결하고 마지막 점과 첫 점을 자동 연결하지 않습니다. Haversine 거리(NM)와 입력 속력(knots)으로 구간·전체 예상시간을 계산합니다. 항구 자동 선택·좌표 보정·섬 자동 우회·자동 변침점·A* 탐색은 사용하지 않습니다. 육지 교차 시 선을 유지하고 경고만 표시합니다. 마지막 점 취소와 전체 초기화를 지원하며, 두 지도 캔버스는 직선 구간(`leg.pathPositions`)과 중점 배지를 렌더링합니다.
- **ECMWF 단일 모델 및 안전 실패(Fail-Safe) 불변식**: `ecmwfWeatherService.ts`는 `ecmwf_ifs`(풍속)와 `ecmwf_wam`(파고) 단일 모델만 고정 호출하고 동일 KST(`Asia/Seoul`) 타임스탬프 기준으로 결합합니다. 결측치(`null`/`NaN`)나 네트워크/오프라인 오류 발생 시 과거 캐시를 재사용하지 않고 즉시 `unknown`(`미확인(?)`) 등급을 반환합니다.
- **Always-Fresh PWA 및 단일 레이어 SSOT 불변식**: `useAppConfig.ts`는 앱 전체 공간레이어의 유일한 SSOT로서 공식 기준 레이어(`national_park`, `protected_area`, `docking`)에 대해 항상 최신 정적 GeoJSON을 우선 로드하며, 구버전 가짜 직사각형 더미 피처(`NP-TY-01`, `NP-GJ-02`, `SPA-01`, `SPA-02`)는 영구 차단합니다.
- **버전·출처·문서 무드리프트(Zero-Drift) 불변식**: `src/config/appVersion.ts`의 버전(`APP_VERSION`, `APP_VERSION_DISPLAY`)은 `package.json`, `package-lock.json`, `vite.config.ts`, `index.html`, `README.md`, `DEPLOY_GUIDE.md`, `docs/DATA_AND_TECH_SOURCES.md`와 100% 일치해야 하며, 모든 마크다운 상대 경로 링크는 실제 파일로 해석되어야 합니다.

운영 접안정보와 독립 위험정보는 `public/data/operational/`의 각각 0건 원장을 사용합니다. 기존 55건은 운영 지도에서 제외하고 원본과 이력을 보존합니다. 항·포구 명칭 154곳은 어촌어항관리시스템 기반 지명 참고용이며 `data/public-port-names.final-candidate.geojson`을 사용합니다. 기존 81곳의 사전과 명칭 좌표 이력은 보존하며 운영 명칭·경로 계산을 분리합니다. 검수 상태·GPS 반영 절차는 [지명 좌표 유지보수](./docs/PLACE_NAME_COORDINATES.md)를 따릅니다.

항·포구 명칭 운영 레이어는 [공식 지도 좌표 154곳](./data/public-port-names.final-candidate.geojson)을 지명 참고용으로 표시한다. 출처와 검증 판정을 보존하며 기존 접안·경로 계산 좌표와 분리한다. [전환 전 81곳의 좌표 이력](./docs/PLACE_NAME_COORDINATES.md)을 보존한다.

## Global Side Effects
- **브라우저 내부 저장소**: `IndexedDB`(`bada_kkomkkomi_spatial_db`) 및 `localStorage`(`bada_operational_*`, `bada_workspace_draft_v1`, `bada_porpoise_records_v1`, `bada_weather_thresholds_v1`, `bada_last_reporter_name_v1`)에 사용자 레이어 스냅샷, 완성된 항로 드래프트(`waypoints.length === 0 || waypoints.length >= 2`), 상괭이 관찰 기록, 기상 임계치를 저장합니다.
- **외부 네트워크 통신**: Open-Meteo Forecast/Marine API(실시간 기상 읽기 전용), Kakao Maps SDK v3 및 OpenStreetMap 타일 서버(지도 렌더링), GitHub REST API(`githubLayerSyncService.ts`, 운영자가 직접 토큰을 입력하고 저장을 실행한 경우에만 호출)와 통신합니다.

## System Verification
- 코드 변경의 필수 검사: `npm test && npm run lint && npm run build && npm run verify`. 변경 후 필요한 시점에 한 번 실행하고, 추가 변경·실패·미해결 문제가 없는 한 반복하지 않는다.
- 문서만 변경한 경우에는 해당 문서의 차이·서식·링크를 확인하며 불필요한 전체 테스트·빌드를 실행하지 않는다.

## 운영 반영

- 일반적인 기능 개선은 로컬 구현과 필수 검사, 기능별 커밋, GitHub `main` 푸시, GitHub Actions·Pages 배포 확인, 운영 앱의 기본 실행과 변경 기능 확인까지 진행한다. 사용자가 해당 작업의 커밋·푸시·배포 범위를 별도로 지정하면 그 지시를 따른다.
- 작업 전 원격 `main`과 로컬 변경을 확인한다. 함께 반영할 기존 변경은 별도로 검증하고 기능 단위 커밋으로 분리한다. 로컬 변경과 기존 이력을 보존하며 강제 푸시를 사용하지 않는다.
- 검증 실패를 해결한 다음 푸시한다. 배포 실패 시 실패 단계를 확인해 원인을 수정하고 재검증한다. 완료 보고에는 커밋, 배포, 운영 확인 결과와 실제 기기에서 남은 확인 사항을 기록한다.

## 작업 및 검증 최소화 원칙

2026-12-10 사용자 추가 지침. 향후 작업과 인수인계에도 지속 적용한다.

- 진행 중인 작업과 기존 로컬 변경을 유지한다. 검증 절차를 줄이기 위해 작업을 중단하거나 처음부터 다시 시작하지 않는다.
- 변경 범위와 직접 관련된 코드 확인·회귀 테스트 및 위 필수 검사를 중심으로 검증한다. 이미 정상적으로 구현된 기능은 변경의 영향을 받는 경우에만 필요한 범위에서 다시 확인한다.
- PDF 페이지의 미리보기 이미지 생성 및 반복 렌더링을 하지 않는다. PDF 양식은 사용자가 전달한 규격·배치 기준을 코드에 반영하고, 실제 출력 디자인은 사용자가 직접 반출해 확인한다.
- UI 스크린샷과 디자인 시안을 생성하지 않는다. 불필요한 브라우저 실행 및 시각적 검증을 하지 않는다.
- 이미 확인한 동일 자료는 기존 확인 결과를 활용하며, 자료 변경이나 특정 미확인 항목의 확인이 필요한 경우에만 해당 부분을 다시 읽는다.
- 임시 이미지와 검증용 산출물 생성을 최소화한다. 검증 ZIP·이미지 묶음·추가 예시 파일을 관행적으로 만들지 않는다. 사용자 요청에 필요한 결과물만 생성한다.
- 저장소에 남아 있는 PDF 렌더링·브라우저 검사 스크립트나 과거 시각 검증 이력은 향후 작업의 기본 실행 절차가 아니다. 별도 명시 요청 없이 해당 산출물 생성 절차를 재실행하지 않는다.
- 완료 보고에는 실제 변경과 수행한 검사, 남은 미확인 사항만 간결하게 기록한다. 생략한 시각 검증을 수행했다고 표시하지 않는다.
