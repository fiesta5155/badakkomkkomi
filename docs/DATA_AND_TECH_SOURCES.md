# 바다꼼꼬미 (Bada-Kkomkkomi) 외부 데이터 · API · 지도 · 기술 출처 명세서 (`DATA_AND_TECH_SOURCES.md`)

날짜 상세 카드의 12:00 날씨는 ECMWF IFS, 파고는 ECMWF WAM을 사용합니다. 강수량은 해당 시각 직전 1시간(11:00–12:00 KST) 합계이며 강수확률은 IFS 결정론적 강수량과 구분되는 ECMWF IFS 0.25° 앙상블 기반입니다. [Open-Meteo 변수 정의](https://open-meteo.com/en/docs/ecmwf-api#hourly-parameter-definition)를 따르며 15일 요청의 실제 결측은 그대로 유지합니다. 월간 달력 예보 및 해상 기상 안전등급 서비스와 별도로 조회·캐시합니다.

KHOA 조석예보(고·저조)는 [공식 API](https://www.data.go.kr/data/15156018/openapi.do)를 Actions에서 조회해 정적 JSON으로 배포합니다. 통영·고현항, KST 기준 조회일 32일, 조위 단위 cm이며 예측 시각의 시간대·조위 기준면은 미검증입니다. [운영 계약](KHOA_TIDES_OPERATIONS.md)을 참고하세요. 날짜 상세 카드에서 재사용하며 월간 물때 명칭 계산은 유지합니다.

- **문서 버전**: `v2.4` (기준일: `2026-11-11`, Asia/Seoul · 앱 버전 `v2.4` / `2.4.0` 정합)
- **코드 단일 정본(SSOT)**: [`src/config/dataSources.ts`](../src/config/dataSources.ts) · [`src/config/appVersion.ts`](../src/config/appVersion.ts)
- **통합 구현 설계서**: [`docs/ARCHITECTURE_AND_DESIGN.md`](./ARCHITECTURE_AND_DESIGN.md)

> [!IMPORTANT]
> **📌 30초 핵심 요점 (TL;DR)**
> 1. **100% 무료 · 무서버 아키텍처**: 별도 유료 백엔드나 외부 유료 길찾기/GIS API 없이 **국가 공공데이터 + 글로벌 오픈 기상 모델(ECMWF) + 자체 개발 직선거리 계산·QGIS 파서**로 동작합니다.
> 2. **바다 위 오프라인 생존성 보장**: **항·포구 명칭 154곳 · 접안 보존 자료 55건 · 직선거리 기반 예상시간 · QGIS 파일 변환 · 상괭이 기록**은 인터넷이 끊긴 해상 음영지역에서도 **100% 오프라인 작동**합니다.
> 3. **데이터 유출 원천 차단**: 업로드한 기관 내부 QGIS 파일(`.gpkg`/`.shp`)과 현장 관찰 기록은 외부 서버로 전송되지 않고 **100% 스마트폰/브라우저 내부(`IndexedDB`/`localStorage`)에서만 처리·보관**됩니다.

---

## 1. 전체 데이터 · 기술 출처 시각화 아키텍처

```mermaid
flowchart LR
    subgraph OFFLINE["🟢 기기 내장 · 100% 오프라인 작동 (외부 전송 0건)"]
        direction TB
        D1["⚓ 지명 참고 154곳 · 접안 보존 55건<br/>(해양수산부 어항 지도 · 접안 조사 근거 미확인)"]
        D2["🧭 바닷길 직선거리 기반 예상시간 · 초성 검색<br/>(Haversine 거리 · 입력 속력 · 육지 교차 경고)"]
        D3["📂 무변환 QGIS 파서 · 좌표 변환<br/>(.gpkg/.shp 자체 파서 + proj4 국가좌표계)"]
        D4["🎨 브랜드 · 깃대종 컬러 · UI 표준<br/>(공단 CI · 팔색조 NPIP AS 920 · 행안부 KRDS)"]
    end

    subgraph ONLINE["🔵 실시간 외부 API · 지도 타일 연동"]
        direction TB
        W1["🌊 유럽중기예보센터 (ECMWF 9km)<br/>바람(IFS) · 파고(WAM) — Open-Meteo API"]
        M1["🗺️ 카카오맵 Web SDK v3 (NGII 위성·지형)<br/>+ 6.5초 장애 시 OpenStreetMap 자동 폴백"]
        G1["☁️ GitHub REST API (선택 기능)<br/>운영자 토큰 입력 시에만 레이어 자동 커밋"]
    end

    APP["📱 바다꼼꼬미 PWA<br/>(src/config/dataSources.ts)"]
    OFFLINE --> APP
    ONLINE --> APP
```

### 1.1. 해상 음영지역(오프라인) vs 온라인 동작 한눈에 보기

| 구분 | 대상 기능 | 동작 배지 | 핵심 동작 원리 |
| :---: | :--- | :---: | :--- |
| **오프라인 보장** | **항·포구 명칭 154곳 · 접안 보존 자료 55건 · 내장 공원경계** | `🟢 100% 오프라인` | 앱 설치 시 정적 `GeoJSON`/`JSON` 및 현장 모식도(`SVG`) 기기 내장 |
| **오프라인 보장** | **바닷길 직선거리 시간계산 · 초성 검색 · 상괭이 기록** | `🟢 100% 오프라인` | 기기 CPU 자체 연산 및 브라우저 내부 저장소(`IndexedDB`/`localStorage`) 보관 |
| **오프라인 보장** | **QGIS 파일(`.gpkg`/`.shp`) · 한국 좌표계 변환** | `🟢 100% 오프라인` | 브라우저 메모리 내 직접 해독·재투영 (`외부 서버 전송 0건`) |
| **온라인 연동** | **배경 지도 타일 (카카오맵 · 위성 · 3D 로드뷰 / OSM)** | `🔵 온라인 + 열람 캐시` | 열어본 해역 타일은 30일 캐시, 미방문 해역 타일·3D 로드뷰는 통신 필요 |
| **온라인 연동** | **실시간 해상 기상 예보 (ECMWF 풍속 · 파고)** | `🔵 실시간 전용 (캐시 배제)` | 안전상 오프라인·결측 시 과거 예보를 숨기고 즉시 **`미확인(?)`** 표시 |

---

## 2. 6대 영역별 핵심 출처 요약표 (Quick Reference)

| 영역 | 앱 내 기능 | 원천 기관 · 기술 출처 | 비용 / 라이선스 | 코드 정본 위치 |
| :--- | :--- | :--- | :---: | :--- |
| **1. 항포구·접안지·공원경계** | 운영 접안 0건·위험정보 0건, 지명 154곳, 보존 접안 55건, 공원·특별보호구역 | 해양수산부 어촌어항관리시스템 + 기존 접안 보존 자료 + **환경부·국립공원공단(KNPS)** 보호구역 | 공공데이터 / 자체 구축 | [`ports.json`](../public/data/ports.json)<br>[`docking_points.geojson`](../public/data/docking_points.geojson) |
| **2. 실시간 해상 기상** | 48시간 해상 풍속(`kn`)·유의파고(`m`) 3단계 신호등 | **유럽중기예보센터(ECMWF)** `IFS HRES 9km` + `WAM 9km` (중계: **Open-Meteo**) | 무료 오픈 API (무인증) | [`ecmwfWeatherService.ts`](../src/services/ecmwfWeatherService.ts) |
| **3. 배경 지도·위성·로드뷰** | 일반·위성·하이브리드·지형·지적도, 360° 3D 로드뷰 | **카카오맵 SDK v3** (**국토지리정보원 NGII** 기반) + **OpenStreetMap(OSM)** & **Leaflet** 자동 폴백 | 무료 약관 / `ODbL`·`BSD` | [`kakaoMapLoader.ts`](../src/services/kakaoMapLoader.ts)<br>[`LegacyLeafletCanvas.tsx`](../src/components/map/LegacyLeafletCanvas.tsx) |
| **4. 바닷길 항로·초성 검색** | 선택 지점 간 직선거리, 예상시간(ETA), 초성(`ㅅㄷㅎ`) 검색 | 외부 API 없이 자체 개발한 **Haversine 거리·입력 속력 계산** 및 378개 실측 해안선 육지 교차 경고 | 자체 개발 (`100% 무료`) | [`routeGeoService.ts`](../src/services/routeGeoService.ts)<br>[`coastlinePolygons.ts`](../src/data/coastlinePolygons.ts) |
| **5. QGIS 파일·좌표 변환** | `.gpkg`·`.shp`·`.kml` 무변환 탑재, 한글·좌표 자동 복원 | **OGC/ESRI 공개 규격 자체 파서** + **`proj4`** (국가좌표계) + **`TextDecoder('euc-kr')`** | 오픈소스 (`MIT`) | [`spatialFileParser.ts`](../src/services/spatialFileParser.ts) |
| **6. 브랜드·색채·오픈소스** | 앱 테마, 마스코트(반달이·꼬미), 주간 고대비 UI | **국립공원공단 CI** + **팔색조(`NPIP AS 920`)** + **행안부 디지털정부 KRDS** + `WCAG 2.2 AA` | 기관 자산 / `MIT`·`ISC` | [`index.css`](../src/index.css)<br>[`package.json`](../package.json) |

---

## 3. 외부 API 및 실시간 연동 상세 (`온라인 2종 + 선택 배포 1종`)

### 3.1. 실시간 해상 기상 — 유럽중기예보센터(ECMWF) + Open-Meteo
- **구현 파일**: [`src/services/ecmwfWeatherService.ts`](../src/services/ecmwfWeatherService.ts), [`src/components/navigation/MarineWeatherPanel.tsx`](../src/components/navigation/MarineWeatherPanel.tsx)
- **원천 수치모델**:
  - **해상 10m 풍속 (`wind_speed_10m`, `knots`)**: `ECMWF IFS HRES` (`models=ecmwf_ifs`, 약 `9km` 해상도)
  - **유의파고 (`wave_height`, `m`)**: `ECMWF WAM` (`models=ecmwf_wam`, 약 `9km` 해상도)
- **핵심 신뢰성 설계**:
  - 타 모델 임의 폴백 금지(단일 모델 고정), 한국 표준시(`Asia/Seoul`) 타임스탬프 `Map` 1:1 정합.
  - **안전 실패(Fail-Safe)**: 통신 단절·타임아웃(`8초`)·결측 시 과거 캐시를 재사용하지 않고 즉시 **`미확인(?)`**으로 표시.
  - **격자 한계 고지**: `9km×9km` 광역 바다 격자이므로 섬 뒤편·방파제 안쪽 국지 돌풍은 기상청(KMA) 특보와 병행 확인 필수.

### 3.2. 배경 지도 · 위성 · 360° 3D 로드뷰 — 카카오맵(NGII) & OSM 자동 폴백
- **구현 파일**: [`src/services/kakaoMapLoader.ts`](../src/services/kakaoMapLoader.ts), [`src/components/map/KakaoMapCanvas.tsx`](../src/components/map/KakaoMapCanvas.tsx), [`src/components/map/Roadview3DModal.tsx`](../src/components/map/Roadview3DModal.tsx), [`src/components/map/LegacyLeafletCanvas.tsx`](../src/components/map/LegacyLeafletCanvas.tsx)
- **주력 엔진 (`Kakao Maps Web SDK v3`)**:
  - **국토교통부 국토지리정보원(NGII)** 항공사진·수치지형도 기반 국내 도서 지명·해안선 제공.
  - 기본 지도 3종(`일반·스카이뷰·하이브리드`), 오버레이 5종(`지형도·지적편집도·로드뷰선·교통·자전거`), **360° 3D 구면 로드뷰**(접안지 반경 `80m~250m` 자동 탐색) 지원.
- **비상 자동 폴백 (`OpenStreetMap + Leaflet 1.9.4`)**:
  - 네트워크 차단·도메인 제한 시 **6.5초 내 자동으로 OSM + Leaflet 엔진으로 무중단 전환** (접안지·항포구·항로선 100% 동일 작동).

### 3.3. 원격 레이어 자동 배포 — GitHub REST API *(운영자 선택 기능)*
- **구현 파일**: [`src/services/githubLayerSyncService.ts`](../src/services/githubLayerSyncService.ts)
- **동작 기준**: 일반 사용자는 호출하지 않으며, 운영자가 직접 GitHub 토큰(PAT)을 설정하고 `[저장 (운영 반영)]`을 눌렀을 때만 `api.github.com`(`v2022-11-28`)으로 레이어 스냅샷을 자동 커밋합니다.

---

## 4. 내장 해양 · 지리 공간 데이터 상세 (`100% 오프라인 작동`)

| 데이터셋 | 파일 경로 | 수량 / 범위 | 원천 출처 및 자주 묻는 질문(FAQ) 핵심 해명 |
| :--- | :--- | :---: | :--- |
| **항포구·선착장 사전 및 해상 변침점** | [`public/data/ports.json`](../public/data/ports.json)<br>[`src/data/coastlinePolygons.ts`](../src/data/coastlinePolygons.ts) | **136개 항포구**<br>+ **300개 변침점**<br>+ **378개 해안선** | · 기존 136건 사전(항구 분류 81건·접안 분류 55건)은 개별 시설 실측 근거 미확인. 별도 **OpenStreetMap(`natural=coastline`) 해안선 폴리곤 378개(12,794정점)**는 기존 육지 교차 검증용으로 보존<br>· 현장 옛 지명·별칭(`강구안`, `원항`, `제승당항` 등) 보존. `seaApproach`는 지명 표식에 사용하지 않음; 개별 시설 위치의 실측 근거 미확인 |
| **현장 접안지 상세 및 수심 모식도** | [`public/data/docking_points.geojson`](../public/data/docking_points.geojson)<br>[`public/images/docking/*.svg`](../public/images/docking/) | **55개 접안지**<br>+ **10종 모식도** | · 조사 근거 미확인 개발 자료(접안 목적·수심·위험요소·등급)를 보존하며 운영 지도에서는 제외<br>· 💡 **왜 실제 사진 대신 그림(`.svg`)인가요?**: 오프라인 즉시 열람과 수심·위험요소 도해를 위해 자체 제작한 **현장 이해용 모식도**이며, 실사 사진(`.jpg`/`.png`) 등록 시 앱이 확장자를 자동 판별해 **`📷 현장 실사 사진`** 배지로 즉시 전환 표시함 |
| **국립공원 경계 · 특별보호구역** | [`national_park.geojson`](../public/data/layers/national_park.geojson)<br>[`protected_area.geojson`](../public/data/layers/protected_area.geojson) | **기본 2개 레이어**<br>(20개 보호구역 내장) | · **환경부·국립공원공단** 공식 QGIS 원천 데이터 기반 **한려해상국립공원 특별보호구역 20개소 정밀 폴리곤(`EPSG:5181 → EPSG:4326` 전수 변환)** 및 공원 경계 내장<br>· 실무자가 `[레이어 > + 파일 등록]`에서 신규 공단 QGIS 원본(`.gpkg`/`.shp`) 업로드 시 즉시 추가·교체 가능 |

---

## 5. 자체 구현 알고리즘 및 무서버 GIS 기술 (`외부 유료 API 0건`)

### 5.1. 바닷길 콕콕 — 직선거리 기반 예상시간 ([`src/services/routeGeoService.ts`](../src/services/routeGeoService.ts) · [`src/data/coastlinePolygons.ts`](../src/data/coastlinePolygons.ts))
- **현재 앱 동작**: 지도에서 클릭한 좌표를 보정 없이 `지점 1, 2, …`로 저장하고 인접한 점만 클릭 순서대로 직선 연결합니다. 항구 자동 선택·섬 자동 우회·A* 탐색·자동 변침점 생성은 사용하지 않습니다.
- **핵심 기술**:
  1. **직선 구간과 거리**: 지구 곡면 Haversine 공식으로 각 구간 거리를 계산하고 `1 NM = 1.852 km`로 환산합니다.
  2. **예상시간**: 총 거리(NM)를 입력 속력(knots)으로 나눈 뒤 60을 곱해 분 단위로 표시합니다.
  3. **육지 교차 경고**: 378개 실측 해안선 폴리곤을 활용해 직선이 육지를 가로지르는지 검사합니다. 교차하더라도 선을 변경하지 않고 위험 경고를 표시합니다.
  4. **침로 · 구간 중점**: 구면 삼각법 출항 방위각(`0°~359°`)과 직선의 50% 거리 중점을 계산합니다.
  5. **무서버 한글 초성 검색(`extractChosung`)**: 유니코드 음절 분해 수식(`0xAC00`) 자체 구현 (`ㅅㄷㅎ` → `삼덕항` 즉시 매칭).

### 5.2. 무변환 QGIS 공간파일 파서 ([`src/services/spatialFileParser.ts`](../src/services/spatialFileParser.ts))
- **지원 규격**: OGC GeoPackage(`.gpkg` SQLite3 바이너리), ESRI Shapefile(`.zip`/`.shp`/`.dbf`/`.prj`), KML/KMZ, GeoJSON.
- **한국 공공측량 좌표계 자동 변환 (`proj4`)**: 국토지리정보원 고시 `EPSG:5179`(UTM-K), `EPSG:5186`(중부원점), `EPSG:5187`(동부원점), `EPSG:5174`(베셀) → 웹 표준 `EPSG:4326`(WGS84) 자동 재투영.
- **관공서 한글 깨짐 자동 복원**: 웹 표준 `TextDecoder('euc-kr')`로 Shapefile `.dbf`의 `CP949` 한글 속성 자동 복원.

---

## 6. 브랜드 디자인 · 캐릭터 · 오픈소스 표준

### 6.1. 공공 디자인 및 색채 표준 ([`src/index.css`](../src/index.css))
| 구분 | 적용 표준 및 원천 | 핵심 적용 내역 |
| :--- | :--- | :--- |
| **기관 CI 및 캐릭터** | **국립공원공단(KNPS) 공식 CI & 마스코트 (`반달이` · 해양레인저 `꼬미`)** | 생태보전 그린(`#00854A`), 청정 해양 블루(`#0066B3`), 인트로·헤더·설정 캐릭터 배너 |
| **깃대종 컬러 시스템** | **한려해상국립공원 깃대종 `팔색조(알로)` NPIP 가이드 (`AS 920~923`)** | 정품 Pantone/RGB 10색 토큰: 딥 네이비(`#003360`), 에메랄드(`#00846C`), 터쿼이즈(`#00A79D`), 샌드 베이지(`#F7F4EE`), 크림슨(`#870B41`) |
| **접근성 · 주간 시인성** | **행정안전부 디지털정부 UI/UX 가이드라인(KRDS)** & **W3C WCAG 2.2 AA** | 선박 갑판 직사광선 대응 **데이라이트 브리즈 라이트 테마**, `색상+아이콘+한글` 3중 표기, `44~48px+` 터치 타겟 |

### 6.2. 오픈소스 소프트웨어 (전수 무료 오픈소스 라이선스)
- **코어 프레임워크**: `React 19.3` (`MIT`), `Vite 8.3` (`MIT`), `TypeScript 7.0` (`Apache-2.0`), `Tailwind CSS 4.3` (`MIT`)
- **지도 · GIS · 압축**: `Leaflet 1.9.4` (`BSD-2-Clause`), `proj4 2.22` (`MIT`), `fflate 0.8` (`MIT`), `lucide-react` (`ISC`), `vite-plugin-pwa / Workbox` (`MIT`)
- **브라우저 표준 API**: `W3C Geolocation` (GPS), `IndexedDB` & `localStorage` (로컬 영구 보관), `Web Share API` & `mailto:` (현장 제보 + 네이버·구글 지도 표준 URL 자동 생성), HTML5 `<dialog>` / `<details>`.

---

## 7. 데이터 정확성 및 해상 안전 면책 고지

1. **항해 보조 참고용 도구**: `바닷길 콕콕`의 직선거리·예상시간과 `꼬미의 바다수첩` 수심·암초 정보는 현장 업무 편의를 위한 **참고용 추정치**입니다. 직선은 육지를 가로지를 수 있으며 공식 항해용 전자해도(ECDIS), 국립해양조사원 최신 수로고시, 선장의 현장 판단을 대체하지 않습니다.
2. **기상 수치예보 격자 한계**: `ECMWF IFS/WAM (9km 격자)` 모델은 광역 수치예보이므로 좁은 수로의 급조류·국지 해무·방파제 월파를 모두 반영하지 못합니다. 출항 전 반드시 **기상청(KMA) 공식 해상특보**와 현장 관측을 함께 확인하십시오.

### 운영 자료 구분

현장 확인된 운영 접안정보와 독립 위험정보는 각각 0건이며 `public/data/operational/`의 별도 원장입니다. 보존 자료의 red 등급은 위험정보로 재사용하지 않습니다. 운영 항·포구 명칭은 [공식 154곳 스냅샷](../data/public-port-names.final-candidate.geojson)의 지명 참고 위치를 사용합니다. 통영 57곳과 거제 97곳이며 일치 확인 83곳, 검증 보류 71곳입니다. 원본 사전·변침점과 [기존 명칭 좌표 이력](./PLACE_NAME_COORDINATES.md)은 별도로 보존합니다.

전국 VTS 관제구역: 국립해양조사원 선박안전교통관제구역_20260224, 공공누리 제1유형(출처표시). [공식 자료](https://www.data.go.kr/data/15113698/fileData.do) · [필드 매핑 및 유지관리](VTS_LAYER.md).
