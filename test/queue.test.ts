import { describe, it, expect } from 'vitest';
import { PlayerQueue } from '../src/collector/queue';
import type { Tier } from '../src/shared/types';

const H = 3600_000;
const counts = (o: Partial<Record<Tier, number>>) => ({ 'bronze-gold': 0, diamond: 0, mythic: 0, legendary: 0, 'masters+': 0, ...o });

describe('PlayerQueue', () => {
  it('serves the least-collected tier first', () => {
    const q = new PlayerQueue();
    q.add('#M1', 'mythic'); q.add('#D1', 'diamond'); q.add('#M2', 'mythic');
    const c = counts({ mythic: 1000, diamond: 10, 'bronze-gold': 5000, legendary: 5000, 'masters+': 5000 });
    expect(q.next(1, 0, c)).toEqual(['#D1']);
  });
  it('does not re-serve an active player fetched 1 h ago, but does after 3 h', () => {
    const q = new PlayerQueue();
    q.add('#A', 'mythic');
    q.markFetched('#A', 0, 4, 'mythic');
    expect(q.next(5, 1 * H, counts({}))).toEqual([]);
    expect(q.next(5, 3 * H, counts({}))).toEqual(['#A']);
  });
  it('waits 24 h for a player with no new ranked games', () => {
    const q = new PlayerQueue();
    q.add('#A', 'mythic');
    q.markFetched('#A', 0, 0, 'mythic');
    expect(q.next(5, 23 * H, counts({}))).toEqual([]);
    expect(q.next(5, 25 * H, counts({}))).toEqual(['#A']);
  });
  it('adding a known tag does not reset it', () => {
    const q = new PlayerQueue();
    q.add('#A', 'mythic'); q.markFetched('#A', 0, 0, 'mythic'); q.add('#A', 'diamond');
    expect(q.next(5, 1 * H, counts({}))).toEqual([]);
  });
  it('round-trips through JSON', () => {
    const q = new PlayerQueue(); q.add('#A', null);
    expect(new PlayerQueue(q.toJSON()).toJSON()).toEqual(q.toJSON());
  });
});

describe('PlayerQueue.prune', () => {
  it('keeps at most max entries, dropping idle fetched players first', () => {
    const q = new PlayerQueue();
    q.add('#ACTIVE', 'mythic'); q.markFetched('#ACTIVE', 10, 5, 'mythic');
    q.add('#IDLE_OLD', 'mythic'); q.markFetched('#IDLE_OLD', 1, 0, 'mythic');
    q.add('#IDLE_NEW', 'mythic'); q.markFetched('#IDLE_NEW', 9, 0, 'mythic');
    q.add('#NEVER', 'diamond');
    q.prune(3);
    expect(q.toJSON().map((e) => e.tag).sort()).toEqual(['#ACTIVE', '#IDLE_NEW', '#NEVER']);
  });
});

describe('PlayerQueue profile refresh', () => {
  it('needs a profile when never read or older than 24 h', () => {
    const q = new PlayerQueue(); q.add('#A', 'mythic');
    expect(q.needsProfile('#A', 0)).toBe(true);
    q.markProfiled('#A', 0);
    expect(q.needsProfile('#A', 23 * H)).toBe(false);
    expect(q.needsProfile('#A', 25 * H)).toBe(true);
  });
  it('reads old queue state without lastProfile', () => {
    const q = new PlayerQueue([{ tag: '#A', tier: 'mythic', lastFetched: 1, lastNewRanked: 0 } as any]);
    expect(q.needsProfile('#A', 2)).toBe(true);
  });
});

describe('PlayerQueue tier priority', () => {
  it('favours high tiers: Mythic+ counts weigh half, so they are served until they hold twice as many games', () => {
    const q = new PlayerQueue();
    q.add('#M', 'mythic'); q.add('#D', 'diamond');
    const c = counts({ mythic: 1500, diamond: 1000, 'bronze-gold': 99999, legendary: 99999, 'masters+': 99999 });
    expect(q.next(1, 0, c)).toEqual(['#M']);
    const c2 = counts({ mythic: 2500, diamond: 1000, 'bronze-gold': 99999, legendary: 99999, 'masters+': 99999 });
    expect(q.next(1, 0, c2)).toEqual(['#D']);
  });
});
