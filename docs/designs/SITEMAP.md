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
- [`src/components/notebook/MapInformationCards.tsx`](../../src/components/notebook/MapInformationCards.tsx): 접안 포인트·특별보호구역·항행경보·항·포구 명칭·행위허가·상괭이 관찰 기록의 압축형 표시 카드. 기존 hazard 저장 키 유지, 목록 아이콘으로 항행경보 열람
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

- [`src/services/reportRecipientStorage.ts`](../../src/services/reportRecipientStorage.ts): 수신 이메일 형식 검증·읽기·저장·기본값 복원. 기존 `bada_custom_admin_email` 키를 유지하며 제보자명 저장과 분리. 미저장·잘못된 값은 `marine_admin@knps.or.kr`로 대체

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
- [`src/services/layerStorageService.ts`](../../src/services/layerStorageService.ts): `loadOperationalLayerState()`, `saveOperationalLayerState()`, `listOperationalSnapshots()`, `restoreOperationalSnapshot()`, `hasLegacyDummyFeatures()`
- [`src/services/githubLayerSyncService.ts`](../../src/services/githubLayerSyncService.ts): `resolveViteBasePath()`, `inferDefaultGitHubRepoCoords()`, `loadGitHubSyncConfig()`, `saveGitHubSyncConfig()`, `commitLayersToGitHubRepository()`
- [`src/services/ecmwfWeatherService.ts`](../../src/services/ecmwfWeatherService.ts): `buildEcmwfWeatherUrls()`, `alignEcmwfWindAndWaveSeries()`, `evaluateHourlyWeatherSeries()`, `evaluateCombinedWeatherGrade()`, `resolveEffectiveThresholds()`
- [`src/services/weatherThresholdStorage.ts`](../../src/services/weatherThresholdStorage.ts): 기상 기준 저장·불러오기·초기화. 버전 없는 구형 표준값(14/20kn, 1.0/1.8m)은 새 기본값으로 전환하고 다른 사용자 지정값은 유지합니다. 새 저장값에는 `criteriaVersion: 2`를 기록합니다.
- [`src/services/emailReportService.ts`](../../src/services/emailReportService.ts): `buildFieldReportEmailSubject()`, `buildFieldReportEmailBody()`, `buildMailtoUri()`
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


### 갯바위 접안정보

- [src/services/rockDockingModel.ts](../../src/services/rockDockingModel.ts): 섬 이름·사진·선박 범위 검증과 조위 보간
- [src/services/rockDockingService.ts](../../src/services/rockDockingService.ts): 공동 지점·메모 및 작성자 리비전 트랜잭션
- [src/services/rockDockingPhotos.ts](../../src/services/rockDockingPhotos.ts): WebP 압축과 인증된 Storage 지연 로딩
- [src/services/rockDockingPhotoPlan.ts](../../src/services/rockDockingPhotoPlan.ts): 고정 4슬롯 배정·메타데이터 커밋·사진 복구 흐름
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
- [src/services/mobSupport.ts](../../src/services/mobSupport.ts): MOB 준비·활성·종료 상태 및 요청 수명
- [src/hooks/useMobSupport.ts](../../src/hooks/useMobSupport.ts): 바다수첩 MOB 상태 구독과 화면 이탈 처리
- [src/tests/mobSupport.test.ts](../../src/tests/mobSupport.test.ts): MOB 타이머·GPS 실패·늦은 응답 단위 검증
- [src/tests/mobSupport.browser.mjs](../../src/tests/mobSupport.browser.mjs): 두 지도 엔진 MOB 버튼·GPS·모바일 회귀 검증

- [src/tests/mobPosition.browser.mjs](../../src/tests/mobPosition.browser.mjs): MOB 임시·확정 위치, 수정 취소, 종료 확인 및 지도 엔진 전환 검증

MOB 1·2단계는 클라이언트 메모리 상태만 사용한다. 지도 터치 임시 위치와 확정 위치를 분리하며 확정 버튼으로만 교체한다. 앱 내 화면 이동 시 확정 위치를 유지하고 미확정 편집은 취소한다. 종료 확인을 취소하면 원래 상태를 보존한다. 새로고침 복원·서버 저장·GPS의 MOB 자동 복사는 구현하지 않는다.

- [src/services/mobNavigation.ts](../../src/services/mobNavigation.ts): MOB Haversine 거리·초기 진방위 및 신선도/정확도 상수
- [src/tests/mobNavigation.test.ts](../../src/tests/mobNavigation.test.ts): MOB 계산·GPS 감시·오래됨·세션 수명 검증
- [src/tests/mobTracking.browser.mjs](../../src/tests/mobTracking.browser.mjs): MOB 지속 GPS·거리·점선·오류 복구·지도 전환 검증
