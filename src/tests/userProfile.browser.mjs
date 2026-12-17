import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const origin = process.env.QA_ORIGIN ?? 'http://localhost:5199';
const shots = process.env.QA_PROFILE_SCREENSHOTS;
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE});
if (shots) await mkdir(shots,{recursive:true});

const fixture = `
import React from '/node_modules/.vite/deps/react.js';
import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
import '/src/index.css';
import {AccountPanel} from '/src/components/auth/AccountPanel.tsx';
import {RealNameDialog} from '/src/components/auth/RealNameDialog.tsx';
import {CalendarScreen} from '/src/components/calendar/CalendarScreen.tsx';
import {FirebaseAuthContext} from '/src/hooks/useFirebaseAuth.ts';
const h=React.createElement;
function Harness(){
  const [profile,setProfile]=React.useState({uid:'owner',realName:'범진'});
  const [editing,setEditing]=React.useState(false);
  const [view,setView]=React.useState('account');
  const auth={status:profile?'ready':'needs-name',profile,user:{uid:'owner'},busy:false,error:'',
    editingName:editing,editName:()=>setEditing(true),cancelEditName:()=>setEditing(false),
    saveName:async(realName,officeId)=>{setProfile({uid:'owner',realName,officeId});setEditing(false);},
    logout:async()=>{}};
  return h(FirebaseAuthContext.Provider,{value:auth},view==='calendar'
    ? h(CalendarScreen,{onBackHome:()=>setView('account'),onOpenPermit:()=>{},permitWorkspace:{records:[]}})
    : h('main',{className:'mx-auto max-w-lg space-y-3 bg-white p-4'},h('h1',null,'내 계정'),
      h(AccountPanel,{helm:true}),h('button',{onClick:()=>setView('calendar')},'달력 열기'),
      h('button',{onClick:()=>setProfile(null)},'신규 등록 테스트'),h(RealNameDialog)));
}
ReactDOM.createRoot(document.getElementById('root')).render(h(Harness));
`;
const calendar = `
const date='2026-12-17', timestamp={seconds:1,nanoseconds:0};
const base={schemaVersion:1,date,authorUid:'owner',authorName:'정범진',authorOfficeId:'hallyeo-east',createdAt:timestamp,updatedAt:timestamp,revision:1};
export const subscribeCalendar=(db,vessel,month,next)=>{
  queueMicrotask(()=>next([
    {...base,id:'status_'+date,kind:'planned',content:'오전 해양순찰'},
    {...base,id:'memo_00000000-0000-4000-8000-000000000000',kind:'memo',authorUid:'other',content:'출항 전 갑판 장비 확인'},
    {...base,id:'status_2026-12-18',date:'2026-12-18',kind:'planned',content:'다음 일정',authorName:'남궁하늘바다'},
  ],false));return()=>{};
};
export const subscribeCalendarAdmin=(db,uid,next)=>{queueMicrotask(()=>next(false));return()=>{};};
export const saveSharedEntry=()=>{},deleteSharedEntry=()=>{};
`;
try {
  for(const width of [390,768,1280]){
    const page=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block'});
    await page.clock.setFixedTime(new Date('2026-12-17T12:00:00+09:00'));
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.fallback():route.abort());
    for(const [path,body] of [
      ['main.tsx',fixture],
      ['services/calendarFirestoreService.ts',calendar],
      ['services/firebaseClient.ts',"export const getFirebaseClient=()=>({db:{},auth:{currentUser:{uid:'owner'}}}); export const firebaseConfigurationError='';"],
    ]) await page.route('**/src/'+path+'*',route=>route.fulfill({contentType:'application/javascript',body}));
    const button=name=>page.getByRole('button',{name,exact:true});
    const capture=async label=>{if(shots)await page.screenshot({path:join(shots,width+'px-'+label+'.png'),animations:'disabled'});};
    page.on('pageerror', error=>console.error(error.message));
    page.on('response', response=>{if(response.status()>=400 && response.url().includes('/node_modules/')) console.error(response.status(),response.url());});
    await page.goto(origin);
    await page.getByText(/프로필 수정에서 성명/).waitFor();
    await button('프로필 수정').click();
    const name=page.getByLabel('성명',{exact:true});
    const office=page.getByLabel('소속 사무소',{exact:true});
    assert.equal(await name.inputValue(),'범진');
    assert.equal(await office.inputValue(),'');
    await name.fill('정범진');
    await office.selectOption('hallyeo-east');
    await button('프로필 저장').click();
    await page.getByText('한려해상국립공원동부사무소',{exact:true}).waitFor();
    await capture('내계정');
    await button('신규 등록 테스트').click();
    assert.equal(await name.inputValue(),'');
    await name.fill('남궁민수');
    await office.selectOption('other');
    await button('프로필 저장').click();
    await page.getByText('기타 소속',{exact:true}).waitFor();
    await button('달력 열기').click();
    const date=page.getByRole('button',{name:/2026년 12월 17일.*남궁민수/});
    await date.waitFor();
    assert.equal(await date.getByText('한동').count(),0);
    assert.ok(await date.evaluate(node=>node.scrollWidth<=node.clientWidth));
    await capture('달력');
    await date.click();
    const detail=page.getByRole('region',{name:'날짜별 일정 상세'});
    assert.equal(await detail.getByText('한동',{exact:true}).count(),1);
    assert.equal(await detail.getByText('기타',{exact:true}).count(),1);
    await detail.getByText('남궁민수',{exact:true}).waitFor();
    await detail.getByText('정범진',{exact:true}).waitFor();
    await detail.getByText('출항 전 갑판 장비 확인').waitFor();
    await capture('일정상세와직원메모');
    console.log('PASS',width);
    await page.close();
  }
} finally {await browser.close();}
