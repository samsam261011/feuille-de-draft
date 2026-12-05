import type { Tier } from '../shared/types';
import { MIN_GAMES, type StatsFile, type GameAvg } from '../stats/aggregate';
import { shrink } from '../stats/shrink';

export type Slot = 'first' | 'middle' | 'last';
export type DraftState = {
  tier: Tier;
  map: string;
  solo: boolean;
  bans: string[];
  allies: string[];
  enemies: string[];
  slot: Slot;
  pool?: string[];                  // playable brawlers (power 11 + trial); undefined = all
  mastery?: Record<string, number>; // 0..1
  masteryLevel?: Record<string, 'exp' | 'nov'>;                // the player's own level on each brawler (v2)
  personal?: Record<string, { games: number; wins: number }>; // the player's own ranked results this season (v2)
};
export type Rec = {
  brawler: string; score: number; w: number; n: number; lo: number; hi: number; reasons: string[]; tie: boolean; trap: boolean; level: 'map' | 'mode';
  basis: 'exp' | 'nov' | 'all';                  // which rate w comes from
  you?: { games: number; wins: number };          // the player's own results with this brawler
  avg?: GameAvg;                                  // average in-game stats on this map and tier
};

const MASTERY_WEIGHT = 0.02;
const TRAP_GAP = 0.03;
const pts = (d: number) => (d >= 0 ? '+' : '−') + Math.abs(Math.round(d * 100));
const pct = (w: number) => Math.round(w * 100) + ' %';
const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export function assistantMode(tier: Tier): 'team-fill' | 'ban-then-fill' | 'full-draft' {
  return tier === 'bronze-gold' ? 'team-fill' : tier === 'diamond' ? 'ban-then-fill' : 'full-draft';
}

export function recommend(state: DraftState, stats: StatsFile, ref: StatsFile): Rec[] {
  const map = stats.maps[state.map];
  if (!map) return [];
  const mode = stats.modes[map.mode];
  const taken = new Set([...state.bans, ...state.allies, ...state.enemies]);
  const pool = state.pool ? new Set(state.pool) : null;
  const synergyWeight = state.solo ? 0.5 : 1;

  const recs: Rec[] = [];
  for (const [name, s] of Object.entries(map.brawlers)) {
    if (taken.has(name) || (pool && !pool.has(name))) continue;
    // Rate that fits this player: split by mastery when measured on 30+ games, then their own results from 10 games.
    let w = s.w, basis: Rec['basis'] = 'all';
    const lvl = state.masteryLevel?.[name];
    const split = lvl ? s[lvl] : undefined;
    if (lvl && split && split.n >= MIN_GAMES) { w = split.w; basis = lvl; }
    const reasons: string[] = [
      `${pct(w)} sur cette map à ton niveau${basis === 'exp' ? ', chez ceux qui le maîtrisent' : basis === 'nov' ? ', chez ceux qui le découvrent' : ''}`,
    ];
    const you = state.personal?.[name];
    if (you && you.games >= 10) {
      w = shrink(you.wins, you.games, w, 20);
      reasons.push(`toi : ${pct(you.wins / you.games)} sur ${you.games} parties`);
    }
    let score = w;

    for (const e of state.enemies) {
      const c = mode?.counters[name]?.[e];
      if (!c) continue;
      score += c.d;
      if (Math.abs(c.d) >= 0.02) reasons.push(c.d > 0 ? `contre ${title(e)} ${pts(c.d)}` : `souffre contre ${title(e)} ${pts(c.d)}`);
    }
    for (const a of state.allies) {
      const c = mode?.synergy[name]?.[a];
      if (!c) continue;
      score += synergyWeight * c.d;
      if (Math.abs(c.d) >= 0.02) reasons.push(`${c.d > 0 ? 'bon' : 'mauvais'} avec ${title(a)} ${pts(c.d)}`);
    }
    const m = state.mastery?.[name] ?? 0;
    score += MASTERY_WEIGHT * m;
    if (m >= 0.6) reasons.push('tu le maîtrises');

    if (state.slot !== 'last') {
      // Worst counter still available to the enemy (not banned, not already picked).
      let worst = 0, by = '';
      for (const [e, c] of Object.entries(mode?.counters[name] ?? {}))
        if (!taken.has(e) && c.d < worst) { worst = c.d; by = e; }
      if (worst < 0) {
        score += state.slot === 'first' ? worst : worst / 2;
        if (worst <= -0.03) reasons.push(`risque : contré par ${title(by)} ${pts(worst)}`);
      }
    }

    const refW = ref.maps[state.map]?.brawlers[name]?.w;
    const trap = refW !== undefined && refW - s.w >= TRAP_GAP;
    if (trap) reasons.push(`piège à ton niveau : ${pct(refW!)} chez les Masters+`);
    const shift = score - s.w;
    recs.push({ brawler: name, score, w, n: s.n, lo: s.lo + shift, hi: s.hi + shift, reasons, tie: false, trap, level: s.level, basis, you, avg: s.avg });
  }

  // Brawlers with too few games on this map never lead: reliable ones first, then by score.
  const reliable = (r: Rec) => (r.n >= MIN_GAMES ? 1 : 0);
  recs.sort((a, b) => reliable(b) - reliable(a) || b.score - a.score);
  const top = recs.slice(0, 5);
  for (let i = 1; i < top.length; i++) top[i].tie = top[i].hi >= top[0].lo;
  if (top.length > 1 && top[1].tie) top[0].tie = true;
  return top;
}

/** Ban suggestions: strong on this map at this tier, weighted by how often it is picked or banned. */
export function suggestBans(state: DraftState, stats: StatsFile): string[] {
  const map = stats.maps[state.map];
  if (!map) return [];
  const banned = new Set(state.bans);
  return Object.entries(map.brawlers)
    .filter(([name, s]) => !banned.has(name) && s.w > 0.5)
    .map(([name, s]) => ({ name, score: (s.w - 0.5) * (s.pick + (map.bans[name] ?? 0)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((x) => x.name);
}
