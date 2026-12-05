import type { Client } from '../src/collector/api';
import type { Season } from '../src/stats/aggregate';
import { normalizeTag } from '../src/shared/tag';
import { isExperienced } from '../src/collector/mastery';
import { rankedRows, unlocked, type Row, type Unlocked } from './personal';

export type PlayerInfo = {
  tag: string; name: string; rank: number | null; playable: string[]; mastery: Record<string, number>;
  masteryLevel: Record<string, 'exp' | 'nov'>; unlocked: Unlocked;
  rows: Row[]; // the player's ranked games from the current battle log
};

export async function lookupPlayer(rawTag: string, client: Client, season: Season): Promise<PlayerInfo> {
  const tag = normalizeTag(rawTag);
  const [player, log, ref] = await Promise.all([
    client.player(tag),
    client.battlelog(tag).catch(() => ({ items: [] })),
    client.brawlers().catch(() => ({ items: [] })),
  ]);
  const brawlers: { name: string; power: number; trophies: number; prestigeLevel?: number }[] = player.brawlers ?? [];
  const cfg = season.mastery ?? { prestige: 1, trophies: 750 };
  const max = Math.max(1, ...brawlers.map((b) => b.trophies ?? 0));

  let rank: number | null = null;
  const ranked = (log.items ?? [])
    .filter((it: any) => it.battle?.type === 'soloRanked' || it.battle?.type === 'teamRanked')
    .sort((a: any, b: any) => String(b.battleTime).localeCompare(String(a.battleTime)));
  for (const it of ranked) {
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
  };
}
