import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createRequest, HttpError } from '../src/utils/request.ts';

const base = 'https://aurora.invalid/api';

test('service requests keep the base path, preserve 0/false and encode JSON', async () => {
  const request = createRequest(base, async (req) => {
    const url = new URL(req.url);
    assert.equal(url.pathname, '/api/projects');
    assert.equal(url.searchParams.get('q'), '红 & 蓝');
    assert.equal(url.searchParams.get('page'), '0');
    assert.equal(url.searchParams.get('all'), 'false');
    assert.equal(url.searchParams.has('empty'), false);
    assert.equal(req.headers.get('Content-Type'), 'application/json');
    assert.equal(req.headers.get('X-Trace'), 'demo');
    assert.deepEqual(await req.json(), { name: 'A' });
    return Response.json({ id: 2 });
  });
  const result = await request<{ id: number }>('/projects', {
    method: 'POST',
    query: { q: '红 & 蓝', page: 0, all: false, empty: null },
    headers: { 'X-Trace': 'demo' },
    json: { name: 'A' },
  });
  assert.equal(result.id, 2);
});

test('handles 204, non-JSON errors and invalid successful JSON', async () => {
  assert.equal(
    await createRequest(base, async () => new Response(null, { status: 204 }))('empty'),
    undefined,
  );
  await assert.rejects(
    createRequest(base, async () => new Response('Down', { status: 503 }))('bad'),
    (err) => err instanceof HttpError && err.status === 503 && err.data === 'Down',
  );
  await assert.rejects(
    createRequest(base, async () => Response.json({ message: '不存在' }, { status: 404 }))('bad'),
    /不存在/,
  );
  await assert.rejects(
    createRequest(
      base,
      async () => new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    )('bad'),
    SyntaxError,
  );
});

test('caller cancellation and timeouts reach the transport', async () => {
  const request = createRequest(
    base,
    (req) =>
      new Promise((_resolve, reject) => {
        req.signal.addEventListener('abort', () => reject(req.signal.reason), { once: true });
      }),
  );
  const controller = new AbortController();
  const pending = request('slow', { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(request('slow', { timeout: 10 }), { name: 'TimeoutError' });
});
