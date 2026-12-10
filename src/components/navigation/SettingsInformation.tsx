import { useEffect, useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { APP_VERSION, APP_VERSION_DISPLAY } from '../../config/appVersion';
import { APP_INFORMATION_LICENSES, APP_INFORMATION_SOURCES, buildSourceCitationCopyText, type SourceCategoryKey } from '../../config/dataSources';
import { secondary } from './ExpiryControls';

const guides = [
  {
    id: 'notebook', title: '꼬미의 바다수첩', icon: 'icon_notebook_map_final.png',
    summary: '지도에서 현장정보를 찾고 해양 현장업무를 기록합니다.',
    details: [
      ['지도·접안정보', '항·포구 명칭, 갯바위 접안정보와 보호구역·관제구역 레이어를 확인할 수 있습니다.'],
      ['현장제보·상괭이 관찰', '현장 위치와 사진을 담아 제보할 수 있으며, 상괭이 관찰 위치와 내용을 기기에 기록할 수 있습니다.'],
      ['행위허가', '직원이 공유한 허가구역과 허가기간을 지도에서 확인할 수 있습니다.'],
      ['수색지원·비상연락망', '수색구역을 계획하고 GPS 항적·수행구역을 기록하며 일부 수색이력을 직원과 공유할 수 있습니다. MOB는 해상 추락 위치를 표시하고, 사이렌 모양 버튼은 비상연락망을 엽니다.'],
      ['외부 레이어', 'GeoPackage, Shapefile, KML, GeoJSON 등 공간 자료를 등록하여 지도에 겹쳐 볼 수 있습니다.'],
    ],
  },
  {
    id: 'navigation', title: '바닷길 콕콕', icon: 'icon_navigation_clock_final.png',
    summary: '항로의 거리와 예상시간을 계산하고 해양기상을 확인합니다.',
    details: [
      ['시간계산', '지도에서 출발·경유·도착 지점을 찍고 선속을 입력하면 직선거리와 예상시간을 확인할 수 있습니다. 육지와 교차하면 경고를 표시합니다.'],
      ['날씨콕콕', '해상 풍속과 파고 예보를 확인합니다. 예보를 불러오지 못하면 미확인으로 표시합니다.'],
    ],
  },
  {
    id: 'calendar', title: '꼬미의 달력', icon: 'icon_calendar_boat_final.png',
    summary: '선박별 운항일정과 직원 메모를 공유하고 물때를 확인합니다.',
    details: [
      ['운항일정·직원 메모', 'Google 로그인과 실명 확인 후 선박별 운항 상태와 날짜별 메모를 직원과 공유할 수 있습니다.'],
      ['조석·기상정보', '달력에서 물때를 보고 날짜를 눌러 통영·고현항 고·저조와 제공되는 날씨·파고를 확인할 수 있습니다.'],
    ],
  },
  {
    id: 'helm', title: '꼬미의 조타실', icon: 'icon_settings_helm_final.png',
    summary: 'TBM을 작성하고 선박·선원 관리기한과 앱 설정을 관리합니다.',
    details: [
      ['TBM', '단계별로 작업내용, 위험요인, 조치사항과 참석자를 작성하고 개별 서명과 사진을 추가합니다. 작성 중에는 임시저장되고, 저장한 기록은 PDF로 반출할 수 있습니다.'],
      ['선박·선원 유효기간', '선박 장비와 선원 교육·건강진단·면허의 기한을 입력하고 갱신 이력을 관리합니다. 메인 화면의 만료·임박 알림을 누르면 해당 기록이 열립니다.'],
      ['101호 주기관 정비', '종이 기록에서 합산한 사용시간을 일괄 반영하고, 정비한 항목만 따로 등록합니다. 정비 잔여시간과 이력을 확인할 수 있습니다.'],
      ['프리셋 관리', 'TBM 안전사항과 선박·선원 관리항목 프리셋을 각각 관리할 수 있습니다. 선박·선원 프리셋은 전체 목록을 복사할 수 있습니다.'],
      ['정비·관리 메모', '101호·103호별 이상사항과 참고사항을 기록하고, 최초 확인사진과 조치 결과·사진을 함께 보관할 수 있습니다.'],
      ['계정·환경설정', 'Google 로그인과 실명, 기상 판정 기준 및 앱 설치 안내를 관리합니다.'],
    ],
  },
] as const;

const sourceLinkClass = 'inline-flex min-h-11 items-center py-1 text-[#173552] underline underline-offset-2';

function GuideDisclosure({ title, icon, summary, open, onToggle, children }: {
  title: string; icon?: string; summary?: string; open: boolean; onToggle: () => void; children: ReactNode;
}) {
  const id = useId();
  return <div className="border-b border-slate-200">
    <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle}
      className="flex min-h-11 w-full items-center gap-3 py-2.5 text-start">
      {icon && <img src={import.meta.env.BASE_URL + 'images/brand/' + icon} alt="" className="h-11 w-11 shrink-0 object-contain" />}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">{title}</span>
        {summary && <span className="mt-0.5 block text-sm font-normal text-slate-600">{summary}</span>}
      </span>
      <ChevronDown size={16} aria-hidden="true" className={open ? 'shrink-0 rotate-180' : 'shrink-0'} />
    </button>
    <div id={id} hidden={!open} className="space-y-2 pb-3 text-sm leading-relaxed text-slate-600">{children}</div>
  </div>;
}

function UsageGuide() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const toggle = (key: string) => setExpanded(current => current === key ? null : key);
  return <section aria-label="이용안내" className="[word-break:keep-all]">
    {guides.map(guide => <GuideDisclosure key={guide.id} title={guide.title} icon={guide.icon} summary={guide.summary}
      open={expanded === guide.id} onToggle={() => toggle(guide.id)}>
      <dl className="space-y-2">
        {guide.details.map(([label, text]) => <div key={label}>
          <dt className="font-semibold text-[#173552]">{label}</dt><dd>{text}</dd>
        </div>)}
      </dl>
    </GuideDisclosure>)}
    <div className="mt-3">
      <GuideDisclosure title="항행경보 안내" open={expanded === 'warnings'} onToggle={() => toggle('warnings')}>
        <p>국립해양조사원 공식 자료를 한국시간 어제·오늘·내일 기준으로 조회합니다. 매시간 23분 수집이 예정되어 있으며, 수집이나 게시가 늦어질 수 있습니다.</p>
        <p>바다수첩의 항행경보 목록을 열거나 지도에서 항행경보를 켜면 게시된 자료를 불러옵니다. 마지막 정상 수집 시각과 지연·실패 표시를 확인하세요.</p>
        <p>상설·취소 경보의 처리 및 모든 유효 경보의 포함 여부는 보장되지 않습니다. 운항 전 공식 경보 원문과 현장 상황을 확인하세요.</p>
        <a href="https://www.khoa.go.kr/nwb/mainPage.do?lang=ko" target="_blank" rel="noopener noreferrer" className={sourceLinkClass}>국립해양조사원 항행경보 원문 (새 창)</a>
      </GuideDisclosure>
      <GuideDisclosure title="오프라인 이용" open={expanded === 'offline'} onToggle={() => toggle('offline')}>
        <p>앱과 필요한 자료를 미리 내려받은 기기에서는 내장 항·포구 명칭과 보호구역 조회, 직선거리·예상시간 계산, 상괭이 기록, TBM과 선박·선원 유효기간 관리를 이용할 수 있습니다.</p>
        <p>로그인·실명 변경, 직원 공유 자료 조회·저장, 최신 기상·항행경보 조회와 새 배경지도·로드뷰에는 인터넷 연결이 필요합니다. 일부 날짜 상세 정보는 마지막으로 받은 자료가 표시될 수 있으므로 날짜와 갱신 상태를 확인하세요.</p>
      </GuideDisclosure>
      <GuideDisclosure title="데이터 저장 및 백업" open={expanded === 'data'} onToggle={() => toggle('data')}>
        <p><strong className="text-[#173552]">현재 기기에 저장</strong> · TBM(임시저장·서명·사진 포함), 선박·선원 유효기간, 주기관 정비, 정비·관리 메모와 사진, 상괭이 관찰, 등록한 외부 레이어, 수색계획·GPS 항적 등입니다. 다른 기기로 자동 이동하지 않습니다.</p>
        <p><strong className="text-[#173552]">직원 간 공유</strong> · 달력 운항일정·메모, 행위허가, 공유 대상으로 게시한 수색이력 등이 해당합니다. 자신의 로컬 수색 자료 전체가 자동으로 공유되지는 않습니다.</p>
        <p>기기를 바꾸거나 브라우저·앱 데이터를 삭제하기 전에 TBM과 선박·선원 관리의 ZIP 백업을 별도로 보관하세요. TBM PDF는 열람·제출용 반출 파일이며, 기록을 복원할 때는 ZIP 백업을 사용합니다. 필요한 수색지원 자료도 반출해 보관하세요.</p>
      </GuideDisclosure>
    </div>
    <p className="mt-3 text-xs leading-relaxed text-slate-600">항로·수심·위험정보와 기상예보는 참고용입니다. 직선 항로는 육지를 가로지를 수 있습니다. 출항 전 공식 전자해도·수로고시·해상특보와 현장 상황을 확인하세요.</p>
  </section>;
}

export function SettingsInformation({ screen, focusSourceId }: { screen: 'guide' | 'sources'; focusSourceId?: SourceCategoryKey | null }) {
  const [copyMessage, setCopyMessage] = useState('');
  const focusEntry = APP_INFORMATION_SOURCES.find(source => focusSourceId && source.categories?.includes(focusSourceId));
  useEffect(() => {
    if (screen !== 'sources' || !focusEntry) return;
    const frame = requestAnimationFrame(() => {
      const item = document.getElementById(`helm-source-${focusEntry.id}`);
      item?.scrollIntoView({ block: 'nearest' });
      item?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [screen, focusEntry]);
  const copySources = async () => {
    try {
      await navigator.clipboard.writeText(buildSourceCitationCopyText(APP_VERSION_DISPLAY));
      setCopyMessage('출처를 복사했습니다.');
    } catch {
      setCopyMessage('자동 복사를 사용할 수 없습니다. 화면의 출처를 선택해 복사해 주세요.');
    }
  };
  if (screen === 'guide') return <UsageGuide />;
  return <section aria-label="앱 정보" className="space-y-4 text-sm leading-relaxed [word-break:keep-all]">
    <div className="flex items-center gap-3">
      <img src={import.meta.env.BASE_URL + 'images/brand/kkomi_official_basic.png'} alt="" className="h-14 w-14 shrink-0 object-contain" />
      <div>
        <h3 className="font-bold">바다꼼꼬미 <span className="ml-1 text-xs font-normal text-slate-600">v{APP_VERSION}</span></h3>
        <p className="mt-1 text-slate-600">한려해상국립공원 해양 현장업무를 돕는 직원용 앱입니다.</p>
      </div>
    </div>
    <div className="border-t border-slate-200 pt-3">
      <h3 className="font-bold">데이터 출처</h3>
      <dl className="mt-2 divide-y divide-slate-200">
        {APP_INFORMATION_SOURCES.map(source => <div key={source.id} id={`helm-source-${source.id}`} tabIndex={-1}
          className="py-2 focus-visible:outline-2 focus-visible:outline-offset-2">
          <dt className="font-semibold">{source.title}</dt>
          <dd className="text-slate-600">{source.detail}
            {source.link && <div><a href={source.link.url} target="_blank" rel="noopener noreferrer" className={sourceLinkClass}>{source.link.text}</a></div>}
          </dd>
        </div>)}
      </dl>
    </div>
    <div className="border-t border-slate-200 pt-3">
      <h3 className="font-bold">오픈소스 및 라이선스</h3>
      <ul className="mt-1 space-y-1 text-slate-600">
        {APP_INFORMATION_LICENSES.map(line => <li key={line}>{line}</li>)}
      </ul>
      <a href={import.meta.env.BASE_URL + 'fonts/NanumGothic-OFL.txt'} className={sourceLinkClass}>나눔고딕 저작권 및 라이선스 원문</a>
    </div>
    <button type="button" onClick={() => void copySources()} className={secondary}>출처 요약 복사</button>
    {copyMessage && <p role="status" className="text-xs text-slate-600">{copyMessage}</p>}
  </section>;
}
