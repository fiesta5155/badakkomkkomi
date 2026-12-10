import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultTbmPresets, newTbmRecord, validTbmRecord } from '../services/tbmModel.ts';
test('TBM record keeps its own preset snapshot when defaults are modified', () => {
  const presets = defaultTbmPresets();
  assert.equal(presets.length, 7);
  const record = { ...newTbmRecord('103'), work: '갑판 점검', task: presets[0].title, preset: structuredClone(presets[0]) };
  const originalSource = presets[0].items[0].source;
  presets[0].items[0].text = '새 안전사항';
  assert.notEqual(record.preset.items[0].text, presets[0].items[0].text);
  assert.equal(record.preset.items[0].source, originalSource);
  assert.equal(validTbmRecord(record), true);
});
test('TBM restore validation rejects incomplete records and malformed photos-related record data', () => {
  const record = { ...newTbmRecord('101'), work: '갑판 점검', task: '순찰' };
  assert.equal(validTbmRecord({ ...record, date: '2026-13-09T15:00' }), false);
  assert.equal(validTbmRecord({ ...record, vessel: '102' }), false);
  assert.equal(validTbmRecord({ ...record, work: ' ' }), false);
  assert.equal(validTbmRecord({ ...record, preset: { id: 'x', title: '순찰', items: [null] } }), false);
  assert.equal(validTbmRecord(record), true);
});
