import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultAppearance } from '../src/appearance/constants/presets.ts';
import type { SaveState } from '../src/appearance/types/index.ts';
import { createAppearance, parseAppearance } from '../src/appearance/utils/appearance.ts';
import { createAppearanceWriter } from '../src/appearance/utils/writer.ts';

const forest = createAppearance('forest', 0.12);
const ocean = createAppearance('ocean', 0.25);
const amber = createAppearance('amber', 0.3);

function pending<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

test('appearance data allows fixed palette pairs and only valid opacity', () => {
  assert.deepEqual(forest, {
    themeBackgroundId: 'forest',
    backgroundOpacity: 0.12,
    theme: { colorPrimary: '#2E7D52' },
  });
  assert.deepEqual(parseAppearance(amber), amber);
  assert.deepEqual(parseAppearance(createAppearance('aurora', 0)), createAppearance('aurora', 0));
  assert.equal(parseAppearance({ ...amber, backgroundOpacity: Infinity }), null);
  assert.equal(parseAppearance({ ...amber, backgroundOpacity: 0.31 }), null);
  assert.equal(parseAppearance({ ...amber, themeBackgroundId: 'toString' }), null);
  assert.equal(parseAppearance({ ...amber, theme: forest.theme }), null);
});

test('only current and latest saves are sent, no duplicate successful writes', async () => {
  const first = pending<typeof forest>();
  const last = pending<typeof forest>();
  const sent: (typeof forest)[] = [];
  const saved: (typeof forest)[] = [];
  const writer = createAppearanceWriter({
    signal: new AbortController().signal,
    persist(value) {
      sent.push(value);
      return sent.length === 1 ? first.promise : last.promise;
    },
    onSaved(value) {
      saved.push(value);
    },
    onState() {},
  });
  writer.confirm(defaultAppearance);
  writer.submit(defaultAppearance);
  writer.submit(forest);
  writer.submit(ocean);
  writer.submit(amber);
  assert.deepEqual(sent, [forest]);
  first.resolve(forest);
  await first.promise;
  assert.deepEqual(sent, [forest, amber]);
  last.resolve(amber);
  await last.promise;
  writer.submit(amber);
  assert.deepEqual(sent, [forest, amber]);
  assert.deepEqual(saved, [forest, amber]);
});

test('failed save can retry; shutting down a session discards queued work and callbacks', async () => {
  const ctrl = new AbortController();
  const first = pending<typeof forest>();
  const next = pending<typeof forest>();
  const states: SaveState[] = [];
  const sent: (typeof forest)[] = [];
  const writer = createAppearanceWriter({
    signal: ctrl.signal,
    persist(value) {
      sent.push(value);
      return sent.length === 1 ? first.promise : next.promise;
    },
    onSaved() {
      assert.fail('Inactive session updated its cache');
    },
    onState(state) {
      states.push(state);
    },
  });
  writer.submit(forest);
  first.reject(new Error('offline'));
  await first.promise.catch(() => undefined);
  assert.deepEqual(states, ['saving', 'failed']);
  writer.submit(forest);
  writer.submit(ocean);
  ctrl.abort();
  next.resolve(forest);
  await next.promise;
  assert.deepEqual(states, ['saving', 'failed', 'saving']);
  assert.deepEqual(sent, [forest, forest]);
});
