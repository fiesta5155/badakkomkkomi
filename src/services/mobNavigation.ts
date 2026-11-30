export const MOB_GPS_STALE_MS = 30000;
// Display warning only; not an operational/safety limit and independent of age.
export const MOB_LOW_ACCURACY_METERS = 50;
type Coordinate = { lat: number; lng: number };
export function validMobCoordinate(p: Coordinate | null | undefined): p is Coordinate {
  return !!p && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lng) && Math.abs(p.lng) <= 180;
}
export function calculateMobNavigation(from: Coordinate | null | undefined, to: Coordinate | null | undefined) {
  if (!validMobCoordinate(from) || !validMobCoordinate(to)) return null;
  const radians = Math.PI / 180, phi1 = from.lat * radians, phi2 = to.lat * radians;
  const dPhi = phi2 - phi1, dLambda = ((to.lng - from.lng + 540) % 360 - 180) * radians;
  const a = Math.max(0, Math.min(1, Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2));
  const meters = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // Coincident poles / +/-180 aliases can differ by floating-point roundoff.
  if (meters < 1e-6) return { distanceNm: 0, bearingDegrees: null };
  const y = Math.sin(dLambda) * Math.cos(phi2), x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const bearingDegrees = Math.hypot(x,y) < 1e-15 ? null : (Math.atan2(y,x) / radians + 360) % 360;
  return { distanceNm: meters / 1852, bearingDegrees };
}
export function formatMobBearing(bearing: number | null) {
  return bearing === null || !Number.isFinite(bearing) ? '—' : `${String(((Math.round(bearing) % 360) + 360) % 360).padStart(3,'0')}° T`;
}
