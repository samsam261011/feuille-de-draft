// npx tsx src/stats/build.ts  — data/raw/*.jsonl -> site/public/stats/*.json
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { buildStats, type Season } from './aggregate';
import type { Match } from '../shared/types';
import { MasteryIndex, type MasteryLine } from '../collector/mastery';
import { TIERS } from '../shared/types';

const OUT = 'site/public/stats';
const POOL_DAYS = 14;

const season: Season = JSON.parse(await readFile('config/season.json', 'utf8'));
const all = (await readdir('data/raw')).filter((f) => f.endsWith('.jsonl') && f.slice(0, 10) >= season.seasonStart).sort();
const files = all.filter((f) => !f.includes('mastery'));
const masteryFiles = all.filter((f) => f.includes('mastery'));
const matches: Match[] = [];
for (const f of files)
  for (const line of (await readFile(`data/raw/${f}`, 'utf8')).split('\n'))
    if (line) { try { matches.push(JSON.parse(line)); } catch { /* a line still being written by the collector */ } }

const masteryLines: MasteryLine[] = [];
for (const f of masteryFiles)
  for (const line of (await readFile(`data/raw/${f}`, 'utf8')).split('\n'))
    if (line) { try { masteryLines.push(JSON.parse(line)); } catch { /* line being written */ } }
const stats = buildStats(matches, season, new Date(), new MasteryIndex(masteryLines));
await mkdir(OUT, { recursive: true });
// File names: 'masters+' is written as 'masters-plus' (a '+' in a URL is fragile); the old name is kept for older pages.
const fileOf = (t: string) => t.replace('+', '-plus');
for (const t of TIERS) {
  await writeFile(`${OUT}/${fileOf(t)}.json`, JSON.stringify(stats[t]));
  if (t.includes('+')) await writeFile(`${OUT}/${t}.json`, JSON.stringify(stats[t]));
}

const since = new Date(Date.now() - POOL_DAYS * 86_400_000).toISOString();
const pool = new Map<string, string>();
const mapIds = new Map<string, number>();
const brawlerIds: Record<string, number> = {};
for (const m of matches) {
  if (m.time >= since) pool.set(m.map, m.mode);
  if (m.mapId) mapIds.set(m.map, m.mapId);
  for (const p of m.teams.flat()) if (p.brawlerId) brawlerIds[p.brawler] = p.brawlerId;
}
const meta = {
  generatedAt: new Date().toISOString(),
  rawMatches: matches.length,
  gamesPerTier: Object.fromEntries(TIERS.map((t) => [t, Math.round(stats[t].games)])),
  brawlerIds,
  mapPool: [...pool].map(([map, mode]) => ({ map, mode, id: mapIds.get(map) ?? null })).sort((a, b) => a.mode.localeCompare(b.mode) || a.map.localeCompare(b.map)),
  reference: 'masters+',
};
await writeFile(`${OUT}/meta.json`, JSON.stringify(meta, null, 1));
console.log(JSON.stringify({ rawMatches: meta.rawMatches, gamesPerTier: meta.gamesPerTier, maps: meta.mapPool.length }));
