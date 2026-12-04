import { describe, it, expect } from 'vitest';
import { tierOf, lobbyTier } from '../src/shared/tiers';
import type { Match, Player } from '../src/shared/types';

const p = (rank: number | null, i: number): Player => ({ tag: '#P' + i, brawler: 'COLT', brawlerId: 1, rank, ban: null });
const match = (ranks: (number | null)[]): Match => ({
  key: 'k', time: '2026-12-04T00:00:00Z', mode: 'brawlBall', map: 'Pinball Dreams', type: 'soloRanked',
  teams: [ranks.slice(0, 3).map(p), ranks.slice(3).map((r, i) => p(r, i + 3))], winner: 0, duration: 90,
});

describe('tierOf', () => {
  it('maps rank indices to tiers', () => {
    expect(tierOf(9)).toBe('bronze-gold');
    expect(tierOf(10)).toBe('diamond');
    expect(tierOf(15)).toBe('mythic');
    expect(tierOf(16)).toBe('legendary');
    expect(tierOf(22)).toBe('masters+');
  });
  it('returns null outside 1-22', () => {
    expect(tierOf(0)).toBeNull();
    expect(tierOf(23)).toBeNull();
  });
});

describe('lobbyTier', () => {
  it('uses the median rank', () => expect(lobbyTier(match([13, 13, 14, 14, 15, 13]))).toBe('mythic'));
  it('allows adjacent tiers', () => expect(lobbyTier(match([12, 13, 13, 13, 13, 13]))).toBe('mythic'));
  it('rejects lobbies spanning non-adjacent tiers', () => expect(lobbyTier(match([10, 13, 16, 13, 13, 13]))).toBeNull());
  it('rejects lobbies with an unknown rank', () => expect(lobbyTier(match([13, null, 13, 13, 13, 13]))).toBeNull());
});
