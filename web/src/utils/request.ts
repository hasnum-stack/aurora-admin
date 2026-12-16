export type Transport = (request: Request) => Promise<Response>;
type QueryValue = string | number | boolean | null | undefined;

type RequestOptions = Omit<RequestInit, 'body'> & {
  query?: Record<string, QueryValue>;
  json?: unknown;
  timeout?: number;
};

export class HttpError extends Error {
  readonly status: number;
  readonly data: unknown;

  constructor(response: Response, data: unknown) {
    const message = data && typeof data === 'object' && 'message' in data ? data.message : null;
    super(typeof message === 'string' ? message : `HTTP ${response.status}`);
    this.name = 'HttpError';
    this.status = response.status;
    this.data = data;
  }
}

// Keep transport and UI concerns separate. The same service can use fetch or a local mock.
export function createRequest(baseURL: string, transport: Transport = (req) => fetch(req)) {
  const base = `${baseURL.replace(/\/+$/, '')}/`;
  return async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { query, json, timeout = 15000, signal, ...init } = options;
    const url = new URL(path.replace(/^\/+/, ''), base);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value != null) url.searchParams.set(key, String(value));
    }
    const headers = new Headers(init.headers);
    if (!headers.has('Accept')) headers.set('Accept', 'application/json');
    if (json !== undefined && !headers.has('Content-Type'))
      headers.set('Content-Type', 'application/json');

    const controller = new AbortController();
    const abort = () => controller.abort(signal?.reason);
    signal?.throwIfAborted();
    signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(
      () => controller.abort(new DOMException('请求超时', 'TimeoutError')),
      timeout,
    );
    try {
      const req = new Request(url, {
        ...init,
        headers,
        signal: controller.signal,
        body: JSON.stringify(json),
      });
      const response = await transport(req);
      const text = await response.text();
      controller.signal.throwIfAborted();
      let data: unknown = text || undefined;
      if (text && /\bjson\b/i.test(response.headers.get('content-type') ?? '')) {
        try {
          data = JSON.parse(text);
        } catch {
          if (response.ok) throw new SyntaxError('接口返回了无效的 JSON');
        }
      }
      if (!response.ok) throw new HttpError(response, data);
      return data as T;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  };
}
