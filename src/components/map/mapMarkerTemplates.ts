import {fieldSymbolSvg,type FieldSymbol} from '../../services/fieldLayers.ts';
import type { MarkerColor } from '../../types/docking';
import { MARKER_COLOR_MAP } from '../../types/docking.ts';
import type { MarinePort } from '../../types/port';
import { getRouteLegLabelParts } from '../../services/routeLegLabelService.ts';
import { ROCK_STATES, type RockMapPoint } from '../../services/rockDockingModel.ts';

export function buildMobMarkerSpec(_temporary=false): MarkerTemplateSpec {
 // Exact Lucide LifeBuoy geometry, shared visually with the existing MOB banner icon.
 const buoy='<circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24m5.66 0 4.24-4.24m-4.24 9.9 4.24 4.24m-9.9-4.24-4.24 4.24"/><circle cx="12" cy="12" r="4"/>';
 return {width:44,height:44,anchorX:22,anchorY:22,xAnchorRatio:.5,yAnchorRatio:.5,
 html:'<div data-mob-marker="confirmed" role="button" tabindex="0" aria-label="MOB 사고 추정 위치 상세" style="position:relative;width:44px;height:44px;cursor:pointer"><span style="position:absolute;top:-9px;left:0;width:44px;text-align:center;color:white;font:bold 10px/12px sans-serif;-webkit-text-stroke:2px #7f1d1d;paint-order:stroke fill">MOB</span><svg aria-hidden="true" viewBox="0 0 24 24" width="30" height="30" style="position:absolute;left:7px;top:7px" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="white" stroke-width="4">'+buoy+'</g><g stroke="#dc2626" stroke-width="2">'+buoy+'</g></svg></div>'};
}

export interface MarkerTemplateSpec {
  html: string;
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
  /** Kakao CustomOverlay용 0~1 비율 앵커 */
  xAnchorRatio: number;
  yAnchorRatio: number;
}

/**
 * 정적/동적 JSON 데이터의 문자열을 HTML 템플릿에 삽입할 때 XSS 및 태그 깨짐을 방지하는 중앙 이스케이프 헬퍼
 * (docs/intro_hub_ux_proposal.md P1 보안 명세 반영)
 */
export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildRockDockingMarkerSpec(point: RockMapPoint): MarkerTemplateSpec {
  const state = ROCK_STATES[point.state];
  return { width: 44, height: 44, anchorX: 22, anchorY: 22, xAnchorRatio: .5, yAnchorRatio: .5,
    html: `<button type="button" data-rock-docking="${escapeHtml(point.id)}" data-rock-state="${point.state}" aria-label="${escapeHtml(point.name)} · ${state.label}" title="${escapeHtml(point.name)} · ${state.label}" style="display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:44px;height:44px;padding:0;border:0;background:transparent;cursor:pointer;touch-action:manipulation"><span aria-hidden="true" style="display:flex;align-items:center;justify-content:center;width:16px;height:16px;font:900 10px sans-serif;color:white;border:2px solid white;border-radius:50%;background:${state.color};box-shadow:0 1px 3px #0005">${({inside:"✓",boundary:"!",outside:"×",unknown:"?"})[point.state]}</span></button>` };
}

/** The name tip and symbol center share the geographic anchor. */
export function buildPortNamePointSpec(name: string, showLabel: boolean): MarkerTemplateSpec {
  const color = '#003360';
  return {
    width: 52, height: 52, anchorX: 26, anchorY: 26, xAnchorRatio: 0.5, yAnchorRatio: 0.5,
    html: `<button type="button" data-reference-point="port_names" aria-label="${escapeHtml(name)}" title="${escapeHtml(name)}" style="position:relative;display:block;box-sizing:border-box;width:52px;height:52px;padding:0;border:0;background:transparent;cursor:pointer;touch-action:manipulation;color:${color};font-family:inherit">${showLabel ? `<span data-reference-label style="position:absolute;bottom:32px;left:50%;transform:translateX(-50%);filter:drop-shadow(0 1px 2px #0003)"><span style="display:block;box-sizing:border-box;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:${color};color:white;border-radius:5px;padding:2px 6px;font-size:11px;font-weight:700;line-height:16px">${escapeHtml(name)}</span><span data-reference-tip aria-hidden="true" style="position:absolute;top:100%;left:50%;transform:translateX(-50%);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${color}"></span></span>` : ''}<span data-reference-symbol aria-hidden="true" style="position:absolute;left:22px;top:22px;box-sizing:border-box;width:8px;height:8px;background:${color};border:2px solid white;border-radius:50%;box-shadow:0 1px 3px #0005"></span></button>`,
  };
}

/** Port symbols persist at (26, 26); the attached label tip targets that same coordinate. */
export function buildReferencePointSpec(name: string, showLabel: boolean, hazard = false): MarkerTemplateSpec {
  const color = hazard ? '#b2415f' : '#003360';
  if (!hazard) return buildPortNamePointSpec(name, showLabel);
  return {
    width: 52, height: 52, anchorX: 26, anchorY: 26, xAnchorRatio: 0.5, yAnchorRatio: 0.5,
    html: `<button type="button" data-reference-point="${hazard ? 'hazard' : 'port_names'}" aria-label="${escapeHtml(name)}" title="${escapeHtml(name)}" style="position:relative;display:flex;align-items:center;justify-content:center;width:52px;height:52px;border:0;background:transparent;cursor:pointer;touch-action:manipulation;color:${color}"><span aria-hidden="true" style="width:${hazard ? 16 : 8}px;height:${hazard ? 16 : 8}px;background:${color};border:2px solid white;border-radius:50%;box-shadow:0 1px 3px #0005"></span>${showLabel ? `<span style="position:absolute;top:35px;left:50%;transform:translateX(-50%);max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#fffffff0;border-radius:5px;padding:2px 5px;font-size:11px;font-weight:700;line-height:16px">${escapeHtml(name)}</span>` : ''}</button>`,
  };
}

/**
 * 접안지 등급별 GIS 오버레이 zIndex 산출 헬퍼
 * - 복수 등급 또는 전체(55개소) 동시 표출 시에도 '위험주의(red)' 마커가 일반 마커에 가려지지 않도록 최상위 비선택 우선순위를 부여합니다.
 */
export function getDockingMarkerZIndex(
  color: MarkerColor,
  isSelected: boolean,
): number {
  if (isSelected) return 550;
  if (color === 'red') return 380;
  if (color === 'amber') return 340;
  return 300;
}

/**
 * Leaflet 폴백 엔진용 zIndexOffset 산출 헬퍼
 */
export function getDockingMarkerLeafletZOffset(
  color: MarkerColor,
  isSelected: boolean,
): number {
  if (isSelected) return 550;
  if (color === 'red') return 280;
  if (color === 'amber') return 140;
  return 0;
}

/**
 * 1. 커스텀 접안 마커 (5색 · '위험주의(red)' 이중 경보 링 및 ⚠️ 고대비 배지 강화)
 */
export function buildDockingMarkerSpec(
  color: MarkerColor,
  pointCode: string,
  isSelected: boolean,
): MarkerTemplateSpec {
  const safeCode = escapeHtml(pointCode);
  const theme = MARKER_COLOR_MAP[color] ?? MARKER_COLOR_MAP.blue;
  const isHazardRed = color === 'red';
  const scaleStyle = isSelected
    ? 'transform: scale(1.16);'
    : isHazardRed
      ? 'transform: scale(1.04);'
      : '';
  const selectedHalo = isSelected
    ? `<circle cx="26" cy="22" r="21" fill="none" stroke="${theme.ringHex}" stroke-width="3.5" stroke-dasharray="5 3" />`
    : isHazardRed
      ? `<circle cx="26" cy="21" r="20.5" fill="none" stroke="#fca5a5" stroke-opacity="0.85" stroke-width="2.5" stroke-dasharray="4 2" />`
      : '';

  const badgeBg = isHazardRed ? '#450a0a' : '#020617';
  const badgeBorder = isSelected
    ? '#ffffff'
    : isHazardRed
      ? '#fca5a5'
      : theme.hex;
  const badgePrefix = isHazardRed ? '⚠️ ' : '';
  const innerCoreSvg = isHazardRed
    ? `
      <circle cx="26" cy="21" r="8.2" fill="#450a0a" stroke="#ffffff" stroke-width="2.2" />
      <path d="M26 16.2V21.5" stroke="#fef2f2" stroke-width="2.6" stroke-linecap="round" />
      <circle cx="26" cy="24.5" r="1.4" fill="#fef2f2" />
    `
    : `
      <circle cx="26" cy="21" r="7.5" fill="#0b192c" stroke="#ffffff" stroke-width="2" />
      <circle cx="26" cy="21" r="3.2" fill="#ffffff" />
    `;

  const html = `
    <div class="bada-marker-hit-target" style="${scaleStyle}">
      <div style="position: relative; display: flex; flex-direction: column; align-items: center;">
        <div aria-hidden="${isHazardRed}" data-docking-code style="
          visibility: ${isHazardRed ? 'hidden' : 'visible'};
          margin-bottom: 2px;
          padding: 1px 6px;
          border-radius: 6px;
          background: ${badgeBg};
          border: 1.5px solid ${badgeBorder};
          color: #f8fafc;
          font-size: 10px;
          font-weight: 900;
          line-height: 1.2;
          white-space: nowrap;
          box-shadow: 0 2px 6px rgba(0,0,0,0.75);
        ">${badgePrefix}${safeCode}</div>
        <svg width="44" height="44" viewBox="0 0 52 52" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 4px 8px rgba(0, 0, 0, 0.72));">
          ${selectedHalo}
          <path d="M26 4C16.611 4 9 11.611 9 21C9 33.25 26 48 26 48C26 48 43 33.25 43 21C43 11.611 35.389 4 26 4Z" fill="${theme.hex}" stroke="#ffffff" stroke-width="3" />
          ${innerCoreSvg}
        </svg>
      </div>
    </div>
  `;

  return {
    html,
    width: 52,
    height: 58,
    anchorX: 26,
    anchorY: 54,
    xAnchorRatio: 0.5,
    yAnchorRatio: 54 / 58,
  };
}

/**
 * 1-B. 바닷길 콕콕용 항포구 / 소규모 선착장 마커 아이콘
 * - [GAP-02 해소] .bada-marker-hit-target (52×52px) 히트 영역 보장 및 후보 선택(isCandidate) 강조 링 지원
 * (확대 시 이름 라벨 표시, 축소 시 깔끔한 도트)
 */
export function buildNavPortPinSpec(
  port: MarinePort,
  showLabel: boolean,
  isCandidate = false,
): MarkerTemplateSpec {
  const isSmallBerth = port.subCategory === 'small_berth' || port.category === 'docking';
  const rawShortName = port.name.length > 8 ? `${port.name.slice(0, 8)}…` : port.name;
  const shortName = escapeHtml(rawShortName);
  const safeTitle = escapeHtml(
    `${port.name} (${port.region} · ${port.facilityLabel ?? port.portClassLabel ?? '선착장'})`,
  );
  const color = isCandidate ? '#10b981' : isSmallBerth ? '#f59e0b' : '#38bdf8';
  const bg = isCandidate ? '#064e3b' : isSmallBerth ? '#451a03' : '#082f49';
  const candidateRingStyle = isCandidate
    ? 'box-shadow: 0 0 0 5px rgba(16, 185, 129, 0.45), 0 3px 8px rgba(0,0,0,0.85); transform: scale(1.18);'
    : 'box-shadow: 0 1px 4px rgba(0,0,0,0.8);';

  if (!showLabel && !isCandidate) {
    const dotHtml = `
      <div class="bada-marker-hit-target" style="display: flex; align-items: center; justify-content: center; width: 52px; height: 52px; cursor: pointer;" title="${safeTitle}">
        <div style="
          width: 12px;
          height: 12px;
          border-radius: 9999px;
          background: ${bg};
          border: 2px solid ${color};
          ${candidateRingStyle}
        "></div>
      </div>
    `;
    return {
      html: dotHtml,
      width: 52,
      height: 52,
      anchorX: 26,
      anchorY: 26,
      xAnchorRatio: 0.5,
      yAnchorRatio: 0.5,
    };
  }

  const labelPrefix = isCandidate ? '✓ 후보 · ' : '';
  const html = `
    <div class="bada-marker-hit-target" style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 52px; height: 52px; cursor: pointer;" title="${safeTitle}">
      <div style="
        padding: 1px 5px;
        border-radius: 5px;
        background: ${isCandidate ? '#064e3b' : 'rgba(2, 6, 23, 0.9)'};
        border: 1.5px solid ${isCandidate ? '#34d399' : color};
        color: #f8fafc;
        font-size: ${isCandidate ? '10px' : '9px'};
        font-weight: 900;
        white-space: nowrap;
        margin-bottom: 2px;
        box-shadow: 0 2px 5px rgba(0,0,0,0.65);
      ">${labelPrefix}${shortName}</div>
      <div style="
        width: ${isCandidate ? '16px' : '14px'};
        height: ${isCandidate ? '16px' : '14px'};
        border-radius: 9999px;
        background: ${bg};
        border: 2.5px solid ${isCandidate ? '#ffffff' : color};
        ${candidateRingStyle}
      "></div>
    </div>
  `;

  return {
    html,
    width: 52,
    height: 52,
    anchorX: 26,
    anchorY: 34,
    xAnchorRatio: 0.5,
    yAnchorRatio: 34 / 52,
  };
}

/**
 * 2. 상괭이 관찰 마커
 */
export function buildPorpoiseSpec(count: number): MarkerTemplateSpec {
  const safeCount = Number.isFinite(count) ? Math.max(1, Math.round(count)) : 1;
  const html = `
    <div class="bada-marker-hit-target" style="cursor: pointer;">
      <div style="position: relative; display: flex; flex-direction: column; align-items: center;">
        <div style="
          margin-bottom: 2px;
          padding: 1px 6px;
          border-radius: 9999px;
          background: #0d9488;
          border: 1.5px solid #99f6e4;
          color: #ffffff;
          font-size: 10px;
          font-weight: 900;
          white-space: nowrap;
          box-shadow: 0 2px 6px rgba(0,0,0,0.55);
        ">상괭이 ${safeCount}마리</div>
        <div style="
          width: 38px;
          height: 38px;
          border-radius: 9999px;
          background: #ffffff;
          border: 3px solid #14b8a6;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 10px rgba(0,0,0,0.6);
        "><img src="${import.meta.env.BASE_URL}images/brand/icon_porpoise.png" alt="" style="width: 24px; height: 24px; object-fit: contain;" /></div>
      </div>
    </div>
  `;
  return {
    html,
    width: 48,
    height: 54,
    anchorX: 24,
    anchorY: 48,
    xAnchorRatio: 0.5,
    yAnchorRatio: 48 / 54,
  };
}

/**
 * 3. 항해 경로 드래그 마커 (출발 🟢 / 경유 🟡 / 도착 🔴)
 * - 경유지(type === 'waypoint') 마커에는 지도 위에서 즉시 취소(삭제)할 수 있는 [×] 인라인 버튼을 내장합니다.
 */
export function buildRouteWaypointSpec(
  type: 'start' | 'waypoint' | 'end',
  _label: string,
  _orderIdx: number,
  _waypointId?: string,
): MarkerTemplateSpec {
  const color=type==='start'?'#4C9B87':type==='end'?'#C96969':'#E8E5D5',size=type==='waypoint'?8:12;
  return {html:'<div class="bada-draggable-overlay" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none"><span data-route-waypoint="'+type+'" style="box-sizing:border-box;width:'+size+'px;height:'+size+'px;border-radius:50%;background:'+color+';border:1px solid rgba(31,41,55,.25)"></span></div>',width:44,height:44,anchorX:22,anchorY:22,xAnchorRatio:.5,yAnchorRatio:.5};
}

/**
 * 4. 구간 선 위 예상 소요시간(분) · 거리(NM) 깔끔 배지
 * - 일반 현장 사용자에게 필요한 "어디서 어디로 가는지 + 얼마나 걸리는지" 핵심 정보만 고대비 캡슐로 표시합니다.
 * - 배지 클릭 시 `data-select-leg-index` 속성을 통해 해당 구간을 양방향 하이라이트합니다.
 */
export function buildRouteLegBadgeSpec(
  durationMinutes: number,
  distanceNm: number,
  _bearingDeg: number,
  _cardinal: string,
  options?: {
    legIndex?: number;
    safetyLevel?: 'safe' | 'caution' | 'danger';
    isSelected?: boolean;
    showDuration?: boolean;
    showDistance?: boolean;
    distanceUnit?: 'NM' | 'km';
  },
): MarkerTemplateSpec {
  const showDuration = options?.showDuration ?? true;
  const showDistance = options?.showDistance ?? true;
  const labelParts = getRouteLegLabelParts(
    durationMinutes,
    distanceNm,
    showDuration,
    showDistance,
    options?.distanceUnit,
  );
  if (labelParts.isHidden) {
    return {
      html: '<div style="display:none;"></div>',
      width: 0,
      height: 0,
      anchorX: 0,
      anchorY: 0,
      xAnchorRatio: 0.5,
      yAnchorRatio: 0.5,
    };
  }

  const isSelected=Boolean(options?.isSelected),distance=labelParts.distanceText?.replace(/(NM|km)$/,' $1'),full=[labelParts.durationText,distance].filter(Boolean).join(' · '),compact=labelParts.durationText??distance??'';
  const attr=typeof options?.legIndex==='number'?'data-select-leg-index="'+options.legIndex+'"':'';
  const html='<div data-route-leg-label style="position:absolute;transform:translate(-50%,-50%);visibility:hidden;pointer-events:auto;white-space:nowrap"><button type="button" '+attr+' aria-pressed="'+isSelected+'" aria-label="'+escapeHtml(full)+'" style="position:relative;display:block;min-height:22px;padding:0;border:0;border-radius:4px;background:rgba(232,229,213,.9);color:#003360;font:normal '+(isSelected?'700':'500')+' 11px/16px system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer"><span data-route-label-full style="display:inline-block;padding:3px 5px">'+escapeHtml(full)+'</span><span data-route-label-compact style="position:absolute;left:0;top:0;visibility:hidden;display:inline-block;padding:3px 5px">'+escapeHtml(compact)+'</span></button></div>';
  return {html,width:0,height:0,anchorX:0,anchorY:0,xAnchorRatio:0,yAnchorRatio:0};
}

/**
 * 4-B. 폴리라인 위 등간격 진행 방향 쉐브론 화살표(➤) 마커
 * - Modern Web Guidance (individual-transform-properties): 개별 `rotate` CSS 속성을 사용하여
 *   진행 방위각(`bearingDeg`)으로 회전된 고대비 해상 침로 화살표를 렌더링합니다.
 */
export function buildRouteDirectionArrowSpec(
  bearingDeg: number,
  safetyLevel: 'safe' | 'caution' | 'danger' = 'safe',
  isSelected = false,
): MarkerTemplateSpec {
  const roundedDeg = ((Math.round(bearingDeg) % 360) + 360) % 360;
  const size = isSelected ? 24 : 20;
  const half = size / 2;

  const borderColor = isSelected
    ? '#34d399'
    : safetyLevel === 'danger'
      ? '#fbbf24'
      : '#22d3ee';
  const fillColor = isSelected
    ? '#6ee7b7'
    : safetyLevel === 'danger'
      ? '#fde68a'
      : '#67e8f9';

  const html = `
    <div
      aria-hidden="true"
      style="
        width: ${size}px;
        height: ${size}px;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        user-select: none;
      "
    >
      <div
        style="
          width: ${size}px;
          height: ${size}px;
          border-radius: 9999px;
          background: rgba(6, 28, 36, 0.92);
          border: 1.8px solid ${borderColor};
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.78);
          display: flex;
          align-items: center;
          justify-content: center;
          rotate: ${roundedDeg}deg;
        "
      >
        <svg width="${isSelected ? 14 : 12}" height="${isSelected ? 14 : 12}" viewBox="0 0 20 20" fill="none">
          <path d="M10 2.4L16.4 16.2L10 12.6L3.6 16.2L10 2.4Z" fill="${fillColor}" />
        </svg>
      </div>
    </div>
  `;

  return {
    html,
    width: size,
    height: size,
    anchorX: half,
    anchorY: half,
    xAnchorRatio: 0.5,
    yAnchorRatio: 0.5,
  };
}

/**
 * 4-C. 해상 변침점(수로) 가이드 소형 캡슐 (zoom >= 12 노출)
 */
export function buildSeaWaypointGuideSpec(
  name: string,
  isSelected = false,
): MarkerTemplateSpec {
  const shortName = name.length > 14 ? `${name.slice(0, 14)}…` : name;
  const safeName = escapeHtml(shortName);
  const borderColor = isSelected ? '#34d399' : 'rgba(56, 189, 248, 0.65)';
  const dotColor = isSelected ? '#34d399' : '#38bdf8';

  const html = `
    <div
      aria-hidden="true"
      style="
        display: flex;
        flex-direction: column;
        align-items: center;
        pointer-events: none;
        user-select: none;
      "
    >
      <div style="
        padding: 1.5px 6px;
        border-radius: 9999px;
        background: rgba(6, 28, 36, 0.88);
        border: 1px solid ${borderColor};
        color: #bae6fd;
        font-size: 9.5px;
        font-weight: 800;
        white-space: nowrap;
        margin-bottom: 2px;
        box-shadow: 0 2px 5px rgba(0,0,0,0.68);
      ">◆ ${safeName}</div>
      <div style="
        width: 8px;
        height: 8px;
        border-radius: 9999px;
        background: ${dotColor};
        border: 1.5px solid #020617;
        box-shadow: 0 0 6px ${dotColor};
      "></div>
    </div>
  `;

  return {
    html,
    width: 120,
    height: 28,
    anchorX: 60,
    anchorY: 23,
    xAnchorRatio: 0.5,
    yAnchorRatio: 23 / 28,
  };
}
/**
 * 5. 해상기상 상태 3단계 신호등 마커
 */
export function buildWeatherPinSpec(
  grade: 'good' | 'moderate' | 'bad' | 'unknown',
): MarkerTemplateSpec {
  const color =
    grade === 'good'
      ? '#16A34A'
      : grade === 'moderate'
        ? '#D97706'
        : grade === 'bad'
          ? '#DC2626'
          : '#475569';
  const label =
    grade === 'good'
      ? '양호'
      : grade === 'moderate'
        ? '보통'
        : grade === 'bad'
          ? '나쁨'
          : '미확인 (?)';
  const html='<div class="bada-draggable-overlay" data-weather-marker="'+grade+'" style="position:relative;width:56px;height:62px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none"><span data-weather-label style="position:absolute;top:0;left:50%;transform:translateX(-50%);padding:2px 5px;border-radius:4px;background:rgba(232,229,213,.9);color:#003360;font:500 11px/16px system-ui,sans-serif;white-space:nowrap">'+label+'</span><span data-weather-symbol style="position:absolute;left:13px;top:25px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;background:'+color+';border:1.5px solid white"><span style="width:8.5px;height:8.5px;border-radius:50%;background:white"></span></span></div>';
  return {html,width:56,height:62,anchorX:28,anchorY:40,xAnchorRatio:.5,yAnchorRatio:40/62};
}

/**
 * 6. GPS 내 위치 펄스 마커
 */
export function buildGpsPulseSpec(): MarkerTemplateSpec {
  const html = `
    <div style="position: relative; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; pointer-events: none;">
      <span class="bada-gps-pulse-ring" style="position: absolute; width: 34px; height: 34px; border-radius: 9999px; background: rgba(56, 189, 248, 0.45); border: 2px solid #38bdf8;"></span>
      <span style="position: relative; width: 18px; height: 18px; border-radius: 9999px; background: #0ea5e9; border: 3.5px solid #ffffff; box-shadow: 0 0 12px rgba(14, 165, 233, 0.95);"></span>
    </div>
  `;
  return {
    html,
    width: 44,
    height: 44,
    anchorX: 22,
    anchorY: 22,
    xAnchorRatio: 0.5,
    yAnchorRatio: 0.5,
  };
}
/**
 * 7. QGIS 공간정보 레이어 Point/MultiPoint 피처 마커
 */
export function claimFieldPointLabel(lat:number,lng:number,zoom:number,cells:Set<string>) {
  if(zoom<13)return false;
  const world=256*2**zoom;
  const sine=Math.sin(Math.max(-85,Math.min(85,lat))*Math.PI/180);
  const y=world*(.5-Math.log((1+sine)/(1-sine))/(4*Math.PI));
  const key=Math.floor((lng+180)*world/360/95)+':'+Math.floor(y/32);
  if(cells.has(key))return false;
  cells.add(key);return true;
}

export function buildFieldPointSpec(color:string,label:string,symbol:FieldSymbol,showLabel:boolean):MarkerTemplateSpec {
  const title=showLabel&&label?'<span style="position:absolute;bottom:100%;left:50%;transform:translateX(-50%);background:white;color:#003360;border:1px solid #cbd5e1;border-radius:4px;padding:0 3px;font-size:10px;white-space:nowrap;pointer-events:none">'+escapeHtml(label.length>14?label.slice(0,14)+'…':label)+'</span>':'';
  return {html:'<div style="position:relative;width:24px;height:24px;cursor:pointer">'+fieldSymbolSvg(symbol,color)+title+'</div>',
    width:24,height:24,anchorX:12,anchorY:12,xAnchorRatio:.5,yAnchorRatio:.5};
}

export function buildSpatialLayerPointSpec(
  color: string,
  label: string,
  radius = 7,
  showLabel = true,
): MarkerTemplateSpec {
  const safeColor = escapeHtml(color || '#10b981');
  const rawShort = label.length > 14 ? `${label.slice(0, 14)}…` : label;
  const safeLabel = escapeHtml(rawShort);
  const diameter = Math.max(12, Math.min(24, radius * 2));

  const labelHtml =
    showLabel && safeLabel
      ? `<div style="
          padding: 1px 6px;
          border-radius: 5px;
          background: rgba(2, 6, 23, 0.92);
          border: 1.5px solid ${safeColor};
          color: #f8fafc;
          font-size: 10px;
          font-weight: 800;
          white-space: nowrap;
          margin-bottom: 2px;
          box-shadow: 0 2px 5px rgba(0,0,0,0.7);
        ">${safeLabel}</div>`
      : '';

  const html = `
    <div style="display: flex; flex-direction: column; align-items: center; cursor: pointer;">
      ${labelHtml}
      <div style="
        width: ${diameter}px;
        height: ${diameter}px;
        border-radius: 9999px;
        background: ${safeColor};
        border: 2.5px solid #ffffff;
        box-shadow: 0 2px 7px rgba(0,0,0,0.8);
      "></div>
    </div>
  `;

  return {
    html,
    width: 44,
    height: showLabel && safeLabel ? 36 : diameter + 6,
    anchorX: 22,
    anchorY: showLabel && safeLabel ? 30 : Math.round((diameter + 6) / 2),
    xAnchorRatio: 0.5,
    yAnchorRatio: showLabel && safeLabel ? 30 / 36 : 0.5,
  };
}

/**
 * 8. QGIS 공간정보 레이어 Polygon/Line 중심점 라벨 오버레이
 */
export function buildSpatialLayerLabelSpec(
  color: string,
  label: string,
): MarkerTemplateSpec {
  const safeColor = escapeHtml(color || '#10b981');
  const rawShort = label.length > 18 ? `${label.slice(0, 18)}…` : label;
  const safeLabel = escapeHtml(rawShort);

  const html = `
    <div style="pointer-events: none; display: flex; align-items: center; justify-content: center;">
      <div style="
        padding: 1.5px 7px;
        border-radius: 6px;
        background: rgba(11, 25, 44, 0.88);
        border: 1.5px solid ${safeColor};
        color: #f8fafc;
        font-size: 10px;
        font-weight: 900;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(0,0,0,0.7);
      ">${safeLabel}</div>
    </div>
  `;

  return {
    html,
    width: 110,
    height: 22,
    anchorX: 55,
    anchorY: 11,
    xAnchorRatio: 0.5,
    yAnchorRatio: 0.5,
  };
}
