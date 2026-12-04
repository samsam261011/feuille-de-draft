export type Tier = 'bronze-gold' | 'diamond' | 'mythic' | 'legendary' | 'masters+';
export const TIERS: Tier[] = ['bronze-gold', 'diamond', 'mythic', 'legendary', 'masters+'];

export type Player = {
  tag: string;
  brawler: string; // upper-case name as given by the API
  brawlerId: number;
  rank: number | null; // ranked index 1-22, from brawler.trophies in ranked battles
  ban: string | null; // brawler this player banned (day-1 finding: API exposes it)
};

export type Match = {
  key: string;
  time: string; // ISO
  mode: string;
  map: string;
  type: 'soloRanked' | 'teamRanked';
  teams: [Player[], Player[]];
  winner: 0 | 1 | null; // null = draw
  duration: number | null;
};
