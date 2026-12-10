import { CalendarClock, ChevronRight } from 'lucide-react';
import { useFirebaseAuth } from '../../hooks/useFirebaseAuth';
import { useVesselExpiry, useVesselToday } from '../../hooks/useVesselExpiry';
import { expiryColors, managementAlerts, type ExpiryTarget } from '../../services/vesselExpiry';

type OpenVessel = (target?: ExpiryTarget) => void;

function NoticeContent({ onOpen, uid }: { onOpen?: OpenVessel; uid: string | null }) {
  const { data } = useVesselExpiry(uid);
  const today = useVesselToday();
  const alerts = data ? managementAlerts(data, today) : null;
  const { entries, total, counts } = alerts ?? { entries: [], total: 0, counts: { expired: 0, soon: 0, unset: 0, normal: 0 } };
  const status = !alerts ? '조회 실패' : !alerts.itemCount ? '등록된 항목 없음'
    : alerts.engineNeedsReview ? '사용시간 확인 필요' : counts.normal ? '만료 임박 없음' : '';
  return (
    <section aria-label="관리알림" className="bada-notice-bar py-1.5">
      <button type="button" onClick={() => onOpen?.()} className="flex min-h-6 w-full items-center gap-1.5 text-start">
        <CalendarClock aria-hidden="true" size={15} className="shrink-0" />
        <span className="min-w-0 truncate text-sm font-bold">관리알림</span>
        <span className="ml-auto flex shrink-0 items-center gap-1 text-xs">
          {!total && status && <span className={counts.normal && !alerts?.engineNeedsReview ? 'text-green-800' : 'text-slate-600'}>{status}</span>}
          {total > 0 && <>
            <span className="vessel-notice__summary">만료·도래 {counts.expired} · 임박 {counts.soon}</span>
            {total > 2 && <span className="vessel-notice__more-two">외 {total - 2}건</span>}
            {total > 1 && <span className="vessel-notice__more-one">외 {total - 1}건</span>}
          </>}
          {counts.unset > 0 && <span className="text-slate-600">미설정 {counts.unset}건</span>}
          <ChevronRight aria-hidden="true" size={14} className="shrink-0 text-slate-500" />
        </span>
      </button>
      {total > 0 && <ul className="vessel-notice__items mt-0.5 border-t border-slate-200 pt-0.5">
        {entries.map(({ item, status }) => (
          <li key={item.id}>
            <button type="button" className="flex min-h-6 w-full items-center justify-between gap-2 text-start text-xs"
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
    </section>
  );
}

export function VesselNotice({ onOpen }: { onOpen?: OpenVessel }) {
  const auth = useFirebaseAuth();
  return auth.status === 'loading'
    ? <p role="status" className="bada-notice-bar py-1.5 text-xs">관리알림 불러오는 중…</p>
    : <NoticeContent key={auth.user?.uid ?? 'local'} uid={auth.user?.uid ?? null} onOpen={onOpen} />;
}
