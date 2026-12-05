/** Trophies and prestige of a player on a brawler: [trophies, prestige]. */
export type Mastery = [number, number];
export type MasteryLine = { tag: string; time: string; b: Record<string, Mastery> };
export type MasteryConfig = { prestige: number; trophies: number };

const LOOKAHEAD_MS = 3 * 86_400_000; // a snapshot taken up to 3 days after a game still describes that game

export function masterySnapshot(profile: any, brawlers: string[], time: string): MasteryLine {
  const want = new Set(brawlers);
  const b: Record<string, Mastery> = {};
  for (const x of profile.brawlers ?? [])
    if (want.has(x.name)) b[x.name] = [x.trophies ?? 0, x.prestigeLevel ?? 0];
  return { tag: profile.tag, time, b };
}

export function isExperienced(m: Mastery, cfg: MasteryConfig): boolean {
  return m[1] >= cfg.prestige || m[0] >= cfg.trophies;
}

export class MasteryIndex {
  private byKey = new Map<string, { t: number; m: Mastery }[]>();

  constructor(lines: MasteryLine[] = []) {
    for (const l of lines) this.add(l);
    for (const list of this.byKey.values()) list.sort((a, b) => a.t - b.t);
  }

  private add(l: MasteryLine) {
    const t = Date.parse(l.time);
    for (const [brawler, m] of Object.entries(l.b)) {
      const k = l.tag + '|' + brawler;
      (this.byKey.get(k) ?? this.byKey.set(k, []).get(k)!).push({ t, m });
    }
  }

  /** Latest snapshot taken no later than 3 days after the game. */
  get(tag: string, brawler: string, time: string): Mastery | undefined {
    const list = this.byKey.get(tag + '|' + brawler);
    if (!list) return undefined;
    const limit = Date.parse(time) + LOOKAHEAD_MS;
    let found: Mastery | undefined;
    for (const s of list) { if (s.t > limit) break; found = s.m; }
    return found;
  }
}
