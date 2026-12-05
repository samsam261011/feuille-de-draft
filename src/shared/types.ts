export type Tier = 'bronze-gold' | 'diamond' | 'mythic' | 'legendary' | 'masters+';
export const TIERS: Tier[] = ['bronze-gold', 'diamond', 'mythic', 'legendary', 'masters+'];

export type Player = {
  tag: string;
  brawler: string; // upper-case name as given by the API
  brawlerId: number;
  rank: number | null; // ranked index 1-22, from brawler.trophies in ranked battles
  ban: string | null; // brawler this player banned (day-1 finding: API exposes it)
  /** In-game stats of this player in this game; absent in data collected before v2. */
  st?: PlayerStats;
};

export type PlayerStats = { k: number; d: number; dd: number; dt: number; h: number; ms: number | null; mt: string | null };

export type Match = {
  key: string;
  time: string; // ISO
  mode: string;
  map: string;
  mapId?: number; // event.id, used to show the map picture (absent before v2)
  type: 'soloRanked' | 'teamRanked';
  teams: [Player[], Player[]];
  winner: 0 | 1 | null; // null = draw
  duration: number | null;
};
