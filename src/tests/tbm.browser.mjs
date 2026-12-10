import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';

const origin = process.env.QA_ORIGIN ?? 'http://127.0.0.1:5199';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const source = await (await fetch(origin + '/src/main.tsx')).text();
const react = source.match(/["']([^"']*\/react\.js[^"']*)["']/)?.[1];
const dom = source.match(/["']([^"']*\/react-dom_client\.js[^"']*)["']/)?.[1];
assert.ok(react && dom);
const fixture = `
import React from '${react}';import ReactDOM from '${dom}';
import '/src/index.css';
import {WeatherThresholdSettings} from '/src/components/navigation/WeatherThresholdSettings.tsx';
import {RealNameDialog} from '/src/components/auth/RealNameDialog.tsx';
import {FirebaseAuthContext} from '/src/hooks/useFirebaseAuth.ts';
function Harness() {
  const [user,setUser]=React.useState(null), [editingName,edit]=React.useState(false);
  const [name,setName]=React.useState('범진');
  const auth={status:user?'ready':'signed-out',user,profile:user?{realName:name}:null,busy:false,editingName,error:'',
    login:async()=>setUser({uid:'fixture-user'}),logout:async()=>setUser(null),editName:()=>edit(true),
    cancelEditName:()=>edit(false),saveName:async value=>{setName(value);edit(false);return true;},retryProfile:async()=>{}};
  return React.createElement(FirebaseAuthContext.Provider,{value:auth},
    React.createElement(WeatherThresholdSettings,{isOpen:true,isStandalone:new URLSearchParams(location.search).has('standalone'),
      canInstall:false,onInstall:async()=>{},onClose:()=>{},onSave:()=>true,thresholds:{windKnot:{good:14,moderate:20},waveMeter:{good:1,moderate:1.8}}}),
    React.createElement(RealNameDialog));
}
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(Harness));
`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true, serviceWorkers: 'block' });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.fallback() : route.abort());
  await page.route('**/src/main.tsx*', route => route.fulfill({ contentType: 'application/javascript', body: fixture }));
  await page.goto(origin, { waitUntil: 'commit', timeout: 45000 });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const heading = (name) => page.getByRole('heading', { name, exact: true });
  await heading('꼬미의 조타실').waitFor();
  assert.ok(await page.getByRole('button', { name: /선박관리/ }).isEnabled());
  await button('앱 내려받기').click();
  await page.locator('#settings-install-guide li').first().waitFor();
  await button('앱 내려받기').click();
  await button('환경설정').click();
  await heading('환경설정').waitFor();
  await heading('기상 기준 설정').waitFor();
  await button('기상 기준 저장').waitFor();
  assert.equal(await button('앱 정보').count(), 0);
  await button('뒤로').click();
  await heading('꼬미의 조타실').waitFor();
  await button('앱 안내').click();
  await heading('앱 안내').waitFor();
  assert.equal(await button('이용안내').getAttribute('aria-pressed'), 'true');
  await button('앱 정보').click();
  await heading('데이터 출처').waitFor();
  await button('이용안내').click();
  await button('뒤로').click();
  await page.getByRole('button', { name: /Google 계정으로 시작하기/ }).click();
  await button('로그아웃').waitFor();
  await button('이름 변경').click();
  await page.getByRole('dialog').last().getByRole('textbox').fill('꼬미');
  await page.getByRole('dialog').last().getByRole('button', { name: /저장|등록/ }).click();
  await button('뒤로').click();
  await page.getByRole('button', { name: /꼬미/ }).click();
  await button('로그아웃').click();
  await button('뒤로').click();

  await page.getByRole('button', { name: /TBM 작업 전/ }).click();
  await button('국립공원103호').click();
  await button('TBM 작성하기').click();
  await page.getByLabel('작업 유형', { exact: true }).selectOption('default-0');
  await page.getByLabel('작업내용', { exact: true }).fill('갑판 안전 점검 및 해상순찰');
  await page.getByLabel('주요 위험요인', { exact: true }).fill('미끄럼 위험 확인\n'.repeat(120));
  await page.getByLabel('참석자', { exact: true }).fill('홍길동 김안전');
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 480;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#00846c'; ctx.fillRect(0, 0, 640, 480);
    ctx.fillStyle = 'white'; ctx.fillRect(20, 20, 140, 80);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  await page.getByLabel('사진 선택', { exact: true }).setInputFiles([1, 2].map(i => ({ name: 'photo' + i + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') })));
  await page.getByLabel('사진 1 부제').fill('출항 전 안전회의');
  await page.getByLabel('사진 2 부제').fill('갑판 점검');
  await button('목록').click();
  await page.reload({ waitUntil: 'commit', timeout: 45000 });
  await page.getByRole('button', { name: /TBM 작업 전/ }).click();
  await button('작성 이어가기').click();
  assert.equal(await page.getByLabel('사진 2 부제').inputValue(), '갑판 점검');
  assert.equal(await page.getByLabel('작업내용', { exact: true }).inputValue(), '갑판 안전 점검 및 해상순찰');
  await button('기록 저장').click();
  await page.getByText('실시 기록 1건', { exact: true }).waitFor();
  await button('수정').click();
  await page.getByLabel('작업내용', { exact: true }).fill('수정된 갑판 안전 점검');
  await button('기록 저장').click();
  await page.getByText('수정된 갑판 안전 점검', { exact: true }).waitFor();
  await button('프리셋 관리').click();
  await page.getByText('해상순찰', { exact: true }).click();
  await page.getByRole('textbox', { name: '안전사항 1', exact: true }).fill('새 프리셋 항목');
  await button('프리셋 저장').click();
  await page.getByText('출항 전 기상과 운항 구역의 위험요인을 함께 확인한다.', { exact: true }).waitFor();
  await button('국립공원101호').click();
  await page.getByText('실시 기록 0건', { exact: true }).waitFor();
  await button('국립공원103호').click();
  await page.getByText('실시 기록 1건', { exact: true }).waitFor();

  const pdf = page.waitForEvent('download');
  await button('PDF 반출').click();
  const file = await pdf;
  await mkdir('.dev/qa/tbm', { recursive: true });
  await file.saveAs('.dev/qa/tbm/report.pdf');
  await page.getByText('백업·복원', { exact: true }).click();
  const zip = page.waitForEvent('download');
  await button('기록 백업').click();
  const backup = await zip;
  await backup.saveAs('.dev/qa/tbm/backup.zip');
  page.once('dialog', dialog => dialog.accept());
  await button('삭제').click();
  await page.getByText('실시 기록 0건', { exact: true }).waitFor();
  await page.getByLabel('기록 복원', { exact: true }).setInputFiles('.dev/qa/tbm/backup.zip');
  await page.getByText('실시 기록 1건', { exact: true }).waitFor();
  await page.getByLabel('기록 복원', { exact: true }).setInputFiles('.dev/qa/tbm/backup.zip');
  await page.getByText('0건을 복원했습니다. 기존 기록은 유지했습니다.', { exact: true }).waitFor();
  await page.getByAltText('출항 전 안전회의').waitFor();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.locator('#threshold-settings-title').evaluate(el => {
      const scroller = el.closest('main').querySelector('.helm-page__scroll');
      return scroller.scrollWidth <= scroller.clientWidth;
    }), true);
  }
  await page.goto(origin + '/?standalone', { waitUntil: 'commit', timeout: 45000 });
  await heading('꼬미의 조타실').waitFor();
  assert.equal(await button('앱 내려받기').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS helm navigation, simulated account actions, install guidance, TBM draft/reload, vessel isolation, preset snapshot, photo/PDF, delete/ZIP restore and responsive widths');
} finally { await browser.close(); }
