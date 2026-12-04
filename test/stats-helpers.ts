import type { Match, Player } from '../src/shared/types';

let n = 0;
/** Build a 3v3 match. blue/red = brawler names; tags default to unique per call. */
export function mk(o: {
  blue: string[]; red: string[]; winner: 0 | 1 | null; map?: string; mode?: string; time?: string; rank?: number;
  blueTags?: string[]; redTags?: string[]; bans?: string[];
}): Match {
  const id = n++;
  const rank = o.rank ?? 13;
  const pl = (b: string, i: number, tags?: string[]): Player => ({
    tag: tags?.[i] ?? `#T${id}_${b}_${i}`, brawler: b, brawlerId: 0, rank, ban: o.bans?.[i] ?? null,
  });
  const time = o.time ?? new Date(Date.UTC(2026, 11, 1) + id * 3600_000).toISOString();
  const teams: [Player[], Player[]] = [o.blue.map((b, i) => pl(b, i, o.blueTags)), o.red.map((b, i) => pl(b, i, o.redTags))];
  return { key: time + id, time, mode: o.mode ?? 'gemGrab', map: o.map ?? 'Hard Rock Mine', type: 'soloRanked', teams, winner: o.winner, duration: 100 };
}
