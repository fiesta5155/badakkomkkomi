import type { GpsFailure, GpsFix } from './gpsPositionRequest.ts';

export type DisplayGpsLocation = GpsFix | { lat: number; lng: number; accuracy: number; isSimulated: true };
export type GpsMode = 'map' | 'general';
type Cancel = () => void;
type Request = { success: (fix: GpsFix) => void; failure: (reason: GpsFailure) => void; newerThan: number; cancelTimeout: Cancel };
const MAP_MS = 3000;
const GENERAL_MS = 30000;

export function createForegroundGps(options: {
  watch: (success: Request['success'], failure: Request['failure'], options: PositionOptions) => Cancel;
  isVisible?: () => boolean;
  now?: () => number;
  schedule?: (fn: () => void, ms: number) => Cancel;
}) {
  const now = options.now ?? Date.now;
  const schedule = options.schedule ?? ((fn, ms) => {
    const timer = setTimeout(fn, ms);
    return () => clearTimeout(timer);
  });
  const listeners = new Set<() => void>();
  const requests = new Set<Request>();
  const blockers = new Set<'recording' | 'mob'>();
  let mode: GpsMode = 'general', surface: string | null = null, visible = false, denied = false;
  let lastFix: GpsFix | null = null, marker: DisplayGpsLocation | null = null;
  let pending: GpsFix | null = null, lastPaint = -Infinity, epoch = 0;
  let stopWatch: Cancel | undefined, stopTimer: Cancel | undefined, stopPaint: Cancel | undefined;
  let watching = false, watchFailed = false;

  const foreground = () => visible && (options.isVisible?.() ?? true);
  const eligible = () => foreground() && surface !== null && !blockers.size && !denied;
  const fresh = (maxAge = GENERAL_MS) => lastFix && now() - lastFix.timestamp <= maxAge && lastFix.timestamp <= now() + 1000 ? lastFix : null;
  function paint(next: DisplayGpsLocation) {
    if (marker === next) return;
    marker = next;
    lastPaint = now();
    listeners.forEach(fn => fn());
  }
  function finish(request: Request, fix: GpsFix | null, reason: GpsFailure = 'unavailable') {
    if (!requests.delete(request)) return;
    request.cancelTimeout();
    if (fix) request.success(fix); else request.failure(reason);
  }
  function stop() {
    epoch++;
    watching = false;
    watchFailed = false;
    stopWatch?.();
    stopTimer?.();
    stopPaint?.();
    stopWatch = stopTimer = stopPaint = undefined;
    pending = null;
  }
  function accept(fix: GpsFix, external = false) {
    if (fix.timestamp > now() + 1000 || now() - fix.timestamp > GENERAL_MS || (lastFix && fix.timestamp <= lastFix.timestamp)) return;
    lastFix = fix;
    watchFailed = false;
    let explicit = false;
    for (const request of requests) {
      if (fix.timestamp <= request.newerThan) continue;
      explicit = true;
      finish(request, fix);
    }
    if (external || explicit || (!marker?.isSimulated && (mode === 'general' || now() - lastPaint >= MAP_MS))) {
      stopPaint?.();
      stopPaint = undefined;
      pending = null;
      paint(fix);
    } else if (!marker?.isSimulated) {
      pending = fix;
      stopPaint ??= schedule(() => {
        stopPaint = undefined;
        if (pending) paint(pending);
        pending = null;
      }, Math.max(0, MAP_MS - (now() - lastPaint)));
    }
  }
  function start(highAccuracy = mode === 'map') {
    if (!eligible() || watching) return;
    stopTimer?.();
    stopTimer = undefined;
    const continuous = mode === 'map';
    if (continuous) lastPaint = -Infinity;
    const token = ++epoch, started = now();
    watching = true;
    const next = () => {
      stop();
      if (eligible()) stopTimer = schedule(() => { stopTimer = undefined; start(); }, Math.max(0, GENERAL_MS - (now() - started)));
    };
    const fail = (reason: GpsFailure) => {
      if (token !== epoch || !foreground()) return;
      if (reason === 'denied' || reason === 'unsupported') { denied = true; stop(); }
      else if (!continuous) next();
      else watchFailed = true;
      for (const request of requests) finish(request, null, reason);
    };
    const cancel = options.watch(fix => {
      if (token !== epoch || !foreground()) return;
      accept(fix);
      if (!continuous && token === epoch) next();
    }, fail, { enableHighAccuracy: highAccuracy, maximumAge: 0, timeout: continuous ? 10000 : 6000 });
    if (token === epoch) {
      stopWatch = cancel;
      if (!continuous) stopTimer = schedule(() => fail('timeout'), 6000);
    } else cancel();
  }
  return {
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    getSnapshot: () => marker,
    getFreshFix: fresh,
    setSurface(nextMode: GpsMode, nextSurface: string) {
      if (mode === nextMode && surface === nextSurface) return;
      stop();
      mode = nextMode;
      surface = nextSurface;
      for (const request of requests) finish(request, null);
      start();
    },
    setVisible(next: boolean) {
      if (next === visible) return;
      visible = next;
      stop();
      if (next) start();
      else for (const request of requests) finish(request, null);
    },
    setBlocked(owner: 'recording' | 'mob', blocked: boolean) {
      if (blockers.has(owner) === blocked) return;
      if (blocked) { blockers.add(owner); stop(); }
      else { blockers.delete(owner); start(); }
    },
    acceptExternal: (fix: GpsFix) => accept(fix, true),
    simulate(location: Extract<DisplayGpsLocation, { isSimulated: true }>) {
      stopPaint?.();
      stopPaint = undefined;
      pending = null;
      paint(location);
    },
    request(success: Request['success'], failure: Request['failure'], timeout = 6000, requireNew = false) {
      if (!foreground() || blockers.has('mob')) { failure('unavailable'); return () => {}; }
      const recent = !requireNew && fresh(MAP_MS);
      if (recent) { paint(recent); success(recent); return () => {}; }
      denied = false;
      if (watchFailed) stop();
      const request: Request = {
        success, failure, newerThan: requireNew ? Math.max(lastFix?.timestamp ?? 0, now() - 1000) : lastFix?.timestamp ?? 0,
        cancelTimeout: schedule(() => finish(request, null, 'timeout'), timeout),
      };
      requests.add(request);
      start(true);
      return () => { requests.delete(request); request.cancelTimeout(); };
    },
  };
}

export type ForegroundGps = ReturnType<typeof createForegroundGps>;
