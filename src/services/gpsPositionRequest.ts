export interface GpsFix { lat: number; lng: number; accuracy: number; timestamp: number; isSimulated: false }
export type GpsFailure = 'denied' | 'unavailable' | 'timeout' | 'unsupported';
export const MOB_GPS_OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 };

export function gpsFixFromPosition(position: GeolocationPosition): GpsFix | null {
  const coords = position?.coords;
  if (!coords) return null;
  const { latitude: lat, longitude: lng, accuracy } = coords, timestamp = position.timestamp;
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180
    && Number.isFinite(accuracy) && accuracy >= 0 && Number.isFinite(timestamp) && timestamp > 0
    ? { lat, lng, accuracy, timestamp, isSimulated: false } : null;
}

// Native timeout is not a sample interval. Keep the watcher after transient errors
// so a later valid fix can recover; clearWatch and live guard own its lifetime.
export function watchGpsPosition(options: {
  geolocation: Pick<Geolocation, 'watchPosition' | 'clearWatch'> | undefined;
  success: (fix: GpsFix) => void; failure: (reason: GpsFailure) => void;
  positionOptions?: PositionOptions;
}) {
  let live = true, id: number | undefined;
  const geo = options.geolocation;
  const cancel = () => { live = false; if (id !== undefined) { const old = id; id = undefined; try { geo?.clearWatch(old); } catch { /* Session callbacks are still invalidated. */ } } };
  if (!geo?.watchPosition || !geo.clearWatch) { options.failure('unsupported'); return cancel; }
  try {
    id = geo.watchPosition(position => {
      if (!live) return;
      const fix = gpsFixFromPosition(position);
      if (fix) options.success(fix); else options.failure('unavailable');
    }, error => { if (live) options.failure(error.code === 1 ? 'denied' : error.code === 3 ? 'timeout' : 'unavailable'); }, options.positionOptions ?? MOB_GPS_OPTIONS);
    if (!live && id !== undefined) { geo.clearWatch(id); id = undefined; }
  } catch { if (live) options.failure('unavailable'); }
  return cancel;
}

// Shared by the existing GPS button and MOB. Cancellation invalidates callbacks;
// getCurrentPosition itself has no browser cancellation API.
export function requestGpsPosition(options: {
  geolocation: Pick<Geolocation, 'getCurrentPosition'> | undefined;
  positionOptions: PositionOptions;
  success: (fix: GpsFix) => void;
  failure: (reason: GpsFailure) => void;
  schedule?: (callback: () => void, ms: number) => () => void;
}) {
  let live = true, stop: (() => void) | undefined;
  const cancel = () => { live = false; stop?.(); };
  const fail = (reason: GpsFailure) => { if (live) { cancel(); options.failure(reason); } };
  const schedule = options.schedule ?? ((callback, ms) => { const timer = setTimeout(callback, ms); return () => clearTimeout(timer); });
  if (!options.geolocation) { fail('unsupported'); return cancel; }
  stop = schedule(() => fail('timeout'), options.positionOptions.timeout ?? 10000);
  try {
    options.geolocation.getCurrentPosition(position => {
      if (!live) return;
      const fix = gpsFixFromPosition(position);
      if (!fix) { fail('unavailable'); return; }
      cancel(); options.success(fix);
    }, error => fail(error.code === 1 ? 'denied' : error.code === 3 ? 'timeout' : 'unavailable'), options.positionOptions);
  } catch { fail('unavailable'); }
  return cancel;
}
