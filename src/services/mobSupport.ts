import type { GpsFix, GpsFailure } from './gpsPositionRequest.ts';
import { MOB_GPS_STALE_MS, validMobCoordinate } from './mobNavigation.ts';
export interface MobPosition { lat: number; lng: number; timestamp: number }
export interface MobMapState { selecting: boolean; location: MobPosition | null; draft: MobPosition | null; origin?: GpsFix | null; previous?: boolean }
export const EMPTY_MOB_MAP: MobMapState = { selecting: false, location: null, draft: null };

export interface MobState extends MobMapState {
  phase: 'default' | 'armed' | 'active'; remaining: number;
  gps: 'idle' | 'pending' | 'success' | 'error'; fix: GpsFix | null; error: GpsFailure | null;
  watching: boolean; trackingError: GpsFailure | null; gpsStale: boolean; background: boolean;
}
const initial = (): MobState => ({ phase: 'default', remaining: 0, gps: 'idle', fix: null, error: null, watching: false, trackingError: null, gpsStale: true, background: false, ...EMPTY_MOB_MAP });
export const MOB_ARM_MS = 5000;
export function createMobSupport(options: {
  requestGps: (success: (fix: GpsFix) => void, failure: (error: GpsFailure) => void) => () => void;
  watchGps?: (success: (fix: GpsFix) => void, failure: (error: GpsFailure) => void) => () => void;
  now?: () => number;
  schedule?: (callback: () => void, ms: number) => () => void;
}) {
  let state = initial(), deadline = 0, generation = 0;
  let stopTimer: (() => void) | undefined, cancelGps: (() => void) | undefined, stopWatch: (() => void) | undefined, stopFreshness: (() => void) | undefined;
  let gpsEpoch = 0, centered = false;
  let onLocation: (fix: GpsFix, center: boolean) => void = () => {};
  const listeners = new Set<() => void>(), now = options.now ?? Date.now;
  const schedule = options.schedule ?? ((callback, ms) => { const timer = setTimeout(callback, ms); return () => clearTimeout(timer); });
  const publish = (next: MobState) => { state = next; listeners.forEach(fn => fn()); };
  const stopGps = () => { gpsEpoch++; cancelGps?.(); stopWatch?.(); stopFreshness?.(); cancelGps = stopWatch = stopFreshness = undefined; };
  const end = () => { generation++; stopTimer?.(); stopTimer = undefined; stopGps(); centered = false; publish(initial()); };
  const freshness = () => {
    stopFreshness?.(); stopFreshness = undefined;
    if (state.phase !== 'active' || !state.fix) return;
    const age = now() - state.fix.timestamp, stale = age >= MOB_GPS_STALE_MS;
    if (state.gpsStale !== stale) publish({ ...state, gpsStale: stale });
    if (!stale) stopFreshness = schedule(freshness, Math.max(1, MOB_GPS_STALE_MS - age));
  };
  const startGps = (immediate = false) => {
    stopGps();
    const session = generation, epoch = gpsEpoch;
    const current = () => generation === session && gpsEpoch === epoch && state.phase === 'active';
    let oneShotDone = !immediate && !!options.watchGps;
    publish({ ...state, gps: 'pending', error: null, trackingError: null, watching: !!options.watchGps });
    const accept = (fix: GpsFix, watched: boolean) => {
      if (!current()) return false;
      if (!validMobCoordinate(fix) || !Number.isFinite(fix.accuracy) || fix.accuracy < 0
        || !Number.isFinite(fix.timestamp) || fix.timestamp <= 0 || fix.timestamp > now() + 1000) {
        publish({ ...state, gps: 'error', error: 'unavailable' }); return false;
      }
      if (state.fix && fix.timestamp < state.fix.timestamp) return false;
      const same = state.fix?.timestamp === fix.timestamp && state.fix.lat === fix.lat && state.fix.lng === fix.lng && state.fix.accuracy === fix.accuracy;
      if (!same || state.gps !== 'success' || (watched && state.trackingError)) {
        publish({ ...state, gps: 'success', fix, error: null, trackingError: watched ? null : state.trackingError });
        freshness();
        if (!same) { const center = !centered && !state.gpsStale; if (center) centered = true; onLocation(fix, center); }
      }
      return true;
    };
    if (immediate || !options.watchGps) try {
      cancelGps = options.requestGps(fix => { if (!oneShotDone && current()) { oneShotDone = true; accept(fix, false); } }, error => {
        if (!oneShotDone && current()) { oneShotDone = true; publish({ ...state, gps: 'error', error }); }
      });
    } catch { if (current()) publish({ ...state, gps: 'error', error: 'unavailable' }); }
    if (options.watchGps && current()) {
      try {
        stopWatch = options.watchGps(fix => {
          if (accept(fix, true)) { oneShotDone = true; cancelGps?.(); }
        }, error => {
          if (current()) publish({ ...state, gps: 'error', error, trackingError: error, watching: error !== 'unsupported' });
        });
      } catch { if (current()) publish({ ...state, gps: 'error', error: 'unavailable', trackingError: 'unavailable', watching: false }); }
    }
    freshness();
  };
  const tick = () => {
    if (state.phase !== 'armed') return;
    const left = deadline - now();
    if (left <= 0) { end(); return; }
    publish({ ...state, remaining: Math.ceil(left / 1000) });
    stopTimer = schedule(tick, Math.min(1000, left));
  };
  return {
    getSnapshot: () => state,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    setOnLocation(fn: (fix: GpsFix, center: boolean) => void) { onLocation = fn; },
    refreshGps() { if (state.phase === 'active') { centered = false; startGps(); } },
    cancelArming() { if (state.phase === 'armed') end(); },
    setBackground(hidden: boolean, retry = true) {
      if (state.phase !== 'active') return;
      if (state.background !== hidden) publish({ ...state, background: hidden });
      freshness();
      if (retry && !hidden && state.gps !== 'pending' && (state.gps === 'error' || state.gpsStale || state.trackingError)) startGps();
    },
    leaveNotebook() {
      if (state.phase === 'armed') end();
      else if (state.selecting) publish({ ...state, selecting: false, draft: null });
    },
    startPosition() { if (state.phase === 'active') publish({ ...state, selecting: true, draft: null }); },
    selectPosition(lat: number, lng: number) {
      if (state.phase !== 'active' || !state.selecting || !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) return;
      publish({ ...state, draft: { lat, lng, timestamp: now() } });
    },
    cancelPosition() { if (state.selecting) publish({ ...state, selecting: false, draft: null }); },
    confirmPosition() {
      if (state.phase === 'active' && state.selecting && state.draft) publish({ ...state, location: { ...state.draft, timestamp: now() }, draft: null, selecting: false });
    },
    end,
    press() {
      if (state.phase === 'active') return;
      if (state.phase === 'default') { deadline = now() + MOB_ARM_MS; publish({ ...initial(), phase: 'armed', remaining: 5 }); tick(); return; }
      if (now() >= deadline) { end(); return; }
      stopTimer?.(); stopTimer = undefined;
      generation++;
      publish({ ...initial(), phase: 'active', gps: 'pending' });
      startGps(true);
    },
  };
}
