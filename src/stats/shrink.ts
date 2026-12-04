/** Wilson score interval for a (possibly weighted) proportion. */
export function wilson(wins: number, n: number, z = 1.96): [number, number] {
  if (n <= 0) return [0, 1];
  const p = wins / n, z2 = z * z;
  const center = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return [Math.max(0, center - half), Math.min(1, center + half)];
}

/** Bayesian shrinkage toward the parent level's rate (never toward a flat 50 %). */
export function shrink(wins: number, n: number, parentRate: number, k = 50): number {
  return (wins + k * parentRate) / (n + k);
}
