import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCatalogStore } from '../src/form-apps/store/index.ts';
import type { Catalog } from '../src/form-apps/types/index.ts';

function deferred() {
  let resolve!: (data: Catalog) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<Catalog>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
const catalog = (revision: number): Catalog => ({ apps: [], menu: [], menuRevision: revision });

test('catalog refresh preserves current data and ignores a superseded response', async () => {
  const store = createCatalogStore();
  const first = deferred();
  const second = deferred();
  const third = deferred();
  const requests = [first, second, third];
  const signals: AbortSignal[] = [];
  store.getState().begin(1, {
    isCurrent: () => true,
    load: (signal) => {
      signals.push(signal);
      const request = requests.shift();
      assert.ok(request);
      return request.promise;
    },
  });
  first.resolve(catalog(1));
  await first.promise;
  store.getState().refresh();
  assert.equal(store.getState().data?.menuRevision, 1);
  assert.equal(store.getState().loading, true);
  store.getState().refresh();
  assert.equal(signals[1].aborted, true);
  third.resolve(catalog(3));
  await third.promise;
  second.resolve(catalog(2));
  await second.promise;
  assert.equal(store.getState().data?.menuRevision, 3);
});

test('catalog session switch discards the old owner response and cleanup', async () => {
  const store = createCatalogStore();
  const previous = deferred();
  const next = deferred();
  let owner = 1;
  const endPrevious = store.getState().begin(1, {
    isCurrent: () => owner === 1,
    load: () => previous.promise,
  });
  owner = 2;
  const endNext = store.getState().begin(2, {
    isCurrent: () => owner === 2,
    load: () => next.promise,
  });
  endPrevious();
  previous.resolve(catalog(1));
  await previous.promise;
  assert.equal(store.getState().owner, 2);
  assert.equal(store.getState().data, undefined);
  next.resolve(catalog(2));
  await next.promise;
  assert.equal(store.getState().data?.menuRevision, 2);
  endNext();
  assert.equal(store.getState().owner, null);
  assert.equal(store.getState().data, undefined);
});
