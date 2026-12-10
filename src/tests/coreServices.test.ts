import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import {
  bearingToCardinal8,
  calculateBearingDegrees,
  calculateDurationMinutes,
  calculateHaversineKm,
  calculateRouteSummary,
  doesSegmentCrossLand,
  getPolylineArcMidpoint,
  getNearbyMarinePlaceLabel,
  isPointInAnyLandBarrier,
  kmToNauticalMiles,
  LANDMASS_BARRIER_POLYGONS,
  resolveSmartWaypoint,
  samplePolylineDirectionArrows,
} from '../services/routeGeoService.ts';
import { getRouteLegLabelParts } from '../services/routeLegLabelService.ts';
import {
  inferDefaultGitHubRepoCoords,
  resolveViteBasePath,
} from '../services/githubLayerSyncService.ts';
import {
  createSampleGeoPackageFile,
  createSampleShapefileZip,
  detectCrsFromMetadata,
  parseSpatialFiles,
} from '../services/spatialFileParser.ts';
import { hasLegacyDummyFeatures } from '../services/layerStorageService.ts';
import {
  alignEcmwfWindAndWaveSeries,
  buildEcmwfWeatherUrls,
  ECMWF_WEATHER_MODELS,
  evaluateCombinedWeatherGrade,
  evaluateHourlyWeatherSeries,
  getKstForecastDates,
  getKstThreeHourTime,
  isValidWeatherThresholds,
  isThreeHourForecastTime,
  judgeSingleWeatherMetric,
  resolveEffectiveThresholds,
  SAFE_DEFAULT_THRESHOLDS,
} from '../services/ecmwfWeatherService.ts';
import { parseRouteFromUrl } from '../hooks/useAppRoute.ts';
import {
  classifyGpsError,
  isValidRouteWaypointsDraft,
  loadWorkspaceDraft,
  sanitizeWorkspaceDraft,
  WORKSPACE_DRAFT_SCHEMA_VERSION,
} from '../services/workspaceDraftRepository.ts';
import {
  DATA_SOURCE_REGISTRY,
  OFFLINE_CAPABILITY_MATRIX,
  buildSourceCitationCopyText,
  classifyDockingPhotoAsset,
  resolveLayerProvenance,
  summarizePhotoCollection,
} from '../config/dataSources.ts';
import {
  appendSequentialRouteWaypoint,
  applyDirectPortSelection,
  applyResolvedWaypointSelection,
  calculatePortDetourKm,
  findOptimalWaypointInsertIndex,
  findSiblingPorts,
  sanitizeCommittedRouteWaypoints,
  validateCandidatePort,
} from '../services/routePortSelectionService.ts';
import type { MarinePort, MarineWaypointNode, PortsDataset } from '../types/port.ts';
import type { RouteWaypoint } from '../types/route.ts';
import {
  appendStraightRoutePoint,
  moveStraightRoutePoint,
  removeStraightRoutePoint,
} from '../services/straightRouteService.ts';
import {
  getRouteIslandNames,
  loadRouteIslands,
  parseRouteIslandGeoJson,
} from '../services/routeIslandLabels.ts';

describe('자유 직선 그리기', () => {
  it('클릭 좌표를 보정 없이 순서대로 연결하고 마지막 점 취소 후 구간을 다시 계산한다', () => {
    const coordinates: [number, number][] = [
      [34.8669, 128.5146], // 육지 위도 그대로 유지
      [34.81, 128.43],
      [34.78, 128.5],
      [34.8669, 128.5146], // 첫 지점 재클릭도 별도 마지막 점
    ];
    const points = coordinates.reduce<RouteWaypoint[]>(
      (current, [lat, lng], index) => appendStraightRoutePoint(current, lat, lng, `point-${index}`),
      [],
    );
    assert.deepEqual(points.map(({ lat, lng }) => [lat, lng]), coordinates);
    assert.deepEqual(points.map(({ name }) => name), ['지점 1', '지점 2', '지점 3', '지점 4']);
    const result = calculateRouteSummary(points, 10, [], [], 'direct');
    assert.equal(result.legs.length, 3);
    result.legs.forEach((leg, index) => {
      assert.deepEqual(leg.pathPositions, [coordinates[index], coordinates[index + 1]]);
      assert.equal(leg.activeWaypoints?.length, 0);
    });
    assert.ok(Math.abs(result.totalDurationMinutes - result.totalDistanceNm * 6) < 1e-8);

    const moved = moveStraightRoutePoint(points, 'point-1', 34.9, 128.4);
    assert.deepEqual([moved[1].lat, moved[1].lng], [34.9, 128.4]);
    const undone = removeStraightRoutePoint(moved, 'point-3');
    assert.deepEqual(undone.map(({ name }) => name), ['지점 1', '지점 2', '지점 3']);
    assert.equal(calculateRouteSummary(undone, 10, [], [], 'direct').legs.length, 2);
  });
});

describe('이동경로 섬 이름', () => {
  const rawIslands = JSON.parse(fs.readFileSync(
    new URL('../../public/data/islands_tongyeong_geoje.geojson', import.meta.url), 'utf8',
  )) as unknown;
  const islands = parseRouteIslandGeoJson(rawIslands);
  const yongcho = islands.find((island) => island.id === '48220:0041');
  const bijin = islands.find((island) => island.name === '비진도');
  assert.ok(yongcho && bijin);
  const waypoint = ([lng, lat]: readonly [number, number], index: number): RouteWaypoint => ({
    id: `island-${index}`, name: `지점 ${index + 1}`, lat, lng, type: 'waypoint',
  });

  it('용초도 남쪽을 지날 때 선착장 없이 WFS MultiPolygon 경계로 인식한다', () => {
    const points = [waypoint([128.495779, 34.732034], 0), waypoint([128.496779, 34.732034], 1)];
    assert.deepEqual(getRouteIslandNames(points, islands), ['용초도']);
    assert.equal(yongcho.polygons.length, 2);
  });

  it('실제 섬 경계에서 0.6NM 안팎을 구분한다', () => {
    const southernmost = yongcho.polygons.flatMap((polygon) => polygon[0])
      .reduce((south, current) => current[1] < south[1] ? current : south);
    const routeAt = (distanceNm: number) => {
      const lat = southernmost[1] - distanceNm * 1.852 / 111.195;
      return [waypoint([southernmost[0] - 0.00001, lat], 0),
        waypoint([southernmost[0] + 0.00001, lat], 1)];
    };
    assert.deepEqual(getRouteIslandNames(routeAt(0.59), [yongcho]), ['용초도']);
    assert.deepEqual(getRouteIslandNames(routeAt(0.61), [yongcho]), []);
  });

  it('경로 진행 순서를 지키고 같은 이름은 한 번만 표시한다', () => {
    const yongCoast = yongcho.polygons[0][0];
    const bijinCoast = bijin.polygons[0][0];
    const points = [yongCoast[0], yongCoast[1], yongCoast[2],
      bijinCoast[0], bijinCoast[1], yongCoast[0], yongCoast[1]].map(waypoint);
    assert.deepEqual(getRouteIslandNames(points, [yongcho, bijin]), ['용초도', '비진도']);
    assert.deepEqual(getRouteIslandNames(points.slice(0, 1), [yongcho, bijin]), []);
  });

  it('무명섬을 제외하고 islnds_nm이 없으면 로딩 오류를 낸다', () => {
    const feature = (rawIslands as { features: unknown[] }).features[0] as Record<string, unknown>;
    const unnamed = { ...feature, id: 'unnamed', properties: { islnds_nm: '무명섬' } };
    assert.equal(parseRouteIslandGeoJson({ type: 'FeatureCollection', features: [feature, unnamed] }).length, 1);
    assert.throws(() => parseRouteIslandGeoJson({ type: 'FeatureCollection', features: [
      { ...feature, properties: { name: '잘못된 이름' } },
    ] }), /islnds_nm/);
  });

  it('주변에 섬이 없는 구간은 이름을 추가하지 않는다', () => {
    const points = [waypoint([129.1, 36.1], 0), waypoint([129.2, 36.2], 1)];
    assert.deepEqual(getRouteIslandNames(points, islands), []);
  });

  it('GeoJSON HTTP 오류와 잘못된 응답을 이름 없이 실패 처리한다', async () => {
    await assert.rejects(loadRouteIslands('/missing.geojson', undefined,
      (async () => new Response('', { status: 404 })) as typeof fetch), /HTTP 404/);
    await assert.rejects(loadRouteIslands('/broken.geojson', undefined,
      (async () => new Response('{"type":"FeatureCollection","features":[]}')) as typeof fetch),
    /비어 있거나/);
  });
});

const portsDataset = JSON.parse(
  fs.readFileSync(new URL('../../public/data/ports.json', import.meta.url), 'utf8'),
) as PortsDataset;

const ports: MarinePort[] = portsDataset.ports;
const marineWaypoints: MarineWaypointNode[] = portsDataset.waypoints ?? [];
const portById = new Map<string, MarinePort>(ports.map((p) => [p.id, p]));

function makeWaypointFromPort(
  portId: string,
  type: RouteWaypoint['type'],
): RouteWaypoint {
  const p = portById.get(portId);
  assert.ok(p, `Port ${portId} must exist in ports.json`);
  return {
    id: `test_${type}_${portId}`,
    name: p.name,
    lat: p.lat,
    lng: p.lng,
    type,
    matchedPortId: p.id,
    isCustomCoord: false,
    subCategory: p.subCategory,
    facilityLabel: p.facilityLabel,
    minDepthMeters: p.minDepthMeters,
    tidalSensitivity: p.tidalSensitivity,
    maxVesselTons: p.maxVesselTons,
    hazards: p.hazards,
  };
}

describe('1. Route Geo Engine & 8 Benchmark Sea Routes (routeGeoService.ts)', () => {
  it('computes accurate Haversine distance, nautical miles, bearing, and duration', () => {
    const dKm = calculateHaversineKm(34.84, 128.42, 34.84, 128.42);
    assert.equal(dKm, 0);

    const nm = kmToNauticalMiles(1.852);
    assert.ok(Math.abs(nm - 1.0) < 1e-6);

    const northBearing = calculateBearingDegrees(34.8, 128.4, 34.9, 128.4);
    assert.equal(northBearing, 0);
    assert.equal(bearingToCardinal8(northBearing), 'N');

    const eastBearing = calculateBearingDegrees(34.8, 128.4, 34.8, 128.5);
    assert.equal(bearingToCardinal8(eastBearing), 'E');

    const mins = calculateDurationMinutes(15, 15);
    assert.equal(mins, 60);
  });

  it('connects selected points in order with straight legs and warns without rerouting across land', () => {
    const selected = [
      makeWaypointFromPort('TY-001', 'start'),
      makeWaypointFromPort('TY-002', 'waypoint'),
      makeWaypointFromPort('GJ-001', 'end'),
    ];
    const result = calculateRouteSummary(selected, 15, ports, marineWaypoints, 'direct');
    assert.equal(result.legs.length, 2);

    let expectedDistanceNm = 0;
    for (const [index, leg] of result.legs.entries()) {
      const from = selected[index];
      const to = selected[index + 1];
      assert.deepEqual(leg.pathPositions, [[from.lat, from.lng], [to.lat, to.lng]]);
      assert.deepEqual(leg.activeWaypoints, []);
      assert.deepEqual(leg.waypointNames, []);
      const directNm = kmToNauticalMiles(calculateHaversineKm(from.lat, from.lng, to.lat, to.lng));
      assert.ok(Math.abs(leg.distanceNm - directNm) < 1e-9);
      assert.ok(Math.abs(leg.durationMinutes - directNm / 15 * 60) < 1e-9);
      expectedDistanceNm += directNm;
    }

    assert.ok(doesSegmentCrossLand(selected[0].lat, selected[0].lng, selected[1].lat, selected[1].lng));
    assert.equal(result.legs[0].safetyLevel, 'danger');
    assert.match(result.legs[0].safetyNote ?? '', /육지를 가로지릅니다/);
    assert.ok(Math.abs(result.totalDistanceNm - expectedDistanceNm) < 1e-9);
    assert.ok(Math.abs(result.totalDurationMinutes - expectedDistanceNm / 15 * 60) < 1e-9);
  });

  it('snaps coordinates within 500m to the nearest MarinePort and preserves offshore custom coords', () => {
    const samdeok = portById.get('KR-GN-TY-0002');
    assert.ok(samdeok);

    const snapped = resolveSmartWaypoint(
      samdeok.lat + 0.0005,
      samdeok.lng + 0.0005,
      ports,
      '테스트 지점',
      500,
    );
    assert.equal(snapped.isCustomCoord, false);
    assert.equal(snapped.matchedPortId, 'KR-GN-TY-0002');
    assert.equal(snapped.name, samdeok.name);

    const offshore = resolveSmartWaypoint(34.61, 128.72, ports, '외해 지점', 500);
    assert.equal(offshore.isCustomCoord, true);
    assert.equal(offshore.matchedPortId, undefined);

    // [RC-UX-05] Inland mountain click (Geoje Sadeung-myeon 34.8669, 128.5146) must snap outside land barriers
    assert.equal(isPointInAnyLandBarrier(34.8669, 128.5146), true);
    const inlandSnapped = resolveSmartWaypoint(34.8669, 128.5146, ports, '경유지 1', 500);
    assert.equal(
      isPointInAnyLandBarrier(inlandSnapped.lat, inlandSnapped.lng),
      false,
      'Inland click must be automatically snapped outside land barriers',
    );
  });

  it('passes all 12 core benchmark sea routes with full-segment (0..N-1) Zero Land Crossing and optimal A* distance', () => {
    assert.ok(
      LANDMASS_BARRIER_POLYGONS.length >= 370,
      `Expected >= 370 real OSM coastline barriers, got ${LANDMASS_BARRIER_POLYGONS.length}`,
    );
    assert.ok(
      marineWaypoints.length >= 200,
      `Expected >= 200 marine waypoints, got ${marineWaypoints.length}`,
    );

    const benchmarks: Array<{
      id: string;
      fromId: string;
      toId: string;
      maxKm: number;
      minPathVertices?: number;
    }> = [
      {
        id: '[RC-ROUTE-01 #1] 저구항(GJ-001) -> 삼덕항(KR-GN-TY-0002)',
        fromId: 'GJ-001',
        toId: 'KR-GN-TY-0002',
        maxKm: 28.0,
        minPathVertices: 4,
      },
      {
        id: '[RC-ROUTE-01 #2] 한산 제승당(TY-002) -> 거제 법동항(KR-GN-GJ-0026)',
        fromId: 'TY-002',
        toId: 'KR-GN-GJ-0026',
        maxKm: 19.0,
        minPathVertices: 4,
      },
      {
        id: '[RC-ROUTE-02 #1] 강구안(TY-001) -> 죽림항(KR-GN-TY-0015)',
        fromId: 'TY-001',
        toId: 'KR-GN-TY-0015',
        maxKm: 17.5,
        minPathVertices: 4,
      },
      {
        id: '[RC-ROUTE-02 #2] 강구안(TY-001) -> 달아항(KR-GN-TY-0005)',
        fromId: 'TY-001',
        toId: 'KR-GN-TY-0005',
        maxKm: 13.5,
        minPathVertices: 4,
      },
      {
        id: '[RC-ROUTE-03 #1] 한산 제승당(TY-002) -> 창좌항(KR-GN-TY-0021)',
        fromId: 'TY-002',
        toId: 'KR-GN-TY-0021',
        maxKm: 13.5,
        minPathVertices: 4,
      },
      {
        id: '[RC-ROUTE-03 #2] 저구항(GJ-001) -> 쌍근 선착장(KR-GN-GJ-BERTH-0020)',
        fromId: 'GJ-001',
        toId: 'KR-GN-GJ-BERTH-0020',
        maxKm: 11.5,
        minPathVertices: 3,
      },
      {
        id: '[RC-ROUTE-03 #3] 장승포항(GJ-002) -> 지세포항(KR-GN-GJ-0005)',
        fromId: 'GJ-002',
        toId: 'KR-GN-GJ-0005',
        maxKm: 10.0,
        minPathVertices: 3,
      },
      {
        id: '[RC-ROUTE-04] 매물도 당금항(TY-003) -> 소매물도항(KR-GN-TY-0035)',
        fromId: 'TY-003',
        toId: 'KR-GN-TY-0035',
        maxKm: 8.5,
        minPathVertices: 3,
      },
      {
        id: '[RC-LAND-01] 통영 당동항(TY-001) -> 한산 제승당(TY-002) 기본 항로',
        fromId: 'TY-001',
        toId: 'TY-002',
        maxKm: 10.5,
        minPathVertices: 4,
      },
      {
        id: '[RC-LAND-02] 한산도 의항 선착장(KR-GN-TY-BERTH-0013) -> 한산 제승당(TY-002)',
        fromId: 'KR-GN-TY-BERTH-0013',
        toId: 'TY-002',
        maxKm: 13.5,
        minPathVertices: 4,
      },
      {
        id: '[RC-LAND-03] 연화도 동두 선착장(KR-GN-TY-BERTH-0006) -> 통영항(KR-GN-TY-0001)',
        fromId: 'KR-GN-TY-BERTH-0006',
        toId: 'KR-GN-TY-0001',
        maxKm: 30.5,
        minPathVertices: 4,
      },
      {
        id: '[RC-LAND-04] 학동항(KR-GN-GJ-0010) -> 구조라항(KR-GN-GJ-0008)',
        fromId: 'KR-GN-GJ-0010',
        toId: 'KR-GN-GJ-0008',
        maxKm: 9.5,
        minPathVertices: 3,
      },
    ];

    for (const bm of benchmarks) {
      const wps = [
        makeWaypointFromPort(bm.fromId, 'start'),
        makeWaypointFromPort(bm.toId, 'end'),
      ];
      const summary = calculateRouteSummary(wps, 15, ports, marineWaypoints);
      assert.equal(summary.legs.length, 1, bm.id);
      const leg = summary.legs[0];

      assert.ok(
        leg.distanceKm > 0 && leg.distanceKm <= bm.maxKm,
        `${bm.id}: expected distanceKm <= ${bm.maxKm}, got ${leg.distanceKm.toFixed(2)}km`,
      );
      assert.ok(
        leg.directionArrows.length >= 1,
        `${bm.id}: expected direction arrows to be sampled`,
      );
      if (bm.minPathVertices) {
        assert.ok(
          leg.pathPositions.length >= bm.minPathVertices,
          `${bm.id}: expected pathPositions.length >= ${bm.minPathVertices}, got ${leg.pathPositions.length}`,
        );
      }

      // Verify ALL segments (0 .. pathPositions.length - 1, including port <-> seaApproach) never cross land barriers
      for (let i = 0; i < leg.pathPositions.length - 1; i++) {
        const [lat1, lng1] = leg.pathPositions[i];
        const [lat2, lng2] = leg.pathPositions[i + 1];
        assert.equal(
          doesSegmentCrossLand(lat1, lng1, lat2, lng2),
          false,
          `${bm.id}: segment [${i} -> ${i + 1}] (${lat1},${lng1} -> ${lat2},${lng2}) crossed land barrier`,
        );
      }
    }
  });

  it('guarantees zero land crossing on all 136 port approaches and all 300 waypoint graph edges', () => {
    const wpMap = new Map(marineWaypoints.map((w) => [w.id, w]));

    for (const w of marineWaypoints) {
      assert.equal(
        isPointInAnyLandBarrier(w.lat, w.lng),
        false,
        `Waypoint ${w.id} (${w.name}) is inside a land barrier`,
      );
      for (const nbId of w.neighbors) {
        const nb = wpMap.get(nbId);
        assert.ok(nb, `Waypoint ${w.id} references missing neighbor ${nbId}`);
        assert.ok(
          nb.neighbors.includes(w.id),
          `Asymmetric waypoint edge: ${w.id} -> ${nbId} is not reciprocated`,
        );
        assert.equal(
          doesSegmentCrossLand(w.lat, w.lng, nb.lat, nb.lng),
          false,
          `Waypoint edge ${w.id} <-> ${nbId} crosses a land barrier`,
        );
      }
    }

    for (const p of ports) {
      const seaLat = p.seaApproachLat ?? p.lat;
      const seaLng = p.seaApproachLng ?? p.lng;
      assert.equal(
        doesSegmentCrossLand(p.lat, p.lng, seaLat, seaLng),
        false,
        `Port ${p.id} (${p.name}) -> seaApproach crosses a land barrier`,
      );
      for (const wpId of p.connectedWaypointIds ?? []) {
        const wp = wpMap.get(wpId);
        assert.ok(wp, `Port ${p.id} references missing waypoint ${wpId}`);
        assert.equal(
          doesSegmentCrossLand(seaLat, seaLng, wp.lat, wp.lng),
          false,
          `Port ${p.id} (${p.name}) seaApproach -> ${wpId} crosses a land barrier`,
        );
      }
    }
  });

  it('computes true 50% arc-length midpoint and avoids endpoint collisions', () => {
    const coords: [number, number][] = [
      [34.8, 128.4],
      [34.8, 128.48],
      [34.8, 128.5],
    ];
    const mid = getPolylineArcMidpoint(coords);
    assert.ok(Math.abs(mid.midLat - 34.8) < 1e-4);
    assert.ok(Math.abs(mid.midLng - 128.45) < 1e-3);

    const arrows = samplePolylineDirectionArrows(coords, 0);
    assert.ok(arrows.length >= 1);
    for (const arrow of arrows) {
      assert.ok(arrow.bearingDeg >= 0 && arrow.bearingDeg < 360);
    }
  });
});

describe('2. ECMWF Marine Weather Service & Threshold Validation (ecmwfWeatherService.ts)', () => {
  it('enforces 0 < good < moderate threshold invariant and falls back safely', () => {
    assert.equal(
      isValidWeatherThresholds({
        windKnot: { good: 14, moderate: 20 },
        waveMeter: { good: 1.0, moderate: 1.8 },
      }),
      true,
    );

    // Inverted thresholds (good >= moderate) must be rejected
    assert.equal(
      isValidWeatherThresholds({
        windKnot: { good: 22, moderate: 20 },
        waveMeter: { good: 1.0, moderate: 1.8 },
      }),
      false,
    );

    const resolved = resolveEffectiveThresholds(
      {
        windKnot: { good: 25, moderate: 15 },
        waveMeter: { good: 1.0, moderate: 1.8 },
      },
      null,
    );
    assert.deepEqual(resolved, SAFE_DEFAULT_THRESHOLDS);
  });

  it('locks Open-Meteo URLs to ecmwf_ifs and ecmwf_wam models with Asia/Seoul timezone', () => {
    const urls = buildEcmwfWeatherUrls(34.8195, 128.552);
    assert.ok(urls.windForecastUrl.includes(`models=${ECMWF_WEATHER_MODELS.wind}`));
    assert.ok(urls.windForecastUrl.includes('wind_speed_unit=kn'));
    assert.ok(urls.waveMarineUrl.includes(`models=${ECMWF_WEATHER_MODELS.wave}`));
    assert.ok(urls.waveMarineUrl.includes('timezone=Asia%2FSeoul'));
    assert.ok(urls.windForecastUrl.includes('forecast_days=10'));
    assert.ok(urls.waveMarineUrl.includes('forecast_days=10'));
  });

  it('keeps ten KST dates across year end and selects only three-hour cards', () => {
    const dates = getKstForecastDates(new Date('2026-12-31T14:30:00Z'));
    assert.equal(dates.length, 10);
    assert.deepEqual(dates.slice(0, 2), ['2026-12-31', '2027-01-01']);
    assert.equal(dates.at(-1), '2027-01-09');
    assert.equal(getKstThreeHourTime(new Date('2026-12-31T14:30:00Z')), '2026-12-31T21:00');
    assert.equal(isThreeHourForecastTime('2027-01-01T00:00'), true);
    assert.equal(isThreeHourForecastTime('2027-01-01T01:00'), false);
  });

  it('aligns wind and wave series by timestamp Map and evaluates missing data as unknown', () => {
    const raw = alignEcmwfWindAndWaveSeries({
      windTimes: ['2026-11-10T12:00', '2026-11-10T13:00', '2026-11-10T14:00'],
      windValues: [10, 16, null],
      waveTimes: ['2026-11-10T12:00', '2026-11-10T13:00', '2026-11-10T14:00'],
      waveValues: [0.4, 0.6, 0.8],
      nowHourPrefix: '2026-11-10T12',
    });

    const evaluated = evaluateHourlyWeatherSeries(raw, SAFE_DEFAULT_THRESHOLDS);
    assert.equal(evaluated.length, 3);
    assert.equal(evaluated[0].grade, 'good');
    assert.equal(evaluated[1].grade, 'moderate');
    assert.equal(evaluated[2].grade, 'unknown');

    assert.equal(judgeSingleWeatherMetric(21, { good: 14, moderate: 20 }), 'bad');
    assert.equal(evaluateCombinedWeatherGrade('good', 'bad'), 'bad');
    assert.equal(evaluateCombinedWeatherGrade('good', 'unknown'), 'unknown');
  });
});

describe('3. App Deep-Link & Route Query Parser (useAppRoute.ts)', () => {
  it('normalizes query parameters with strict allowlist', () => {
    assert.deepEqual(parseRouteFromUrl(''), { screen: 'home', panel: 'route' });
    assert.deepEqual(parseRouteFromUrl('?screen=notebook'), {
      screen: 'notebook',
      panel: 'route',
    });
    assert.deepEqual(parseRouteFromUrl('?screen=navigation&panel=weather'), {
      screen: 'navigation',
      panel: 'weather',
    });
    assert.deepEqual(parseRouteFromUrl('?screen=navigation&panel=invalid'), {
      screen: 'navigation',
      panel: 'route',
    });
    assert.deepEqual(parseRouteFromUrl('?screen=unknown_malicious'), {
      screen: 'home',
      panel: 'route',
    });
  });
});

describe('4. Workspace Draft Persistence & GPS Error Classification (workspaceDraftRepository.ts)', () => {
  it('validates and sanitizes workspace drafts with schema versioning', () => {
    const fallbackWps: RouteWaypoint[] = [
      makeWaypointFromPort('TY-001', 'start'),
      makeWaypointFromPort('TY-002', 'end'),
    ];

    assert.equal(isValidRouteWaypointsDraft(fallbackWps), true);
    assert.equal(isValidRouteWaypointsDraft([fallbackWps[0]]), false);

    // Valid schema v1 draft
    const validRaw = {
      schemaVersion: WORKSPACE_DRAFT_SCHEMA_VERSION,
      routeWaypoints: fallbackWps,
      speedKnots: 18,
      selectedColors: ['red', 'amber'],
      selectedRegion: 'tongyeong',
      savedAt: '2026-11-10T12:00:00.000Z',
    };
    const restored = sanitizeWorkspaceDraft(validRaw, fallbackWps, 15);
    assert.equal(restored.speedKnots, 18);
    assert.deepEqual(restored.selectedColors, ['red', 'amber']);
    assert.equal(restored.selectedRegion, 'tongyeong');

    // Corrupted or mismatched schema version falls back safely
    const corrupted = sanitizeWorkspaceDraft(
      { schemaVersion: 999, speedKnots: -10, selectedColors: [] },
      fallbackWps,
      15,
    );
    assert.equal(corrupted.speedKnots, 15);
    assert.deepEqual(corrupted.selectedColors, ['red']);
    assert.equal(corrupted.selectedRegion, 'all');

    // Clean Empty Route Initialization Invariant: loadWorkspaceDraft([], 15) must always return empty routeWaypoints
    const initialBootDraft = loadWorkspaceDraft([], 15);
    assert.deepEqual(initialBootDraft.routeWaypoints, []);
  });

  it('classifies GPS GeolocationPositionError codes into explicit field messages without faking coordinates', () => {
    const denied = classifyGpsError({ code: 1 });
    assert.equal(denied.code, 'permission_denied');
    assert.ok(denied.message.includes('위치 권한이 거부'));

    const unavailable = classifyGpsError({ code: 2 });
    assert.equal(unavailable.code, 'unavailable');
    assert.ok(unavailable.message.includes('시뮬레이션 위치'));

    const timeout = classifyGpsError({ code: 3 });
    assert.equal(timeout.code, 'timeout');
    assert.ok(timeout.message.includes('수신 시간이 초과'));
  });
});

describe('5. Source Credibility & Provenance SSOT Registry (dataSources.ts)', () => {
  it('maintains all 6 core provenance categories and 5 offline capability rows', () => {
    assert.equal(DATA_SOURCE_REGISTRY.length, 6);
    assert.equal(OFFLINE_CAPABILITY_MATRIX.length, 5);
    const ids = DATA_SOURCE_REGISTRY.map((item) => item.id);
    assert.deepEqual(ids, [
      'ports_docking',
      'marine_weather',
      'map_gis',
      'route_algorithm',
      'qgis_parser',
      'brand_ui',
    ]);
  });

  it('distinguishes SVG schematic diagrams from real field photos and resolves layer provenance', () => {
    const svgMeta = classifyDockingPhotoAsset('/images/docking/ty-001.svg');
    assert.equal(svgMeta.isVectorDiagram, true);
    assert.ok(svgMeta.badgeText.includes('현장 이해용 모식도'));

    const jpgMeta = classifyDockingPhotoAsset('/images/docking/ty-001-real.jpg');
    assert.equal(jpgMeta.isVectorDiagram, false);
    assert.ok(jpgMeta.badgeText.includes('현장 실사 사진'));

    const allDiagrams = summarizePhotoCollection([
      '/images/docking/ty-001.svg',
      '/images/docking/ty-002.svg',
    ]);
    assert.equal(allDiagrams.sectionTitle, '현장 접안 모식도 (수심·위험 도해)');
    assert.equal(allDiagrams.hasVectorDiagram, true);

    const mixedPhotos = summarizePhotoCollection([
      '/images/docking/ty-001.svg',
      '/images/docking/ty-001-real.jpg',
    ]);
    assert.equal(mixedPhotos.sectionTitle, '현장 접안 사진 · 모식도');

    const builtInLayer = resolveLayerProvenance({ id: 'national_park' });
    assert.equal(builtInLayer.isBuiltInSchematic, true);
    assert.ok(builtInLayer.badgeLabel.includes('경량 도식화'));

    const uploadedLayer = resolveLayerProvenance({
      id: 'layer_custom_1',
    });
    assert.equal(uploadedLayer.isBuiltInSchematic, false);
    assert.ok(uploadedLayer.badgeLabel.includes('사용자 직접 등록'));

    const citation = buildSourceCitationCopyText('v2.4');
    assert.ok(citation.includes('[바다꼼꼬미 v2.4 데이터 · API · 지도 · 기술 출처 요약]'));
    assert.ok(citation.includes('국립해양조사원(KHOA)'));
    assert.ok(citation.includes('유럽중기예보센터(ECMWF'));
    assert.ok(citation.includes('항·포구 명칭 154곳'));
    assert.ok(citation.includes('공공누리 제1유형'));
    assert.ok(citation.includes('Hippocratic-2.1 · React Leaflet'));
    assert.ok(citation.includes('SIL OFL 1.1'));
    assert.ok(!citation.includes('136개소/55개소'));
  });
});

describe('6. v2.4 Spatial CRS Detection, Route Leg Label Toggle & Nearby Marine Label (Memo 3 & Map Fixes)', () => {
  it('formats route leg label parts cleanly across all 4 toggle states without stray separators', () => {
    const bothOn = getRouteLegLabelParts(24.4, 6.234, true, true);
    assert.deepEqual(bothOn, {
      durationText: '24분',
      distanceText: '6.2NM',
      combinedText: '24분 · 6.2NM',
      isHidden: false,
    });

    const durationOnly = getRouteLegLabelParts(24.4, 6.234, true, false);
    assert.deepEqual(durationOnly, {
      durationText: '24분',
      distanceText: null,
      combinedText: '24분',
      isHidden: false,
    });

    const distanceOnly = getRouteLegLabelParts(24.4, 6.234, false, true);
    assert.deepEqual(distanceOnly, {
      durationText: null,
      distanceText: '6.2NM',
      combinedText: '6.2NM',
      isHidden: false,
    });

    const bothOff = getRouteLegLabelParts(24.4, 6.234, false, false);
    assert.deepEqual(bothOff, {
      durationText: null,
      distanceText: null,
      combinedText: '',
      isHidden: true,
    });

    const kilometers = getRouteLegLabelParts(24.4, 6.234, true, true, 'km');
    assert.equal(kilometers.durationText, bothOn.durationText);
    assert.equal(kilometers.distanceText, '11.5km');
    assert.equal(getRouteLegLabelParts(24.4, 6.234, false, true, 'km').combinedText, '11.5km');
    assert.equal(getRouteLegLabelParts(24.4, 6.234, false, false, 'km').isHidden, true);
  });

  it('appends ( 인근: ... ) only for custom sea coordinates within 5 NM and preserves official port names', () => {
    const samdeok = portById.get('KR-GN-TY-0002');
    assert.ok(samdeok);

    // 1) Official port snap (<500m) must keep exact official name without ( 인근: ... )
    const snappedOfficial = resolveSmartWaypoint(
      samdeok.lat + 0.0002,
      samdeok.lng + 0.0002,
      ports,
      '해상 출발지',
      500,
    );
    assert.equal(snappedOfficial.isCustomCoord, false);
    assert.equal(snappedOfficial.name, samdeok.name);
    assert.equal(snappedOfficial.name.includes('인근:'), false);

    // 2) Custom sea coordinate ~2.2 km from port (>500m snap radius, <=5 NM) appends nearby marine place label
    const nearCustom = resolveSmartWaypoint(
      34.745,
      128.415,
      ports,
      '경유지 1',
      500,
    );
    assert.equal(nearCustom.isCustomCoord, true);
    assert.ok(
      nearCustom.name.includes('인근') && !nearCustom.name.includes('°N'),
      `Expected concise nearby place label without coordinate suffix for custom coordinate within 5 NM, got: ${nearCustom.name}`,
    );

    // 3) Far offshore (>5 NM from any port) returns null from getNearbyMarinePlaceLabel
    const farLabel = getNearbyMarinePlaceLabel(34.35, 128.95, ports, 5);
    assert.equal(farLabel, null);
  });

  it('detects EPSG:5181 from Korea_2000_Korea_Central_Belt WKT with spaces after commas', () => {
    const prjWkt5181 =
      'PROJCS["Korea_2000_Korea_Central_Belt",GEOGCS["GCS_Korea_2000",DATUM["D_Korea_2000",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",200000.0],PARAMETER["False_Northing", 500000.0],PARAMETER["Central_Meridian", 127.0],PARAMETER["Scale_Factor",1.0],PARAMETER["Latitude_Of_Origin",38.0],UNIT["Meter",1.0]]';
    assert.equal(detectCrsFromMetadata(prjWkt5181), 'EPSG:5181');
  });

  it('detects legacy dummy polygon IDs (NP-TY-01, NP-GJ-02, SPA-01, SPA-02) for automatic cache purge', () => {
    assert.equal(
      hasLegacyDummyFeatures({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            id: 'NP-TY-01',
            properties: { id: 'NP-TY-01', name: '한려해상국립공원 (통영·한산지구)' },
            geometry: { type: 'Polygon', coordinates: [] },
          },
        ],
      }),
      true,
    );

    const realProtectedFc = JSON.parse(
      fs.readFileSync(
        new URL('../../public/data/layers/protected_area.geojson', import.meta.url),
        'utf8',
      ),
    );
    assert.equal(hasLegacyDummyFeatures(realProtectedFc), false);
    assert.equal(realProtectedFc.features.length, 20);
  });

  it('uses short place names for the six designated protected areas and retains the official names and species', () => {
    const { features } = JSON.parse(
      fs.readFileSync(new URL('../../public/data/layers/protected_area.geojson', import.meta.url), 'utf8'),
    );
    const shortened = new Map([
      ['한동-01', ['학동동백림', '팔색조']],
      ['한동-03', ['갈곶도', '풍란, 석곡']],
      ['한동-04', ['다포도', '풍란']],
      ['한동-05', ['대병대도', '수달']],
      ['한동-06', ['소병대도', '수달']],
      ['한동-09', ['방화도', '수달']],
    ]);
    const seen = new Set<string>();
    for (const { id, properties } of features) {
      const expected = shortened.get(id);
      assert.equal(properties.id, id);
      assert.equal(properties.코드명, id);
      assert.ok(!seen.has(id), id);
      seen.add(id);
      if (expected) {
        const [name, species] = expected;
        assert.equal(properties.name, name);
        assert.equal(properties.명칭, `${name} ${species}`);
        assert.equal(properties.보호대상, species);
      } else {
        assert.equal(properties.name, properties.명칭);
      }
    }
    for (const id of shortened.keys()) assert.ok(seen.has(id), id);
  });
});

describe('7. Registered Port Candidate Selection, Sibling Port Switcher & Post-Edit Sanitization (routePortSelectionService.ts)', () => {
  it('groups co-located and nearby (<150m) sibling ports for 1-tap switching (GAP-01)', () => {
    // 0m exact co-located pair 1: TY-003 <-> KR-GN-TY-0033 (욕지도 동항)
    const yokjiDocking = portById.get('TY-003');
    assert.ok(yokjiDocking);
    const yokjiSiblings = findSiblingPorts(yokjiDocking, ports, 150);
    const yokjiSiblingIds = yokjiSiblings.map((p) => p.id);
    assert.ok(yokjiSiblingIds.includes('TY-003'));
    assert.ok(yokjiSiblingIds.includes('KR-GN-TY-0033'));

    // 0m exact co-located pair 2: KR-GN-TY-0003 <-> KR-GN-TY-BERTH-0008 (척포항)
    const cheokpoPort = portById.get('KR-GN-TY-0003');
    assert.ok(cheokpoPort);
    const cheokpoSiblings = findSiblingPorts(cheokpoPort, ports, 150);
    const cheokpoSiblingIds = cheokpoSiblings.map((p) => p.id);
    assert.ok(cheokpoSiblingIds.includes('KR-GN-TY-0003'));
    assert.ok(cheokpoSiblingIds.includes('KR-GN-TY-BERTH-0008'));
  });

  it('blocks 0-distance direct A -> A and consecutive duplicates while allowing round-trip A -> B -> A (GAP-05)', () => {
    const portA = portById.get('TY-001');
    const portB = portById.get('TY-002');
    const portC = portById.get('TY-003');
    assert.ok(portA && portB && portC);

    // Step 1: Select start A -> immediate commit
    const afterStart = applyDirectPortSelection(portA, [], 'start');
    assert.equal(afterStart.error, null);
    assert.equal(afterStart.waypoints.length, 1);
    assert.equal(afterStart.waypoints[0].type, 'start');
    assert.equal(afterStart.waypoints[0].matchedPortId, portA.id);

    // Step 2: Selecting A again as direct destination (A -> A) must fail validation
    const invalidSameEnd = applyDirectPortSelection(portA, afterStart.waypoints, 'end');
    assert.ok(invalidSameEnd.error !== null);

    // Step 3: Select B as destination -> A -> B
    const afterEndB = applyDirectPortSelection(portB, afterStart.waypoints, 'end');
    assert.equal(afterEndB.error, null);
    assert.equal(afterEndB.waypoints.length, 2);
    assert.equal(afterEndB.waypoints[0].type, 'start');
    assert.equal(afterEndB.waypoints[1].type, 'end');

    // Step 4: Replace end B with A when only 2 waypoints -> becomes A -> A, must fail validation
    const errDirectReplace = validateCandidatePort(
      portA,
      'replace_end',
      afterEndB.waypoints,
      afterEndB.waypoints[1].id,
    );
    assert.ok(errDirectReplace !== null);

    // Step 5: Direct map click on start port A when A -> B is active builds round-trip A -> B -> A
    const roundTripWps = applyDirectPortSelection(portA, afterEndB.waypoints);
    assert.equal(roundTripWps.error, null);
    assert.equal(roundTripWps.waypoints.length, 3);
    assert.equal(roundTripWps.waypoints[0].matchedPortId, portA.id);
    assert.equal(roundTripWps.waypoints[1].matchedPortId, portB.id);
    assert.equal(roundTripWps.waypoints[1].type, 'waypoint');
    assert.equal(roundTripWps.waypoints[2].matchedPortId, portA.id);
    assert.equal(roundTripWps.waypoints[2].type, 'end');

    // Step 6: Removing middle waypoint B from A -> B -> A must sanitize A -> A down to single start [A] (GAP-06)
    const afterRemoveMiddle = sanitizeCommittedRouteWaypoints(
      roundTripWps.waypoints.filter((w) => w.type !== 'waypoint'),
    );
    assert.equal(afterRemoveMiddle.waypoints.length, 1);
    assert.equal(afterRemoveMiddle.waypoints[0].type, 'start');
    assert.equal(afterRemoveMiddle.waypoints[0].matchedPortId, portA.id);
    assert.ok(afterRemoveMiddle.notice !== null);
  });

  it('applies direct 1-step port selection (start -> end -> 3rd+ click optimal waypoint & 1-tap toggle removal) and computes accurate sea-route travel time', () => {
    const portA = portById.get('TY-001'); // 강구안
    const portB = portById.get('TY-003'); // 욕지도
    const portMid = portById.get('KR-GN-TY-0005'); // 달아항 (강구안 -> 욕지도 항로 중간 경유지)
    const portDetour = portById.get('KR-GN-GJ-0026'); // 거제 법동항 (항로 반대편 원거리 항구)
    const portNearStart = portById.get('KR-GN-TY-0002'); // 삼덕항 (강구안에서 달아항 사이)
    assert.ok(portA && portB && portMid && portDetour && portNearStart);

    // 1st map selection on empty route -> immediately sets start
    const first = applyDirectPortSelection(portA, []);
    assert.equal(first.error, null);
    assert.equal(first.addedRole, 'start');
    assert.equal(first.waypoints.length, 1);
    assert.equal(first.waypoints[0].matchedPortId, portA.id);

    // Selecting same port A as 2nd selection -> blocked with clear error
    const duplicateSecond = applyDirectPortSelection(portA, first.waypoints);
    assert.ok(duplicateSecond.error !== null);
    assert.equal(duplicateSecond.waypoints.length, 1);

    // 2nd map selection on different port B -> immediately sets end and completes route
    const second = applyDirectPortSelection(portB, first.waypoints);
    assert.equal(second.error, null);
    assert.equal(second.addedRole, 'end');
    assert.equal(second.waypoints.length, 2);
    assert.equal(second.waypoints[0].matchedPortId, portA.id);
    assert.equal(second.waypoints[1].matchedPortId, portB.id);

    // Verify route corridor detour calculation (달아항 has smaller detour on 강구안->욕지도 than 거제 법동항)
    const detourMidKm = calculatePortDetourKm(portMid, second.waypoints);
    const detourFarKm = calculatePortDetourKm(portDetour, second.waypoints);
    assert.ok(
      detourMidKm < detourFarKm,
      `Expected mid-corridor port detour (${detourMidKm}km) < far port detour (${detourFarKm}km)`,
    );

    // 3rd map click (no targetSlot needed!) -> automatically inserts as intermediate waypoint at optimal leg
    const thirdClickWaypoint = applyDirectPortSelection(portMid, second.waypoints);
    assert.equal(thirdClickWaypoint.error, null);
    assert.equal(thirdClickWaypoint.addedRole, 'waypoint');
    assert.equal(thirdClickWaypoint.waypoints.length, 3);
    assert.equal(thirdClickWaypoint.waypoints[0].matchedPortId, portA.id);
    assert.equal(thirdClickWaypoint.waypoints[1].matchedPortId, portMid.id);
    assert.equal(thirdClickWaypoint.waypoints[1].type, 'waypoint');
    assert.equal(thirdClickWaypoint.waypoints[2].matchedPortId, portB.id);

    // 4th map click on another port closer to start (삼덕항 between 강구안 and 달아항) -> optimal leg insertion at index 1
    const optimalCheck = findOptimalWaypointInsertIndex(
      portNearStart,
      thirdClickWaypoint.waypoints,
    );
    assert.equal(optimalCheck.insertIndex, 1);

    const fourthClickWaypoint = applyDirectPortSelection(
      portNearStart,
      thirdClickWaypoint.waypoints,
    );
    assert.equal(fourthClickWaypoint.error, null);
    assert.equal(fourthClickWaypoint.addedRole, 'waypoint');
    assert.equal(fourthClickWaypoint.waypoints.length, 4);
    assert.equal(fourthClickWaypoint.waypoints[1].matchedPortId, portNearStart.id);
    assert.equal(fourthClickWaypoint.waypoints[2].matchedPortId, portMid.id);

    // Re-clicking an existing intermediate waypoint marker on the map toggles (removes) it immediately
    const toggledOff = applyDirectPortSelection(
      portNearStart,
      fourthClickWaypoint.waypoints,
    );
    assert.equal(toggledOff.error, null);
    assert.equal(toggledOff.addedRole, 'removed_waypoint');
    assert.equal(toggledOff.waypoints.length, 3);
    assert.equal(toggledOff.waypoints[1].matchedPortId, portMid.id);

    // Black-box engine computes accurate real-sea distance and travel duration across all legs
    const summary = calculateRouteSummary(
      toggledOff.waypoints,
      15,
      ports,
      marineWaypoints,
    );
    assert.equal(summary.legs.length, 2);
    assert.ok(summary.totalDistanceNm > 0);
    assert.ok(summary.totalDurationMinutes > 0);
  });

  it('supports sequential drawing (1 -> 2 -> 3), non-port sea/coastal berthing points, marker drag updates, and live GPS origin without land crossing (RC-BERTH-01..08)', () => {
    const portStart = portById.get('KR-GN-TY-0002'); // 삼덕항
    assert.ok(portStart);

    // 1. 1st tap: Official port (삼덕항) -> keeps exact official name without "인근"
    const tap1Resolved = resolveSmartWaypoint(
      portStart.lat,
      portStart.lng,
      ports,
      '해상 출발지',
      500,
    );
    assert.equal(tap1Resolved.isCustomCoord, false);
    assert.equal(tap1Resolved.name, '삼덕항');
    const step1 = appendSequentialRouteWaypoint(tap1Resolved, []);
    assert.equal(step1.error, null);
    assert.equal(step1.addedRole, 'start');
    assert.equal(step1.waypoints.length, 1);
    assert.equal(step1.waypoints[0].type, 'start');

    // 2. 2nd tap: Non-port offshore enforcement coordinate (불법 단속 해역, >500m from any port)
    const tap2Resolved = resolveSmartWaypoint(
      34.745,
      128.415,
      ports,
      '해상 목적지',
      500,
    );
    assert.equal(tap2Resolved.isCustomCoord, true);
    assert.equal(tap2Resolved.wasSnappedFromLand, false);
    const step2 = appendSequentialRouteWaypoint(tap2Resolved, step1.waypoints);
    assert.equal(step2.error, null);
    assert.equal(step2.addedRole, 'end');
    assert.equal(step2.waypoints.length, 2);
    assert.equal(step2.waypoints[0].type, 'start');
    assert.equal(step2.waypoints[1].type, 'end');
    assert.equal(step2.waypoints[1].isCustomCoord, true);

    // 3. 3rd tap: Sequential append (1 -> 2 -> 3) promotes point 2 to 'waypoint' and sets point 3 as 'end'
    const tap3Resolved = resolveSmartWaypoint(
      34.715,
      128.435,
      ports,
      '해상 경유지',
      500,
    );
    const step3 = appendSequentialRouteWaypoint(tap3Resolved, step2.waypoints);
    assert.equal(step3.error, null);
    assert.equal(step3.addedRole, 'waypoint');
    assert.equal(step3.waypoints.length, 3);
    assert.equal(step3.waypoints[0].type, 'start');
    assert.equal(step3.waypoints[0].name, '삼덕항');
    assert.equal(step3.waypoints[1].type, 'waypoint');
    assert.equal(step3.waypoints[1].lat, tap2Resolved.lat);
    assert.equal(step3.waypoints[2].type, 'end');
    assert.equal(step3.waypoints[2].lat, tap3Resolved.lat);

    // 4. Marker drag update (handleUpdateWaypointPos equivalent) on intermediate custom waypoint
    const draggedResolved = resolveSmartWaypoint(
      34.738,
      128.422,
      ports,
      '해상 경유지',
      500,
    );
    const afterDrag = applyResolvedWaypointSelection(
      draggedResolved,
      step3.waypoints,
      step3.waypoints[1].id,
    );
    assert.equal(afterDrag.error, null);
    assert.equal(afterDrag.waypoints[1].lat, 34.738);
    assert.equal(afterDrag.waypoints[1].lng, 128.422);
    assert.equal(afterDrag.waypoints[1].type, 'waypoint');

    // 5. Replacing start slot with live vessel GPS coordinate in open sea
    const gpsResolved = resolveSmartWaypoint(
      34.762,
      128.398,
      ports,
      '내 선박 현재 위치',
      500,
    );
    const afterGpsStart = applyResolvedWaypointSelection(
      {
        ...gpsResolved,
        name: '내 선박 현재 위치 (34.762°N, 128.398°E)',
        facilityLabel: '선박 실시간 GPS',
      },
      afterDrag.waypoints,
      'start',
    );
    assert.equal(afterGpsStart.error, null);
    assert.equal(afterGpsStart.waypoints[0].type, 'start');
    assert.ok(afterGpsStart.waypoints[0].name.includes('내 선박 현재 위치'));

    // 6. Verify sea route calculation on custom sea berthing points produces multi-vertex pathPositions with 0 land crossing
    const customSummary = calculateRouteSummary(
      afterGpsStart.waypoints,
      15,
      ports,
      marineWaypoints,
    );
    assert.equal(customSummary.legs.length, 2);
    for (const leg of customSummary.legs) {
      assert.ok(leg.pathPositions && leg.pathPositions.length >= 2);
      assert.ok(Number.isFinite(leg.midLat) && Number.isFinite(leg.midLng));
      for (let i = 0; i < leg.pathPositions.length - 1; i++) {
        const [lat1, lng1] = leg.pathPositions[i];
        const [lat2, lng2] = leg.pathPositions[i + 1];
        assert.equal(
          doesSegmentCrossLand(lat1, lng1, lat2, lng2),
          false,
          `Custom sea route segment [${i} -> ${i + 1}] crossed land barrier`,
        );
      }
    }
  });
});

describe('8. Handover Readiness: Zero-Config Base Path & GitHub Repo Auto-Inference (githubLayerSyncService.ts)', () => {
  it('resolves Vite base path across explicit override, GitHub Actions project/user pages, and local dev', () => {
    assert.equal(resolveViteBasePath({ VITE_BASE_PATH: 'custom-subpath' }), '/custom-subpath/');
    assert.equal(resolveViteBasePath({ VITE_BASE_PATH: '/' }), '/');
    assert.equal(
      resolveViteBasePath({
        GITHUB_ACTIONS: 'true',
        GITHUB_REPOSITORY: 'knps-ops/bada-kkomkkomi-east',
      }),
      '/bada-kkomkkomi-east/',
    );
    assert.equal(
      resolveViteBasePath({
        GITHUB_ACTIONS: 'true',
        GITHUB_REPOSITORY: 'knps-ops/knps-ops.github.io',
      }),
      '/',
    );
    assert.equal(resolveViteBasePath({ GITHUB_ACTIONS: 'false' }), '/');
  });

  it('infers GitHub owner and repo from *.github.io runtime URL, env overrides, and localhost fallback', () => {
    assert.deepEqual(
      inferDefaultGitHubRepoCoords({
        hostname: 'knps-ops.github.io',
        pathname: '/bada-kkomkkomi-east/index.html',
      }),
      { owner: 'knps-ops', repo: 'bada-kkomkkomi-east' },
    );
    assert.deepEqual(
      inferDefaultGitHubRepoCoords({
        hostname: 'knps-ops.github.io',
        pathname: '/',
      }),
      { owner: 'knps-ops', repo: 'knps-ops.github.io' },
    );
    assert.deepEqual(
      inferDefaultGitHubRepoCoords(
        { hostname: 'localhost', pathname: '/' },
        { owner: 'custom-owner', repo: 'custom-repo' },
      ),
      { owner: 'custom-owner', repo: 'custom-repo' },
    );
    assert.deepEqual(
      inferDefaultGitHubRepoCoords({ hostname: 'localhost', pathname: '/' }),
      { owner: 'fiesta5155', repo: 'badakkomkkomi' },
    );
  });

  it('detours long-distance routes from deep enclosed non-port coves without crossing land barriers (HARDEN-03)', () => {
    const coveCases: Array<{ label: string; from: RouteWaypoint; to: RouteWaypoint }> = [
      {
        label: '일운 구조라 내항 안쪽 -> 용남 화삼항 인근',
        from: {
          id: 'cove_1_from',
          name: '구조라 내항 인근',
          lat: 34.80744299115613,
          lng: 128.68066194131038,
          type: 'start',
          isCustomCoord: true,
        },
        to: {
          id: 'cove_1_to',
          name: '용남 화삼항 인근',
          lat: 34.859877659548076,
          lng: 128.4593577644555,
          type: 'end',
          isCustomCoord: true,
        },
      },
      {
        label: '고성만 안쪽 비항구 -> 내도 도선 부잔교',
        from: {
          id: 'cove_2_from',
          name: '고성만 안쪽',
          lat: 34.93676,
          lng: 128.19631,
          type: 'start',
          isCustomCoord: true,
        },
        to: makeWaypointFromPort('KR-GN-GJ-BERTH-0016', 'end'),
      },
      {
        label: '광도 안정 황리 포구 안쪽 -> 연화도 인근',
        from: {
          id: 'cove_3_from',
          name: '광도 안정 황리 인근',
          lat: 35.01791,
          lng: 128.3881,
          type: 'start',
          isCustomCoord: true,
        },
        to: {
          id: 'cove_3_to',
          name: '연화도 인근',
          lat: 34.687884382652115,
          lng: 128.37207339030226,
          type: 'end',
          isCustomCoord: true,
        },
      },
    ];

    for (const tc of coveCases) {
      const summary = calculateRouteSummary([tc.from, tc.to], 18, ports, marineWaypoints);
      assert.equal(summary.legs.length, 1, tc.label);
      const leg = summary.legs[0];
      assert.ok(leg.pathPositions.length >= 4, `${tc.label}: expected multi-vertex detour`);
      for (let i = 0; i < leg.pathPositions.length - 1; i++) {
        const [lat1, lng1] = leg.pathPositions[i];
        const [lat2, lng2] = leg.pathPositions[i + 1];
        assert.equal(
          doesSegmentCrossLand(lat1, lng1, lat2, lng2),
          false,
          `${tc.label}: segment [${i} -> ${i + 1}] crossed land barrier`,
        );
      }
    }
  });

  it('parses KML, GeoPackage (.gpkg), and Shapefile (.zip) natively in Node.js without DOMParser (HARDEN-04)', async () => {
    const kmlContent = `<?xml version="1.0" encoding="UTF-8"?>
      <kml xmlns="http://www.opengis.net/kml/2.2">
        <Document>
          <name>한려해상 현장 점검 KML</name>
          <Placemark>
            <name>테스트 순찰 지점</name>
            <ExtendedData><SimpleData name="코드명">KML-PT-01</SimpleData></ExtendedData>
            <Point><coordinates>128.4512,34.7825,0</coordinates></Point>
          </Placemark>
        </Document>
      </kml>`;
    const kmlFile = new File([kmlContent], 'patrol_points.kml', {
      type: 'application/vnd.google-earth.kml+xml',
    });
    const gpkgFile = createSampleGeoPackageFile();
    const shpZipFile = createSampleShapefileZip();

    const res = await parseSpatialFiles([kmlFile, gpkgFile, shpZipFile], {
      crsOverride: 'AUTO',
    });
    assert.equal(res.errors.length, 0);
    assert.equal(res.candidates.length, 3);
    assert.equal(res.candidates[0].sourceFormat, 'kml');
    assert.equal(res.candidates[0].featureCollection.features.length, 1);
    assert.equal(res.candidates[1].detectedCrs, 'EPSG:5179');
    assert.equal(res.candidates[2].detectedCrs, 'EPSG:5179');
  });
});



