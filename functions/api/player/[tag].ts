// Cloudflare Pages Function: GET /api/player/:tag (same origin as the site, so no CORS needed)
import { createClient, NotFoundError } from '../../../src/collector/api';
import { lookupPlayer } from '../../../worker/lookup';
import season from '../../../config/season.json';

type Env = { BS_API_KEY: string; BS_API_BASE?: string };

export const onRequestGet = async ({ params, env }: { params: { tag: string }; env: Env }) => {
  const json = (body: unknown, status = 200, cache = 'public, max-age=300') =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });
  let tag = String(params.tag ?? '').trim();
  try { tag = decodeURIComponent(tag); } catch { return json({ error: 'bad_request' }, 400, 'no-store'); } // Pages hands the segment over still encoded
  if (!tag.replace('#', '').trim()) return json({ error: 'bad_request' }, 400, 'no-store');
  const client = createClient({ base: env.BS_API_BASE ?? 'https://bsproxy.royaleapi.dev/v1', key: env.BS_API_KEY, maxPerSecond: 10 });
  try {
    return json(await lookupPlayer(tag, client, season));
  } catch (e) {
    if (e instanceof NotFoundError) return json({ error: 'not_found' }, 404, 'no-store');
    return json({ error: 'upstream' }, 502, 'no-store');
  }
};
