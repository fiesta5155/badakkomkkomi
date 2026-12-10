import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jsPDF } from 'jspdf';
import { emptyTbmReuse, newTbmRecord, normalizeTbmDraft, rememberTbmInputs, patchTbmRecord, signatureStatus, validTbmRecord, type TbmRecord } from '../services/tbmModel.ts';
import { tbmPdfContents, TBM_PDF_PHOTO } from '../services/tbmPdfLayout.ts';
import { addTbmPdfPhoto, tbmCoverCrop, tbmInkBounds, tbmJpegOrientation } from '../services/tbmPdfImages.ts';

const record = (): TbmRecord => ({ ...newTbmRecord('103'), task: '순찰', work: '연안 확인' });
test('reusable inputs retain only vessel place/name/position; new meeting has no signatures or safety decisions', () => {
  const r = { ...record(), place: '통영항', assessment: true, people: [{ id: 'one', name: '김안전', position: '선장', signature: { revision: 'prior', image: 'data:image/png;base64,AAAA' } }], riskPairs: [{ id: 'risk', risk: '추락', measure: '난간 확인', focus: true, action: 'done' as const }] };
  const initial = emptyTbmReuse(); const reuse = rememberTbmInputs(initial, r);
  assert.deepEqual(initial, emptyTbmReuse());
  assert.deepEqual(reuse, { places: { '103': '통영항' }, people: [{ name: '김안전', position: '선장' }] });
  assert.deepEqual(rememberTbmInputs(reuse, r), reuse);
  const fresh = newTbmRecord('103', new Date('2026-12-10T01:00:00Z'), reuse);
  assert.equal(fresh.place, '통영항'); assert.deepEqual(fresh.people, []); assert.deepEqual(fresh.riskPairs, []);
  assert.equal(fresh.assessment, null); assert.deepEqual(fresh.confirmed, []);
  assert.equal(newTbmRecord('101', new Date(), reuse).place, '');
  const overviewOnly = record();
  const carried = rememberTbmInputs(reuse, overviewOnly);
  assert.deepEqual(carried.people, reuse.people); // Finishing overview must not discard historical candidates.
});
test('legacy six-step drafts map to four steps once, preserving values/photos/signatures', () => {
  const r = record(); const photos = [{ blob: new Blob(['original']), caption: '사진' }];
  for (const [oldStep, target] of [0, 0, 1, 3, 2, 3].entries()) {
    const old = { record: r, photos, editing: false, step: oldStep, completed: [0, 1, 2, 3, 4] };
    const migrated = normalizeTbmDraft(old);
    assert.equal(migrated.step, target); assert.equal(migrated.flowVersion, 2);
    assert.deepEqual(migrated.completed, [0, 1, 2, 3]);
    assert.equal(migrated.record, r); assert.equal(migrated.photos, photos);
    assert.deepEqual(normalizeTbmDraft(migrated), migrated);
    assert.equal('flowVersion' in old, false);
  }
});
test('content, place, assessment, focus, attendance and positions invalidate prior signatures; adding signature does not', () => {
  const r = { ...record(), revision: 'r-one', people: [{ id: 'one', name: '김안전', position: '선장', signature: { revision: 'r-one', image: 'data:image/png;base64,AAAA' } }] };
  assert.equal(signatureStatus(r, r.people[0]), '서명 완료');
  for (const patch of [{ place: '새 장소' }, { assessment: true }, { riskPairs: [{ id: 'risk', risk: '추락', measure: '난간', focus: true }] }, { people: [{ ...r.people[0], position: '기관장' }] }, { people: [] }]) {
    const revised = patchTbmRecord(r, patch); assert.notEqual(revised.revision, r.revision);
    assert.equal(signatureStatus(revised, r.people[0]), '재서명 필요');
  }
  assert.equal(patchTbmRecord(r, { people: [{ ...r.people[0], signature: { revision: 'r-one', image: 'data:image/png;base64,BBBB' } }] }).revision, 'r-one');
});
test('optional paired data validates and survives old-record compatibility without migration writes', () => {
  const r = { ...record(), place: '부두', assessment: false, riskPairs: [{ id: 'risk', risk: '추락', measure: '난간', focus: true, action: null }] };
  assert.equal(validTbmRecord(r), true);
  assert.equal(validTbmRecord({ ...r, assessment: 'yes' }), false);
  assert.equal(validTbmRecord({ ...r, riskPairs: [{ ...r.riskPairs[0], action: 'automatic-complete' }] }), false);
  assert.equal(validTbmRecord({ ...r, riskPairs: [r.riskPairs[0], r.riskPairs[0]] }), false);
  const { place: _p, assessment: _a, riskPairs: _r, ...legacy } = r;
  const before = JSON.stringify(legacy); assert.equal(validTbmRecord(legacy), true);
  tbmPdfContents(legacy); assert.equal(JSON.stringify(legacy), before);
});
test('focus selects its existing measure without asserting completion; PDF removes duplicate agreed text and blank-state notices', () => {
  const r = { ...record(), place: '', assessment: null, riskPairs: [{ id: 'risk', risk: '추락', measure: '난간 확인', focus: true, action: null }], confirmed: ['난간 확인', '별도 연락'], notes: '별도 연락' };
  const before = structuredClone(r); const data = tbmPdfContents(r);
  assert.deepEqual(data.pairs, [{ risk: '★ 추락', measure: '난간 확인' }]);
  assert.equal(data.discussion, '별도 연락'); assert.doesNotMatch(JSON.stringify(data), /미입력|미확인|조치 완료|선정 기록 없음/);
  assert.deepEqual(r, before);
  const completed = tbmPdfContents({ ...r, riskPairs: [{ ...r.riskPairs[0], action: 'done' }] });
  assert.match(completed.pairs[0].measure, /조치 완료/);
});
test('cover crop keeps the full short axis and removes only centred excess', () => {
  const { width: fw, height: fh } = TBM_PDF_PHOTO;
  for (const [w, h] of [[1920, 1080], [900, 900], [600, 1600], [fw, fh], [1200, 900]]) {
    const crop = tbmCoverCrop(w, h, fw, fh);
    assert.ok(crop.width <= w && crop.height <= h);
    assert.ok(Math.abs(crop.width - w) < 1e-8 || Math.abs(crop.height - h) < 1e-8);
    assert.ok(Math.abs(crop.width / crop.height - fw / fh) < 1e-8);
    assert.ok(Math.abs(crop.x * 2 + crop.width - w) < 1e-8);
    assert.ok(Math.abs(crop.y * 2 + crop.height - h) < 1e-8);
  }
  assert.ok(1 - tbmCoverCrop(1200, 900, fw, fh).width / 1200 < .01);
  assert.throws(() => tbmCoverCrop(0, 1, fw, fh));
});
test('cropped photo output uses the exact PDF cell bounds for all four source ratios', async () => {
  // JPEG payload for the canvas stub. jsPDF writes its real image transform in memory.
  const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8qqKKKAP/2Q==', 'base64');
  const original = new Blob([jpeg], { type: 'image/jpeg' });
  const { width, height } = TBM_PDF_PHOTO;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const originals = ['Image', 'document'].map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  const placements: { x: number; y: number }[] = [];
  try {
    for (const [i, [w, h]] of [[1200, 900], [1920, 1080], [900, 900], [600, 1600]].entries()) {
      let drawn: number[] = [];
      Object.assign(globalThis, {
        Image: class { naturalWidth = w; naturalHeight = h; async decode() {} },
        document: { createElement: () => ({
          getContext: () => ({ drawImage: (_image: unknown, ...args: number[]) => { drawn = args; } }),
          toBlob: (callback: (blob: Blob) => void) => callback(original),
        }) },
      });
      const x = 21.67 + (i % 2) * width;
      const y = 115 + Math.floor(i / 2) * height;
      await addTbmPdfPhoto(pdf, original, x, y);
      const [sx, sy, sw, sh, dx, dy, dw, dh] = drawn;
      assert.ok(Math.abs(sx * 2 + sw - w) < 1e-8 && Math.abs(sy * 2 + sh - h) < 1e-8);
      assert.ok(Math.abs(sw / sh - width / height) < 1e-8);
      assert.deepEqual([dx, dy, dw, dh], [0, 0, Math.floor(sw + 1e-8), Math.floor(sh + 1e-8)]);
      placements.push({ x, y });
    }
  } finally {
    ['Image', 'document'].forEach((key, i) => {
      if (originals[i]) Object.defineProperty(globalThis, key, originals[i]!);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const stream = pdf.output();
  const transforms = [...stream.matchAll(/^([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm\r?\n\/I\d+ Do/gm)];
  assert.equal(transforms.length, placements.length);
  for (const [i, [, pw, ph, px, py]] of transforms.entries()) {
    const scale = 25.4 / 72;
    const { x, y } = placements[i];
    const bottom = pdf.internal.pageSize.getHeight() - y - height;
    for (const [actual, expected] of [[pw, width], [ph, height], [px, x], [py, bottom]] as const) {
      assert.ok(Math.abs(Number(actual) * scale - expected) < 1e-8, `image ${i}: ${actual} does not match ${expected} mm`);
    }
  }
  assert.deepEqual(Buffer.from(await original.arrayBuffer()), jpeg);
});
test('signature ink bounds exclude white/transparent margins without mutating source or clipping edge strokes', () => {
  const pixels = new Uint8ClampedArray(10 * 6 * 4); pixels.fill(255);
  const index = (3 * 10 + 4) * 4; pixels[index] = 0; pixels[index + 1] = 0; pixels[index + 2] = 0;
  const before = new Uint8ClampedArray(pixels);
  assert.deepEqual(tbmInkBounds(pixels, 10, 6), { x: 3, y: 2, width: 3, height: 3 });
  assert.deepEqual(pixels, before);
  assert.equal(tbmInkBounds(new Uint8ClampedArray(16), 2, 2), null);
  const white = new Uint8ClampedArray(16); white.fill(255); assert.equal(tbmInkBounds(white, 2, 2), null);
  white[0] = 0; assert.deepEqual(tbmInkBounds(white, 2, 2), { x: 0, y: 0, width: 2, height: 2 });
});
test('JPEG EXIF orientation handles both byte orders and malformed segments without changing originals', () => {
  for (const little of [true, false]) for (const orientation of [1, 3, 6, 8]) {
    const bytes = new Uint8Array(40); bytes.set([255, 216, 255, 225, 0, 34, 69, 120, 105, 102, 0, 0]);
    const view = new DataView(bytes.buffer); view.setUint16(12, little ? 0x4949 : 0x4d4d); view.setUint16(14, 42, little); view.setUint32(16, 8, little); view.setUint16(20, 1, little);
    view.setUint16(22, 274, little); view.setUint16(24, 3, little); view.setUint32(26, 1, little); view.setUint16(30, orientation, little);
    const original = new Uint8Array(bytes); assert.equal(tbmJpegOrientation(bytes), orientation); assert.deepEqual(bytes, original);
    assert.equal(tbmJpegOrientation(bytes.subarray(0, 15)), 1);
  }
});
