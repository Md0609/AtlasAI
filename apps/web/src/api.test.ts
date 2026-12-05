import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, realTraceId } from './api';
import { isUnauthenticated, toUiError } from './components/errors';

function respond(body: string | null, status: number, headers: Record<string, string> = {}) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status, headers })));
}

async function failure(): Promise<unknown> {
  try {
    await api.get('/v1/x');
  } catch (e) {
    return e;
  }
  throw new Error('expected the request to fail');
}

afterEach(() => vi.unstubAllGlobals());

describe('api error normalisation (AT-7)', () => {
  it('keeps a valid problem+json: title, detail, status and exact trace id', async () => {
    respond(JSON.stringify({ type: 'x', title: 'Invalid input', status: 400, detail: 'name is required', trace_id: '3f2c-9a' }), 400);
    const e = await failure();
    expect(e).toBeInstanceOf(ApiError);
    expect(toUiError(e)).toEqual({ title: 'Invalid input', detail: 'name is required', traceId: '3f2c-9a', httpStatus: 400 });
  });

  it.each([
    ['an empty body', null, 500, 'The server had a problem (HTTP 500)'],
    ['an HTML page', '<html><body><h1>502 Bad Gateway</h1><script>x()</script></body></html>', 502, 'The server had a problem (HTTP 502)'],
    ['invalid JSON', '{"title": "half', 503, 'The server had a problem (HTTP 503)'],
    ['JSON that is not a problem', '{"error":"<b>nope</b>"}', 400, 'The request could not be completed (HTTP 400)'],
    ['a 403 without body', null, 403, 'You do not have access to this (HTTP 403)'],
  ])('turns %s into a safe human error that keeps the HTTP status', async (_what, body, status, title) => {
    respond(body, status);
    const ui = toUiError(await failure());
    expect(ui).toEqual({ title, traceId: undefined, httpStatus: status });
    expect(JSON.stringify(ui)).not.toMatch(/<|script|nope/);
  });

  it('marks only a 401 as unauthenticated', async () => {
    respond(JSON.stringify({ type: 'x', title: 'Authentication required', status: 401, trace_id: 't-401' }), 401);
    expect(isUnauthenticated(toUiError(await failure()))).toBe(true);
    respond(null, 401);
    expect(isUnauthenticated(toUiError(await failure()))).toBe(true);
    for (const status of [403, 500, 503]) {
      respond(null, status);
      expect(isUnauthenticated(toUiError(await failure()))).toBe(false);
    }
  });

  it('maps a network failure to a human message, never String(error)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch: ECONNREFUSED 10.0.0.1'); }));
    const ui = toUiError(await failure());
    expect(ui).toEqual({ title: 'Could not reach the server', detail: 'Check your connection and try again.' });
    expect(isUnauthenticated(ui)).toBe(false);
  });

  it('reports an unreadable success body instead of throwing a SyntaxError', async () => {
    respond('<html>oops</html>', 200);
    const e = await failure();
    expect(e).toBeInstanceOf(ApiError);
    expect(toUiError(e)).toMatchObject({ title: 'The server sent an unreadable response (HTTP 200)', traceId: undefined });
  });

  it('never offers synthetic trace ids', () => {
    expect(realTraceId({ trace_id: 'n/a' })).toBeUndefined();
    expect(realTraceId({ trace_id: 'unknown' })).toBeUndefined();
    expect(realTraceId({ trace_id: '' })).toBeUndefined();
    expect(realTraceId({ trace_id: 'b1e0c7d2-5f' })).toBe('b1e0c7d2-5f');
  });
});
