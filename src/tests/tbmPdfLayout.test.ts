import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newTbmRecord, signatureStatus, type TbmPhoto } from '../services/tbmModel.ts';
import { TBM_PDF_PHOTO, tbmPdfContents, tbmPhotoCaption } from '../services/tbmPdfLayout.ts';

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
