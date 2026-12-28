import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readRecentVisits, recordRecentVisit } from '../src/layouts/utils/recentVisits.ts';

test('recent visits isolate account IDs and transport mode, deduplicate and avoid query data', () => {
  const values = new Map<string, string>();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
  try {
    recordRecentVisit('mock', 1, '/list', '项目管理');
    recordRecentVisit('mock', 1, '/team', '团队成员');
    recordRecentVisit('mock', 1, '/list', '项目管理');
    recordRecentVisit('mock', 1, '/list?search=private', '不应出现');
    recordRecentVisit('mock', 1, '/workbench', '工作台');
    assert.deepEqual(
      readRecentVisits('mock', 1).map((item) => item.path),
      ['/list', '/team'],
    );
    assert.deepEqual(readRecentVisits('mock', 2), []);
    assert.deepEqual(readRecentVisits('api', 1), []);
    recordRecentVisit('api', 1, '/dashboard', '运营概览');
    assert.equal(readRecentVisits('mock', 1).length, 2);
    assert.deepEqual(
      readRecentVisits('api', 1).map((item) => item.path),
      ['/dashboard'],
    );
    values.set('aurora-recent-visits-v1:api:2', 'not-json');
    assert.deepEqual(readRecentVisits('api', 2), []);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
