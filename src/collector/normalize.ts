import type { Match, Player, PlayerStats } from '../shared/types';

const RANKED_TYPES = new Set(['soloRanked', 'teamRanked']);
const BOT_NAME = /^bot \d+$/i;

export function matchKey(time: string, tags: string[]): string {
  return time + '|' + tags.slice().sort().join(',');
}

/** "20261204T011308.000Z" -> "2026-12-04T01:13:08.000Z" */
function isoTime(t: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\.\d+)?Z$/.exec(t);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7] ?? '.000'}Z` : null;
}

function toPlayer(raw: any): Player | null {
  if (!raw || typeof raw.tag !== 'string' || BOT_NAME.test(raw.name ?? '')) return null;
  const b = raw.brawler;
  if (!b || typeof b.name !== 'string') return null;
  const rank = Number.isInteger(b.trophies) && b.trophies >= 1 && b.trophies <= 22 ? b.trophies : null;
  const p: Player = { tag: raw.tag, brawler: b.name, brawlerId: b.id, rank, ban: raw.bannedBrawler?.name ?? null };
  const st = toStats(raw.stats);
  if (st) p.st = st;
  return p;
}

function toStats(s: any): PlayerStats | undefined {
  if (!s || typeof s !== 'object') return undefined;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    k: n(s.kills), d: n(s.deaths), dd: n(s.damageDealt), dt: n(s.damageTaken), h: n(s.healing),
    ms: typeof s.modeStat?.value === 'number' ? s.modeStat.value : null,
    mt: typeof s.modeStat?.type === 'string' ? s.modeStat.type : null,
  };
}

/** Battle log item -> Match, or null if it is not a complete ranked 3v3 game between humans. */
export function normalizeBattle(item: unknown, ownerTag: string): Match | null {
  const it = item as any;
  const battle = it?.battle;
  if (!battle || !RANKED_TYPES.has(battle.type)) return null;
  const time = typeof it.battleTime === 'string' ? isoTime(it.battleTime) : null;
  if (!time || !Array.isArray(battle.teams) || battle.teams.length !== 2) return null;

  const teams = battle.teams.map((t: unknown[]) => (Array.isArray(t) ? t.map(toPlayer) : []));
  if (teams.some((t: (Player | null)[]) => t.length !== 3 || t.some((p) => p === null))) return null;

  const ownerTeam = teams.findIndex((t: Player[]) => t.some((p) => p.tag === ownerTag));
  if (ownerTeam < 0) return null;
  const winner =
    battle.result === 'victory' ? ownerTeam : battle.result === 'defeat' ? 1 - ownerTeam : battle.result === 'draw' ? null : undefined;
  if (winner === undefined) return null;

  const mode = it.event?.mode ?? battle.mode;
  const map = it.event?.map;
  if (typeof mode !== 'string' || typeof map !== 'string') return null;

  return {
    key: matchKey(time, teams.flat().map((p: Player) => p.tag)),
    time, mode, map,
    ...(Number.isInteger(it.event?.id) ? { mapId: it.event.id } : {}),
    type: battle.type,
    teams: teams as [Player[], Player[]],
    winner: winner as 0 | 1 | null,
    duration: typeof battle.duration === 'number' ? battle.duration : null,
  };
}
