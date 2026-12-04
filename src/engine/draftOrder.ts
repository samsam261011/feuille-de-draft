import type { Slot } from './recommend';

export type Side = 'us' | 'them';

/** Mythic+ ranked: the starting team picks 1, the other 2, then 2, then 1 (B3, R3, R2, B2, B1, R1). */
export function pickSequence(weStart: boolean): Side[] {
  const a: Side = weStart ? 'us' : 'them', b: Side = weStart ? 'them' : 'us';
  return [a, b, b, a, a, b];
}

export function slotOf(index: number): Slot {
  return index === 0 ? 'first' : index === 5 ? 'last' : 'middle';
}

export function nextTurn(weStart: boolean, picksMade: number): { index: number; side: Side; slot: Slot } | null {
  if (picksMade >= 6) return null;
  return { index: picksMade, side: pickSequence(weStart)[picksMade], slot: slotOf(picksMade) };
}

/** Picks entered in draft order -> our brawlers and theirs. */
export function sides(weStart: boolean, picks: string[]): { allies: string[]; enemies: string[] } {
  const seq = pickSequence(weStart);
  const allies: string[] = [], enemies: string[] = [];
  picks.forEach((p, i) => (seq[i] === 'us' ? allies : enemies).push(p));
  return { allies, enemies };
}
