import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { inflateSync } from 'node:zlib';

const origin = process.env.QA_ORIGIN ?? 'http://localhost:5173';
const output = process.env.TBM_PDF_OUTPUT;
assert.ok(output && process.env.PDFJS_ROOT && process.env.PLAYWRIGHT_MODULE, 'Set TBM_PDF_OUTPUT, PDFJS_ROOT and PLAYWRIGHT_MODULE');
const qa = '.dev/qa/tbm-pdf';
await mkdir(output, { recursive: true }); await mkdir(qa, { recursive: true });
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, acceptDownloads: true, serviceWorkers: 'block' });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.fallback() : route.abort());
  const button = name => page.getByRole('button', { name, exact: true });
  const next = () => button('저장 후 다음').click();
  const people = ['가상선장', '가상기관장', '가상대원'];
  await page.goto(origin);
  await page.getByRole('button', { name: /꼬미의 조타실/ }).click();
  await page.getByRole('button', { name: /TBM 작업 전/ }).click();
  await button('TBM 작성하기').click();
  await page.locator('#tbm-step-0 select').selectOption('103');
  for (let i = 0; i < people.length; i++) {
    await button('참석자 추가').click();
    await page.getByLabel('참석자 ' + (i + 1), { exact: true }).fill(people[i]);
  }
  await next();
  await page.locator('#tbm-step-1 select').selectOption('voyage');
  await page.getByLabel('작업내용', { exact: true }).fill('통영 연안 순찰 및 갑판 장비 점검');
  await next();
  await page.getByLabel('주요 위험요인', { exact: true }).fill('갑판 이동 중 미끄럼·추락, 접이안 시 계류줄 반동');
  await page.getByLabel('안전대책 및 점검사항', { exact: true }).fill('이동 통로와 작업 위치를 확인하고 계류 담당 및 연락 신호를 공유한다.');
  await page.getByLabel('추가 전달사항', { exact: true }).fill('기상 변화 시 선장에게 보고하고 작업 중단 여부를 다시 협의한다.');
  await next();
  const jpegs = await page.evaluate(() => [[1200, 500], [500, 1000]].map(([w, h]) => {
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#dedede'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#222'; ctx.fillRect(0, 0, 20, h); ctx.fillRect(w - 20, 0, 20, h);
    ctx.font = '40px sans-serif'; ctx.fillText('SYNTHETIC QA PHOTO', 35, 80);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  }));
  await page.getByLabel('사진 선택', { exact: true }).setInputFiles(jpegs.map((image, i) => ({ name: 'qa-' + i + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(image, 'base64') })));
  assert.equal(await page.getByLabel('사진 1 부제').inputValue(), '작업 전 안전회의 실시');
  await page.getByLabel('사진 1 부제').fill('출항 전 안전회의 및 담당자 확인');
  await next();
  const signAll = async (again = false) => {
    for (const [i, width] of [390, 820, 1280].entries()) {
      await page.setViewportSize({ width, height: 900 });
      await button(again ? '다시 서명' : '서명하기').nth(again ? i : 0).click();
      const dialog = page.getByRole('dialog', { name: people[i] + ' 서명', exact: true }); await dialog.waitFor();
      const canvas = page.getByLabel('서명 입력 영역', { exact: true }); const rect = await canvas.boundingBox();
      const points = Array.from({ length: 12 }, (_, n) => ({ x: rect.x + 20 + n * 10, y: rect.y + 25 + (n % (i + 2)) * 12 }));
      if (i < 2) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]] });
        for (const point of points.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(points[0].x, points[0].y); await page.mouse.down();
        for (const point of points.slice(1)) await page.mouse.move(point.x, point.y);
        await page.mouse.up();
      }
      await button('서명 완료').click(); await dialog.waitFor({ state: 'detached' });
    }
    await page.getByText('3/3명 서명 완료', { exact: true }).waitFor();
  };
  await signAll(); await next(); await button('기록 저장').click();
  await page.getByText('실시 기록 1건', { exact: true }).waitFor();
  const original = await page.evaluate(async () => (await (await import('/src/services/tbmStorage.ts')).getTbmStorage(null).listTbmRecords())[0]);
  assert.equal(new Set(original.people.map(p => p.signature.image)).size, 3);
  assert.deepEqual(original.people.map(p => p.name), people);
  await page.reload();
  await page.getByRole('button', { name: /꼬미의 조타실/ }).click();
  await page.getByRole('button', { name: /TBM 작업 전/ }).click();
  await page.getByText(/서명 3\/3/).waitFor();
  assert.deepEqual(await page.evaluate(async () => (await (await import('/src/services/tbmStorage.ts')).getTbmStorage(null).listTbmRecords())[0]), original);

  await page.getByText('백업·복원', { exact: true }).click();
  const zipDownload = page.waitForEvent('download'); await button('기록 백업').click();
  await (await zipDownload).saveAs(path.join(qa, 'records.zip'));
  const restored = await page.evaluate(async bytes => {
    const { getTbmStorage } = await import('/src/services/tbmStorage.ts'); const { restoreTbm } = await import('/src/services/tbmFiles.ts');
    const target = getTbmStorage('pdf-qa-restore');
    await restoreTbm(new File([new Uint8Array(bytes)], 'records.zip'), target);
    return (await target.listTbmRecords())[0];
  }, Array.from(await readFile(path.join(qa, 'records.zip'))));
  assert.deepEqual(restored, original);

  const examples = await page.evaluate(async () => {
    const { getTbmStorage } = await import('/src/services/tbmStorage.ts');
    const { makeTbmPdf } = await import('/src/services/tbmPdf.ts');
    const { patchTbmRecord } = await import('/src/services/tbmModel.ts');
    const store = getTbmStorage(null); const r = (await store.listTbmRecords())[0]; const photos = await store.readTbmPhotos(r.id);
    const before = JSON.stringify(r);
    const legacy = { id: 'legacy-pdf-qa', date: '2024-06-15T09:30', vessel: '101', task: '기존 해상순찰', work: '연안 순찰 및 갑판 확인', attendees: '가상보관자, 가상이전참석자', risks: '미끄럼', measures: '이동 통로 정리', notes: '이전 회의 전달사항', preset: { id: 'old', title: '당시 프리셋', items: [{ text: '당시 저장된 참고 문구', source: 'example' }] } };
    await store.saveTbmRecord(legacy, []);
    const variants = [
      ['TBM-일반순찰-사진1장', r, photos.slice(0, 1), 1, 4],
      ['TBM-일반순찰-사진2장', r, photos, 1, 5],
      ['TBM-복수작업명-재서명필요', patchTbmRecord(r, { task: '해상순찰 · 해양쓰레기 수거' }), photos, 1, 2],
      ['TBM-기존저장기록', legacy, [], 1, 0],
      ['TBM-미서명포함', { ...r, people: r.people.map((p, i) => i === 2 ? { id: p.id, name: p.name } : p) }, photos, 1, 4],
      ['TBM-기본부제', r, photos.map(p => ({ ...p, caption: '' })), 1, 5],
    ];
    const output = [];
    for (const [name, record, pictures, pages, images] of variants) output.push({ name, bytes: Array.from(new Uint8Array(await (await makeTbmPdf(record, pictures)).arrayBuffer())), pages, images, photos: pictures.length });
    if (JSON.stringify(r) !== before) throw Error('PDF export mutated saved data');
    return output;
  });
  // A real edit marks old signatures stale; each person then signs the long record again.
  await button('수정').click();
  await page.waitForFunction(() => {
    const button = document.querySelector('button[aria-controls="tbm-step-2"]');
    return button && !button.matches(':disabled');
  });
  await page.locator('button[aria-controls=tbm-step-2]').press('Enter');
  await page.locator('#tbm-step-2').waitFor();
  await page.locator('#tbm-step-2 textarea').nth(0).fill(Array.from({ length: 10 }, (_, i) => `${i + 1}. 갑판 이동·계류줄 작업 중 미끄럼·협착 위험을 확인한다.`).join('\n'));
  await page.locator('#tbm-step-2 textarea').nth(2).fill(Array.from({ length: 10 }, (_, i) => `${i + 1}. 기상 변화와 추가 위험을 공유하고 담당자별 조치 방법을 협의한다.`).join('\n'));
  await page.locator('button[aria-controls=tbm-step-4]').press('Enter'); await signAll(true);
  await next(); await button('기록 저장').click();
  examples.push(await page.evaluate(async id => {
    const store = (await import('/src/services/tbmStorage.ts')).getTbmStorage(null);
    const r = (await store.listTbmRecords()).find(r => r.id === id); const photos = await store.readTbmPhotos(id);
    const blob = await (await import('/src/services/tbmPdf.ts')).makeTbmPdf(r, photos);
    return { name: 'TBM-논의사항많음-2페이지', bytes: Array.from(new Uint8Array(await blob.arrayBuffer())), pages: 2, images: 5, photos: 2 };
  }, original.id));
  assert.deepEqual(errors, []);

  const renderer = await browser.newPage({ viewport: { width: 700, height: 1000 } });
  await renderer.route('**/*', async route => {
    const p = new URL(route.request().url()).pathname;
    if (p === '/pdf.mjs' || p === '/pdf.worker.mjs') return route.fulfill({ contentType: 'application/javascript', body: await readFile(path.join(process.env.PDFJS_ROOT, p.slice(1))) });
    return route.fulfill({ contentType: 'text/html', body: '<body style="margin:0"></body>' });
  });
  await renderer.goto('http://pdf-qa.local/');
  const results = [];
  for (const sample of examples) {
    await writeFile(path.join(output, sample.name + '.pdf'), Buffer.from(sample.bytes));
    const pages = await renderer.evaluate(async bytes => {
      const lib = await import('/pdf.mjs'); lib.GlobalWorkerOptions.workerSrc = '/pdf.worker.mjs';
      const doc = await lib.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise;
      document.body.replaceChildren(); const output = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const p = await doc.getPage(i), v = p.getViewport({ scale: 1.3 });
        const canvas = document.createElement('canvas'); canvas.id = 'page-' + i; canvas.width = v.width; canvas.height = v.height; document.body.append(canvas);
        await p.render({ canvasContext: canvas.getContext('2d'), viewport: v }).promise;
        const text = (await p.getTextContent()).items;
        const operators = await p.getOperatorList();
        output.push({ text: text.map(x => x.str).join(' '), clipped: text.filter(x => x.str.trim() && (x.transform[4] < 55 || x.transform[4] + x.width > 541 || x.transform[5] < 18 || x.transform[5] > 815)).map(x => x.str), images: operators.fnArray.filter(n => n === lib.OPS.paintImageXObject).length });
      }
      return output;
    }, sample.bytes);
    assert.equal(pages.length, sample.pages, sample.name + ' page count');
    assert.equal(pages.reduce((n, p) => n + p.images, 0), sample.images, sample.name + ' missing signature/photo image');
    assert.ok(pages.every(p => !p.clipped.length), JSON.stringify({ name: sample.name, clipped: pages.flatMap(p => p.clipped) }));
    const text = pages.map(p => p.text).join(' ');
    assert.ok(text.replace(/\s/g, '').includes('ToolBoxMeeting회의록'));
    assert.match(text, /101-해양순찰전담팀/); assert.doesNotMatch(text, /103-해양순찰전담팀/);
    assert.match(text, /미입력/); assert.match(text, /미확인/);
    if (sample.name.includes('복수작업')) { assert.match(text, /해양쓰레기/); assert.match(text, /재서명 필요/); }
    if (sample.name.includes('미서명')) assert.match(text, /미서명/);
    if (sample.name.includes('기본부제')) { assert.match(text, /작업 전 안전회의 실시/); assert.match(text, /위험요인 및 안전대책 공유/); }
    if (sample.name.includes('일반순찰')) assert.match(text, /출항 전 안전회의 및 담당자 확인/);
    if (pages.length === 2) { assert.match(pages[1].text, /참석자 확인/); assert.match(pages[1].text, /TBM 실시사진/); }
    let frames = 0;
    const bytes = Buffer.from(sample.bytes), raw = bytes.toString('latin1');
    for (const match of raw.matchAll(/stream\r?\n/g)) {
      const start = match.index + match[0].length, end = raw.indexOf('endstream', start); let content;
      try { content = inflateSync(bytes.subarray(start, end)).toString('latin1'); } catch { continue; }
      for (const rect of content.matchAll(/(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) re/g)) {
        if (Math.abs(Number(rect[3]) * 25.4 / 72 - 83.33) < .01 && Math.abs(Math.abs(Number(rect[4])) * 25.4 / 72 - 62.85) < .01) frames++;
      }
    }
    assert.equal(frames, sample.photos, sample.name + ' photo frame size');
    for (let i = 1; i <= pages.length; i++) await renderer.locator('#page-' + i).screenshot({ path: path.join(qa, sample.name + '-' + i + '.png') });
    results.push({ name: sample.name, pages: pages.length, images: sample.images, frames, clipped: [] });
  }
  await writeFile(path.join(qa, 'results.json'), JSON.stringify({ signatureWidths: [390, 820, 1280], independentSignatures: 3, reloadAndZipRestore: 'passed', results }, null, 2));
  console.log(JSON.stringify(results));
  console.log('PASS independent signatures, local reload/ZIP restore, PDF snapshot export, captions, frame dimensions and rendered pages');
} finally { await browser.close(); }
