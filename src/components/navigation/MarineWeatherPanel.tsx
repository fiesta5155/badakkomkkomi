import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SlidersHorizontal,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  WifiOff,
  Wind,
  Waves,
} from 'lucide-react';
import type { MarineWeatherStatusResult } from '../../types/weather';
import type { RouteWaypoint } from '../../types/route';
import { getKstForecastDates, isThreeHourForecastTime } from '../../services/ecmwfWeatherService';

interface MarineWeatherPanelProps {
  weather: MarineWeatherStatusResult;
  waypoints?: RouteWaypoint[];
  onSelectWaypointWeather?: (lat: number, lng: number, name: string) => void;
  onAddCurrentWeatherAsWaypoint?: () => void;
  onOpenSettings: () => void;
  onRefresh: () => void;
}

export function MarineWeatherPanel({
  weather,
  onOpenSettings,
  onRefresh,
}: MarineWeatherPanelProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isDateOpen, setIsDateOpen] = useState(false);
  const [forecastDates, setForecastDates] = useState(getKstForecastDates);
  const dateMenuRef = useRef<HTMLElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const mouseDragRef = useRef<{ startX: number; scrollLeft: number; moved: boolean; active: boolean } | null>(null);
  const current = weather.current;
  const selectedDate = weather.selectedTime.slice(0, 10);
  const selectedDay = '일월화수목금토'[new Date(`${selectedDate}T00:00:00Z`).getUTCDay()];
  const cards = useMemo(() => weather.hourly.filter((item) =>
    forecastDates.includes(item.time.slice(0, 10)) && isThreeHourForecastTime(item.time)),
  [weather.hourly, forecastDates]);

  useEffect(() => {
    const interval = window.setInterval(() => setForecastDates(getKstForecastDates()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!isDateOpen) return;
    const close = (event: MouseEvent) => {
      if (!dateMenuRef.current?.contains(event.target as Node)) setIsDateOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsDateOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [isDateOpen]);

  useEffect(() => {
    const timeline = timelineRef.current;
    const selected = Array.from(timeline?.children ?? []).find((child) =>
      (child as HTMLElement).dataset.forecastTime === weather.selectedTime) as HTMLElement | undefined;
    if (!timeline || !selected) return;
    const left = timeline.scrollLeft + selected.getBoundingClientRect().left
      - timeline.getBoundingClientRect().left - (timeline.clientWidth - selected.clientWidth) / 2;
    timeline.scrollTo({ left, behavior: 'smooth' });
  }, [weather.selectedTime, cards]);

  const scrollTimeline = (direction: -1 | 1) => {
    const timeline = timelineRef.current;
    if (timeline) timeline.scrollBy({ left: direction * timeline.clientWidth * 0.8, behavior: 'smooth' });
  };
  // 신호등 색상 및 텍스트 매핑 (3단계: 양호-초록, 보통-주황, 나쁨-빨강, 실패/미확인-회색)
  const gradeMeta = {
    good: {
      label: '양호',
      color: '#16A34A',
    },
    moderate: {
      label: '보통',
      color: '#D97706',
    },
    bad: {
      label: '나쁨',
      color: '#DC2626',
    },
    unknown: {
      label: '미확인 (?)',
      color: '#64748b',
    },
  }[current?.grade || 'unknown'];

  return (
    <section
      ref={dateMenuRef}
      className="bada-hud-panel pointer-events-auto relative flex max-h-[calc(100dvh-10.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-full min-w-0 flex-col overflow-visible rounded-xl border border-sky-200 bg-white p-2 text-[#003360] shadow-sm sm:p-3"
      aria-label="해상기상 상태판정 패널"
    >
      {/* 상단 2단 계층형 기상 판정 헤더 (Row 1: 타이틀·해역배지·유틸 툴바 / Row 2: 전폭 100% 기상 신호등·수치·기준치 브리핑 박스) */}
      <div className="shrink-0">
        {/* Row 1: 좌측 타이틀·해역 배지 + 우측 유틸리티 컨트롤 툴바 */}
        <div className="flex min-w-0 items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[10px] font-black tracking-tight text-[#0066b3] min-[390px]:text-[11px]">
              선택 지점 해상 기상예보
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <div>
              <button type="button" onClick={() => setIsDateOpen((open) => !open)} aria-expanded={isDateOpen}
                aria-label="예보 날짜 선택" className="flex h-8 items-center gap-0.5 rounded-lg bg-slate-50 px-1.5 text-[10px] font-bold text-[#003360] active:bg-slate-100">
                {`${Number(selectedDate.slice(5, 7))}/${Number(selectedDate.slice(8, 10))}`}
                <span className="hidden min-[390px]:inline">({selectedDay})</span>
                <ChevronDown className="h-3 w-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              aria-label="기상 정보 새로고침"
              title="기상 예보 다시 불러오기"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#003360] active:bg-slate-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${weather.isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="기준값 설정"
              title="풍속·파고 판정 기준치 설정"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#003360] active:bg-slate-100"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsCollapsed((v) => !v)}
              aria-label={isCollapsed ? '기상 패널 펼치기' : '기상 패널 접기'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-bold text-[#003360] active:bg-slate-100"
            >
              {isCollapsed ? (
                <ChevronUp className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              )}
            </button>
          </div>
        </div>

        {/* Row 2: 전폭(100%) 기상 판정 히어로 브리핑 박스 */}
        <div className="mt-1.5 px-0.5 py-1">
          <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1">
            <div className="flex min-w-0 items-center gap-1">
              <span
                className="flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-full text-[7px] font-bold text-white"
                style={{ backgroundColor: gradeMeta.color }}
              >
                {current?.grade === 'unknown' || !current ? '?' : ''}
              </span>
              <span className="max-w-[100px] truncate text-base leading-none font-bold whitespace-nowrap text-[#003360] sm:max-w-none">
                {weather.isLoading ? '예보 조회 중...' : gradeMeta.label}
              </span>
              {current && (
                <span
                  className="shrink-0 text-[10px] font-medium whitespace-nowrap tabular-nums text-slate-600"
                >
                  {current.displayTime}
                </span>
              )}
            </div>

            {current && (
              <div className="flex shrink-0 items-center gap-1 text-[11px] font-bold">
                <span className="inline-flex shrink-0 items-center gap-0.5 font-mono whitespace-nowrap tabular-nums text-[#003360]">
                  <Wind className="h-3 w-3 shrink-0" />
                  {current.windSpeedKnots !== null
                    ? `${current.windSpeedKnots.toFixed(1)}kn`
                    : '?'}
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 font-mono whitespace-nowrap tabular-nums text-[#003360]">
                  <Waves className="h-3 w-3 shrink-0" />
                  {current.waveHeightMeters !== null
                    ? `${current.waveHeightMeters.toFixed(2)}m`
                    : '?'}
                </span>
              </div>
            )}
          </div>

        </div>
      </div>

      {isDateOpen && (
        <div role="group" aria-label="예보 날짜" className="absolute right-2.5 bottom-full z-[1000] mb-2 grid w-[min(240px,calc(100vw-24px))] grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-white p-2 shadow-sm">
          {forecastDates.map((date) => (
            <button key={date} type="button" aria-pressed={date === selectedDate}
              onClick={() => { weather.selectForecastTime(`${date}T12:00`); setIsDateOpen(false); }}
              className={`rounded-lg border px-1.5 py-1 text-[11px] font-bold ${date === selectedDate ? 'border-transparent bg-[#E8E5D5]/60 text-[#003360]' : 'border-slate-200 bg-white text-[#003360]'}`}>
              {`${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`}
            </button>
          ))}
        </div>
      )}

      {!isCollapsed && (
        <div className="mt-1.5 min-h-0 min-w-0 flex-1 space-y-1.5 overflow-y-auto border-t border-slate-100 pt-1.5">
          {/* 조회 실패 / 자료 없음 경고 배너 */}
          {weather.error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-800"
            >
              <WifiOff className="h-4 w-4 shrink-0 text-red-600" />
              <span>
                조회 실패: {weather.error}
              </span>
            </div>
          )}

          {/* 날짜/시간 좌우 타임라인 슬라이더 (API가 제공하는 예보 시각만 선택 가능) */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-1.5">
              <span className="truncate text-xs font-extrabold text-[#003360]">
                시간별 예보
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="font-mono text-xs font-medium text-slate-600">
                  {current?.displayTime ?? `${Number(selectedDate.slice(5, 7))}/${Number(selectedDate.slice(8, 10))} ${weather.selectedTime.slice(11, 13)}시`}
                </span>
              </div>
            </div>

            {cards.length > 0 ? (
              <div className="flex min-w-0 items-center gap-1">
                <button type="button" aria-label="이전 예보 시간 보기" onClick={() => scrollTimeline(-1)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-[#003360] active:bg-slate-100">
                  <ChevronDown className="h-3.5 w-3.5 rotate-90" />
                </button>
              <div ref={timelineRef}
                onPointerDown={(event) => {
                  if (event.pointerType !== 'mouse' || event.button !== 0) return;
                  mouseDragRef.current = { startX: event.clientX, scrollLeft: event.currentTarget.scrollLeft, moved: false, active: true };
                }}
                onPointerMove={(event) => {
                  const drag = mouseDragRef.current;
                  if (!drag?.active || event.pointerType !== 'mouse') return;
                  if ((event.buttons & 1) === 0) {
                    mouseDragRef.current = null;
                    return;
                  }
                  const distance = event.clientX - drag.startX;
                  if (Math.abs(distance) > 4 && !drag.moved) {
                    drag.moved = true;
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }
                  if (drag.moved) event.currentTarget.scrollLeft = drag.scrollLeft - distance;
                }}
                onPointerUp={(event) => {
                  if (event.pointerType === 'mouse' && mouseDragRef.current) mouseDragRef.current.active = false;
                }}
                onPointerCancel={() => { mouseDragRef.current = null; }}
                onPointerLeave={() => {
                  if (mouseDragRef.current && !mouseDragRef.current.moved) mouseDragRef.current = null;
                }}
                onClickCapture={(event) => {
                  if (!mouseDragRef.current?.moved) return;
                  event.stopPropagation();
                  mouseDragRef.current = null;
                }}
                onDragStart={(event) => event.preventDefault()}
                className="flex min-w-0 flex-1 cursor-grab select-none gap-1 overflow-x-auto overscroll-x-contain pb-0.5 touch-pan-x scrollbar-none active:cursor-grabbing"
                style={{ WebkitOverflowScrolling: 'touch' }}>
                {cards.map((item) => {
                  const isSelected = item.time === weather.selectedTime;
                  const color =
                    item.grade === 'good'
                      ? '#16A34A'
                      : item.grade === 'moderate'
                        ? '#D97706'
                        : item.grade === 'bad'
                          ? '#DC2626'
                          : '#64748b';
                  const itemGradeLabel =
                    item.grade === 'good'
                      ? '양호'
                      : item.grade === 'moderate'
                        ? '보통'
                        : item.grade === 'bad'
                          ? '나쁨'
                          : '미확인';

                  return (
                    <button
                      key={`forecast-${item.time}`}
                      data-forecast-time={item.time}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`${item.datePart} ${item.hourPart} 기상 판정 ${itemGradeLabel}`}
                      onClick={() => weather.selectForecastTime(item.time)}
                      className={`flex h-11 w-14 shrink-0 flex-col items-center justify-center rounded-lg px-0.5 py-0.5 transition-colors active:bg-slate-100 ${
                        isSelected
                          ? 'bg-[#E8E5D5]/60'
                          : 'bg-slate-50 hover:bg-slate-100'
                      }`}
                    >
                      <span className="h-2.5 font-mono text-[9px] leading-2.5 font-bold text-slate-500">
                        {item.hourPart === '00시' ? item.datePart : ''}
                      </span>
                      <span className="font-mono text-xs font-black text-[#003360]">
                        {item.hourPart}
                      </span>
                      <span
                        className="mt-0.5 flex h-2.5 w-2.5 items-center justify-center rounded-full text-[7px] font-bold text-white"
                        style={{ backgroundColor: color }}
                      >
                        {item.grade === 'unknown' ? '?' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
                <button type="button" aria-label="다음 예보 시간 보기" onClick={() => scrollTimeline(1)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-[#003360] active:bg-slate-100">
                  <ChevronDown className="h-3.5 w-3.5 -rotate-90" />
                </button>
              </div>
            ) : (
              <div className="rounded-lg bg-slate-50 p-2 text-center text-xs font-bold text-slate-600">
                {weather.isLoading
                  ? '예보 조회 중...'
                  : '예보 자료가 없습니다.'}
              </div>
            )}
          </div>

        </div>
      )}
    </section>
  );
}
