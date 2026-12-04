// Day-1 check: npx tsx src/collector/inspect.ts [country]
import { clientFromEnv } from './api';

const KNOWN = new Set([
  '.battleTime', '.event.id', '.event.mode', '.event.modeId', '.event.map', '.battle.mode', '.battle.type',
  '.battle.result', '.battle.duration', '.battle.trophyChange',
  ...['tag', 'name', 'brawler.id', 'brawler.name', 'brawler.power', 'brawler.trophies', 'bannedBrawler.id', 'bannedBrawler.name',
    'stats.kills', 'stats.deaths', 'stats.damageDealt', 'stats.healing', 'stats.damageTaken', 'stats.modeStat.type', 'stats.modeStat.value',
  ].flatMap((k) => ['.battle.teams[][].' + k, '.battle.starPlayer.' + k.replace(/^stats.*/, 'x')]),
  '.battle.starPlayer',
]);

function* paths(o: unknown, p = ''): Generator<string> {
  if (Array.isArray(o)) for (const v of o) yield* paths(v, p + '[]');
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) yield* paths(v, p + '.' + k);
  else yield p;
}

const country = process.argv[2] ?? 'FR';
const client = await clientFromEnv();
const tags: string[] = (await client.rankingsPlayers(country)).items.slice(0, 20).map((x: any) => x.tag);
const types = new Map<string, number>(), ranks = new Map<number, number>(), unknown = new Set<string>();
for (const tag of tags) {
  const items: any[] = (await client.battlelog(tag)).items ?? [];
  for (const it of items) {
    const t = it.battle?.type;
    types.set(t, (types.get(t) ?? 0) + 1);
    if (t !== 'soloRanked' && t !== 'teamRanked') continue;
    for (const p of it.battle.teams.flat()) ranks.set(p.brawler.trophies, (ranks.get(p.brawler.trophies) ?? 0) + 1);
    for (const p of paths(it)) if (!KNOWN.has(p)) unknown.add(p);
  }
}
console.log('battle.type counts:', Object.fromEntries(types));
console.log('brawler.trophies in ranked items:', Object.fromEntries([...ranks].sort((a, b) => a[0] - b[0])));
console.log('unknown field paths in ranked items:', [...unknown].sort());
