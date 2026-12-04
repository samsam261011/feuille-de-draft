import { describe, it, expect } from 'vitest';
import { createClient, AuthError, NotFoundError } from '../src/collector/api';

function fakeFetch(statuses: number[], body: unknown = { ok: true }) {
  const calls: string[] = [];
  const impl = (async (url: string) => {
    calls.push(url);
    const status = statuses[Math.min(calls.length - 1, statuses.length - 1)];
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { impl, calls };
}
const opts = (impl: typeof fetch) => ({ base: 'https://x/v1', key: 'k', maxPerSecond: 1000, fetchImpl: impl, retryDelayMs: 1 });

describe('createClient', () => {
  it('encodes # as %23', async () => {
    const f = fakeFetch([200]);
    await createClient(opts(f.impl)).battlelog('#ABC');
    expect(f.calls[0]).toBe('https://x/v1/players/%23ABC/battlelog');
  });
  it('retries a 429 and then succeeds', async () => {
    const f = fakeFetch([429, 200]);
    await expect(createClient(opts(f.impl)).player('#ABC')).resolves.toEqual({ ok: true });
    expect(f.calls.length).toBe(2);
  });
  it('throws AuthError on 403 mentioning the proxy IP', async () => {
    const f = fakeFetch([403]);
    await expect(createClient(opts(f.impl)).player('#ABC')).rejects.toThrow(AuthError);
    await expect(createClient(opts(f.impl)).player('#ABC')).rejects.toThrow(/45\.79\.218\.79/);
  });
  it('throws NotFoundError on 404 without retrying', async () => {
    const f = fakeFetch([404]);
    await expect(createClient(opts(f.impl)).player('#ABC')).rejects.toThrow(NotFoundError);
    expect(f.calls.length).toBe(1);
  });
  it('gives up after 4 retries on 5xx', async () => {
    const f = fakeFetch([503]);
    await expect(createClient(opts(f.impl)).player('#ABC')).rejects.toThrow(/503/);
    expect(f.calls.length).toBe(5);
  });
});
