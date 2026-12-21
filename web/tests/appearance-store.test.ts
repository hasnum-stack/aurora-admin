import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultAppearance } from '../src/appearance/constants/presets.ts';
import { createAppearanceStore } from '../src/appearance/store/index.ts';
import type { Appearance } from '../src/appearance/types/index.ts';
import { createAppearance } from '../src/appearance/utils/appearance.ts';

function deferred() {
  let resolve!: (value: Appearance) => void;
  const promise = new Promise<Appearance>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test('guest only previews and sign-in waits for the server before saving', async () => {
  const store = createAppearanceStore();
  const stopGuest = store.getState().start({
    owner: null,
    initial: defaultAppearance,
    isCurrentOwner: () => true,
  });
  store.getState().select('forest');
  store.getState().commitOpacity(28);
  assert.deepEqual(store.getState().appearance, createAppearance('forest', 0.28));
  stopGuest();

  const server = deferred();
  const cached = createAppearance('amber', 0.22);
  const puts: Appearance[] = [];
  const stop = store.getState().start({
    owner: 1,
    initial: cached,
    isCurrentOwner: () => true,
    read: () => server.promise,
    persist: async (value) => {
      puts.push(value);
      return value;
    },
    cache: () => {},
  });
  store.getState().select('ocean');
  store.getState().commitOpacity(1);
  assert.deepEqual(store.getState().appearance, cached);
  assert.deepEqual(puts, []);
  server.resolve(createAppearance('forest', 0.18));
  await server.promise;
  store.getState().select('nebula');
  assert.deepEqual(puts, [createAppearance('nebula', 0.18)]);
  stop();
});

test('late reads and writes cannot affect another account or its cache', async () => {
  const store = createAppearanceStore();
  const firstRead = deferred();
  const secondWrite = deferred();
  const cache: Appearance[] = [];
  const signals: AbortSignal[] = [];
  let owner = 1;
  const stopFirst = store.getState().start({
    owner: 1,
    initial: createAppearance('forest', 0.24),
    isCurrentOwner: () => owner === 1,
    read: (signal) => {
      signals.push(signal);
      return firstRead.promise;
    },
    persist: async (value) => value,
    cache: (value) => cache.push(value),
  });
  owner = 2;
  const stopSecond = store.getState().start({
    owner: 2,
    initial: defaultAppearance,
    isCurrentOwner: () => owner === 2,
    read: async () => defaultAppearance,
    persist: (_, signal) => {
      signals.push(signal);
      return secondWrite.promise;
    },
    cache: (value) => cache.push(value),
  });
  stopFirst();
  firstRead.resolve(createAppearance('forest', 0.24));
  await firstRead.promise;
  assert.equal(signals[0].aborted, true);
  assert.equal(store.getState().owner, 2);
  assert.deepEqual(store.getState().appearance, defaultAppearance);
  store.getState().select('ocean');

  owner = 3;
  store.getState().select('amber');
  assert.equal(store.getState().appearance.themeBackgroundId, 'ocean');
  const third = createAppearance('nebula', 0.21);
  const stopThird = store.getState().start({
    owner: 3,
    initial: third,
    isCurrentOwner: () => owner === 3,
    read: async () => third,
    persist: async (value) => value,
    cache: (value) => cache.push(value),
  });
  stopSecond();
  secondWrite.resolve(createAppearance('ocean', 0.12));
  await secondWrite.promise;
  assert.equal(signals[1].aborted, true);
  assert.equal(store.getState().owner, 3);
  assert.deepEqual(store.getState().appearance, third);
  assert.equal(store.getState().state, 'idle');
  assert.deepEqual(cache, [defaultAppearance, third]);
  stopThird();
});

test('retry recovers a failed read and resubmits the current preview after a failed write', async () => {
  const store = createAppearanceStore();
  const saved = createAppearance('forest', 0.12);
  let reads = 0;
  const puts: Appearance[] = [];
  const cached: Appearance[] = [];
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
  const stop = store.getState().start({
    owner: 1,
    initial: defaultAppearance,
    isCurrentOwner: () => true,
    read: async () => {
      if (++reads === 1) throw new Error('read failed');
      return saved;
    },
    persist: async (value) => {
      puts.push(value);
      if (puts.length === 1) throw new Error('write failed');
      return value;
    },
    cache: (value) => cached.push(value),
  });

  await flush();
  assert.equal(store.getState().sync, 'failed');
  store.getState().retry();
  assert.equal(store.getState().sync, 'loading');
  await flush();
  assert.equal(store.getState().sync, 'ready');
  assert.deepEqual(store.getState().appearance, saved);

  store.getState().select('amber');
  await flush();
  assert.equal(store.getState().state, 'failed');
  store.getState().previewOpacity(25);
  store.getState().retry();
  await flush();
  const latest = createAppearance('amber', 0.25);
  assert.deepEqual(puts, [createAppearance('amber', 0.12), latest]);
  assert.deepEqual(cached, [saved, latest]);
  assert.equal(store.getState().state, 'idle');
  stop();
});
