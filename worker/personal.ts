import { normalizeBattle } from '../src/collector/normalize';

/** One ranked game of one player, as stored in D1 (table `battles`). */
export type Row = {
  tag: string; key: string; time: string; map: string; mode: string; brawler: string; win: 0 | 1; rank: number | null;
  k: number | null; d: number | null; dd: number | null; dt: number | null; h: number | null; ms: number | null; mt: string | null;
};

type Agg = { games: number; wins: number; k: number | null; d: number | null; dd: number | null };
export type Personal = {
  games: number; wins: number; rank: number | null;
  brawlers: Record<string, Agg>;
  maps: Record<string, { mode: string; games: number; wins: number }>;
};
type Item = { name: string };
export type Unlocked = Record<string, { gadgets: [string[], number]; starPowers: [string[], number]; gears: [string[], number]; hyperCharges: [string[], number] }>;

/** The player's own decided ranked games from a battle log. */
export function rankedRows(tag: string, items: unknown[]): Row[] {
  const rows: Row[] = [];
  for (const it of items) {
    const m = normalizeBattle(it, tag);
    if (!m || m.winner === null) continue;
    const side = m.teams.findIndex((t) => t.some((p) => p.tag === tag));
    const me = m.teams[side].find((p) => p.tag === tag)!;
    rows.push({
      tag, key: m.key, time: m.time, map: m.map, mode: m.mode, brawler: me.brawler, win: m.winner === side ? 1 : 0, rank: me.rank,
      k: me.st?.k ?? null, d: me.st?.d ?? null, dd: me.st?.dd ?? null, dt: me.st?.dt ?? null, h: me.st?.h ?? null,
      ms: me.st?.ms ?? null, mt: me.st?.mt ?? null,
    });
  }
  return rows;
}

export function summarize(rows: Row[], seasonStart: string): Personal {
  const season = rows.filter((r) => r.time >= seasonStart).sort((a, b) => a.time.localeCompare(b.time));
  const out: Personal = { games: 0, wins: 0, rank: null, brawlers: {}, maps: {} };
  const sums: Record<string, { k: number; d: number; dd: number; n: number }> = {};
  for (const r of season) {
    out.games++; out.wins += r.win;
    if (r.rank !== null) out.rank = r.rank;
    const b = (out.brawlers[r.brawler] ??= { games: 0, wins: 0, k: null, d: null, dd: null });
    b.games++; b.wins += r.win;
    if (r.k !== null) {
      const s = (sums[r.brawler] ??= { k: 0, d: 0, dd: 0, n: 0 });
      s.k += r.k; s.d += r.d ?? 0; s.dd += r.dd ?? 0; s.n++;
    }
    const m = (out.maps[r.map] ??= { mode: r.mode, games: 0, wins: 0 });
    m.games++; m.wins += r.win;
  }
  for (const [name, s] of Object.entries(sums)) {
    const r2 = (x: number) => Math.round(x * 100) / 100;
    Object.assign(out.brawlers[name], { k: r2(s.k / s.n), d: r2(s.d / s.n), dd: Math.round(s.dd / s.n) });
  }
  return out;
}

/** What the player has unlocked on each brawler, against the brawler's totals from /brawlers. */
export function unlocked(profile: any, ref: any): Unlocked {
  const totals = new Map<string, any>((ref?.items ?? []).map((b: any) => [b.name, b]));
  const names = (xs: Item[] | undefined) => (xs ?? []).map((x) => x.name);
  const out: Unlocked = {};
  for (const b of profile.brawlers ?? []) {
    const t = totals.get(b.name) ?? {};
    out[b.name] = {
      gadgets: [names(b.gadgets), (t.gadgets ?? []).length],
      starPowers: [names(b.starPowers), (t.starPowers ?? []).length],
      gears: [names(b.gears), (t.gears ?? []).length],
      hyperCharges: [names(b.hyperCharges), (t.hyperCharges ?? []).length],
    };
  }
  return out;
}
