import {strToU8} from 'fflate';
import type {SearchPlan} from './searchAreaGeometry.ts';
import type {SearchGpsSession} from './searchGpsModel.ts';
import type {StoredSearchPlan} from './searchPlanRecord.ts';
import {formatSearchAreaSize, formatSearchCoordinate, formatSearchDistance} from './searchPlanPresentation.ts';
import {formatSearchDuration, type SearchTrackPlan} from './searchTracks.ts';

export const SEARCH_PLAN_SUMMARY_FILENAME = '수색계획 요약.txt';

type SummaryArea = Pick<SearchPlan, 'method' | 'widthM' | 'heightM'> &
  {corners: readonly SearchPlan['referencePoint'][]; referencePoint?: SearchPlan['referencePoint']};
export interface SearchPlanTextEntry {
  title: string;
  planId: string;
  savedAt: string | number;
  vessels: readonly string[];
  area: SummaryArea;
  track?: Pick<SearchTrackPlan, 'settings' | 'totalDistanceNm' | 'estimatedHours' | 'searchLegCount' | 'partialFinalLeg'>;
}

const koreanTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function savedSearchPlanTextEntry(record: StoredSearchPlan, sessions: readonly SearchGpsSession[]): SearchPlanTextEntry {
  const vessels = [...new Set(sessions
    .filter(session => session.planId === record.id && session.planRevision === record.revision)
    .flatMap(session => session.vessel ? [session.vessel] : []))].sort();
  return {title: record.name, planId: record.id, savedAt: record.createdAt, vessels, area: record.plan, track: record.plan};
}

export function searchPlanSummaryText(entries: readonly SearchPlanTextEntry[]): Uint8Array {
  const sections = entries.map(({title, planId, savedAt, vessels, area, track}, i) => [
    `[${i + 1}] ${title}`,
    `계획 ID: ${planId}`,
    ...(vessels.length ? [`선박명: ${vessels.map(vessel => vessel + '호').join(', ')}`] : []),
    `수색계획 일시: ${koreanTime.format(new Date(savedAt))} KST`,
    `수색 유형: ${area.method === 'parallel' ? '평행선 수색' : '확대사각형 수색'}`,
    ...(track ? [
      `수색 간격: ${track.settings.spacingNm} NM`,
      `수색 방향: ${track.settings.directionDeg} °T`,
      `수색 속력: ${track.settings.speedKn} kn`,
      `수색 거리: ${formatSearchDistance(track.totalDistanceNm)}`,
      `예상 소요시간: ${formatSearchDuration(track.estimatedHours)}`,
      `수색 구간: ${track.searchLegCount}개`,
      ...(track.partialFinalLeg ? ['마지막 구간은 구역 경계에서 중단했습니다.'] : []),
    ] : []),
    `구역 크기: ${formatSearchAreaSize(area)}`,
    ...(area.referencePoint ? [`기준점: ${formatSearchCoordinate(area.referencePoint)}`] : []),
    ...area.corners.map((corner, index) => `${'ABCD'[index]}: ${formatSearchCoordinate(corner)}`),
  ].join('\r\n'));
  return strToU8('\uFEFF수색계획 요약\r\n좌표 형식: WGS84 (EPSG:4326), 십진도, 위도, 경도 (소수점 5자리)\r\n\r\n' +
    sections.join('\r\n\r\n') + '\r\n');
}
