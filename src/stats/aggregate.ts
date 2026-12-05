import type { Match, Tier } from '../shared/types';
import { TIERS } from '../shared/types';
import { lobbyTier } from '../shared/tiers';
import { groupSeries } from './series';
import { shrink, wilson } from './shrink';
import { isExperienced, type MasteryConfig, type MasteryIndex } from '../collector/mastery';

export const PLAYER_CAP = 30;    // max weighted games one player adds to one cell
export const MIN_GAMES = 30;     // below this a map cell is labelled as coming from its mode
export const MIN_PAIR = 30;      // min games for a counter/synergy pair
export const STALE_MIN = 100;
export const K = 50;             // shrinkage strength of a rate toward its parent
export const K_PAIR = 100;       // shrinkage of a counter/synergy delta toward 0    // games needed after a patch before a changed brawler's new stats replace the old ones
const SEASON_START_DAYS = 7;     // games in the first days after a reset weigh half

export type Season = { seasonStart: string; trialBrawlers: string[]; periods: { start: string; changed: string[] }[]; mastery?: MasteryConfig };
export type SplitStat = { w: number; n: number };
export type GameAvg = { k: number; d: number; dd: number; dt: number; h: number; ms: number | null; mt: string | null; n: number };
export type BrawlerStat = {
  w: number; n: number; pick: number; lo: number; hi: number; level: 'map' | 'mode'; stale?: boolean;
  exp?: SplitStat; nov?: SplitStat; // players who master this brawler vs players who don't (v2)
  avg?: GameAvg;                     // average in-game stats (v2)
};
export type PairStat = { d: number; n: number };
export type StatsFile = {
  tier: Tier;
  generatedAt: string;
  games: number;
  maps: Record<string, { mode: string; games: number; brawlers: Record<string, BrawlerStat>; bans: Record<string, number> }>;
  modes: Record<string, { rates: Record<string, { w: number; n: number }>; counters: Record<string, Record<string, PairStat>>; synergy: Record<string, Record<string, PairStat>> }>;
  trial: string[];
};

/** Win/weight accumulator with a per-player cap per cell. */
class Acc {
  w = new Map<string, number>();
  n = new Map<string, number>();
  private perPlayer = new Map<string, number>();
  add(cell: string, player: string | null, win: boolean, weight: number) {
    if (player !== null) {
      const pk = cell + '#' + player;
      const used = this.perPlayer.get(pk) ?? 0;
      weight = Math.min(weight, PLAYER_CAP - used);
      if (weight <= 0) return;
      this.perPlayer.set(pk, used + weight);
    }
    this.n.set(cell, (this.n.get(cell) ?? 0) + weight);
    if (win) this.w.set(cell, (this.w.get(cell) ?? 0) + weight);
  }
  get(cell: string) { return { wins: this.w.get(cell) ?? 0, n: this.n.get(cell) ?? 0 }; }
}

type Sums = { w: number; k: number; d: number; dd: number; dt: number; h: number; ms: number; msw: number; mt: string | null };
type Accs = { cell: Acc; games: Acc; pickAcc: Acc; banAcc: Acc; pair: Acc; split: Acc; sums: Map<string, Sums> };
const newAccs = (): Accs => ({ cell: new Acc(), games: new Acc(), pickAcc: new Acc(), banAcc: new Acc(), pair: new Acc(), split: new Acc(), sums: new Map() });
const DEFAULT_MASTERY: MasteryConfig = { prestige: 1, trophies: 750 };

function accumulate(matches: Match[], season: Season, accs: Accs, modeOfMap: Map<string, string>, mastery?: MasteryIndex) {
  const cfg = season.mastery ?? DEFAULT_MASTERY;
  const start = Date.parse(season.seasonStart);
  for (const series of groupSeries(matches)) {
    const decided = series.filter((m) => m.winner !== null);
    for (const m of decided) {
      const tier = lobbyTier(m);
      if (!tier) continue;
      const days = (Date.parse(m.time) - start) / 86_400_000;
      const weight = (1 / decided.length) * (days >= 0 && days < SEASON_START_DAYS ? 0.5 : 1);
      modeOfMap.set(m.map, m.mode);
      const mapKey = `${tier}|map|${m.map}`, modeKey = `${tier}|mode|${m.mode}`, allKey = `all|mode|${m.mode}`;
      accs.games.add(mapKey, null, false, weight);
      const banned = new Set(m.teams.flat().map((p) => p.ban).filter((b): b is string => !!b));
      for (const b of banned) accs.banAcc.add(mapKey + '|' + b, null, true, weight);
      m.teams.forEach((team, ti) => {
        const win = m.winner === ti;
        const enemies = m.teams[1 - ti];
        for (const p of team) {
          accs.pickAcc.add(mapKey + '|' + p.brawler, null, true, weight);
          accs.cell.add(mapKey + '|' + p.brawler, p.tag, win, weight);
          const mm = mastery?.get(p.tag, p.brawler, m.time);
          if (mm) accs.split.add(`${mapKey}|${p.brawler}|${isExperienced(mm, cfg) ? 'exp' : 'nov'}`, p.tag, win, weight);
          if (p.st) {
            const k = mapKey + '|' + p.brawler;
            const t = accs.sums.get(k) ?? { w: 0, k: 0, d: 0, dd: 0, dt: 0, h: 0, ms: 0, msw: 0, mt: null };
            t.w += weight; t.k += weight * p.st.k; t.d += weight * p.st.d; t.dd += weight * p.st.dd; t.dt += weight * p.st.dt; t.h += weight * p.st.h;
            if (p.st.ms !== null) { t.ms += weight * p.st.ms; t.msw += weight; t.mt = p.st.mt; }
            accs.sums.set(k, t);
          }
          accs.cell.add(modeKey + '|' + p.brawler, p.tag, win, weight);
          accs.cell.add(allKey + '|' + p.brawler, p.tag, win, weight);
          for (const e of enemies) accs.pair.add(`${modeKey}|vs|${p.brawler}|${e.brawler}`, null, win, weight);
          for (const a of team) if (a !== p) accs.pair.add(`${modeKey}|with|${p.brawler}|${a.brawler}`, null, win, weight);
        }
      });
    }
  }
}

export function buildStats(input: Match[], season: Season, now = new Date(), mastery?: MasteryIndex): Record<Tier, StatsFile> {
  // Dedup by key (the same game is stored again when an idle player is re-fetched days later)
  // and keep only games of the current season (rank indices from an older season mean something else).
  const byKey = new Map<string, Match>();
  for (const m of input) if (m.time >= season.seasonStart) byKey.set(m.key, m);
  const matches = [...byKey.values()];
  const period = season.periods[season.periods.length - 1];
  const changed = new Set(period?.changed ?? []);
  const modeOfMap = new Map<string, string>();
  const all = newAccs();
  accumulate(matches, season, all, modeOfMap, mastery);
  const recent = newAccs();
  if (changed.size) accumulate(matches.filter((m) => m.time >= period.start), season, recent, new Map());

  const out = {} as Record<Tier, StatsFile>;
  for (const tier of TIERS) {
    const file: StatsFile = { tier, generatedAt: now.toISOString(), games: 0, maps: {}, modes: {}, trial: season.trialBrawlers };
    const brawlersIn = (prefix: string, acc: Acc) => {
      const set = new Set<string>();
      for (const k of acc.n.keys()) if (k.startsWith(prefix)) set.add(k.slice(prefix.length));
      return set;
    };

    // Mode level: each rate is shrunk toward its parent computed WITHOUT its own games
    // (the other tiers, then 50 %), so a few games are never counted twice.
    const modes = new Set([...modeOfMap.values()]);
    const modeParent = new Map<string, number>();
    for (const mode of modes) {
      const modeKey = `${tier}|mode|${mode}`;
      const rates: Record<string, { w: number; n: number }> = {};
      for (const b of brawlersIn(modeKey + '|', all.cell)) {
        const { wins, n } = all.cell.get(`${modeKey}|${b}`);
        const allTiers = all.cell.get(`all|mode|${mode}|${b}`);
        const otherTiers = shrink(allTiers.wins - wins, allTiers.n - n, 0.5, K);
        modeParent.set(`${mode}|${b}`, otherTiers);
        rates[b] = { w: shrink(wins, n, otherTiers, K), n };
      }
      if (!Object.keys(rates).length) continue;
      const pairs = (rel: 'vs' | 'with') => {
        const res: Record<string, Record<string, PairStat>> = {};
        const prefix = `${modeKey}|${rel}|`;
        for (const k of all.pair.n.keys()) {
          if (!k.startsWith(prefix)) continue;
          const [a, b] = k.slice(prefix.length).split('|');
          const { wins, n } = all.pair.get(k);
          const base = all.cell.get(`${modeKey}|${a}`);
          if (n < MIN_PAIR || !base.n) continue;
          const raw = wins / n - base.wins / base.n;
          (res[a] ??= {})[b] = { d: (raw * n) / (n + K_PAIR), n };
        }
        return res;
      };
      file.modes[mode] = { rates, counters: pairs('vs'), synergy: pairs('with') };
    }

    // Map level, shrunk toward the tier's mode rate.
    for (const [map, mode] of modeOfMap) {
      const mapKey = `${tier}|map|${map}`;
      const games = all.games.get(mapKey).n;
      if (!games) continue;
      file.games += games;
      const brawlers: Record<string, BrawlerStat> = {};
      for (const b of brawlersIn(mapKey + '|', all.cell)) {
        const useRecent = changed.has(b) && recent.cell.get(`${mapKey}|${b}`).n >= STALE_MIN;
        const src = useRecent ? recent : all;
        const { wins, n } = src.cell.get(`${mapKey}|${b}`);
        // Parent = the same tier and mode on the OTHER maps, itself shrunk toward the other tiers.
        const tierMode = all.cell.get(`${tier}|mode|${mode}|${b}`);
        const parent = shrink(tierMode.wins - wins, tierMode.n - n, modeParent.get(`${mode}|${b}`) ?? 0.5, K);
        const w = shrink(wins, n, parent, K);
        const [rlo, rhi] = wilson(wins, n); // honest width: from the games on this map only
        const lo = Math.min(rlo, w), hi = Math.max(rhi, w);
        brawlers[b] = { w, n, pick: src.pickAcc.get(`${mapKey}|${b}`).n / games, lo, hi, level: n >= MIN_GAMES ? 'map' : 'mode' };
        if (changed.has(b) && !useRecent) brawlers[b].stale = true;
        // v2: mastery split, each side shrunk toward this cell's own raw rate
        const cellRate = n ? wins / n : w;
        for (const side of ['exp', 'nov'] as const) {
          const sp = src.split.get(`${mapKey}|${b}|${side}`);
          if (sp.n > 0) brawlers[b][side] = { w: shrink(sp.wins, sp.n, cellRate, K), n: sp.n };
        }
        const t = src.sums.get(`${mapKey}|${b}`);
        if (t && t.w > 0) {
          const r2 = (x: number) => Math.round(x * 100) / 100;
          brawlers[b].avg = {
            k: r2(t.k / t.w), d: r2(t.d / t.w), dd: Math.round(t.dd / t.w), dt: Math.round(t.dt / t.w), h: Math.round(t.h / t.w),
            ms: t.msw ? r2(t.ms / t.msw) : null, mt: t.mt, n: r2(t.w),
          };
        }
      }
      const bans: Record<string, number> = {};
      for (const b of brawlersIn(mapKey + '|', all.banAcc)) bans[b] = all.banAcc.get(`${mapKey}|${b}`).n / games;
      file.maps[map] = { mode, games, brawlers, bans };
    }
    out[tier] = file;
  }
  return out;
}
