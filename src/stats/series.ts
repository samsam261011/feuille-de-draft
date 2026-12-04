import type { Match } from '../shared/types';

const GAP_MS = 15 * 60_000;

const lineup = (m: Match) =>
  m.map + '|' + m.teams.flat().map((p) => p.tag + ':' + p.brawler).sort().join(',');

/** Rounds of one best-of-3: same map, same 6 players on the same brawlers, each round ≤ 15 min after the previous. */
export function groupSeries(matches: Match[]): Match[][] {
  const byLineup = new Map<string, Match[]>();
  for (const m of matches) {
    const k = lineup(m);
    (byLineup.get(k) ?? byLineup.set(k, []).get(k)!).push(m);
  }
  const out: Match[][] = [];
  for (const group of byLineup.values()) {
    group.sort((a, b) => a.time.localeCompare(b.time));
    let cur: Match[] = [];
    for (const m of group) {
      if (cur.length && Date.parse(m.time) - Date.parse(cur[cur.length - 1].time) > GAP_MS) { out.push(cur); cur = []; }
      cur.push(m);
    }
    if (cur.length) out.push(cur);
  }
  return out;
}
