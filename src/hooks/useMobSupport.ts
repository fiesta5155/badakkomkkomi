import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { createMobSupport } from '../services/mobSupport.ts';
import { MOB_GPS_OPTIONS, requestGpsPosition, watchGpsPosition, type GpsFix } from '../services/gpsPositionRequest.ts';

export function useMobSupport(options: { inNotebook: boolean; beforeRequest: () => void; onLocation: (fix: GpsFix, center: boolean) => void }) {
  const [controller] = useState(() => createMobSupport({ requestGps: (success, failure) => {
    options.beforeRequest();
    return requestGpsPosition({ geolocation: typeof navigator === 'undefined' ? undefined : navigator.geolocation,
      positionOptions: MOB_GPS_OPTIONS, success, failure });
  }, watchGps: (success, failure) => watchGpsPosition({
    geolocation: typeof navigator === 'undefined' ? undefined : navigator.geolocation, success, failure,
  }) }));
  useLayoutEffect(() => {
    controller.setOnLocation(options.onLocation);
    if (!options.inNotebook) controller.leaveNotebook();
  }, [controller, options.inNotebook, options.onLocation]);
  useEffect(() => () => controller.end(), [controller]);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  useEffect(() => {
    if (state.phase !== 'active') return;
    const resume = () => controller.setBackground(document.visibilityState === 'hidden');
    controller.setBackground(document.visibilityState === 'hidden', false);
    document.addEventListener('visibilitychange', resume); window.addEventListener('pageshow', resume);
    return () => { document.removeEventListener('visibilitychange', resume); window.removeEventListener('pageshow', resume); };
  }, [controller, state.phase]);
  return { ...state, press: controller.press, end: controller.end, cancelArming: controller.cancelArming, startPosition: controller.startPosition,
    selectPosition: controller.selectPosition, cancelPosition: controller.cancelPosition, confirmPosition: controller.confirmPosition, refreshGps: controller.refreshGps };
}
