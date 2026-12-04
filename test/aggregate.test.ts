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
    expect(c.d).toBeCloseTo(0.8 - 0.65, 2);
  });
  it('pulls a brawler seen only in a few games toward 50 % at the root', () => {
    const ms = Array.from({ length: 12 }, (_, i) => mk({ blue: ['A', 'Y', 'Z'], red: ['U', 'V', 'W'], winner: i < 10 ? 0 : 1 }));
    expect(buildStats(ms, season).mythic.modes.gemGrab.rates.A.w).toBeLessThan(0.7);
  });
  it('flags trial brawlers', () => expect(buildStats(filler(1), season).mythic.trial).toEqual(['SPIKE']));
});
