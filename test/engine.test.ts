import { describe, it, expect } from 'vitest';
import { recommend, suggestBans, assistantMode, type DraftState } from '../src/engine/recommend';
import type { StatsFile, BrawlerStat } from '../src/stats/aggregate';

const b = (w: number, n = 500, pick = 0.1, half = 0.02): BrawlerStat => ({ w, n, pick, lo: w - half, hi: w + half, level: 'map' });
function stats(tier: 'mythic' | 'masters+', brawlers: Record<string, BrawlerStat>, counters = {}, synergy = {}, bans = {}): StatsFile {
  return {
    tier, generatedAt: '', games: 1000, trial: [],
    maps: { 'Hard Rock Mine': { mode: 'gemGrab', games: 1000, brawlers, bans } },
    modes: { gemGrab: { rates: Object.fromEntries(Object.entries(brawlers).map(([k, v]) => [k, { w: v.w, n: v.n }])), counters, synergy } },
  };
}
const base: DraftState = { tier: 'mythic', map: 'Hard Rock Mine', solo: true, bans: [], allies: [], enemies: [], slot: 'middle' };

describe('recommend', () => {
  const S = stats('mythic', { GUS: b(0.55), PAM: b(0.54), TARA: b(0.53), NITA: b(0.5), BULL: b(0.51) });
  const REF = stats('masters+', { GUS: b(0.55), PAM: b(0.54), TARA: b(0.53), NITA: b(0.56), BULL: b(0.5) });

  it('never returns banned, taken or unplayable brawlers', () => {
    const r = recommend({ ...base, bans: ['GUS'], enemies: ['PAM'], pool: ['GUS', 'PAM', 'TARA', 'NITA'] }, S, REF);
    expect(r.map((x) => x.brawler).sort()).toEqual(['NITA', 'TARA']);
  });
  it('last pick ranks the hard counter of a known enemy above a slightly stronger map pick', () => {
    const s = stats('mythic', { GUS: b(0.55), BULL: b(0.53), TARA: b(0.5) }, { BULL: { TARA: { d: 0.08, n: 200 } } });
    const r = recommend({ ...base, slot: 'last', enemies: ['TARA'] }, s, REF);
    expect(r[0].brawler).toBe('BULL');
    expect(r[0].reasons.join(' ')).toMatch(/tara/i);
  });
  it('first pick penalises a brawler that still has a -8 counter available', () => {
    const s = stats('mythic', { GUS: b(0.56), PAM: b(0.54), EDGAR: b(0.5) }, { GUS: { EDGAR: { d: -0.08, n: 200 } } });
    const r = recommend({ ...base, slot: 'first' }, s, REF);
    expect(r[0].brawler).toBe('PAM');
  });
  it('flags candidates whose interval overlaps the top one as ties', () => {
    const s = stats('mythic', { GUS: b(0.55, 100, 0.1, 0.05), PAM: b(0.545, 100, 0.1, 0.05), BULL: b(0.4, 5000, 0.1, 0.005) });
    const r = recommend(base, s, REF);
    expect(r[0].tie).toBe(true); // #1 is part of the tie it overlaps
    expect(r[1].tie).toBe(true);
    expect(r[2].tie).toBe(false);
  });
  it('flags a trap: 6 points better in masters+ than at the player tier', () => {
    const r = recommend(base, S, REF);
    expect(r.find((x) => x.brawler === 'NITA')!.trap).toBe(true);
    expect(r.find((x) => x.brawler === 'GUS')!.trap).toBe(false);
  });
  it('rewards mastery', () => {
    const s = stats('mythic', { GUS: b(0.55), PAM: b(0.545) });
    const r = recommend({ ...base, mastery: { PAM: 1, GUS: 0 } }, s, REF);
    expect(r[0].brawler).toBe('PAM');
  });
  it('weights synergy less in solo than in a group', () => {
    const s = stats('mythic', { GUS: b(0.55), PAM: b(0.535), MAX: b(0.5) }, {}, { PAM: { MAX: { d: 0.02, n: 200 } } });
    expect(recommend({ ...base, allies: ['MAX'], solo: true }, s, REF)[0].brawler).toBe('GUS');
    expect(recommend({ ...base, allies: ['MAX'], solo: false }, s, REF)[0].brawler).toBe('PAM');
  });
  it('returns an empty list for an unknown map', () => {
    expect(recommend({ ...base, map: 'Nowhere' }, S, REF)).toEqual([]);
  });
});

describe('suggestBans', () => {
  it('ranks strong, popular or banned brawlers first and skips already banned ones', () => {
    const s = stats('mythic', { GUS: b(0.58, 500, 0.2), PAM: b(0.52, 500, 0.05), BULL: b(0.45, 500, 0.3) }, {}, {}, { KIT: 0.6 });
    s.maps['Hard Rock Mine'].brawlers.KIT = b(0.56, 100, 0.02);
    const r = suggestBans({ ...base, bans: ['PAM'] }, s);
    expect(r.slice(0, 2).sort()).toEqual(['GUS', 'KIT']);
    expect(r).not.toContain('PAM');
    expect(r).not.toContain('BULL');
  });
});

describe('assistantMode', () => {
  it('maps tiers to the three assistant modes', () => {
    expect(assistantMode('bronze-gold')).toBe('team-fill');
    expect(assistantMode('diamond')).toBe('ban-then-fill');
    expect(assistantMode('mythic')).toBe('full-draft');
    expect(assistantMode('masters+')).toBe('full-draft');
  });
});

describe('review fixes (engine)', () => {
  it('flags #1 as a tie too when #2 overlaps it', () => {
    const s = stats('mythic', { GUS: b(0.55, 100, 0.1, 0.05), PAM: b(0.545, 100, 0.1, 0.05) });
    const r = recommend(base, s, s);
    expect(r[0].tie).toBe(true);
  });
});

describe('v2: mastery level and personal results', () => {
  const withSplit = (w: number, exp: number, nov: number, n = 100): BrawlerStat => ({ ...b(w), exp: { w: exp, n }, nov: { w: nov, n } });
  it('uses the split rate that matches the player level', () => {
    const s = stats('mythic', { MORTIS: withSplit(0.53, 0.57, 0.46), PAM: b(0.52) });
    const r = recommend({ ...base, masteryLevel: { MORTIS: 'nov' } }, s, s);
    expect(r[0].brawler).toBe('PAM');
    expect(r.find((x) => x.brawler === 'MORTIS')!.basis).toBe('nov');
    const r2 = recommend({ ...base, masteryLevel: { MORTIS: 'exp' } }, s, s);
    expect(r2[0].brawler).toBe('MORTIS');
    expect(r2[0].w).toBeCloseTo(0.57, 5);
  });
  it('falls back to the overall rate when the split has under 30 games', () => {
    const s = stats('mythic', { MORTIS: withSplit(0.53, 0.7, 0.4, 10) });
    const r = recommend({ ...base, masteryLevel: { MORTIS: 'exp' } }, s, s);
    expect(r[0].basis).toBe('all');
    expect(r[0].w).toBeCloseTo(0.53, 5);
  });
  it('blends in personal results from 10 games, and reports them', () => {
    const s = stats('mythic', { GUS: b(0.55), PAM: b(0.53) });
    const r = recommend({ ...base, personal: { PAM: { games: 40, wins: 32 } } }, s, s);
    expect(r[0].brawler).toBe('PAM');
    expect(r[0].you).toEqual({ games: 40, wins: 32 });
    const few = recommend({ ...base, personal: { PAM: { games: 5, wins: 5 } } }, s, s);
    expect(few[0].brawler).toBe('GUS');
  });
});
