import type { Tier } from '../shared/types';

export type QueueEntry = { tag: string; tier: Tier | null; lastFetched: number | null; lastNewRanked: number };

const H = 3600_000;
const ACTIVE_INTERVAL = 2 * H;
const IDLE_INTERVAL = 24 * H;

export class PlayerQueue {
  private entries = new Map<string, QueueEntry>();

  constructor(state: QueueEntry[] = []) {
    for (const e of state) this.entries.set(e.tag, { ...e });
  }

  get size() { return this.entries.size; }

  add(tag: string, tier: Tier | null) {
    if (!this.entries.has(tag)) this.entries.set(tag, { tag, tier, lastFetched: null, lastNewRanked: 0 });
  }

  /** Up to n due tags: least-collected tier first (unknown tier counts as least collected), then most overdue. */
  next(n: number, now: number, counts: Record<Tier, number>): string[] {
    const due: { e: QueueEntry; overdue: number; weight: number }[] = [];
    for (const e of this.entries.values()) {
      const overdue = e.lastFetched === null
        ? Number.MAX_SAFE_INTEGER
        : now - e.lastFetched - (e.lastNewRanked > 0 ? ACTIVE_INTERVAL : IDLE_INTERVAL);
      if (overdue >= 0) due.push({ e, overdue, weight: e.tier ? counts[e.tier] : -1 });
    }
    due.sort((a, b) => a.weight - b.weight || b.overdue - a.overdue);
    return due.slice(0, n).map((d) => d.e.tag);
  }

  markFetched(tag: string, now: number, newRankedCount: number, tier: Tier | null) {
    const e: QueueEntry = this.entries.get(tag) ?? { tag, tier, lastFetched: null, lastNewRanked: 0 };
    e.lastFetched = now;
    e.lastNewRanked = newRankedCount;
    if (tier) e.tier = tier;
    this.entries.set(tag, e);
  }

  toJSON(): QueueEntry[] { return [...this.entries.values()]; }
}
