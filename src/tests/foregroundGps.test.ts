import test from 'node:test';
import assert from 'node:assert/strict';
import { createForegroundGps } from '../services/foregroundGps.ts';
import type { GpsFailure, GpsFix } from '../services/gpsPositionRequest.ts';

function setup() {
  let now = 100_000, documentVisible = true;
  const timers = new Map<symbol, { at: number; run: () => void }>();
  const watches: { ok: (fix: GpsFix) => void; fail: (error: GpsFailure) => void; options: PositionOptions; active: boolean }[] = [];
  const gps = createForegroundGps({
    now: () => now,
    isVisible: () => documentVisible,
    schedule(run, delay) {
      const id = Symbol();
      timers.set(id, { at: now + delay, run });
      return () => { timers.delete(id); };
    },
    watch(ok, fail, options) {
      assert.ok(watches.every(watch => !watch.active));
      const watch = { ok, fail, options, active: true };
      watches.push(watch);
      return () => { watch.active = false; };
    },
  });
  const advance = (ms: number) => {
    const end = now + ms;
    while (true) {
      const next = [...timers].sort(([, a], [, b]) => a.at - b.at)[0];
      if (!next || next[1].at > end) break;
      now = next[1].at;
      timers.delete(next[0]);
      next[1].run();
    }
    now = end;
  };
  const fix = (lat: number, timestamp = now): GpsFix => ({ lat, lng: 128, accuracy: 15, timestamp, isSimulated: false });
  return { gps, watches, timers, advance, fix, hideDocument: () => { documentVisible = false; } };
}

test('first launch and general screens use a low-power single fix, then wait 30 seconds', () => {
  const { gps, watches, timers, advance, fix } = setup();
  gps.setSurface('general', 'home');
  gps.setVisible(true);
  assert.equal(watches.length, 1);
  assert.equal(watches[0].options.enableHighAccuracy, false);
  watches[0].ok(fix(34));
  assert.equal(watches[0].active, false);
  advance(29_999);
  assert.equal(watches.length, 1);
  advance(1);
  assert.equal(watches.length, 2);
  gps.setSurface('general', 'calendar');
  assert.equal(watches[1].active, false);
  assert.equal(watches.length, 3);
  gps.setVisible(false);
  assert.equal(timers.size, 0);
});

test('map reflects each new fix at most every three seconds and rejects duplicates', () => {
  const { gps, watches, advance, fix } = setup();
  gps.setSurface('map', 'notebook');
  gps.setVisible(true);
  assert.equal(watches[0].options.enableHighAccuracy, true);
  let updates = 0;
  gps.subscribe(() => { updates++; });
  watches[0].ok(fix(34));
  advance(1000);
  watches[0].ok(fix(34.1));
  advance(1000);
  watches[0].ok(fix(34.2));
  watches[0].ok(fix(35)); // Same timestamp.
  assert.equal(gps.getSnapshot()?.lat, 34);
  advance(1000);
  assert.equal(gps.getSnapshot()?.lat, 34.2);
  advance(100_000);
  assert.equal(updates, 2);
  assert.equal(gps.getFreshFix(), null);
  assert.equal(gps.getSnapshot()?.lat, 34.2);
});

test('screen changes, background and duplicate resume events leave a single watcher', () => {
  const { gps, watches, timers, advance, fix } = setup();
  gps.setVisible(true);
  gps.setSurface('map', 'notebook');
  gps.setSurface('map', 'notebook');
  gps.setSurface('map', 'navigation');
  assert.equal(watches.length, 2);
  watches[0].ok(fix(34));
  assert.equal(gps.getSnapshot(), null);
  gps.setVisible(false);
  watches[1].ok(fix(35));
  advance(60_000);
  assert.equal(timers.size, 0);
  assert.equal(gps.getSnapshot(), null);
  gps.setVisible(true);
  gps.setVisible(true);
  assert.equal(watches.length, 3);
  watches[2].ok(fix(36));
  assert.equal(gps.getSnapshot()?.lat, 36);
});

test('permission denial suppresses automatic retries and an explicit request can recover', () => {
  const { gps, watches, advance, fix } = setup();
  gps.setSurface('map', 'notebook');
  gps.setVisible(true);
  watches[0].fail('denied');
  assert.equal(watches[0].active, false);
  advance(60_000);
  gps.setSurface('general', 'home');
  gps.setVisible(false);
  gps.setVisible(true);
  assert.equal(watches.length, 1);
  let manual = 0;
  gps.request(value => { manual = value.lat; }, assert.fail);
  assert.equal(watches[1].options.enableHighAccuracy, true);
  watches[1].ok(fix(34));
  assert.equal(manual, 34);
});

test('recording and MOB block general watches and share fresh fixes for explicit requests', () => {
  const { gps, watches, advance, fix, hideDocument } = setup();
  gps.setSurface('map', 'notebook');
  gps.setVisible(true);
  gps.setBlocked('recording', true);
  assert.equal(watches[0].active, false);
  let current = 0;
  gps.request(value => { current = value.lat; }, assert.fail);
  advance(1000);
  gps.acceptExternal(fix(34.9));
  assert.equal(current, 34.9);
  assert.equal(watches.length, 1);
  gps.setBlocked('mob', true);
  gps.setBlocked('recording', false);
  assert.equal(watches.length, 1);
  gps.setBlocked('mob', false);
  assert.equal(watches.length, 2);
  gps.setBlocked('recording', true);
  hideDocument();
  gps.setBlocked('recording', false);
  assert.equal(watches.length, 2);
});

test('manual map and porpoise requests share the watch and transient errors retain the marker', () => {
  const { gps, watches, advance, fix } = setup();
  gps.setSurface('map', 'notebook');
  gps.setVisible(true);
  watches[0].ok(fix(34));
  let current = 0, failure = '';
  gps.request(value => { current = value.lat; }, assert.fail);
  assert.equal(current, 34);
  const cancel = gps.request(() => assert.fail('cancelled'), assert.fail, 10000, true);
  cancel();
  advance(4000);
  gps.request(() => assert.fail('timeout'), reason => { failure = reason; });
  watches[0].fail('timeout');
  assert.equal(failure, 'timeout');
  assert.equal(watches.length, 1);
  assert.equal(gps.getSnapshot()?.lat, 34);
  watches[0].ok(fix(35));
  assert.equal(gps.getSnapshot()?.lat, 35);
});
