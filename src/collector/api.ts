export class AuthError extends Error {}
export class NotFoundError extends Error {}

export type ClientOptions = {
  base: string;
  key: string;
  maxPerSecond: number;
  fetchImpl?: typeof fetch;
  retryDelayMs?: number; // first backoff delay, doubled each retry
};

const MAX_RETRIES = 4;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createClient(opts: ClientOptions) {
  const doFetch = opts.fetchImpl ?? fetch;
  const minGap = 1000 / opts.maxPerSecond;
  const firstDelay = opts.retryDelayMs ?? 1000;
  let nextSlot = 0;

  async function throttle() {
    const now = Date.now();
    const wait = Math.max(0, nextSlot - now);
    nextSlot = Math.max(now, nextSlot) + minGap;
    if (wait > 0) await sleep(wait);
  }

  async function get(path: string): Promise<any> {
    for (let attempt = 0; ; attempt++) {
      await throttle();
      const res = await doFetch(opts.base + path, { headers: { Authorization: 'Bearer ' + opts.key } });
      if (res.ok) return res.json();
      if (res.status === 403)
        throw new AuthError('API refused the key (403): check the key and that IP 45.79.218.79 is allowed on it');
      if (res.status === 404) throw new NotFoundError('Not found: ' + path);
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= MAX_RETRIES) throw new Error(`API error ${res.status} on ${path}`);
      await sleep(firstDelay * 2 ** attempt);
    }
  }

  const enc = (tag: string) => encodeURIComponent(tag);
  return {
    player: (tag: string) => get(`/players/${enc(tag)}`),
    battlelog: (tag: string) => get(`/players/${enc(tag)}/battlelog`),
    rankingsPlayers: (country: string) => get(`/rankings/${country}/players?limit=200`),
    brawlers: () => get('/brawlers'),
  };
}

export type Client = ReturnType<typeof createClient>;

/** Reads BS_API_BASE / BS_API_KEY from process.env, falling back to the .env file. */
export async function clientFromEnv(maxPerSecond = 8): Promise<Client> {
  const { readFile } = await import('node:fs/promises');
  const env: Record<string, string> = {};
  try {
    for (const line of (await readFile('.env', 'utf8')).split('\n')) {
      const i = line.indexOf('=');
      if (i > 0) env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  } catch {}
  const key = process.env.BS_API_KEY ?? env.BS_API_KEY;
  if (!key) throw new Error('BS_API_KEY missing (set it in .env or the environment)');
  const base = process.env.BS_API_BASE ?? env.BS_API_BASE ?? 'https://bsproxy.royaleapi.dev/v1';
  return createClient({ base, key, maxPerSecond });
}
