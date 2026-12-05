// Cloudflare Pages Function: GET /api/player/:tag (same origin as the site, so no CORS needed)
import { createClient, NotFoundError } from '../../../src/collector/api';
import { lookupPlayer } from '../../../worker/lookup';
import { summarize } from '../../../worker/personal';
import { saveRows, track, loadRows, type D1Like } from '../../../worker/store';
import season from '../../../config/season.json';

type Env = { BS_API_KEY: string; BS_API_BASE?: string; DB?: D1Like };

export const onRequestGet = async ({ params, env }: { params: { tag: string }; env: Env }) => {
  const json = (body: unknown, status = 200, cache = 'private, max-age=60') =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });
  let tag = String(params.tag ?? '').trim();
  try { tag = decodeURIComponent(tag); } catch { return json({ error: 'bad_request' }, 400, 'no-store'); } // Pages hands the segment over still encoded
  if (!tag.replace('#', '').trim()) return json({ error: 'bad_request' }, 400, 'no-store');
  const client = createClient({ base: env.BS_API_BASE ?? 'https://bsproxy.royaleapi.dev/v1', key: env.BS_API_KEY, maxPerSecond: 10 });
  try {
    const { rows, ...info } = await lookupPlayer(tag, client, season);
    let history = rows;
    if (env.DB) {
      // Keep the whole season: store what the battle log holds now, then read everything stored so far.
      await saveRows(env.DB, rows);
      await track(env.DB, info.tag, new Date().toISOString());
      history = await loadRows(env.DB, info.tag, season.seasonStart);
    }
    return json({ ...info, personal: summarize(history, season.seasonStart), tracked: !!env.DB });
  } catch (e) {
    if (e instanceof NotFoundError) return json({ error: 'not_found' }, 404, 'no-store');
    return json({ error: 'upstream' }, 502, 'no-store');
  }
};
