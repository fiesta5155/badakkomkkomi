import assert from 'node:assert/strict';
import { test } from 'node:test';
import { helmEntry, helmLaunchPages, isHelmFullScreen, vesselPageTitles } from '../components/navigation/helmNavigation.ts';

test('조타실 전체 화면 범위와 직접 진입 시 이전 단계', () => {
  assert.deepEqual(helmLaunchPages({ section: 'main' }), ['main']);
  assert.deepEqual(helmLaunchPages({ section: 'vessel', target: { crewId: 'crew-1', id: 'item-1' } }), ['main', 'vessel', 'vesselExpiry']);
  assert.deepEqual(helmLaunchPages({ section: 'thresholds' }), ['main', 'thresholds']);
  assert.equal(isHelmFullScreen('main'), true);
  for (const page of Object.keys(vesselPageTitles) as (keyof typeof vesselPageTitles)[]) {
    assert.equal(isHelmFullScreen(page), true);
  }
  for (const page of ['tbm', 'account', 'thresholds', 'guide', 'sources', 'preferences'] as const) {
    assert.equal(isHelmFullScreen(page), false);
  }
});

test('조타실 히스토리는 현재 세션의 올바른 화면만 복구한다', () => {
  const entry = { session: 'current', page: 'crewRoster', depth: 4 };
  assert.deepEqual(helmEntry({ screen: 'home', depth: 0, badaHelm: entry }, 'current'), entry);
  assert.equal(helmEntry({ badaHelm: entry }, 'other'), null);
  assert.equal(helmEntry({ screen: 'home' }, 'current'), null);
  assert.equal(helmEntry({ badaHelm: { ...entry, depth: 0 } }, 'current'), null);
  assert.equal(helmEntry({ badaHelm: { ...entry, page: 'unknown' } }, 'current'), null);
});
