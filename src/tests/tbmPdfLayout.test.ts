import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newTbmRecord, signatureStatus, type TbmPhoto } from '../services/tbmModel.ts';
import {
  TBM_PDF_PHOTO, TBM_PDF_WIDTH, TBM_SIGN_COLUMNS, tbmPdfAttendeeRows, tbmPdfContents, tbmPdfOverviewRows,
  tbmPdfSignaturePlacement, tbmPhotoCaption,
} from '../services/tbmPdfLayout.ts';

test('minutes export keeps saved text, blank fields and unchecked assessment without inventing completed actions', () => {
  const r = { ...newTbmRecord('103'), task: '순찰 · 수거', work: '갑판 점검', risks: '추락', measures: '통로 확보', notes: '출항 전 재확인', confirmed: ['보호구 협의'] };
  const before = structuredClone(r);
  const content = tbmPdfContents(r);
  assert.deepEqual(content.fields[1], ['작업명', '순찰 · 수거']);
  assert.deepEqual(content.fields[3], ['TBM 장소', '']);
  assert.deepEqual(content.fields[4], ['위험성평가 실시여부', '□ 실시   □ 미실시']);
  assert.deepEqual(content.pairs, [{ risk: r.risks, measure: r.measures }]);
  assert.doesNotMatch(content.discussion, /조치 완료/);
  assert.deepEqual(r, before);
});
test('legacy preset remains a reference; missing attendees do not become signed', () => {
  const { confirmed: _c, people: _p, revision: _r, ...old } = newTbmRecord('101');
  const record = { ...old, attendees: '김보관', preset: { id: 'old', title: '구형', items: [{ text: '기존 참고문구', source: 'example' as const }] } };
  assert.match(tbmPdfContents(record).discussion, /기존 참고문구/);
  assert.match(tbmPdfContents(record).discussion, /^참고사항/);
  assert.doesNotMatch(tbmPdfContents(record).discussion, /미입력|미확인/);
  assert.equal(signatureStatus(record, { id: 'legacy-0', name: '김보관' }), '미서명');
});
test('photo defaults are export fallbacks only and preserve custom captions and fixed millimetres', () => {
  const empty: TbmPhoto = { blob: new Blob(), caption: '' };
  assert.equal(tbmPhotoCaption(empty, 0), '작업 전 안전회의 실시');
  assert.equal(tbmPhotoCaption(empty, 1), '위험요인 및 안전대책 공유');
  assert.equal(tbmPhotoCaption({ ...empty, caption: '사용자 부제\n둘째 줄' }, 0), '사용자 부제\n둘째 줄');
  assert.equal(empty.caption, '');
  assert.deepEqual(TBM_PDF_PHOTO, { width: 83.33, height: 62.85 });
});

test('meeting place and risk assessment share the last overview row without changing stored choices', () => {
  for (const [assessment, ticks] of [[true, '■ 실시   □ 미실시'], [false, '□ 실시   ■ 미실시'], [null, '□ 실시   □ 미실시']] as const) {
    const data = tbmPdfContents({ ...newTbmRecord('101'), place: '선미 갑판', assessment });
    const rows = tbmPdfOverviewRows(data.fields);
    assert.deepEqual(rows.map(row => row.length), [2, 2, 2, 4]);
    assert.deepEqual(rows[3].map(cell => cell.text), ['TBM 장소', '선미 갑판', '위험성평가\n실시여부', ticks]);
    assert.deepEqual(rows[3].map(cell => Boolean(cell.bold)), [true, false, true, false]);
    assert.ok(rows.every(row => Math.abs(row.reduce((width, cell) => width + cell.width, 0) - TBM_PDF_WIDTH) < 1e-8));
  }
});

test('the two signature sets keep attendee order, blank odd slots and proportional images', () => {
  assert.deepEqual(tbmPdfAttendeeRows([]), [[null, null]]);
  assert.deepEqual(tbmPdfAttendeeRows(['A', 'B', 'C']), [['A', 'B'], ['C', null]]);
  const [role, name, signature] = TBM_SIGN_COLUMNS;
  assert.equal(role, name);
  assert.equal(signature, role * 2);
  assert.equal((role + name + signature) * 2, TBM_PDF_WIDTH);
  for (const [w, h] of [[120, 16], [20, 80], [40, 40]]) {
    const box = tbmPdfSignaturePlacement(w, h, 105, 90, signature, 12, 1.5);
    assert.ok(box.width <= signature - 3 + 1e-8 && box.height <= 9 + 1e-8);
    assert.ok(Math.abs(box.width / box.height - w / h) < 1e-8);
    assert.ok(Math.abs(box.x + box.width / 2 - (105 + signature / 2)) < 1e-8);
    assert.equal(box.y + box.height / 2, 96);
  }
});
