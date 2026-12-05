// Cron Worker: every hour, re-reads the battle logs of tracked players so their season history keeps growing.
import { createClient } from '../../src/collector/api';
import { rankedRows } from '../personal';
import { saveRows, staleTags, track, type D1Like } from '../store';

type Env = { BS_API_KEY: string; BS_API_BASE?: string; DB: D1Like };
const PER_RUN = 300;

export default {
  async scheduled(_event: unknown, env: Env) {
    const client = createClient({ base: env.BS_API_BASE ?? 'https://bsproxy.royaleapi.dev/v1', key: env.BS_API_KEY, maxPerSecond: 8 });
    for (const tag of await staleTags(env.DB, PER_RUN)) {
      try {
        const log = await client.battlelog(tag);
        await saveRows(env.DB, rankedRows(tag, log.items ?? []));
      } catch { /* keep going; the tag is retried next hour */ }
      await track(env.DB, tag, new Date().toISOString());
    }
  },
};
