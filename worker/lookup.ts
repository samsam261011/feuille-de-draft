import { NotFoundError, type Client } from '../src/collector/api';
import type { Season } from '../src/stats/aggregate';
import { normalizeTag } from '../src/shared/tag';
import { isExperienced } from '../src/collector/mastery';
import { rankedRows, unlocked, type Row, type Unlocked } from './personal';

export type PlayerInfo = {
  tag: string; name: string; rank: number | null; playable: string[]; mastery: Record<string, number>;
  masteryLevel: Record<string, 'exp' | 'nov'>; unlocked: Unlocked;
  rows: Row[]; // the player's ranked games from the current battle log
  ranked: { rank: number | null; name: string | null; elo: number | null; seasonBest: string | null; allTimeBest: string | null };
  account: { trophies: number; highestTrophies: number; prestige: number; level: number; wins3v3: number };
  brawlers: { name: string; trophies: number; prestige: number; power: number }[]; // by trophies, for the profile
};

/** The proxy occasionally answers 404 for a real tag: a second try tells a real "not found" from a hiccup. */
async function getPlayer(client: Client, tag: string) {
  try { return await client.player(tag); }
  catch (e) {
    if (!(e instanceof NotFoundError)) throw e;
    await new Promise((r) => setTimeout(r, 400));
    return client.player(tag);
  }
}

export async function lookupPlayer(rawTag: string, client: Client, season: Season): Promise<PlayerInfo> {
  const tag = normalizeTag(rawTag);
  const [player, log, ref] = await Promise.all([
    getPlayer(client, tag),
    client.battlelog(tag).catch(() => ({ items: [] })),
    client.brawlers().catch(() => ({ items: [] })),
  ]);
  const brawlers: { name: string; power: number; trophies: number; prestigeLevel?: number }[] = player.brawlers ?? [];
  const cfg = season.mastery ?? { prestige: 1, trophies: 750 };
  const max = Math.max(1, ...brawlers.map((b) => b.trophies ?? 0));

  // Official ranked rank from the profile (1-22); else the newest ranked game in the battle log.
  let rank: number | null = Number.isInteger(player.rankedRank) && player.rankedRank >= 1 && player.rankedRank <= 22 ? player.rankedRank : null;
  const ranked = (log.items ?? [])
    .filter((it: any) => it.battle?.type === 'soloRanked' || it.battle?.type === 'teamRanked')
    .sort((a: any, b: any) => String(b.battleTime).localeCompare(String(a.battleTime)));
  if (rank === null) for (const it of ranked) {
    const me = it.battle.teams?.flat().find((p: any) => p.tag === tag);
    if (me && Number.isInteger(me.brawler?.trophies)) { rank = me.brawler.trophies; break; }
  }

  const playable = new Set([...brawlers.filter((b) => b.power >= 11).map((b) => b.name), ...season.trialBrawlers]);
  return {
    tag, name: player.name, rank,
    playable: [...playable],
    mastery: Object.fromEntries(brawlers.map((b) => [b.name, Math.round(((b.trophies ?? 0) / max) * 100) / 100])),
    masteryLevel: Object.fromEntries(brawlers.map((b) => [b.name, isExperienced([b.trophies ?? 0, b.prestigeLevel ?? 0], cfg) ? 'exp' : 'nov'])),
    unlocked: unlocked(player, ref),
    rows: rankedRows(tag, log.items ?? []),
    ranked: {
      rank, name: player.rankedRankName ?? null, elo: player.rankedElo ?? null,
      seasonBest: player.highestSeasonRankedRankName ?? null, allTimeBest: player.highestAllTimeRankedRankName ?? null,
    },
    account: {
      trophies: player.trophies ?? 0, highestTrophies: player.highestTrophies ?? 0, prestige: player.totalPrestigeLevel ?? 0,
      level: player.expLevel ?? 0, wins3v3: player['3vs3Victories'] ?? 0,
    },
    brawlers: brawlers.map((b) => ({ name: b.name, trophies: b.trophies ?? 0, prestige: b.prestigeLevel ?? 0, power: b.power ?? 0 }))
      .sort((a, b) => b.trophies - a.trophies),
  };
}
