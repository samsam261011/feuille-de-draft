import { describe, it, expect } from 'vitest';
import { groupSeries } from '../src/stats/series';
import { mk } from './stats-helpers';

describe('groupSeries', () => {
  const tags = { blueTags: ['#a', '#b', '#c'], redTags: ['#d', '#e', '#f'] };
  it('groups consecutive rounds with the same 6 players and brawlers', () => {
    const r1 = mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 0, time: '2026-12-01T10:00:00.000Z', ...tags });
    const r2 = mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 1, time: '2026-12-01T10:03:00.000Z', ...tags });
    const other = mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'G'], winner: 1, time: '2026-12-01T10:06:00.000Z', ...tags });
    const s = groupSeries([r2, other, r1]);
    expect(s.map((x) => x.length).sort()).toEqual([1, 2]);
  });
  it('splits identical lineups more than 15 minutes apart', () => {
    const r1 = mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 0, time: '2026-12-01T10:00:00.000Z', ...tags });
    const r2 = mk({ blue: ['A', 'B', 'C'], red: ['D', 'E', 'F'], winner: 0, time: '2026-12-01T11:00:00.000Z', ...tags });
    expect(groupSeries([r1, r2]).length).toBe(2);
  });
});
