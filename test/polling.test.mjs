import test from 'node:test';
import assert from 'node:assert/strict';
import { startPolling } from '../src/polling.mjs';

test('manual mode, interval changes, visibility and cleanup', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  globalThis.document = Object.assign(new EventTarget(), { hidden: false });
  t.after(() => delete globalThis.document);
  const refresh = t.mock.fn();
  const count = () => refresh.mock.callCount();
  const advance = (ms) => t.mock.timers.tick(ms);
  function hide(hidden) {
    document.hidden = hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  }

  assert.equal(startPolling(0, refresh), undefined);
  advance(300000);
  assert.equal(count(), 0);
  for (const seconds of [3, 15, 60, 300]) {
    const before = count();
    const stop = startPolling(seconds, refresh);
    advance(seconds * 1000 - 1);
    assert.equal(count(), before);
    advance(1);
    assert.equal(count(), before + 1);
    advance(seconds * 1000);
    assert.equal(count(), before + 2);
    stop();
  }

  const stop = startPolling(3, refresh);
  hide(true);
  advance(30000);
  assert.equal(count(), 8);
  hide(false);
  assert.equal(count(), 9);
  advance(3000);
  assert.equal(count(), 10);
  stop();
  hide(true);
  hide(false);
  advance(300000);
  assert.equal(count(), 10);
});
