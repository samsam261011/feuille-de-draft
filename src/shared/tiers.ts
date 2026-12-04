import { TIERS, type Match, type Tier } from './types';

export function tierOf(rank: number): Tier | null {
  if (!Number.isInteger(rank) || rank < 1 || rank > 22) return null;
  if (rank <= 9) return 'bronze-gold';
  if (rank <= 12) return 'diamond';
  if (rank <= 15) return 'mythic';
  if (rank <= 18) return 'legendary';
  return 'masters+';
}

/** Tier of a match = tier of the median rank; null if a rank is unknown or the lobby spans non-adjacent tiers. */
export function lobbyTier(match: Match): Tier | null {
  const ranks = match.teams.flat().map((p) => p.rank);
  if (ranks.some((r) => r === null)) return null;
  const sorted = (ranks as number[]).slice().sort((a, b) => a - b);
  const lo = tierOf(sorted[0]), hi = tierOf(sorted[sorted.length - 1]);
  if (!lo || !hi || TIERS.indexOf(hi) - TIERS.indexOf(lo) > 1) return null;
  const mid = sorted.length / 2;
  return tierOf(Math.floor((sorted[mid - 1] + sorted[mid]) / 2));
}
