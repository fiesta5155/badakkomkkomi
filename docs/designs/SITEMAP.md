# 바다꼼꼬미 (Bada-Kkomkkomi) Design Sitemap & Subsystem Contracts (`SITEMAP.md`)

이 문서는 Google **Elephant-Goldfish Model (EGM)** 규격에 따른 `bada-kkomkkomi` 프로젝트의 **설계 문서 인덱스(Design Index)**이자 **컴포넌트 패키지 계약(`Peanuts` Contracts: `Overview`, `Interface`, `Invariants`, `Side Effects`, `Verification`)**의 단일 정본입니다.

---

## 0. 마스터 설계 및 출처 문서 인덱스 (Living Specifications Index)

| 문서 구분 | 문서 링크 | 역할 및 시맨틱 범위 |
| :--- | :--- | :--- |
| **루트 블루프린트 (`Hay`)** | [`AGENTS.md`](../../AGENTS.md) | 전역 불변식(`Global Invariants`), 전역 부수효과(`Global Side Effects`), `.dev/docs` 아티팩트 경로 격리 및 통합 검증 명령 정의 |
| **Elephant 컨텍스트 스킬** | [`_agents/skills/bada-kkomkkomi-elephant/SKILL.md`](../../_agents/skills/bada-kkomkkomi-elephant/SKILL.md) | EGM 설계 세션 시 프로젝트 핵심 맥락 및 Phase Write Boundary 로드 |
| **마스터 아키텍처 & 구현 설계서** | [`docs/ARCHITECTURE_AND_DESIGN.md`](../ARCHITECTURE_AND_DESIGN.md) | **1장(시스템 아키텍처·불변식)** + **2장(정박지 선택 상태 머신·직선 경로 렌더링)** + **3장(`docs/` 3계층 문서 거버넌스 설계)** 통합 정본 |
| **정박지·경유지 UX 구현 기록** | [`docs/ROUTE_BERTHING_UX_ANALYSIS_REPORT.md`](../ROUTE_BERTHING_UX_ANALYSIS_REPORT.md) | 비항구 해상·해안 정박지 클릭, 마커 드래그, 선박 GPS, 순차 연결(`1 ➔ 2 ➔ 3`) 및 `[도착 완료]` 잠금 기록. 현재 앱은 직선 경로를 표시함 |
| **데이터·API·기술 출처 명세서** | [`docs/DATA_AND_TECH_SOURCES.md`](../DATA_AND_TECH_SOURCES.md) | 6대 데이터·API·알고리즘 출처 및 해상 음영지역(오프라인) 동작 보장 매트릭스 정본 |
| **운영자 무상 배포 매뉴얼** | [`DEPLOY_GUIDE.md`](../../DEPLOY_GUIDE.md) | 비개발자 운영자용 정적 데이터(`ports.json`, `docking_points.geojson`, 사진) 관리 및 자동 배포 가이드 |
| **비개발자 이관·신규 구축 및 문서 거버넌스 기획서** | [`docs/HANDOVER_AND_DOCS_GOVERNANCE_BRIEF.md`](../HANDOVER_AND_DOCS_GOVERNANCE_BRIEF.md) | 개발자 주도 클린룸 이관, 계정·경로 하드코딩 탈종속화, ChatGPT Pro 무상 유지보수 워크플로 및 `docs/` 문서 거버넌스 통합 기획·설계 정본 |
| **스트레스 테스트 권고안 및 심층 하드닝 구현 설계서** | [`docs/HANDOVER_HARDENING_IMPLEMENTATION_PLAN.md`](../HANDOVER_HARDENING_IMPLEMENTATION_PLAN.md) | Vite 번들 환경변수 직렬화 원천 차단(`HARDEN-01`), 전 스크립트 개인 경로 0건화(`HARDEN-02`), 내만 비항구 앵커 브리지 우회(`HARDEN-03`), 브라우저·Node.js 겸용 KML 파서(`HARDEN-04`), 무결성 검증기 하드닝(`HARDEN-05`) 구현 정본 |
| **비개발자 이관 작업 마스터 플랜 및 실전 안내서** | [`docs/reports/NON_DEVELOPER_HANDOVER_PLAN_AND_GUIDE.md`](../reports/NON_DEVELOPER_HANDOVER_PLAN_AND_GUIDE.md) | Day-1 클린룸 5단계 세팅, 합동 인수인계 실습·검수표, Day-2+ 일상 데이터 동시 수정 및 ChatGPT Pro 골든 프롬프트 안내서 |
| **이관 준비 스트레스 테스트 및 종합 검증 결과 보고서** | [`docs/reports/HANDOVER_STRESS_TEST_AND_VERIFICATION_REPORT.md`](../reports/HANDOVER_STRESS_TEST_AND_VERIFICATION_REPORT.md) | 18,360쌍 전수 항로·200개 몬테카를로 좌표·4,002개 공간 피처·1,000시간 기상 카오스·8종 돌연변이·번들 보안 감사 실측 보고서 |

---

## 1. UI/UX Workspace & Modals (`src/components` & `src/App.tsx`)

### Overview
국립공원공단 일반 내부 직원이 야외 선박 갑판(직사광선 환경)에서 스마트폰과 PC로 조작하는 화면 계층입니다. 2×2 미니멀 포스터 인트로(`HomeScreen.tsx`), 2단 슬림 HUD 및 원터치 레이어 알약 스위치를 갖춘 메인 오케스트레이터(`App.tsx`), 듀얼 지도 엔진 퍼사드(`MapView.tsx`), 바다수첩 모달군, 바닷길 시간계산기(`RouteTimeCalculator.tsx`) 및 기상 판정 패널(`MarineWeatherPanel.tsx`)로 구성됩니다.

### Interface
- [`src/App.tsx`](../../src/App.tsx): `App()`
- [`src/components/home/HomeScreen.tsx`](../../src/components/home/HomeScreen.tsx): `HomeScreen(props)`
- [`src/components/MapView.tsx`](../../src/components/MapView.tsx): `MapView(props)`
- [`src/components/map/KakaoMapCanvas.tsx`](../../src/components/map/KakaoMapCanvas.tsx): `KakaoMapCanvas(props)`
- [`src/components/map/LegacyLeafletCanvas.tsx`](../../src/components/map/LegacyLeafletCanvas.tsx): `LegacyLeafletCanvas(props)`
- [`src/components/map/Roadview3DModal.tsx`](../../src/components/map/Roadview3DModal.tsx): `Roadview3DModal(props)`
- [`src/components/map/mapMarkerTemplates.ts`](../../src/components/map/mapMarkerTemplates.ts): `buildDockingMarkerSpec()`, `buildNavPortPinSpec()`, `buildPorpoiseSpec()`, `buildRouteWaypointMarkerSpec()`, `buildRouteLegDurationBadgeSpec()`, `buildRouteDirectionArrowSpec()`, `buildWeatherTargetPinSpec()`
- [`src/components/DockingDetailSheet.tsx`](../../src/components/DockingDetailSheet.tsx): `DockingDetailSheet(props)`
- [`src/components/PhotoGallery.tsx`](../../src/components/PhotoGallery.tsx): `PhotoGallery(props)`
- [`src/components/notebook/LayerControlModal.tsx`](../../src/components/notebook/LayerControlModal.tsx): `LayerControlModal(props)` — 기본 ‘지도 정보 관리’와 ‘상세 관리’를 분리. 파일 등록·레이어/스타일/속성 편집·저장·이력·원격 동기화는 상세 관리에 보존
- [`src/components/notebook/MapInformationCards.tsx`](../../src/components/notebook/MapInformationCards.tsx): 기본·일반·현장 레이어를 빠른 목록에서 표시하고 정렬한다. 기본 레이어 고유 기능을 카드에 제공한다.
- [`src/components/notebook/NavigationalWarningPanel.tsx`](../../src/components/notebook/NavigationalWarningPanel.tsx): 정적 경보 목록/상세를 전환하는 모바일 하단 dialog. 원문·구역 접기/펼치기·미수집/실패/오래됨 안내. 지도 이동/표시 없음
- [`src/components/notebook/mapInformationOrder.ts`](../../src/components/notebook/mapInformationOrder.ts): 기본 카드 순서 검증·이동·읽기. `bada_map_information_ui_order_v1`은 목록 UI 전용 기기 설정이며 지도 레이어 배열·렌더링 우선순위·운영 스냅샷과 분리
- [`src/components/notebook/FieldReportModal.tsx`](../../src/components/notebook/FieldReportModal.tsx): `FieldReportModal(props)` — 현장제보 좌표·메모·사진 최대 4장. 수신 주소 변경·기본값 복원, 메일 앱 최종 전송 안내. 실제 발송 성공 표시 없음
- [`src/components/notebook/PorpoiseObservationModal.tsx`](../../src/components/notebook/PorpoiseObservationModal.tsx): `PorpoiseObservationModal(props)`
- [`src/components/notebook/PorpoiseExportButton.tsx`](../../src/components/notebook/PorpoiseExportButton.tsx): 레이어 관리의 관찰기록 내보내기 버튼(`compact` 아이콘 표시 지원). 로그인 실명 확인 후 기기 전체 기록 공유·다운로드, 빈 기록·오류 안내 및 공유 취소 처리
- [`src/components/calendar/CalendarScreen.tsx`](../../src/components/calendar/CalendarScreen.tsx): `CalendarScreen(props)` — 인증된 사용자용 공유 달력, 날짜 상세·작성·권한별 수정/삭제, 기존 로컬 원본 JSON 백업. 물때/날씨/운항/메모 고정 2×2 배치 유지
- [`src/components/navigation/RouteTimeCalculator.tsx`](../../src/components/navigation/RouteTimeCalculator.tsx): `RouteTimeCalculator(props)`
- [`src/components/navigation/PortSelectModal.tsx`](../../src/components/navigation/PortSelectModal.tsx): `PortSelectModal(props)`
- [`src/components/navigation/MarineWeatherPanel.tsx`](../../src/components/navigation/MarineWeatherPanel.tsx): `MarineWeatherPanel(props)`
- [`src/components/navigation/WeatherThresholdSettings.tsx`](../../src/components/navigation/WeatherThresholdSettings.tsx): `WeatherThresholdSettings(props)`

### Invariants
- `HomeScreen.tsx`의 4대 포스터 카드는 동일한 아이콘 슬롯 높이를 유지하며, 카드 내부 다중 단축 버튼 바를 두지 않습니다(Memo 2).
- `mapInformationData.ts`는 독립 위험정보 검증, [운영 지명 154곳](../../data/public-port-names.final-candidate.geojson)의 점 추출과 라벨 겹침 제어를 담당합니다. 사전과 경로 좌표는 별도로 보존합니다. 검수 및 GPS 반영은 [지명 좌표 유지보수](../PLACE_NAME_COORDINATES.md)를 따릅니다. `mapInformationVisibility.ts`는 별도 UI 표시 설정을 읽으며 기존 false·운영 저장소를 유지합니다. 운영 접안·위험정보는 각각 0건이며 기존 접안 55건은 상세 관리에서 내려받는 보존 원본입니다.
- 지도 정보 관리의 카드 이동은 목록 순서만 바꾸며 `draftLayers`, 지도 `layers`, `style.zIndex`, GeoJSON 및 운영 저장·GitHub 동기화 내용에는 포함하지 않습니다. 국립공원 경계는 기본 카드에서만 숨기고 상세 관리·지도 데이터와 렌더링은 보존합니다.
- `MapView.tsx`는 자체적으로 GeoJSON을 중복 fetch하지 않고 `useAppConfig.ts`가 공급하는 `layers` 및 `geoJsonLayersData` 단일 SSOT만 렌더링합니다.
- `buildNavPortPinSpec()`의 136개 항구 마커와 `buildDockingMarkerSpec()`의 55개 접안지 마커는 모두 `.bada-marker-hit-target`(`52×52px`) 터치 영역을 보장합니다.
- `KakaoMapCanvas.tsx`와 `LegacyLeafletCanvas.tsx`는 시간계산에서 지도 클릭의 원좌표를 `App.tsx`로 전달합니다. `straightRouteService.ts`는 클릭 순서대로 점을 추가하고, 지도는 **인접 지점 간 직선(`leg.pathPositions`)**과 **구간 중점 배지(`leg.midLat`, `leg.midLng`)**를 렌더링합니다. 마커 드래그 좌표도 보정하지 않습니다.
- `RouteTimeCalculator.tsx`의 자유 그리기 화면은 예상시간을 크게 표시하고, `routeIslandLabels.ts`가 실제 항구·해안선 데이터에서 찾은 섬 이름을 요약 카드의 이동경로 두 줄 또는 전체 보기로 표시합니다. `[직선 그리기 / 이동만]`, `[되돌리기]`, `[초기화]`, 속력 입력, 구간별 거리·시간을 제공합니다. `App.tsx`는 페이지 신규 접속 시 경로를 빈 배열(`routeWaypoints = []`)로 초기화합니다.

### Side Effects
- 브라우저 History API(`window.history.pushState` / `back`), 클립보드 복사(`navigator.clipboard.writeText`), 이메일 클라이언트 호출(`mailto:`), Geolocation API(`navigator.geolocation`), Kakao Maps SDK DOM 마운트 및 Leaflet Canvas 렌더링을 수행합니다.

### Verification
- Run: `npm test && npm run lint && npm run verify`

---

## 2. Core Domain Services (`src/services`)

- [`src/services/searchSettingPreferences.ts`](../../src/services/searchSettingPreferences.ts): 계정별 마지막 확정 수색 설정 저장·복원 및 입력 증감 규칙

- [`src/services/porpoiseLocationPicker.ts`](../../src/services/porpoiseLocationPicker.ts): `createPorpoiseLocationPicker()` — 첫 클릭 수동 선택, 활성 버튼 재클릭마다 캐시 없는 GPS 조회. 중복·실패·시간 초과·수동 선택·종료 후 늦은 응답을 제어하며 저장은 기존 관찰 모달에 위임
- [`src/services/porpoiseExportService.ts`](../../src/services/porpoiseExportService.ts): `buildPorpoiseCsv()`, `createPorpoiseCsvFile()`, `sharePorpoiseCsv()`, `downloadPorpoiseCsv()` — 현지 관찰일시 보존·오름차순 정렬·14열 CSV·UTF-8 BOM, 현재 로그인 실명 적용. `bada_finless_porpoise_records_v1` 읽기·쓰기를 수행하지 않으며 전달받은 기록을 변경하지 않음
- [`src/hooks/usePorpoiseLocationPicker.ts`](../../src/hooks/usePorpoiseLocationPicker.ts): 상괭이 선택 모드와 버튼 상태 구독. 화면 이탈·popstate·모드 종료·언마운트 시 요청 무효화. GPS 실패 알림 없음
- [`src/hooks/useActivityPermits.ts`](../../src/hooks/useActivityPermits.ts): UID 범위 직원 공유 허가구역 구독, 기존 관리자 조회, KST 기간 판정.
- [`src/services/activityPermitModel.ts`](../../src/services/activityPermitModel.ts): 확인된 WGS84 DMS 변환, 다각형 검증, 노란 특별보호구역 스타일 파생 및 내부 라벨, 기존 expiresAt 호환 메타데이터. TTL 없이 작성자·관리자가 수동 삭제.
- [`src/services/activityPermitService.ts`](../../src/services/activityPermitService.ts): 작성자·리비전 트랜잭션과 독립 조사 일정 스냅샷. [운영 준비 사항](../ACTIVITY_PERMITS_OPERATIONS.md).

- [`src/services/calendarDayConditions.ts`](../../src/services/calendarDayConditions.ts): `parseNoonWeather()`, `createCalendarDayStore()` — 상세 전용 정오 IFS/WAM 자료를 KST 날짜로 결합. 강수량은 11–12시 합계, 강수확률은 ECMWF IFS 0.25° 앙상블 기반. 지역별 3시간 재사용·실패 5분 재시도, 부분 결측은 항목별 미확인
- [`src/hooks/useCalendarDayConditions.ts`](../../src/hooks/useCalendarDayConditions.ts): 날짜 상세 화면 구독. KHOA는 하루 한 번 조회해 두 지역·날짜별 재사용하며 기존 PWA 정상 자료 보존을 사용. 월간 달력·날씨콕콕·공유 일정은 변경하지 않음

- [`src/services/khoaTideSchema.ts`](../../src/services/khoaTideSchema.ts): `validTideSnapshot()`, `tideFreshness()` — 통영·고현항 32일 묶음과 가변 고저조 사건 검증. 예측 시간대·기준면은 미확정이며 생성 시각은 UTC
- [`src/services/khoaTideService.ts`](../../src/services/khoaTideService.ts): `fetchKhoaTides()` — BASE_URL 기준 정적 조석 JSON과 신선도 조회. 날짜 상세 카드에서 재사용하며 기존 물때 계산과 분리
- [`src/services/navigationalWarningService.ts`](../../src/services/navigationalWarningService.ts): 정적 JSON 검증·문서 정렬·상태 구분, 60초 메모리 재사용/동시 요청 합침, 게시 쌍 해시 검증과 과거 응답 방지. 오래됨·갱신 지연 기본값은 `src/config/navigationalWarnings.ts`
- [`src/services/navigationalWarningMap.ts`](../../src/services/navigationalWarningMap.ts): 일반 DMS 검증·수집 좌표 대조·경계/단일 위치 판별, 기존 hazard GeoJSON 생성. [지도 연결 검증](../NAVIGATIONAL_WARNING_MAP.md). WGS84 정책은 `src/config/navigationalWarningMap.ts`에 분리.

- [`src/services/pwaInstallation.ts`](../../src/services/pwaInstallation.ts): `installationInstructions()` — 조타실에서 iPhone·iPad·Android·PC의 홈 화면 추가 방법 안내. 설치 가능 여부는 기존 `beforeinstallprompt` 이벤트를 사용하며 인증·사용자 저장소를 변경하지 않음

- [`src/services/calendarRepository.ts`](../../src/services/calendarRepository.ts): `createCalendarRepository()`, `monthCells()`, `setVoyageStatus()`, `setCalendarMemo()` — 기존 선박별 로컬 일정 호환. 공유 화면은 원본 저장 함수를 호출하지 않고 선박 선택 기능만 재사용
- [`src/services/calendarFirestoreService.ts`](../../src/services/calendarFirestoreService.ts): `subscribeCalendar()`, `saveSharedEntry()`, `deleteSharedEntry()` — 선박·월별 실시간 조회, 날짜당 고정 상태 1건, 트랜잭션 충돌 검증
- [`src/services/calendarWeatherCache.ts`](../../src/services/calendarWeatherCache.ts): `createCalendarWeatherStore()`, `weatherRefreshDue()` — 지역·날짜별 localStorage 날씨 캐시, 한국 날짜 첫 조회·3시간 갱신, 중복 요청 병합, 실패 시 보존. 해상 안전등급 캐시와 별도
- [`src/services/announcementModel.ts`](../../src/services/announcementModel.ts): `validateAnnouncement()`, `publishedAnnouncements()`, `nextAnnouncementId()` — 공지 필드 검증, 게시 공지 정렬·순환, 단일 UID 판별
- [`src/services/announcementService.ts`](../../src/services/announcementService.ts): `subscribeAnnouncements()`, `saveAnnouncement()`, `deleteAnnouncement()` — 일반 사용자는 게시 조건 조회만, 관리자만 쓰기. 운영 관리자 미지정 상태
- [`src/services/sharedCalendarModel.ts`](../../src/services/sharedCalendarModel.ts): `parseSharedEntry()`, `koreaToday()`, `legacyBackup()`, `guardedSubscription()` — 공유 자료 검증·한국 날짜·원본 백업·정리 후 콜백 차단
- [`src/services/firebaseClient.ts`](../../src/services/firebaseClient.ts): `getFirebaseClient()` — 기존 웹 앱 설정으로 Authentication·Firestore 초기화. Analytics·Storage는 초기화하지 않음
- [`src/services/userProfileService.ts`](../../src/services/userProfileService.ts): `loadUserProfile()`, `saveUserProfile()`, `isValidRealName()` — UID 기준 본인 실명 프로필 조회·저장, 한글 완성형 두 글자 검사. 달력 데이터와 분리

### Overview
UI 프레임워크에 의존하지 않는 순수 비즈니스 로직 및 외부 어댑터 계층입니다. 직선거리 기반 예상시간 계산, 등록 항구 선택 상태 머신, QGIS 바이너리 파일 파싱 및 측지계 변환, ECMWF 기상 시계열 정합, 로컬/원격 레이어 영속화를 담당합니다.

### Interface
- [`src/services/routeGeoService.ts`](../../src/services/routeGeoService.ts): `calculateRouteSummary()`, `resolveSmartWaypoint()`, `doesSegmentCrossLand()`, `isPointInAnyLandBarrier()`, `getNearbyMarinePlaceLabel()`, `extractChosung()`, `matchesKoreanSearch()`
- [`src/services/routePortSelectionService.ts`](../../src/services/routePortSelectionService.ts): `appendSequentialRouteWaypoint()`, `applyResolvedWaypointSelection()`, `applyDirectPortSelection()`, `findOptimalWaypointInsertIndex()`, `calculatePortDetourKm()`, `findSiblingPorts()`, `validateCandidatePort()`, `sanitizeCommittedRouteWaypoints()`, `findNearestRegisteredPort()`
- [`src/services/routeLegLabelService.ts`](../../src/services/routeLegLabelService.ts): `getRouteLegLabelParts()`
- [`src/services/spatialFileParser.ts`](../../src/services/spatialFileParser.ts): `parseSpatialFiles()`, `detectCrsFromMetadata()`
- [`src/services/spatialFeatureEditing.ts`](../../src/services/spatialFeatureEditing.ts): 지도 피처의 속성을 표시하고 레이어 관리의 편집 기준에 따라 수정 가능한 피처와 식별자를 판정합니다.
- [`src/services/layerStorageService.ts`](../../src/services/layerStorageService.ts): `loadOperationalLayerState()`, `saveOperationalLayerState()`, `listOperationalSnapshots()`, `restoreOperationalSnapshot()`, `hasLegacyDummyFeatures()`
- [`src/services/githubLayerSyncService.ts`](../../src/services/githubLayerSyncService.ts): `resolveViteBasePath()`, `inferDefaultGitHubRepoCoords()`, `loadGitHubSyncConfig()`, `saveGitHubSyncConfig()`, `commitLayersToGitHubRepository()`
- [`src/services/ecmwfWeatherService.ts`](../../src/services/ecmwfWeatherService.ts): `buildEcmwfWeatherUrls()`, `alignEcmwfWindAndWaveSeries()`, `evaluateHourlyWeatherSeries()`, `evaluateCombinedWeatherGrade()`, `resolveEffectiveThresholds()`
- [`src/services/weatherThresholdStorage.ts`](../../src/services/weatherThresholdStorage.ts): 기상 기준 저장·불러오기·초기화. 버전 없는 구형 표준값(14/20kn, 1.0/1.8m)은 새 기본값으로 전환하고 다른 사용자 지정값은 유지합니다. 새 저장값에는 `criteriaVersion: 2`를 기록합니다.
- [`src/services/emailReportService.ts`](../../src/services/emailReportService.ts): `buildEmailReportPayload()`, `sendFieldReport()`: 현장제보 본문·사진 공유, 미지원 환경 ZIP 저장
- [`src/services/kakaoMapLoader.ts`](../../src/services/kakaoMapLoader.ts): `loadKakaoMapSdk()`, `leafletZoomToKakaoLevel()`, `kakaoLevelToLeafletZoom()`, `diagnoseKakaoMapFailure()`
- [`src/services/workspaceDraftRepository.ts`](../../src/services/workspaceDraftRepository.ts): `loadWorkspaceDraft()`, `saveWorkspaceDraft()`, `sanitizeWorkspaceDraft()`, `isValidRouteWaypointsDraft()`, `classifyGpsError()`

### Invariants
- `routeGeoService.ts`: 앱에서 선택 지점 간 Haversine 직선거리와 입력 속력 기반 예상시간을 계산합니다. 직선이 해안선 폴리곤과 교차해도 선을 유지하고 `safetyLevel: 'danger'`와 육지 교차 경고를 명시합니다. 기존 해상 우회 계산은 호환용 코드로 남아 있지만 앱에서 호출하지 않습니다.
- `routePortSelectionService.ts`: 이전 정박지 지정 로직을 보관합니다. 현재 시간계산 지도 클릭은 이 서비스의 항구 스냅·중복 거부·최적 삽입을 호출하지 않습니다.
- `spatialFileParser.ts`: `.prj` WKT의 `False_Northing` 파라미터(`500000` vs `600000`)를 구분하여 `EPSG:5181`(구 중부원점)을 `EPSG:5186`으로 오판하지 않습니다.
- `ecmwfWeatherService.ts`: `ecmwf_ifs`와 `ecmwf_wam` 외 타 기상 모델로 폴백하지 않으며, 결측 시 `unknown`을 반환합니다.

### Side Effects
- `layerStorageService.ts` 및 `workspaceDraftRepository.ts`는 `IndexedDB`와 `localStorage`를 읽고 씁니다.
- `kakaoMapLoader.ts`는 `<script>` 태그를 주입하며, `githubLayerSyncService.ts`는 GitHub REST API를 호출합니다. `firebaseClient.ts`와 `userProfileService.ts`는 설정된 Firebase 프로젝트에서 인증 상태와 본인 프로필을 처리합니다. `porpoiseExportService.ts`는 사용자 클릭에 따른 기본 파일 공유창 또는 CSV 다운로드를 실행하며 저장소·서버에는 쓰지 않습니다. 나머지 서비스 모듈은 부수효과 없는 순수 함수입니다.

### Verification
- Run: `npm test`

---

## 3. State & SSOT Hooks (`src/hooks` & `src/utils`)

### Overview
React 컴포넌트에 라우팅, 공간레이어 설정, 실시간 해상기상, 상괭이 관찰 기록을 공급하는 커스텀 훅 및 경량 유틸리티 계층입니다.

### Interface
- [`src/hooks/useAppRoute.ts`](../../src/hooks/useAppRoute.ts): `useAppRoute()`, `parseRouteFromUrl()`
- [`src/hooks/useFirebaseAuth.ts`](../../src/hooks/useFirebaseAuth.ts): `useFirebaseAuth()` — 로그인·로그아웃·실명 등록·이름 변경. 별도 직원 승인 없이 Google 로그인 사용자의 본인 프로필만 접근
- [`src/hooks/useAppConfig.ts`](../../src/hooks/useAppConfig.ts): `useAppConfig()`
- [`src/hooks/useMapLayerList.ts`](../../src/hooks/useMapLayerList.ts): 기기별 빠른 목록 순서·노출·표시 해제 설정을 localStorage에 저장한다.
- [`src/hooks/useMarineWeather.ts`](../../src/hooks/useMarineWeather.ts): `useMarineWeather()`
- [`src/hooks/usePorpoiseStorage.ts`](../../src/hooks/usePorpoiseStorage.ts): `usePorpoiseStorage()`
- [`src/utils/geojsonMeta.ts`](../../src/utils/geojsonMeta.ts): `extractGeoJsonMeta()`

### Invariants
- `useAppConfig.ts`는 공식 시스템 레이어(`national_park`, `protected_area`, `docking`)에 대해 로컬 캐시보다 최신 정적 GeoJSON을 우선 반영하며, 구버전 더미 피처가 감지되면 즉시 퍼지합니다.
- `useAppRoute.ts`는 인앱 네비게이션 깊이(`navDepthRef`)를 추적하여 홈 복귀 시 히스토리 루프(Back-Button Trap)를 방지합니다.

### Side Effects
- `fetch()`를 통한 정적 JSON/GeoJSON 및 Open-Meteo API 호출, `window.location` / `popstate` 이벤트 구독, `localStorage` 읽기/쓰기를 수행합니다.

### Verification
- Run: `npm test && npm run build`

---

## 4. Configuration, Types & Static Geodata (`src/config`, `src/data`, `src/types`, `public/data`)

### Overview
앱 버전, 출처 레지스트리, 타입 정의, 그리고 오프라인 내장 공간데이터 원장입니다.

### Interface
- [`src/config/appVersion.ts`](../../src/config/appVersion.ts): `APP_VERSION`, `APP_VERSION_DISPLAY`, `APP_RELEASE_DATE`, `DATA_BASELINE_LABEL`, `DATA_SOURCE_SHORT_BADGE`
- [`src/config/dataSources.ts`](../../src/config/dataSources.ts): `OFFLINE_CAPABILITY_MATRIX`, `DATA_SOURCE_REGISTRY`, `classifyDockingPhotoAsset()`, `summarizePhotoCollection()`, `resolveLayerProvenance()`, `buildSourceCitationCopyText()`
- [`src/data/coastlinePolygons.ts`](../../src/data/coastlinePolygons.ts): `REAL_COASTLINE_POLYGONS` (378 polygons, 12,794 vertices)
- `src/types/*.ts`: [`config.ts`](../../src/types/config.ts), [`docking.ts`](../../src/types/docking.ts), [`kakao.ts`](../../src/types/kakao.ts), [`porpoise.ts`](../../src/types/porpoise.ts), [`port.ts`](../../src/types/port.ts), [`report.ts`](../../src/types/report.ts), [`route.ts`](../../src/types/route.ts), [`spatialLayer.ts`](../../src/types/spatialLayer.ts), [`weather.ts`](../../src/types/weather.ts)
- `public/data/`: [`ports.json`](../../public/data/ports.json), [`docking_points.geojson`](../../public/data/docking_points.geojson), [`layers/protected_area.geojson`](../../public/data/layers/protected_area.geojson), [`layers/national_park.geojson`](../../public/data/layers/national_park.geojson)

### Invariants
- `protected_area.geojson`은 정확히 20개 피처(한동 9·한려 11)를 포함해야 합니다.
- `ports.json`(136개 항구·300개 변침점)의 모든 변침점 간선(`neighbors`)은 양방향 대칭(Symmetric)이어야 합니다.

### Side Effects
- 순수 정적 데이터 및 상수 모듈로 런타임 부수효과가 없습니다.

### Verification
- Run: `npm run verify`

---

## 5. Build & Integrity Pipeline (`scripts` & `src/tests`)

### Overview
빌드 타임 공간데이터 컴파일러 및 CI/로컬 무결성·드리프트 검증 파이프라인입니다.

### Interface
- [`scripts/verify-integrity.mjs`](../../scripts/verify-integrity.mjs): 버전 SSOT, 공간데이터 패리티, 레거시 더미 차단, SW 프리캐시 중복 차단, **EGM 계약·모듈 목록·마크다운 링크 무결성(Section 7)** 검증
- [`scripts/prepare-navigational-warnings.mjs`](../../scripts/prepare-navigational-warnings.mjs): 수집 아티팩트/기존 Pages의 v1 JSON 검증·최신 정상 자료 보존·게시 준비 metadata 생성. API 호출 없음. [4단계 배포 계약](../NAVIGATIONAL_WARNING_DEPLOYMENT.md)
- [`scripts/sync-qgis-protected-areas.mjs`](../../scripts/sync-qgis-protected-areas.mjs): 공단 QGIS 특별보호구역 Shapefile(`EPSG:5181`) → `protected_area.geojson`(`EPSG:4326`) 변환기
- [`scripts/build-coastline-polygons.mjs`](../../scripts/build-coastline-polygons.mjs): OSM 해안선 폴리곤 추출·경량화 빌더
- [`src/tests/coreServices.test.ts`](../../src/tests/coreServices.test.ts): 핵심 서비스·알고리즘·항구 선택 상태 머신·EGM 무드리프트 단위 테스트 스위트

### Invariants
- `npm run verify`는 단 1건의 버전 불일치, 미등재 서비스/훅 모듈, 깨진 마크다운 상대 경로 링크가 존재해도 즉시 실패(Exit Code 1)해야 합니다.

### Side Effects
- 파일시스템 읽기 및 빌드/동기화 스크립트 실행 시 대상 정적 데이터 파일을 생성합니다.

### Verification
- Run: `npm test && npm run verify`

[`src/hooks/useSharedCalendar.ts`](../../src/hooks/useSharedCalendar.ts)는 UID·선박·월 변경 및 화면 이탈 때 기존 구독을 정리합니다. 공유 달력 운영 반영·권한·백업·테스트 계약은 [공유 달력 인수인계](../../HANDOVER.md)를 참고합니다.

[`src/hooks/useCalendarWeather.ts`](../../src/hooks/useCalendarWeather.ts)는 캐시 우선 날씨 표시와 갱신 상태를 제공하며, 진입·지역 전환·포커스·온라인 복귀·한국 날짜 변경·3시간 경과를 검사합니다. 컴포넌트 이탈 시 타이머·이벤트·구독은 정리하고 이미 시작한 지역별 공유 요청은 완료 후 캐시에 저장합니다.

[`src/hooks/useAnnouncements.ts`](../../src/hooks/useAnnouncements.ts)는 현재 UID의 서버 확인된 공지 관리 권한과 공지를 실시간 구독하고 계정·권한·화면 변경 시 정리합니다. [`HomeNotices.tsx`](../../src/components/home/HomeNotices.tsx)는 메인 메뉴 아래 공지 바·전체 내용·모바일 관리 창을 제공하며, 빈 게시 목록에는 바를 숨깁니다. 설정·규칙 백업·적용 절차는 [인수인계](../../HANDOVER.md)에 기록합니다.

[`vesselExpiry.ts`](../../src/services/vesselExpiry.ts)는 선박별 기록, 선원 명부와 선원별 기록, 프리셋, 갱신 이력과 한국 날짜 기준 만료 판정을 관리합니다. [`useVesselExpiry.ts`](../../src/hooks/useVesselExpiry.ts)는 계정별 로컬 저장을 조타실과 메인 알림에 연결합니다. [`vesselExpiryBackup.ts`](../../src/services/vesselExpiryBackup.ts)는 같은 형식의 로컬 ZIP 백업과 이전 버전 복원을 처리합니다.

[`engineMaintenance.ts`](../../src/services/engineMaintenance.ts)는 101호 정비주기별 프리셋과 항목별 사용시간 반영·수정·정비 이력을 계산합니다. 기존 선박관리 계정 저장소와 ZIP을 재사용합니다.

[`vesselMemo.ts`](../../src/services/vesselMemo.ts)는 선박별 메모·조치 결과 및 상태별 목록을 처리합니다. [`vesselMemoStorage.ts`](../../src/services/vesselMemoStorage.ts)는 계정별 IndexedDB에 기록과 사진을 저장하며 선박관리 ZIP으로 백업합니다.


### 갯바위 접안정보

- [src/services/rockDockingModel.ts](../../src/services/rockDockingModel.ts): 섬 이름·사진·선박 범위 검증과 조위 보간
- [src/services/rockDockingService.ts](../../src/services/rockDockingService.ts): 공동 지점·메모 및 작성자 리비전 트랜잭션
- [src/services/rockDockingPhotos.ts](../../src/services/rockDockingPhotos.ts): WebP 우선·JPEG 대체 압축과 인증된 Storage 지연 로딩
- [src/services/rockDockingPhotoPlan.ts](../../src/services/rockDockingPhotoPlan.ts): 고정 4슬롯 배정·메타데이터 커밋·사진 복구 흐름
- [src/services/photoImage.ts](../../src/services/photoImage.ts): 이미지 디코딩 대체 경로 및 Canvas 인코딩 공통 계약
- [src/services/rockDockingPhotoStorage.ts](../../src/services/rockDockingPhotoStorage.ts): 인증된 SDK 파일 백업·업로드·교체·삭제 어댑터
- [src/hooks/useRockDocking.ts](../../src/hooks/useRockDocking.ts): 로그인 UID 범위 지점·공통 섬 구독

[운영 준비 사항](../ROCK_DOCKING.md)

### KHOA 날짜별 조위 시계열

- [src/services/khoaTideSeriesSchema.ts](../../src/services/khoaTideSeriesSchema.ts): 날짜별 288개 × 2지점·다음 자정·공식 검증 미확인 상태 및 신선도
- [src/services/khoaTideSeriesService.ts](../../src/services/khoaTideSeriesService.ts): 명시적 날짜 요청만 수행하는 중복 방지·LRU 메모리 캐시 접근 서비스

[시계열 수집·캐시 운영](../../docs/KHOA_TIDE_SERIES.md)

- [src/services/rockDockingTrialTides.ts](../../src/services/rockDockingTrialTides.ts): 미검증 메타데이터를 유지하는 시험 운영용 5분 보간·참조 지점 비교
- [src/hooks/useRockTrialTides.ts](../../src/hooks/useRockTrialTides.ts): 갯바위 사용 시에만 날짜 자료를 공유하고 현재 시각을 갱신
- [src/tests/rockDockingTrialTides.test.ts](../../src/tests/rockDockingTrialTides.test.ts): 시험 보간·날짜 경계·선박별 범위·실패 안전 검증

- [src/services/gpsPositionRequest.ts](../../src/services/gpsPositionRequest.ts): 기존 GPS·MOB 공통 위치 요청과 응답 취소
- [src/services/foregroundGps.ts](../../src/services/foregroundGps.ts): 앱 활성 화면의 일반 GPS 수명, 마커 갱신 및 수색·MOB 감시와의 전환
- [src/services/mobSupport.ts](../../src/services/mobSupport.ts): MOB 준비·활성·종료 상태 및 요청 수명
- [src/hooks/useMobSupport.ts](../../src/hooks/useMobSupport.ts): 바다수첩 MOB 상태 구독과 화면 이탈 처리
- [src/tests/mobSupport.test.ts](../../src/tests/mobSupport.test.ts): MOB 타이머·GPS 실패·늦은 응답 단위 검증
- [src/tests/mobSupport.browser.mjs](../../src/tests/mobSupport.browser.mjs): 두 지도 엔진 MOB 버튼·GPS·모바일 회귀 검증

- [src/tests/mobPosition.browser.mjs](../../src/tests/mobPosition.browser.mjs): MOB 임시·확정 위치, 수정 취소, 종료 확인 및 지도 엔진 전환 검증

MOB 1·2단계는 클라이언트 메모리 상태만 사용한다. 지도 터치 임시 위치와 확정 위치를 분리하며 확정 버튼으로만 교체한다. 앱 내 화면 이동 시 확정 위치를 유지하고 미확정 편집은 취소한다. 종료 확인을 취소하면 원래 상태를 보존한다. 새로고침 복원·서버 저장·GPS의 MOB 자동 복사는 구현하지 않는다.

- [src/services/mobNavigation.ts](../../src/services/mobNavigation.ts): MOB Haversine 거리·초기 진방위 및 신선도/정확도 상수
- [src/tests/mobNavigation.test.ts](../../src/tests/mobNavigation.test.ts): MOB 계산·GPS 감시·오래됨·세션 수명 검증
- [src/tests/mobTracking.browser.mjs](../../src/tests/mobTracking.browser.mjs): MOB 지속 GPS·거리·점선·오류 복구·지도 전환 검증


## 수색지원 4-1단계: 구역 편집 (로컬)

- [src/services/searchAreaGeometry.ts](../../src/services/searchAreaGeometry.ts): WGS84 수색계획 타입과 지역 등거리 투영·이동·크기·회전 계산
- [src/services/searchAreaState.ts](../../src/services/searchAreaState.ts): 확정·편집·미리보기 상태 분리 및 취소 복원
- [src/hooks/useSearchArea.ts](../../src/hooks/useSearchArea.ts): 화면 이탈 및 다른 작업 전환 정리
- [src/components/map/SearchAreaOverlay.tsx](../../src/components/map/SearchAreaOverlay.tsx): 공통 SVG 편집기와 포인터 수명·지도 잠금
- [src/components/notebook/SearchAreaPanel.tsx](../../src/components/notebook/SearchAreaPanel.tsx): 수색 방식 SVG 선택과 구역 확정·수정 패널
- [src/tests/searchArea.test.ts](../../src/tests/searchArea.test.ts): 지리 계산·상태·MOB 대기 분리 테스트
- [src/tests/searchArea.browser.mjs](../../src/tests/searchArea.browser.mjs): 두 지도·터치·확대·엔진 전환·MOB 상호 배제 검증


## 수색지원 4-2단계: 계획 항적 (로컬)

- [src/services/searchTracks.ts](../../src/services/searchTracks.ts): 간격·진북 방향 기반 경계 교차, 왕복/확대사각형 항적 및 NM·kn 계산
- [src/components/notebook/SearchTrackSettings.tsx](../../src/components/notebook/SearchTrackSettings.tsx): 빈 초기 입력, 즉시 요약, 부분 구간·계산 한계 안내
- [src/components/map/searchMapLayers.ts](../../src/components/map/searchMapLayers.ts): 공통 레이어 순서와 변경 시에만 갱신하는 지도 연결
- [src/components/map/kakaoSearchLayers.ts](../../src/components/map/kakaoSearchLayers.ts): 기존 CustomOverlay·MapProjection 기반 포인터 투과 SVG 항적
- [src/tests/searchTracks.test.ts](../../src/tests/searchTracks.test.ts): 경계·회전·증가 규칙·잘못된 입력·거리·시간·설정 복원 테스트
- [src/tests/searchTracks.browser.mjs](../../src/tests/searchTracks.browser.mjs): 두 지도·320/390/1280px·실시간 미리보기·스타일·캐시 검증

## 수색지원 4-3단계: 저장·반출 (로컬)

- [src/services/searchPlanRecord.ts](../../src/services/searchPlanRecord.ts): 버전·좌표·항적 무결성·기록 요약 및 향후 GPS 세션 연결 타입
- [src/services/searchPlanRepository.ts](../../src/services/searchPlanRepository.ts): 독립 IndexedDB의 원자적 저장과 revision 충돌 방지. v3의 performedAreas는 기존 계획·GPS를 변환하지 않고 명시적으로 확정한 수행구역만 저장
- [src/services/performedSearchArea.ts](../../src/services/performedSearchArea.ts): 축 정렬 수행 직사각형·GPS 범위 초안·메모 검증 및 로컬/공용 중복 처리
- [src/services/performedSearchSharing.ts](../../src/services/performedSearchSharing.ts): sharedPerformedSearchAreas는 Google 로그인과 본인 프로필로 조회·등록하며 작성자 또는 기존 calendarAdmins 관리자만 갱신·tombstone 처리. 수색 스냅샷 공유에도 동일한 계정 기준을 사용하며 GPS 원본과 로컬 연결 ID 업로드 금지
- [src/hooks/usePerformedSearch.ts](../../src/hooks/usePerformedSearch.ts): 수행구역 편집·저장·공유 재시도와 계정 격리, 레이어 OFF 시 GPS 표시 해제
- [src/services/searchPlanExport.ts](../../src/services/searchPlanExport.ts): WGS84 GeoJSON 세 객체와 동종 레이어별 ZIP
- [src/services/searchPlanPresentation.ts](../../src/services/searchPlanPresentation.ts): 수색 설정 및 TXT의 거리·크기·좌표 표시 형식
- [src/services/searchPlanSummaryText.ts](../../src/services/searchPlanSummaryText.ts): 기존 수색계획 반출 자료의 UTF-8 BOM 텍스트 요약
- [src/hooks/useSearchPlanLibrary.ts](../../src/hooks/useSearchPlanLibrary.ts): 저장·복원·기록 관리·지연 응답 보호
- [src/components/notebook/SearchPlanLibraryPanel.tsx](../../src/components/notebook/SearchPlanLibraryPanel.tsx): 확정 계획 저장 및 간결한 수색기록함
- [src/tests/searchPlanLibrary.test.ts](../../src/tests/searchPlanLibrary.test.ts): 저장 스키마·손상·반출·복원 검사
- [src/tests/searchPlanRepository.browser.mjs](../../src/tests/searchPlanRepository.browser.mjs): 실제 IndexedDB 저장·원자성·권한/공간·충돌 검증
- [src/tests/searchPlanLibrary.browser.mjs](../../src/tests/searchPlanLibrary.browser.mjs): 모바일/PC 저장·복원·이름/복제/삭제·다중 반출 회귀

기록은 기기 내부에서만 관리한다. Firebase·GPS 기록·파일 가져오기는 추가하지 않는다. [저장 및 반출 계약](../../README.md#수색지원-4-3단계-기기-저장qgis-반출-로컬)을 따른다.

## 수색지원 4-4단계: 실제 GPS 기록 (로컬)

- [src/services/searchGpsModel.ts](../../src/services/searchGpsModel.ts): 회차 스키마·품질·중단 구간·연속 거리 검증
- [src/services/sharedSearchHistoryModel.ts](../../src/services/sharedSearchHistoryModel.ts): 공용 수색이력 화이트리스트·구역 검증·결정적 ID
- [src/services/sharedSearchHistoryService.ts](../../src/services/sharedSearchHistoryService.ts): 별도 직원 승인 없이 Google 로그인·본인 프로필로 조회·게시하며 작성자 또는 기존 calendarAdmins 관리자만 갱신·삭제. revision·operationId·삭제 표식·불량 문서 복구 검증 유지
- [src/services/searchHistoryMapModel.ts](../../src/services/searchHistoryMapModel.ts): 회차별 로컬·공용 공통 지도 모델, 원본 식별자와 정확한 꼭짓점 일치 시 중복 제거
- [src/services/searchRecordManagement.ts](../../src/services/searchRecordManagement.ts): 공용 원본 ID와 이 기기 관리 링크를 구분하고 로컬 계획·회차 연결 검증을 위한 대상을 제공
- [src/services/sharedSearchMapStore.ts](../../src/services/sharedSearchMapStore.ts): 메모리 전용 조회 상태·계정 격리·세대별 늦은 응답 폐기·오프라인/권한/마지막 정상 자료 상태
- [src/hooks/useSharedSearchMap.ts](../../src/hooks/useSharedSearchMap.ts): 지도 레이어 ON 게이트와 사용자 새로고침, 게시·갱신·삭제 후 로컬 알림 처리. 상시 Firestore 구독 없음
- 공용 목록은 정상 기록과 문서 검증 실패 수를 분리하며, 페이지 커서는 원본 쿼리의 마지막 문서를 사용합니다. 조회 권한·네트워크 오류는 문서 오류로 집계하지 않습니다.
- 불량 공유본은 관리자 전용 최소 메타데이터 경로로 조회합니다. 명시적 삭제는 원본 전체 변경 지문과 관리자 승인을 재확인하고, 원자적 삭제 및 불변 `sharedSearchHistoryDeletions/{id}` 원장으로 재생성을 차단합니다. 형상 자동 수정과 공용 지도 연동은 하지 않습니다.
- [src/components/notebook/SearchShareControl.tsx](../../src/components/notebook/SearchShareControl.tsx): 수색기록함의 명시적 공유 미리보기
- [src/components/notebook/SharedSearchHistoryManager.tsx](../../src/components/notebook/SharedSearchHistoryManager.tsx): 공유본 조회·관리, 지도 병합 없음
- [src/services/searchGpsRecorder.ts](../../src/services/searchGpsRecorder.ts): 단일 watcher·MOB 우선·체크포인트·수동 복구 생명주기
- [src/hooks/useSearchGpsRecorder.ts](../../src/hooks/useSearchGpsRecorder.ts): 공통 GPS 서비스·Web Locks·페이지 수명 연결
- [src/components/notebook/SearchGpsControls.tsx](../../src/components/notebook/SearchGpsControls.tsx): GPS 기록 조작과 복구 안내
- [src/tests/searchGps.test.ts](../../src/tests/searchGps.test.ts): 기록·필터·거리·중단·복구·저장 실패·반출 테스트
- [src/tests/searchGps.browser.mjs](../../src/tests/searchGps.browser.mjs): 모바일/PC·두 지도·GPS 대역·새로고침·회차·반출 검증
- [src/tests/searchGpsRepository.browser.mjs](../../src/tests/searchGpsRepository.browser.mjs): 실제 IndexedDB 이전·작성 충돌·GPS 회차 연결·삭제 보호

기존 계획 DB 버전 2의 독립 gpsSessions에 저장한다. 계획과 회차는 planId로 연결하고 원본 좌표·품질·구간을 보존한다. MOB와 백그라운드는 일반 기록을 자동 일시정지하며, 복귀·복구는 수동 재개만 허용한다. [GPS 저장·표시·반출 계약](../../README.md#수색지원-4-4단계-실제-gps-항적-로컬)을 따른다.

## 수색지원 4-5단계: 계획·실제 회차 비교 (로컬)

- [src/services/searchComparison.ts](../../src/services/searchComparison.ts): 읽기 전용 비교·색상/범례·경과시간·중단 분류
- [src/components/notebook/SearchComparisonPanel.tsx](../../src/components/notebook/SearchComparisonPanel.tsx): 기록함에서 연결되는 접이식 비교·회차/계획선 표시 제어
- [src/tests/searchComparison.test.ts](../../src/tests/searchComparison.test.ts): 표시·계산·현재 기록 우선순위·선택 반출 단위 검증
- [src/tests/searchComparison.browser.mjs](../../src/tests/searchComparison.browser.mjs): 모바일/PC·두 지도·다중 회차·MOB·ZIP 회귀

기존 계획/GPS 스키마와 저장소는 유지한다. 원본 GPS 구간을 연결·보간하지 않으며 가동시간/경과시간을 이동시간으로 해석하지 않는다. [비교 및 반출 계약](../../README.md#수색지원-4-5단계-계획실제-회차-비교-로컬)을 따른다.


### 수색지원 4-6A 핵심 오류 수정

- [src/services/searchRecordingPlan.ts](../../src/services/searchRecordingPlan.ts): GPS 시작과 분리된 명시적 계획 저장·갱신·취소 정책
- [src/services/searchGpsTime.ts](../../src/services/searchGpsTime.ts): 잘못된 시간 값을 정상 0으로 숨기지 않는 GPS 시간 표시
- [src/components/notebook/SearchEmergencyControl.tsx](../../src/components/notebook/SearchEmergencyControl.tsx): 기존 MOB 버튼의 모달 포인터·키보드 접근 유지
- [src/components/notebook/searchConfirmation.ts](../../src/components/notebook/searchConfirmation.ts): 수색·공유·복구 확인을 native dialog로 표시하여 동일 MOB 버튼의 긴급 진입 경계 유지

5B-1 긴급 경로는 native dialog/기록함을 언마운트하지 않고 MOB 활성 동안 표시만 보류한다. 진행 중 공유·복구 요청은 기존 operationId 및 결과를 유지한다. searchAreaState는 미확정 구역과 항적 입력을 메모리에 보류하고, SearchAreaPanel은 원래 정밀도의 좌표 문자열을 보존하여 종료/준비 만료 후 복원·버리기 선택을 제공한다. 기존 단일 GPS recorder, MOB 5초 준비·만료 및 종료 후 수동 GPS 재개를 유지하며 GPS Dock 배치는 변경하지 않는다.

5B-2는 [SearchGpsDock](../../src/components/notebook/SearchGpsDock.tsx)을 추가하여 기존 SearchGpsControls를 패널 스크롤에서 분리한다. SearchAreaPanel의 기존 library와 App의 단일 recorder를 재사용하며, MOB Host의 실제 모달 경계를 공유한다. 모달/설정/이력 상세에 Dock 높이를 예약하고 두 지도 구역 fit padding을 보정한다. GPS 종료 확인은 승인 전 기록 유지, MOB 진입 시 확인만 취소, 중복 실행 방지 및 기존 저장 재시도를 유지한다. [5개 폭·두 지도 Dock 회귀](../../src/tests/searchGpsDock.browser.mjs)를 제공한다. 설정 패널 단계별 접기와 기록함 재구성은 포함하지 않는다.

5B-3의 SearchAreaPanel은 기본 접힘 손잡이와 세 개의 독립 native details로 설정을 표시한다. 접기 상태는 DOM 표시 상태로만 유지하고 기존 controller·좌표 메모리·library·GPS recorder를 재사용한다. SearchTrackSettings는 구역 입력과 항적 입력을 구분하여 같은 필드를 중복 표시하지 않는다. 명시적인 구역 확인은 controller.focus로 기존 fit 경로를 사용하며 접기 이벤트는 fit을 호출하지 않는다. [useSearchKeyboardInset](../../src/hooks/useSearchKeyboardInset.ts)은 Dock의 visualViewport 여백을 제공하고 설정 내부 스크롤은 포커스된 입력칸을 드러낸다. [설정 패널 회귀](../../src/tests/searchSettings.browser.mjs)를 포함하며 수색 계산·GPS 모델·Firestore·상단 메뉴·좌표 편집 구조는 변경하지 않는다.

5B-4A는 App의 일반 모달 표시와 지도 위치 선택을 구분하여 전자는 searchAreaState.suspendForModal로 초안을 보존한다. SearchAreaPanel의 library와 SearchPlanLibraryPanel의 공유 요청 소유자는 표시 여부와 독립적으로 유지하며, 숨긴 포털은 inert이고 활성 모달만 긴급 Host로 등록한다. 저장 진입은 GPS 회차 선택을 해제하며 불러오기·비교는 미확정 좌표 입력도 확인한다. [소유권 회귀](../../src/tests/searchOwnership.browser.mjs) 및 [초안 계약](../../src/tests/searchMobDraft.test.ts)을 제공한다. 설정 통합과 레이어 UI 변경은 후속 단계이다. 공유 UI 상태는 인증 상태·UID별 세션으로 분리하여 이전 계정의 안내·미리보기·재시도가 새 계정에 남지 않도록 한다.
- [src/tests/searchCoreFixes.test.ts](../../src/tests/searchCoreFixes.test.ts): 계획 보존·명시적 선택·시간 방어 회귀
- [src/tests/searchCoreFixes.browser.mjs](../../src/tests/searchCoreFixes.browser.mjs): MOB 접근·계획 ID·저장 실패·완료 비교 및 새로고침 회귀


### 수색지원 4-6B-1 편집 계약

한 번의 지도 중심 선택으로 두 방식 모두 1NM 정사각형을 만든다. 평행선은 반대 꼭짓점을 고정한 로컬 축별 크기 조절, 확대사각형은 네 꼭짓점과 중심 고정 정사각형 조절을 사용한다. 회전 핸들의 action만 확대사각형 항적 진방위에 회전량을 반영하고, 직접 방향 입력과 평행선 회전은 독립적이다. 기존 저장 계획에는 자동 변경이나 마이그레이션을 하지 않는다. [편집 및 호환 계약](../../README.md#수색지원-4-6b-1-구역-편집회전-연동)을 따른다.

- [src/tests/searchAreaEditing.test.ts](../../src/tests/searchAreaEditing.test.ts): 지리 좌표·회전 스냅샷·기존 기록 호환 회귀
- [src/tests/searchAreaEditing.browser.mjs](../../src/tests/searchAreaEditing.browser.mjs): 네 화면 너비·두 지도·손잡이 및 저장/복원 검증


### 수색지원 4-6B-2 좌표 입력 계약

기존 SearchAreaPanel의 좌표 상세 영역에서만 편집한다. searchAreaGeometry의 readSearchCornerFields/searchPlanFromCorners는 원본 점을 보정하지 않고 직사각형/정사각형과 기존 정밀도 계약을 검사한다. searchAreaState.applyCoordinates는 최신 구역과 일치하는 입력만 편집 드래프트에 적용하며, 항적 진방위와 저장 계획은 자동 변경하지 않는다. [직접 입력 계약](../../README.md#수색지원-4-6b-2-꼭짓점-좌표-직접-입력)을 따른다.

- [src/tests/searchAreaCoordinates.test.ts](../../src/tests/searchAreaCoordinates.test.ts): 네 점 형상·정밀도·방향 보존·GeoJSON/ZIP 검증
- [src/tests/searchAreaCoordinates.browser.mjs](../../src/tests/searchAreaCoordinates.browser.mjs): 기존 표시 UI 재사용·별도 입력값·모바일 및 두 지도 회귀

### 로컬 수색이력 레이어 (4-6B-3)

- [src/services/searchHistory.ts](../../src/services/searchHistory.ts): 종료 GPS 회차를 계획별로 묶고 선박 필터·회색 Polygon·내부 라벨 충돌을 계산합니다.
- [src/services/searchHistoryStore.ts](../../src/services/searchHistoryStore.ts), [src/hooks/useSearchHistory.ts](../../src/hooks/useSearchHistory.ts): 최초 ON에서만 기존 IndexedDB를 읽고 변경 알림으로 갱신합니다. 지도 이동·OFF/ON 재사용 중 재조회하지 않습니다.
- [src/components/notebook/SearchHistoryPanel.tsx](../../src/components/notebook/SearchHistoryPanel.tsx): 레이어 내부 필터와 겹친 구역/연결 회차 상세정보입니다.
- [src/components/map/SearchHistoryLabels.tsx](../../src/components/map/SearchHistoryLabels.tsx), [src/components/map/KakaoHistoryLabels.tsx](../../src/components/map/KakaoHistoryLabels.tsx): 지도 고유 좌표 투영으로 작은 구역·겹친 라벨을 숨기며 지도 터치를 차단하지 않습니다.
- [src/tests/searchHistory.test.ts](../../src/tests/searchHistory.test.ts), [src/tests/searchHistory.browser.mjs](../../src/tests/searchHistory.browser.mjs): 기본 OFF·선박 미지정·완료/미완료·중복·캐시·두 지도·320/390/430/1280px 검증입니다.

기존 plans/summaries/gpsSessions 저장소와 버전은 유지하며 별도 폴리곤은 저장하지 않습니다. 새 GPS 기록 시작 시에만 선택 선박(101/103)을 선택적으로 저장합니다. 기존 회차의 누락 선박은 미지정으로 유지하고 수정하지 않습니다. 레이어는 현재 저장 계획 구역이며 실제 수색 완료 면적을 의미하지 않습니다. 계획 변경 전 회차는 상세에서 저장 버전 차이를 표시합니다. 미완료 회차만 있는 계획은 제외하며 GPS가 전혀 없는 계획은 옵션으로 표시합니다. 이 기기·브라우저의 로컬 기록만 조회하며 Firebase 공유는 없습니다. 날짜변경선을 가로지르는 구역과 손상된 기록은 표시하지 않고 원본을 보존합니다.


### 수색 설정 통합 5B-4B

5B-4B는 수색 설정의 내부 구역·계획 항적 접힘을 하나의 입력 흐름으로 통합한다. 동일 controller의 간격·방향·필수 속력과 읽기 전용 거리·시간 요약, 기존 좌표 상세 입력·편집·지도 확인·비교를 표시한다. 기록 및 반출은 기존 details 진입으로 유지하며 GPS Dock·library·좌표 메모리의 소유자는 이동하지 않는다. 경로 계산·데이터 스키마·Firestore·상단 MOB·레이어 화면은 변경하지 않는다. [통합 회귀](../../src/tests/searchUnifiedSettings.browser.mjs)를 제공하고 기존 [설정 회귀 진입점](../../src/tests/searchSettings.browser.mjs)을 유지한다.


### 레이어 수색기록 관리 5B-5A

5B-5A는 기본 레이어 목록의 수색이력 카드에 기록 관리 버튼을 연결한다. OFF에서도 기존 SearchAreaPanel의 library를 열며 지도 표시·공용 지도 조회를 자동 활성화하지 않는다. 지도 상세의 로컬/병합 기록은 계획 및 GPS 회차 ID를 IndexedDB에서 다시 확인한 뒤 기존 목록을 강조한다. 공용 전용 기록이나 확인 불가 링크는 전체 관리로 이동하며 원본 ID로 로컬 기록을 추정하지 않는다. 조회만으로 계획을 불러오거나 편집 revision을 바꾸지 않고, 명시적 불러오기·비교에서만 지도 상세를 닫는다. GPS 회차 화면은 목록 전환 시 표시만 숨겨 공유 요청 소유자를 유지한다. 기존 수색 설정·기록·반출 진입은 제거하지 않는다. [연결 계약](../../src/tests/searchRecordManagement.test.ts)과 [두 지도 UI 회귀](../../src/tests/searchLayerManagement.browser.mjs)를 제공한다. 공용 조회·권한·revision/tombstone 및 반출 생성 서비스는 변경하지 않는다.

### 선박별 연락망

- [contactDirectoryModel.ts](../../src/services/contactDirectoryModel.ts): 연락처 검증·공식 초기값·통합 정렬
- [contactDirectoryStorage.ts](../../src/services/contactDirectoryStorage.ts): 계정별 개인 연락처·선박·숨김·정렬·오프라인 캐시
- [contactDirectoryService.ts](../../src/services/contactDirectoryService.ts): 공용 연락처 구독·트랜잭션·최초 등록
- [useContactDirectory.ts](../../src/hooks/useContactDirectory.ts): 공용 동기화 및 기존 관리자 권한·로컬 상태 연결

- [searchHistoryVisibility.ts](../../src/services/searchHistoryVisibility.ts): 계정별 개별 수색구역 표시·원본 공유 관계·목록별 전체 선택

- [searchMapFocus.ts](../../src/services/searchMapFocus.ts): 사용자 지도 확인 요청의 일회성 처리 · 오버레이 갱신과 카메라 이동 분리


### MOB 집중모드와 선별 자료 반출

- [src/services/mobRecord.ts](../../src/services/mobRecord.ts): 계정별 MOB 로컬 기록·좌표 변환·GPS 신뢰도
- [src/services/searchSelectiveExport.ts](../../src/services/searchSelectiveExport.ts): 명시적 선택과 직접 연결 ID만 포함하는 GeoJSON·ZIP
- [src/components/notebook/MobPanels.tsx](../../src/components/notebook/MobPanels.tsx): MOB 집중모드·좌표 수정·이력 조회
- [src/components/notebook/SearchExportPanel.tsx](../../src/components/notebook/SearchExportPanel.tsx): 계획·수색이력·MOB 통합 선별 반출
- [src/tests/mobRecordExport.test.ts](../../src/tests/mobRecordExport.test.ts): 좌표·보존·격리·선별 반출 계약
- [src/tests/mobFocusExport.browser.mjs](../../src/tests/mobFocusExport.browser.mjs): 두 지도 어댑터의 MOB 집중모드·좌표 수정·복원·ZIP 다운로드 검증

구간 거리·시간 라벨은 [routeLegLabelService.ts](../../src/services/routeLegLabelService.ts)의 화면상 길이·충돌·히스테리시스 기준을 두 지도에서 재사용한다. [표시 계약 테스트](../../src/tests/routePresentation.test.ts)는 기존 거리·시간 계산 및 이동경로·섬 명칭 표시와 분리한다.
[모바일·PC 지도 UI 검증](../../src/tests/routePresentation.browser.mjs)은 구간 라벨 전환·표시 OFF·지점 드래그·초기화·화면 전환을 확인한다.


### 로컬 레이어 가져오기·반출

- [spatialImportSafety.ts](../../src/services/spatialImportSafety.ts): 파일 16 MiB, 선택 합계 32 MiB, ZIP 해제 합계 48 MiB·256개, 원본 레이어 12,000피처·300,000좌표, 작업 45초 제한. 표시용은 4,000피처·80,000좌표를 초과하면 제외합니다.
- [spatialWorkerClient.ts](../../src/services/spatialWorkerClient.ts) / [spatial.worker.ts](../../src/workers/spatial.worker.ts): 변환·검사·표시용 경량화·ZIP 생성과 취소. 좌표계가 불명확하거나 도형이 일부 손상된 레이어는 전체를 제외합니다.
- [fieldLayers.ts](../../src/services/fieldLayers.ts): 개인 Point 레이어와 현장 지점, 지도용 SVG 표식
- [fieldLayerArchive.ts](../../src/services/fieldLayerArchive.ts): 현장 지점 v2 분할 ZIP과 v1·v2 좌표·스타일·사진 복원
- [fieldLayerMerge.ts](../../src/services/fieldLayerMerge.ts): 영구 원본 ID, 내용 지문, 병합 계획과 충돌 선택
- [layerArchive.ts](../../src/services/layerArchive.ts): 원본 정밀도 GeoJSON 및 버전 1 설정 manifest를 ZIP으로 왕복합니다. 재등록은 항상 새 ID로 처리합니다.
- [useSpatialDisplayData.ts](../../src/hooks/useSpatialDisplayData.ts): 저장·편집용 원본과 수명에 따라 해제되는 표시 캐시를 분리합니다. 공식 경계는 원본 좌표를 표시하며, 사용자가 명시적으로 편집한 데이터만 같은 ID의 기기 내 변경으로 보존합니다. 공식 레이어의 로컬 스타일·피처 변경은 원격 반영에서 제외합니다.

일반 저장은 기기 내 IndexedDB에 먼저 확정하며 실패 시 기존 상태를 보존합니다. 원격 반영은 레이어 설정의 명시적 동작으로만 실행합니다. 기존 스냅샷 스키마와 복원 기능은 유지하며 대용량 변경 이력의 실제 기기 용량 검증이 필요합니다.

수색지원 ZIP에는 원본 GeoJSON과 같은 이름의 QML 및 상대경로 QGS 프로젝트를 함께 제공합니다. [searchQgisExport.ts](../../src/services/searchQgisExport.ts)는 공간정보를 변경하지 않고 QGIS 구역·경로·라벨 스타일만 추가합니다.

[searchLocalDeletion.ts](../../src/services/searchLocalDeletion.ts)는 로컬 자료 삭제 대상·버전·진행 중 GPS를 검증합니다. 계획만 삭제할 때 기존 meta 저장소에 연결 문맥을 보존하며, 공용 요청과 분리한 단일 트랜잭션으로 확정합니다.

전국 VTS: [vtsLayer.ts](../../src/services/vtsLayer.ts)는 표시 범위·축척·라벨 충돌을 판단하고, [vtsData.ts](../../src/services/vtsData.ts)는 활성화 후 정적 자료를 지연 로드하며, [vtsMapRenderer.ts](../../src/services/vtsMapRenderer.ts)는 두 지도 어댑터의 표시 수명주기를 관리합니다. 변환·출처·검증은 [VTS_LAYER.md](../VTS_LAYER.md)에 기록합니다.

TBM은 [tbmModel.ts](../../src/services/tbmModel.ts), [tbmStorage.ts](../../src/services/tbmStorage.ts), [tbmFiles.ts](../../src/services/tbmFiles.ts), [tbmPdf.ts](../../src/services/tbmPdf.ts)로 모델·기기 저장·이전·PDF를 구성한다. [tbmDefaults.ts](../../src/services/tbmDefaults.ts)는 기본 문구, [tbmPdfLayout.ts](../../src/services/tbmPdfLayout.ts)는 저장값·공란·위험쌍·부제, [tbmPdfImages.ts](../../src/services/tbmPdfImages.ts)는 PDF 출력 전용 크롭·회전·서명 여백을 관리한다. 4단계 초안과 재사용 정보는 기존 IndexedDB에 저장하며 원본 사진·서명은 보존한다. [자료 근거](../TBM_SOURCES.md)
