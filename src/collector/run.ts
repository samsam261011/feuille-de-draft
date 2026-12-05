// npx tsx src/collector/run.ts --minutes 50
import { mkdir, readFile, writeFile, appendFile, readdir } from 'node:fs/promises';
import { clientFromEnv, NotFoundError } from './api';
import { normalizeBattle } from './normalize';
import { PlayerQueue } from './queue';
import { masterySnapshot } from './mastery';
import { lobbyTier, tierOf } from '../shared/tiers';
import { TIERS, type Tier } from '../shared/types';

const DATA = 'data';
const SEED_COUNTRIES = ['global', 'FR', 'US', 'BR'];
const BATCH = 20;
const QUEUE_MAX = 200_000;

const minutes = Number(process.argv[process.argv.indexOf('--minutes') + 1]) || 50;
const deadline = Date.now() + minutes * 60_000;

async function readJson<T>(path: string, fallback: T): Promise<T> {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch { return fallback; }
}

await mkdir(`${DATA}/raw`, { recursive: true });
const client = await clientFromEnv();
const queue = new PlayerQueue(await readJson(`${DATA}/queue.json`, []));
const counts: Record<Tier, number> = { ...Object.fromEntries(TIERS.map((t) => [t, 0])), ...(await readJson(`${DATA}/counts.json`, {})) } as any;
const heartbeat = await readJson(`${DATA}/heartbeat.json`, { lastRun: 0, newMatches: 0, zeroRuns: 0 });

// Keys already stored in the last 2 daily files (battle logs hold ~25 games, rarely older than 2 days for active players).
const seen = new Set<string>();
const files = (await readdir(`${DATA}/raw`)).filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f)).sort().slice(-2);
for (const f of files) for (const line of (await readFile(`${DATA}/raw/${f}`, 'utf8')).split('\n')) if (line) seen.add(JSON.parse(line).key);

if (queue.size === 0) {
  for (const c of SEED_COUNTRIES) {
    for (const p of (await client.rankingsPlayers(c)).items ?? []) queue.add(p.tag, null);
  }
}

let newMatches = 0, fetched = 0, errors = 0;
while (Date.now() < deadline) {
  const tags = queue.next(BATCH, Date.now(), counts);
  if (tags.length === 0) break;
  for (const tag of tags) {
    if (Date.now() >= deadline) break;
    fetched++;
    let items: unknown[] = [];
    try { items = (await client.battlelog(tag)).items ?? []; }
    catch (e) {
      errors++;
      queue.markFetched(tag, Date.now(), 0, null);
      if (!(e instanceof NotFoundError) && errors > 50) throw e;
      continue;
    }
    let fresh = 0, ownTier: Tier | null = null;
    const playedBrawlers = new Set<string>();
    const day = new Date().toISOString().slice(0, 10);
    const lines: string[] = [];
    for (const it of items) {
      const m = normalizeBattle(it, tag);
      if (!m) continue;
      const me = m.teams.flat().find((p) => p.tag === tag);
      if (me) playedBrawlers.add(me.brawler);
      if (!ownTier && me?.rank) ownTier = tierOf(me.rank);
      for (const p of m.teams.flat()) if (p.tag !== tag) queue.add(p.tag, p.rank ? tierOf(p.rank) : null);
      if (seen.has(m.key)) continue;
      seen.add(m.key); fresh++;
      lines.push(JSON.stringify(m));
      const t = lobbyTier(m);
      if (t) counts[t]++;
    }
    if (lines.length) await appendFile(`${DATA}/raw/${day}.jsonl`, lines.join('\n') + '\n');
    // v2: trophies and prestige of this player on the brawlers they play in ranked (at most once a day).
    if (playedBrawlers.size && queue.needsProfile(tag, Date.now())) {
      try {
        const profile = await client.player(tag);
        const snap = masterySnapshot(profile, [...playedBrawlers], new Date().toISOString());
        if (Object.keys(snap.b).length) await appendFile(`${DATA}/raw/${day}-mastery.jsonl`, JSON.stringify(snap) + '\n');
        queue.markProfiled(tag, Date.now());
      } catch { errors++; }
    }
    newMatches += fresh;
    queue.markFetched(tag, Date.now(), fresh, ownTier);
  }
  await writeFile(`${DATA}/queue.json`, JSON.stringify(queue.toJSON()));
  await writeFile(`${DATA}/counts.json`, JSON.stringify(counts));
}

queue.prune(QUEUE_MAX);
await writeFile(`${DATA}/queue.json`, JSON.stringify(queue.toJSON()));
await writeFile(`${DATA}/counts.json`, JSON.stringify(counts));
await writeFile(`${DATA}/heartbeat.json`, JSON.stringify({
  lastRun: Date.now(), newMatches, zeroRuns: newMatches === 0 ? heartbeat.zeroRuns + 1 : 0,
}));
console.log(JSON.stringify({ fetched, newMatches, errors, queue: queue.size, counts }));
