import { describe, it, expect } from 'vitest';
import { lookupPlayer } from '../worker/lookup';
import { NotFoundError } from '../src/collector/api';

const season = { seasonStart: '2026-11-19', trialBrawlers: ['SPIKE'], periods: [] };
const player = {
  tag: '#ABC', name: 'Sam',
  brawlers: [
    { name: 'COLT', power: 11, trophies: 1000 },
    { name: 'BULL', power: 10, trophies: 500 },
    { name: 'GUS', power: 11, trophies: 250 },
  ],
};
const battlelog = { items: [
  { battleTime: '20261204T020000.000Z', battle: { type: 'ranked', teams: [[{ tag: '#ABC', brawler: { trophies: 900 } }]] } },
  { battleTime: '20261204T010000.000Z', battle: { type: 'soloRanked', teams: [[{ tag: '#ABC', brawler: { trophies: 14 } }], [{ tag: '#X', brawler: { trophies: 15 } }]] } },
  { battleTime: '20261203T010000.000Z', battle: { type: 'soloRanked', teams: [[{ tag: '#ABC', brawler: { trophies: 12 } }]] } },
] };
const client = (p: unknown = player) => ({
  player: async () => { if (!p) throw new NotFoundError('nf'); return p; },
  battlelog: async () => battlelog,
  rankingsPlayers: async () => ({ items: [] }),
  brawlers: async () => ({ items: [{ name: 'GUS', gadgets: [{ name: 'G1' }, { name: 'G2' }], starPowers: [], gears: [], hyperCharges: [] }] }),
});

describe('lookupPlayer', () => {
  it('lists power-11 brawlers plus trial brawlers', async () => {
    const r = await lookupPlayer('abc', client() as any, season);
    expect(r.playable.sort()).toEqual(['COLT', 'GUS', 'SPIKE']);
  });
  it('takes the rank from the newest ranked battle, ignoring trophy games', async () => {
    expect((await lookupPlayer('#ABC', client() as any, season)).rank).toBe(14);
  });
  it('normalises mastery by the player max brawler trophies', async () => {
    const r = await lookupPlayer('#ABC', client() as any, season);
    expect(r.mastery.COLT).toBe(1);
    expect(r.mastery.GUS).toBe(0.25);
  });
  it('turns an unknown tag into a not_found error', async () => {
    await expect(lookupPlayer('#ZZZ', client(null) as any, season)).rejects.toThrow(NotFoundError);
  });
});

describe('lookupPlayer v2 fields', () => {
  it('derives the mastery level from trophies and prestige', async () => {
    const r = await lookupPlayer('#ABC', client() as any, { ...season, mastery: { prestige: 1, trophies: 750 } } as any);
    expect(r.masteryLevel.COLT).toBe('exp');
    expect(r.masteryLevel.GUS).toBe('nov');
  });
  it('lists unlocked items against totals', async () => {
    const r = await lookupPlayer('#ABC', client() as any, season as any);
    expect(r.unlocked.GUS.gadgets[1]).toBe(2);
  });
});
