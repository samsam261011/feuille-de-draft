// Cloudflare Worker: GET /player/:tag -> PlayerInfo
import { createClient, NotFoundError } from '../src/collector/api';
import { lookupPlayer } from './lookup';
import season from '../config/season.json';

type Env = { BS_API_KEY: string; BS_API_BASE?: string; ALLOWED_ORIGIN?: string };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const headers = {
      'content-type': 'application/json',
      'access-control-allow-origin': env.ALLOWED_ORIGIN ?? '*',
      'cache-control': 'public, max-age=300',
    };
    const m = /^\/player\/([^/]+)$/.exec(new URL(req.url).pathname);
    if (req.method !== 'GET' || !m) return new Response(JSON.stringify({ error: 'bad_request' }), { status: 400, headers });
    const client = createClient({ base: env.BS_API_BASE ?? 'https://bsproxy.royaleapi.dev/v1', key: env.BS_API_KEY, maxPerSecond: 10 });
    try {
      return new Response(JSON.stringify(await lookupPlayer(decodeURIComponent(m[1]), client, season)), { headers });
    } catch (e) {
      if (e instanceof NotFoundError) return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers });
      return new Response(JSON.stringify({ error: 'upstream' }), { status: 502, headers });
    }
  },
};
