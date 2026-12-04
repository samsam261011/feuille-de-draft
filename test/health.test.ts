import { describe, it, expect } from 'vitest';
import { isStale } from '../src/collector/health';

const H = 3600_000;
describe('isStale', () => {
  it('is fresh after a recent productive run', () => expect(isStale({ lastRun: 0, newMatches: 10, zeroRuns: 0 }, 1 * H)).toBe(false));
  it('is stale when the last run is older than 6 h', () => expect(isStale({ lastRun: 0, newMatches: 10, zeroRuns: 0 }, 7 * H)).toBe(true));
  it('is stale after 3 runs in a row with no new match', () => expect(isStale({ lastRun: 0, newMatches: 0, zeroRuns: 3 }, 1 * H)).toBe(true));
});
