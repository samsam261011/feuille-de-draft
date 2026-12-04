import { describe, it, expect } from 'vitest';
import { shrink, wilson } from '../src/stats/shrink';

describe('shrink', () => {
  it('pulls small samples toward the parent rate', () => expect(shrink(10, 12, 0.5)).toBeCloseTo(35 / 62, 4));
  it('barely moves large samples', () => expect(shrink(600, 1000, 0.5)).toBeCloseTo(0.5952, 3));
});
describe('wilson', () => {
  it('matches the textbook interval', () => {
    const [lo, hi] = wilson(50, 100);
    expect(lo).toBeCloseTo(0.4038, 3);
    expect(hi).toBeCloseTo(0.5962, 3);
  });
  it('returns [0,1] with no data', () => expect(wilson(0, 0)).toEqual([0, 1]));
});
