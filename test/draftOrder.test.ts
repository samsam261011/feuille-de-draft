import { describe, it, expect } from 'vitest';
import { pickSequence, slotOf, nextTurn, sides } from '../src/engine/draftOrder';

describe('draft order (Mythic+: B3, R3, R2, B2, B1, R1)', () => {
  it('snakes 1-2-2-1 from the team that starts', () => {
    expect(pickSequence(true)).toEqual(['us', 'them', 'them', 'us', 'us', 'them']);
    expect(pickSequence(false)).toEqual(['them', 'us', 'us', 'them', 'them', 'us']);
  });
  it('maps overall pick index to first / middle / last', () => {
    expect(slotOf(0)).toBe('first');
    expect(slotOf(3)).toBe('middle');
    expect(slotOf(5)).toBe('last');
  });
  it('gives the next turn, or null when the draft is full', () => {
    expect(nextTurn(true, 0)).toEqual({ index: 0, side: 'us', slot: 'first' });
    expect(nextTurn(false, 5)).toEqual({ index: 5, side: 'us', slot: 'last' });
    expect(nextTurn(true, 6)).toBeNull();
  });
  it('splits picks into allies and enemies', () => {
    expect(sides(true, ['A', 'B', 'C', 'D'])).toEqual({ allies: ['A', 'D'], enemies: ['B', 'C'] });
  });
});
