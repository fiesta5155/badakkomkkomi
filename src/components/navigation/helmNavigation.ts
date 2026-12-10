import type { SourceCategoryKey } from '../../config/dataSources';
import type { ExpiryTarget } from '../../services/vesselExpiry';

export type SettingsInitialSection = 'main' | 'thresholds' | 'guide' | 'sources' | 'vessel';
export type VesselPage = 'vessel' | 'vesselExpiry' | 'vesselMemo' | 'vesselPresets' | 'crewPresets' | 'crewRoster';
export type HelmPage = SettingsInitialSection | VesselPage | 'account' | 'tbm';
export type HelmLaunch = { section: SettingsInitialSection; source?: SourceCategoryKey; target?: ExpiryTarget };
export type HelmEntry = { session: string; page: HelmPage; depth: number };

export const vesselPageTitles: Record<VesselPage, string> = {
  vessel: '선박관리', vesselExpiry: '유효기간 관리', vesselMemo: '정비·관리 메모',
  vesselPresets: '선박 프리셋 관리', crewPresets: '선원 프리셋 관리', crewRoster: '선원 명부 관리',
};

export function isVesselPage(page: HelmPage): page is VesselPage {
  return Object.hasOwn(vesselPageTitles, page);
}

export const isHelmGuidePage = (page: HelmPage): page is 'guide' | 'sources' => page === 'guide' || page === 'sources';

export function helmLaunchPages(launch: HelmLaunch): HelmPage[] {
  if (launch.section === 'main') return ['main'];
  if (launch.section === 'vessel') return ['main', 'vessel', 'vesselExpiry'];
  return ['main', launch.section];
}

export function helmEntry(state: unknown, session: string): HelmEntry | null {
  const entry = (state as { badaHelm?: HelmEntry } | null)?.badaHelm;
  return entry?.session === session && Number.isInteger(entry.depth) && entry.depth > 0 &&
    (isVesselPage(entry.page) || ['main', 'thresholds', 'guide', 'sources', 'account', 'tbm'].includes(entry.page))
    ? entry : null;
}
