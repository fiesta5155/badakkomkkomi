import assert from 'node:assert/strict';
import { test } from 'node:test';
import { helmEntry, helmLaunchPages, isHelmGuidePage, replacesHelmPage, vesselPageTitles } from '../components/navigation/helmNavigation.ts';

test('조타실 전체 화면 범위와 직접 진입 시 이전 단계', () => {
  assert.deepEqual(helmLaunchPages({ section: 'main' }), ['main']);
  assert.deepEqual(helmLaunchPages({ section: 'vessel' }), ['main', 'vessel']);
  assert.deepEqual(helmLaunchPages({ section: 'thresholds' }), ['main', 'thresholds']);
  assert.deepEqual(helmLaunchPages({ section: 'guide' }), ['main', 'guide']);
  assert.deepEqual(helmLaunchPages({ section: 'sources', source: 'ports_docking' }), ['main', 'sources']);
  for (const page of [...Object.keys(vesselPageTitles), 'main', 'tbm', 'account', 'thresholds', 'guide', 'sources']) {
    const entry = { session: 'current', page, depth: 2 };
    assert.deepEqual(helmEntry({ badaHelm: entry }, entry.session), entry);
  }
  assert.equal(isHelmGuidePage('guide'), true);
  assert.equal(isHelmGuidePage('sources'), true);
  assert.equal(isHelmGuidePage('thresholds'), false);
});

test('조타실 히스토리는 현재 세션의 올바른 화면만 복구한다', () => {
  const entry = { session: 'current', page: 'crewRoster', depth: 4 };
  assert.deepEqual(helmEntry({ screen: 'home', depth: 0, badaHelm: entry }, 'current'), entry);
  assert.equal(helmEntry({ badaHelm: entry }, 'other'), null);
  assert.equal(helmEntry({ screen: 'home' }, 'current'), null);
  assert.equal(helmEntry({ badaHelm: { ...entry, depth: 0 } }, 'current'), null);
  assert.equal(helmEntry({ badaHelm: { ...entry, page: 'unknown' } }, 'current'), null);
  assert.equal(helmEntry({ badaHelm: { ...entry, page: 'preferences' } }, 'current'), null);
});

test('관리알림은 대상에 관계없이 선박관리 화면 하나만 이력에 추가한다', () => {
  assert.deepEqual(helmLaunchPages({ section: 'vessel', fromManagementNotice: true }), ['vessel']);
  assert.deepEqual(helmLaunchPages({ section: 'vessel', fromManagementNotice: true, target: { vessel: '103', category: '공통', id: 'ship-1' } }), ['vessel']);
  assert.deepEqual(helmLaunchPages({ section: 'vessel', fromManagementNotice: true, target: { crewId: 'crew-1', id: 'item-1' } }), ['vessel']);
  assert.deepEqual(helmLaunchPages({ section: 'vessel', fromManagementNotice: true, target: { engineId: 'engine-250-0' } }), ['vessel']);
  assert.equal(vesselPageTitles.vessel, '선박관리');
  assert.equal(helmEntry({ badaHelm: { session: 'current', page: 'vesselExpiry', depth: 1 } }, 'current'), null);
});

test('선박관리 하위 화면은 직전 화면의 이력을 보존한다', () => {
  assert.equal(replacesHelmPage('vessel', 'crewPresets'), false);
  assert.equal(replacesHelmPage('vessel', 'vesselMemoDetail'), false);
  assert.equal(replacesHelmPage('vesselMemoDetail', 'vesselMemoEdit'), false);
});
