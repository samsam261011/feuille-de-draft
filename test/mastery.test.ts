import { describe, it, expect } from 'vitest';
import { masterySnapshot, isExperienced, MasteryIndex } from '../src/collector/mastery';

const profile = { tag: '#A', brawlers: [
  { name: 'COLT', trophies: 1000, prestigeLevel: 1 },
  { name: 'GUS', trophies: 300, prestigeLevel: 0 },
  { name: 'BULL', trophies: 50 },
] };

describe('masterySnapshot', () => {
  it('keeps only the listed brawlers as [trophies, prestige]', () => {
    expect(masterySnapshot(profile, ['COLT', 'BULL'], '2026-12-05T00:00:00.000Z'))
      .toEqual({ tag: '#A', time: '2026-12-05T00:00:00.000Z', b: { COLT: [1000, 1], BULL: [50, 0] } });
  });
});

describe('isExperienced', () => {
  const cfg = { prestige: 1, trophies: 750 };
  it('uses prestige or trophies', () => {
    expect(isExperienced([1000, 1], cfg)).toBe(true);
    expect(isExperienced([800, 0], cfg)).toBe(true);
    expect(isExperienced([300, 0], cfg)).toBe(false);
  });
});

describe('MasteryIndex', () => {
  it('returns the latest snapshot at most 3 days after the game', () => {
    const idx = new MasteryIndex([
      { tag: '#A', time: '2026-12-01T00:00:00.000Z', b: { COLT: [500, 0] } },
      { tag: '#A', time: '2026-12-03T00:00:00.000Z', b: { COLT: [900, 0] } },
      { tag: '#A', time: '2026-12-20T00:00:00.000Z', b: { COLT: [1500, 1] } },
    ]);
    expect(idx.get('#A', 'COLT', '2026-12-02T00:00:00.000Z')).toEqual([900, 0]);
    expect(idx.get('#A', 'COLT', '2026-11-01T00:00:00.000Z')).toBeUndefined();
    expect(idx.get('#B', 'COLT', '2026-12-02T00:00:00.000Z')).toBeUndefined();
  });
});
