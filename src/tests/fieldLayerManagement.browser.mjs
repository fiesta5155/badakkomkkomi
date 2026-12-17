import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {strFromU8,unzipSync} from 'fflate';

const origin=process.env.QA_ORIGIN??'http://localhost:5199';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true});
const name='현장 확인 레이어';

try {
  for(const width of [390,1280]){
    const page=await browser.newPage({viewport:{width,height:844},hasTouch:width===390,
      serviceWorkers:'block',acceptDownloads:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.fallback():route.abort());
    await page.goto(origin+'/?screen=notebook',{waitUntil:'domcontentloaded'});

    const openManagement=async()=>{
      await page.getByRole('button',{name:'레이어',exact:true}).click();
      await page.getByRole('button',{name:'레이어 관리',exact:true}).click();
    };
    const management=page.getByRole('dialog',{name:'레이어 관리',exact:true});
    const card=management.locator('[data-layer-id^="field:"]').filter({hasText:name});
    const exportDialog=page.getByRole('dialog',{name:'자료 반출',exact:true});
    await openManagement();
    const toolbar=management.getByRole('button',{name:'파일 불러오기',exact:true}).locator('..');
    assert.deepEqual(await toolbar.getByRole('button').allTextContents(),['파일 불러오기','자료 반출','레이어 만들기']);
    const sizes=await toolbar.getByRole('button').evaluateAll(buttons=>buttons.map(button=>{
      const bounds=button.getBoundingClientRect();
      return {width:Math.round(bounds.width),height:bounds.height,top:bounds.top,fits:button.scrollWidth<=button.clientWidth};
    }));
    assert.deepEqual(sizes,[sizes[0],sizes[0],sizes[0]]);
    assert.ok(sizes[0].fits&&sizes[0].height>=44);
    await toolbar.getByRole('button',{name:'레이어 만들기',exact:true}).click();
    const create=page.getByRole('dialog',{name:'레이어 만들기',exact:true});
    assert.equal(await create.getByLabel('레이어 이름').inputValue(),'기타 현장기록');
    await create.getByLabel('레이어 이름').fill(name);
    await create.getByLabel('설명').fill('목록에 숨기는 레이어 설명');
    await create.getByRole('button',{name:'저장',exact:true}).click();
    await card.getByText('Point · 0건',{exact:true}).waitFor();
    assert.equal(await card.getByText('목록에 숨기는 레이어 설명').count(),0);
    assert.equal(await card.getByRole('button').count(),4);
    await card.getByRole('button',{name:'스타일·라벨',exact:true}).click();
    assert.equal(await card.getByLabel('설명').inputValue(),'목록에 숨기는 레이어 설명');
    await card.getByRole('button',{name:'별',exact:true}).click();
    await card.getByRole('checkbox',{name:'지점 이름 라벨 표시'}).uncheck();
    await card.getByRole('button',{name:'저장',exact:true}).click();
    await card.getByRole('button',{name:'지점 등록',exact:true}).click();
    const editor=page.getByRole('dialog',{name:'현장 지점 등록·수정'});
    await editor.getByLabel('지점 이름').fill('시료 확인');
    await editor.getByLabel('현장 메모').fill('좌표와 사진 확인');
    await editor.getByRole('button',{name:'지도에서 위치 선택'}).click();
    await page.getByRole('complementary',{name:'현장 지점 위치 선택'}).waitFor();
    await page.locator('.leaflet-container').click();
    const coordinateLine=editor.getByText(/위도·경도 \d+\.\d+, \d+\.\d+/);
    await coordinateLine.waitFor();
    const coordinates=(await coordinateLine.textContent()).match(/\d+\.\d+/g).reverse();
    const photo=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=12;canvas.height=12;
      const context=canvas.getContext('2d');context.fillStyle='#003360';context.fillRect(0,0,12,12);
      return canvas.toDataURL().split(',')[1];
    });
    await editor.getByLabel('사진첩 선택').setInputFiles({name:'현장.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')});
    await editor.getByRole('img',{name:'현장 사진 1'}).waitFor();
    await editor.getByRole('button',{name:'지점 저장'}).click();
    await card.getByText('Point · 1건',{exact:true}).waitFor();
    await card.getByRole('button',{name:'지점 관리',exact:true}).click();
    await card.getByText('사진 1장',{exact:true}).waitFor();
    assert.equal(await card.evaluate(node=>node.scrollWidth>node.clientWidth),false);

    await toolbar.getByRole('button',{name:'자료 반출',exact:true}).click();
    assert.equal(await exportDialog.locator('input:checked').count(),0);
    await exportDialog.getByRole('button',{name:'뒤로',exact:true}).click();
    await card.getByRole('button',{name:'더 보기',exact:true}).click();
    await page.getByRole('dialog',{name:'레이어 작업',exact:true}).getByRole('button',{name:'자료 반출',exact:true}).click();
    assert.equal(await exportDialog.locator('input:checked').count(),1);
    assert.equal(await exportDialog.getByRole('group',{name:'현장 레이어'}).getByRole('checkbox',{name:new RegExp(name)}).isChecked(),true);
    await exportDialog.getByRole('group',{name:'일반 레이어'}).getByRole('checkbox',{name:/VTS 관제구역/}).check();
    await exportDialog.getByRole('button',{name:'반출 내용 확인'}).click();
    const generalDownload=page.waitForEvent('download');
    await exportDialog.getByRole('button',{name:'일반 레이어 ZIP 저장'}).click();
    const generalArchive=await generalDownload;
    const generalFiles=unzipSync(new Uint8Array(await readFile(await generalArchive.path())));
    assert.ok(generalFiles['bada-layers.json']);
    assert.equal(generalFiles['bada-field-points.json'],undefined);
    await exportDialog.getByRole('button',{name:'ZIP 준비',exact:true}).click();
    const fieldDownload=page.waitForEvent('download');
    await exportDialog.getByRole('button',{name:'파일 저장',exact:true}).click();
    const archive=await fieldDownload,bytes=await readFile(await archive.path());
    const files=unzipSync(new Uint8Array(bytes));
    assert.ok(files['bada-field-points.json']);
    assert.ok(Object.keys(files).some(path=>/^photos\/.+\.(webp|jpg)$/.test(path)));
    const collection=JSON.parse(strFromU8(Object.entries(files).find(([path])=>path.endsWith('.geojson'))[1]));
    assert.equal(collection.features[0].properties.name,'시료 확인');
    assert.equal(collection.features[0].properties.memo,'좌표와 사진 확인');
    assert.deepEqual(collection.features[0].geometry.coordinates.map(value=>value.toFixed(5)),coordinates);

    await exportDialog.getByRole('button',{name:'뒤로',exact:true}).click();
    const deleteLayer=async(accept)=>{
      await card.getByRole('button',{name:'더 보기',exact:true}).click();
      await page.getByRole('dialog',{name:'레이어 작업',exact:true}).getByRole('button',{name:'레이어 삭제',exact:true}).click();
      await page.getByRole('dialog',{name:'수색 작업 확인'}).getByRole('button',{name:accept?'레이어 삭제':'취소',exact:true}).click();
    };
    await deleteLayer(false);
    await card.getByText('Point · 1건').waitFor();
    await deleteLayer(true);
    await card.waitFor({state:'detached'});

    for(const repeat of [false,true]){
      await management.getByRole('button',{name:'파일 불러오기',exact:true}).click();
      await management.locator('input[type=file]').setInputFiles({name:archive.suggestedFilename(),mimeType:'application/zip',buffer:bytes});
      const review=management.getByRole('region',{name:'현장 ZIP 병합 검토'});
      await review.getByRole('button',{name:'비교하기'}).click();
      await review.getByText(repeat?/신규 0 · 동일·이전 1/:/신규 1 · 동일·이전 0/).waitFor();
      await review.getByRole('button',{name:'검토한 내용 저장'}).click();
      await card.getByText('Point · 1건',{exact:true}).waitFor();
    }
    await page.reload({waitUntil:'domcontentloaded'});
    await openManagement();
    await card.getByRole('button',{name:'스타일·라벨',exact:true}).click();
    assert.equal(await card.getByRole('button',{name:'별',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await card.getByRole('checkbox',{name:'지점 이름 라벨 표시'}).isChecked(),false);
    await card.getByRole('button',{name:'지점 관리',exact:true}).click();
    await card.getByRole('button',{name:'상세',exact:true}).click();
    await page.getByRole('dialog',{name:'현장 지점 상세'}).getByRole('img',{name:'현장 사진 1'}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'px: field layer creation, registration, style, separate ZIPs, deletion, import, repeat import and reload');
    await page.close();
  }
} finally {await browser.close();}
