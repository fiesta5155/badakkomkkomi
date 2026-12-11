import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { emptyVesselData, koreaToday, parseMaintenancePreference, parseVesselData, parseVesselManagementView, type MaintenanceSelection, type VesselData, type VesselManagementView } from '../services/vesselExpiry.ts';

const eventName = 'bada-vessel-expiry-change';
export const vesselStorageKey = (uid: string | null) => 'bada_vessel_expiry_v1:' + (uid ? 'user:' + uid : 'local');
export const vesselMaintenancePreferenceKey = (uid: string | null) => vesselStorageKey(uid) + ':maintenance-selection';

export function useVesselManagementView(uid: string | null) {
  const key = vesselStorageKey(uid) + ':management-view';
  const [view, setView] = useState(() => {
    try { return parseVesselManagementView(localStorage.getItem(key)); }
    catch { return parseVesselManagementView(null); }
  });
  function remember(changes: Partial<VesselManagementView>) {
    const next = { ...view, ...changes };
    setView(next);
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch { /* Keep the selection in this session. */ }
  }
  return { view, remember };
}

function subscribe(key: string, notify: () => void) {
  const local = (event: Event) => { if ((event as CustomEvent<string>).detail === key) notify(); };
  const external = (event: StorageEvent) => { if (event.key === key || event.key === null) notify(); };
  const visible = () => { if (document.visibilityState === 'visible') notify(); };
  window.addEventListener(eventName, local);
  window.addEventListener('storage', external);
  window.addEventListener('pageshow', notify);
  document.addEventListener('visibilitychange', visible);
  return () => {
    window.removeEventListener(eventName, local);
    window.removeEventListener('storage', external);
    window.removeEventListener('pageshow', notify);
    document.removeEventListener('visibilitychange', visible);
  };
}

const unavailable = Symbol('vessel storage unavailable');
export function useVesselExpiry(uid: string | null) {
  const key = vesselStorageKey(uid);
  const source = useMemo(() => ({
    subscribe: (notify: () => void) => subscribe(key, notify),
    read: () => {
      try { return localStorage.getItem(key); }
      catch { return unavailable; }
    },
    write(update: (current: VesselData) => VesselData) {
      const raw = localStorage.getItem(key);
      const current = raw === null ? emptyVesselData() : parseVesselData(JSON.parse(raw));
      const next = parseVesselData(update(current));
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(eventName, { detail: key }));
    },
  }), [key]);
  const raw = useSyncExternalStore(source.subscribe, source.read);
  const data = useMemo(() => {
    if (raw === unavailable) return null;
    try { return raw === null ? emptyVesselData() : parseVesselData(JSON.parse(raw)); }
    catch { return null; }
  }, [raw]);
  return { data, write: source.write };
}

export function useVesselMaintenancePreference(uid: string | null) {
  const key = vesselMaintenancePreferenceKey(uid);
  const source = useMemo(() => ({
    subscribe: (notify: () => void) => subscribe(key, notify),
    read: () => {
      try { return localStorage.getItem(key); }
      catch { return null; }
    },
    save(selection: MaintenanceSelection) {
      localStorage.setItem(key, JSON.stringify(selection));
      window.dispatchEvent(new CustomEvent(eventName, { detail: key }));
    },
  }), [key]);
  const raw = useSyncExternalStore(source.subscribe, source.read);
  return { preference: parseMaintenancePreference(raw), save: source.save };
}

export function useVesselToday() {
  const [today, setToday] = useState(() => koreaToday());
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const next = koreaToday();
      setToday(next);
      window.clearTimeout(timer);
      const midnight = Date.parse(next + 'T00:00:00+09:00') + 86_400_000;
      timer = window.setTimeout(tick, Math.max(1, midnight - Date.now() + 25));
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('pageshow', tick);
    };
  }, []);
  return today;
}
