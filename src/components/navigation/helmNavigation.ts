import type { SourceCategoryKey } from '../../config/dataSources';
import type { ExpiryTarget } from '../../services/vesselExpiry';

export type SettingsInitialSection = 'main' | 'thresholds' | 'guide' | 'sources' | 'vessel';
export type MemoSubpage = 'vesselMemoDetail' | 'vesselMemoEdit' | 'vesselMemoAction';
export type VesselPage = 'vessel' | 'vesselExpiry' | 'vesselMaintenance' | 'engineMaintenance' | 'vesselMemo' | MemoSubpage | 'vesselPresets' | 'crewPresets' | 'crewRoster';
export type HelmPage = SettingsInitialSection | VesselPage | 'account' | 'tbm';
export type HelmLaunch = { section: SettingsInitialSection; source?: SourceCategoryKey; target?: ExpiryTarget; fromManagementNotice?: boolean };
export type HelmEntry = { session: string; page: HelmPage; depth: number };

export const vesselPageTitles: Record<VesselPage, string> = {
  vessel: '선박관리', vesselExpiry: '유효기간 관리', vesselMemo: '정비·관리 메모',
  vesselMaintenance: '정비관리', engineMaintenance: '주기관 정비',
  vesselMemoDetail: '메모 상세', vesselMemoEdit: '정비·관리 메모 작성', vesselMemoAction: '조치 결과',
  vesselPresets: '선박 프리셋 관리', crewPresets: '선원 프리셋 관리', crewRoster: '선원 명부 관리',
};

export function isVesselPage(page: HelmPage): page is VesselPage {
  return Object.hasOwn(vesselPageTitles, page);
}

export function isMemoSubpage(page: HelmPage): page is MemoSubpage {
  return page === 'vesselMemoDetail' || page === 'vesselMemoEdit' || page === 'vesselMemoAction';
}

export const isHelmGuidePage = (page: HelmPage): page is 'guide' | 'sources' => page === 'guide' || page === 'sources';

export function helmLaunchPages(launch: HelmLaunch): HelmPage[] {
  if (launch.section === 'main') return ['main'];
  if (launch.section === 'vessel') {
    const engine = launch.target && 'engineId' in launch.target;
    if (launch.fromManagementNotice) return [engine ? 'engineMaintenance' : 'vesselExpiry'];
    return engine ? ['main', 'vessel', 'vesselMaintenance', 'engineMaintenance'] : ['main', 'vessel', 'vesselExpiry'];
  }
  return ['main', launch.section];
}

export function replacesHelmPage(from: HelmPage, to: HelmPage) {
  const vesselTabs: readonly HelmPage[] = ['vesselExpiry', 'vesselMaintenance', 'engineMaintenance', 'vesselMemo'];
  return (isHelmGuidePage(from) && isHelmGuidePage(to)) || (vesselTabs.includes(from) && vesselTabs.includes(to));
}

export function helmEntry(state: unknown, session: string): HelmEntry | null {
  const entry = (state as { badaHelm?: HelmEntry } | null)?.badaHelm;
  return entry?.session === session && Number.isInteger(entry.depth) && entry.depth > 0 &&
    (isVesselPage(entry.page) || ['main', 'thresholds', 'guide', 'sources', 'account', 'tbm'].includes(entry.page))
    ? entry : null;
}
