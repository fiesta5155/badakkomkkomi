import { ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { useFirebaseAuth } from '../../hooks/useFirebaseAuth';
import { useVesselExpiry, useVesselToday } from '../../hooks/useVesselExpiry';
import { expiryColors, managementAlerts, type ExpiryTarget } from '../../services/vesselExpiry';

type OpenVessel = (target?: ExpiryTarget) => void;
const noticeBar = 'bada-notice-bar relative flex min-h-12 items-center gap-2';

function ManagementCalendarIcon() {
  return <svg viewBox="0 0 24 24" width="24" height="24" className="shrink-0" aria-hidden="true" focusable="false">
    <rect x="1.5" y="3.5" width="17.5" height="17.5" rx="4" fill="#348bc8" />
    <rect x="1.5" y="3" width="17.5" height="16.5" rx="4" fill="#d9f2ff" />
    <path d="M5.5 3h9.5a4 4 0 0 1 4 4v2.5H1.5V7a4 4 0 0 1 4-4Z" fill="#55b5f4" />
    <path d="M4.5 5h11" stroke="#9bdeff" strokeWidth="1.25" strokeLinecap="round" />
    <path d="M6.5 2v4m7.5-4v4" stroke="#286a9c" strokeWidth="2" strokeLinecap="round" />
    <rect x="5" y="11" width="3" height="3" rx=".75" fill="#6fbcec" />
    <rect x="9.5" y="11" width="3" height="3" rx=".75" fill="#6fbcec" />
    <rect x="5" y="15.5" width="3" height="2" rx=".75" fill="#9cd7f7" />
    <circle cx="17.7" cy="17.8" r="5.5" fill="#d38c26" />
    <circle cx="17.7" cy="17.15" r="5.5" fill="#ffce59" />
    <circle cx="17.7" cy="17.15" r="3.9" fill="#fff0ad" />
    <path d="M17.7 14.9v2.25l1.5 1.05" fill="none" stroke="#805621" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

function NoticeContent({ onOpen, uid }: { onOpen?: OpenVessel; uid: string | null }) {
  const { data } = useVesselExpiry(uid);
  const statusId = useId();
  const today = useVesselToday();
  const alerts = data ? managementAlerts(data, today) : null;
  const { entries, total, counts } = alerts ?? { entries: [], total: 0, counts: { expired: 0, soon: 0, unset: 0, normal: 0 } };
  const status = !alerts ? '조회 실패' : !alerts.itemCount ? '등록된 항목 없음'
    : alerts.engineNeedsReview ? '사용시간 확인 필요' : counts.normal ? '만료 임박 없음' : '';
  return (
    <section aria-label="관리알림" className={noticeBar}>
      <button type="button" aria-label="관리알림 열기" aria-describedby={statusId} onClick={() => onOpen?.()}
        className="absolute inset-0 flex items-center justify-between rounded-[inherit] px-3">
        <ManagementCalendarIcon />
        <span className="grid w-9 shrink-0 place-items-center"><ChevronRight aria-hidden="true" size={16} className="text-slate-500" /></span>
      </button>
      <div className="pointer-events-none relative ml-8 mr-11 min-w-0 flex-1 py-0.5">
        <div id={statusId} className="flex flex-wrap justify-end gap-x-1 text-xs">
          {!total && status && <span className={counts.normal && !alerts?.engineNeedsReview ? 'text-green-800' : 'text-slate-600'}>{status}</span>}
          {total > 0 && <>
            <span className="vessel-notice__summary">만료·도래 {counts.expired} · 임박 {counts.soon}</span>
            {total > 2 && <span className="vessel-notice__more-two">외 {total - 2}건</span>}
            {total > 1 && <span className="vessel-notice__more-one">외 {total - 1}건</span>}
          </>}
          {counts.unset > 0 && <span className="text-slate-600">미설정 {counts.unset}건</span>}
        </div>
        {total > 0 && <ul className="vessel-notice__items">
          {entries.map(({ item, status }) => (
            <li key={item.id}>
              <button type="button" className="pointer-events-auto flex min-h-6 w-full items-center justify-between gap-2 text-start text-xs"
                onClick={() => onOpen?.(item.target)}>
                <span className="flex min-w-0 gap-1">
                  <span className="truncate">{item.prefix} · {item.name}</span>
                  {!!item.more && <span className="shrink-0 text-slate-600">외 {item.more}건</span>}
                </span>
                <span className={`shrink-0 font-bold tabular-nums ${expiryColors[status.tone]}`}>{status.label}</span>
              </button>
            </li>
          ))}
        </ul>}
      </div>
    </section>
  );
}

export function VesselNotice({ onOpen }: { onOpen?: OpenVessel }) {
  const auth = useFirebaseAuth();
  return auth.status === 'loading'
    ? <p role="status" className={noticeBar + ' text-xs'}><ManagementCalendarIcon />관리알림 불러오는 중…</p>
    : <NoticeContent key={auth.user?.uid ?? 'local'} uid={auth.user?.uid ?? null} onOpen={onOpen} />;
}
