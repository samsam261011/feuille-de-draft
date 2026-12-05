import { describe, it, expect } from 'vitest';
import { buildStats } from '../src/stats/aggregate';
import { mk } from './stats-helpers';

const season = { seasonStart: '2026-10-01', trialBrawlers: ['SPIKE'], periods: [{ start: '2026-10-01', changed: [] as string[] }] };
const tags = { blueTags: ['#a', '#b', '#c'], redTags: ['#d', '#e', '#f'] };

function filler(count: number, winnerFor: (i: number) => 0 | 1 = (i) => (i % 2) as 0 | 1) {
  return Array.from({ length: count }, (_, i) => mk({ blue: ['X', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: winnerFor(i) }));
}

describe('buildStats', () => {
  it('counts a 2-round series as one game in total', () => {
    const r1 = mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 0, time: '2026-12-01T10:00:00.000Z', ...tags });
    const r2 = mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 0, time: '2026-12-01T10:03:00.000Z', ...tags });
    const s = buildStats([r1, r2], season).mythic;
    expect(s.maps['Hard Rock Mine'].games).toBeCloseTo(1, 5);
    expect(s.maps['Hard Rock Mine'].brawlers.A.n).toBeCloseTo(1, 5);
  });
  it('caps one player at 30 games per map and brawler', () => {
    const ms = Array.from({ length: 100 }, () => mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 0, blueTags: ['#onetrick', undefined as any, undefined as any] }));
    expect(buildStats(ms, season).mythic.maps['Hard Rock Mine'].brawlers.A.n).toBe(30);
  });
  it('ignores draws for win rates', () => {
    const ms = [mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: null }), mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 0 })];
    expect(buildStats(ms, season).mythic.maps['Hard Rock Mine'].brawlers.A.n).toBe(1);
  });
  it('shrinks a 12-game brawler toward its mode rate and labels it mode-level', () => {
    const elsewhere = Array.from({ length: 300 }, (_, i) => mk({ map: 'Gem Fort', blue: ['A', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: (i % 2) as 0 | 1 }));
    const ms = [...filler(400), ...elsewhere, ...Array.from({ length: 12 }, (_, i) => mk({ blue: ['A', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: i < 10 ? 0 : 1 }))];
    const a = buildStats(ms, season).mythic.maps['Hard Rock Mine'].brawlers.A;
    expect(a.w).toBeLessThan(0.6);
    expect(a.level).toBe('mode');
  });
  it('computes pick and ban rates', () => {
    const ms = [mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 0, bans: ['Q', 'Q', 'R'] }), mk({ blue: ['G', 'B', 'C'], red: ['D', 'E', 'F'], winner: 0 })];
    const s = buildStats(ms, season).mythic.maps['Hard Rock Mine'];
    expect(s.brawlers.A.pick).toBeCloseTo(0.5, 5);
    expect(s.bans.Q).toBeCloseTo(0.5, 5);
  });
  it('measures a counter as a delta at mode level', () => {
    // A wins 80% when facing K, 50% otherwise
    const vsK = Array.from({ length: 50 }, (_, i) => mk({ blue: ['A', 'Y', 'Z'], red: ['K', 'V', 'W'], winner: i < 40 ? 0 : 1 }));
    const other = Array.from({ length: 50 }, (_, i) => mk({ blue: ['A', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: (i % 2) as 0 | 1 }));
    const c = buildStats([...vsK, ...other], season).mythic.modes.gemGrab.counters.A.K;
    expect(c.n).toBe(50);
    expect(c.d).toBeGreaterThan(0);
  });
  it('pulls a brawler seen only in a few games toward 50 % at the root', () => {
    const ms = Array.from({ length: 12 }, (_, i) => mk({ blue: ['A', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: i < 10 ? 0 : 1 }));
    expect(buildStats(ms, season).mythic.modes.gemGrab.rates.A.w).toBeLessThan(0.7);
  });
  it('flags trial brawlers', () => expect(buildStats(filler(1), season).mythic.trial).toEqual(['SPIKE']));
});

describe('review fixes', () => {
  it('C1: a 12-game brawler at 83 % with no other games never outranks a real 58 % brawler', async () => {
    const { recommend } = await import('../src/engine/recommend');
    const strong = Array.from({ length: 2000 }, (_, i) => mk({ blue: ['GOOD', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: i % 100 < 58 ? 0 : 1 }));
    const rare = Array.from({ length: 12 }, (_, i) => mk({ blue: ['RARE', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: i < 10 ? 0 : 1 }));
    const s = buildStats([...strong, ...rare], season);
    const r = s.mythic.maps['Hard Rock Mine'].brawlers.RARE;
    expect(r.w).toBeLessThan(0.58);
    const recs = recommend({ tier: 'mythic', map: 'Hard Rock Mine', solo: true, bans: [], allies: [], enemies: [], slot: 'middle', pool: ['GOOD', 'RARE'] }, s.mythic, s['masters+']);
    expect(recs[0].brawler).toBe('GOOD');
  });
  it('I2: a counter pair is shrunk toward 0 by its sample size', () => {
    const vsK = Array.from({ length: 50 }, (_, i) => mk({ blue: ['A', 'Y', 'Z'], red: ['K', 'V', 'W'], winner: i < 40 ? 0 : 1 }));
    const other = Array.from({ length: 50 }, (_, i) => mk({ blue: ['A', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: (i % 2) as 0 | 1 }));
    const c = buildStats([...vsK, ...other], season).mythic.modes.gemGrab.counters.A.K;
    expect(c.d).toBeCloseTo(0.15 * 50 / 150, 3);
  });
  it('I3: a duplicated round does not change the result of its series', () => {
    const t = { blueTags: ['#a', '#b', '#c'], redTags: ['#d', '#e', '#f'] };
    const r1 = mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 0, time: '2026-12-01T10:00:00.000Z', ...t });
    const r2 = mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 1, time: '2026-12-01T10:03:00.000Z', ...t });
    const clean = buildStats([r1, r2], season).mythic.maps['Hard Rock Mine'].brawlers.A.w;
    const dup = buildStats([r1, r2, { ...r2 }], season).mythic.maps['Hard Rock Mine'].brawlers.A.w;
    expect(dup).toBeCloseTo(clean, 10);
  });
  it('I4: games before the season start are ignored', () => {
    const old = mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 0, time: '2026-09-01T00:00:00.000Z' });
    expect(buildStats([old], season).mythic.maps['Hard Rock Mine']).toBeUndefined();
  });
});

describe('v2: mastery split and benchmarks', () => {
  const cfgSeason = { ...season, mastery: { prestige: 1, trophies: 750 } };
  it('splits a cell into experienced and new players', async () => {
    const { MasteryIndex } = await import('../src/collector/mastery');
    const ms = Array.from({ length: 40 }, (_, i) => mk({ blue: ['A', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: i < 30 ? 0 : 1, blueTags: [i < 20 ? '#pro' + i : '#new' + i, '#y' + i, '#z' + i] }));
    const lines = ms.map((m) => ({ tag: m.teams[0][0].tag, time: m.time, b: { A: (m.teams[0][0].tag.startsWith('#pro') ? [1200, 1] : [100, 0]) as [number, number] } }));
    const a = buildStats(ms, cfgSeason as any, undefined, new MasteryIndex(lines)).mythic.maps['Hard Rock Mine'].brawlers.A;
    expect(a.exp!.n).toBe(20);
    expect(a.nov!.n).toBe(20);
    expect(a.exp!.w).toBeGreaterThan(a.nov!.w);
  });
  it('leaves games without a snapshot out of the split', () => {
    const ms = [mk({ blue: ['A', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: 0 })];
    const a = buildStats(ms, cfgSeason as any).mythic.maps['Hard Rock Mine'].brawlers.A;
    expect(a.exp).toBeUndefined();
    expect(a.nov).toBeUndefined();
  });
  it('averages in-game stats only over games that have them', () => {
    const withSt = mk({ blue: ['A', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: 0 });
    withSt.teams[0][0].st = { k: 4, d: 2, dd: 20000, dt: 10000, h: 0, ms: 2, mt: 'gemsCollected' };
    const without = mk({ blue: ['A', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: 1 });
    const a = buildStats([withSt, without], cfgSeason as any).mythic.maps['Hard Rock Mine'].brawlers.A;
    expect(a.avg).toEqual({ k: 4, d: 2, dd: 20000, dt: 10000, h: 0, ms: 2, mt: 'gemsCollected', n: 1 });
  });
});
