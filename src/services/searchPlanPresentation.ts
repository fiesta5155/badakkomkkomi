import type {SearchCoordinate, SearchPlan} from './searchAreaGeometry.ts';

export const formatSearchCoordinate = ({lat, lng}: SearchCoordinate) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
export const formatSearchAreaSize = ({widthM, heightM}: Pick<SearchPlan, 'widthM' | 'heightM'>) =>
  `${(widthM / 1852).toFixed(2)} × ${(heightM / 1852).toFixed(2)} NM`;
export const formatSearchDistance = (distanceNm: number) =>
  `${distanceNm < 0.01 ? '<0.01' : distanceNm.toFixed(2)} NM`;
