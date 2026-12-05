import { describe, it, expect } from 'vitest';
import { rankedRows, summarize, unlocked } from '../worker/personal';
import fixture from './fixtures/battlelog.json';

describe('rankedRows', () => {
  it('keeps the player own ranked games with win from their side, skipping draws and trophy games', () => {
    const rows = rankedRows('#AAA', fixture.items);
    expect(rows.map((r) => r.win)).toEqual([1, 1, 0]); // items 0 (victory), 1 (victory seen by #AAA? no: owner #AAA), 6 (defeat)
    expect(rows[0]).toMatchObject({ tag: '#AAA', brawler: 'COLT', map: 'Pinball Dreams', mode: 'brawlBall', rank: 13, k: 3, dd: 24000 });
  });
});

describe('summarize', () => {
  const r = (brawler: string, map: string, win: 0 | 1, time = '2026-12-01T00:00:00.000Z', k = 2) =>
    ({ tag: '#A', key: brawler + map + time + win, time, map, mode: 'gemGrab', brawler, win, rank: 14, k, d: 1, dd: 10000, dt: 0, h: 0, ms: null, mt: null });
  it('totals the season by brawler and by map', () => {
    const rows = [r('GUS', 'X', 1), r('GUS', 'X', 0, '2026-12-02T00:00:00.000Z', 4), r('PAM', 'Y', 1), r('PAM', 'Y', 1, '2026-10-01T00:00:00.000Z')];
    const s = summarize(rows as any, '2026-11-19');
    expect(s.games).toBe(3);
    expect(s.wins).toBe(2);
    expect(s.rank).toBe(14);
    expect(s.brawlers.GUS).toMatchObject({ games: 2, wins: 1, k: 3 });
    expect(s.maps.Y).toMatchObject({ games: 1, wins: 1, mode: 'gemGrab' });
  });
  it('returns an empty summary for a player without ranked games', () => {
    expect(summarize([], '2026-11-19')).toEqual({ games: 0, wins: 0, rank: null, brawlers: {}, maps: {} });
  });
});

describe('unlocked', () => {
  it('lists owned items against the totals of each brawler', () => {
    const profile = { brawlers: [{ name: 'GUS', gadgets: [{ name: 'G1' }], starPowers: [], gears: [{ name: 'SPEED' }], hyperCharges: [] }] };
    const ref = { items: [{ name: 'GUS', gadgets: [{ name: 'G1' }, { name: 'G2' }], starPowers: [{ name: 'S1' }, { name: 'S2' }], gears: [{ name: 'SPEED' }, { name: 'HEALTH' }], hyperCharges: [{ name: 'H' }] }] };
    expect(unlocked(profile, ref).GUS).toEqual({ gadgets: [['G1'], 2], starPowers: [[], 2], gears: [['SPEED'], 2], hyperCharges: [[], 1] });
  });
});
