import { describe, it, expect } from 'vitest';
import { normalizeBattle, matchKey } from '../src/collector/normalize';
import fixture from './fixtures/battlelog.json';

const items = fixture.items;

describe('normalizeBattle', () => {
  it('keeps a soloRanked win with winner = owner team', () => {
    const m = normalizeBattle(items[0], '#AAA')!;
    expect(m.winner).toBe(0);
    expect(m.type).toBe('soloRanked');
    expect(m.time).toBe('2026-12-04T01:13:08.000Z');
    expect(m.teams[0][0]).toMatchObject({ tag: '#AAA', brawler: 'COLT', brawlerId: 16000000, rank: 13, ban: 'EDGAR' });
  });
  it('reads the result from the owner team when the owner is in team 2', () => {
    expect(normalizeBattle(items[1], '#EEE')!.winner).toBe(1);
  });
  it('drops trophy-road "ranked" games', () => expect(normalizeBattle(items[2], '#AAA')).toBeNull());
  it('drops games with a bot', () => expect(normalizeBattle(items[3], '#AAA')).toBeNull());
  it('keeps draws with winner null', () => expect(normalizeBattle(items[4], '#AAA')!.winner).toBeNull());
  it('drops games without 3 players per team', () => expect(normalizeBattle(items[5], '#AAA')).toBeNull());
  it('keeps teamRanked and reads a defeat', () => expect(normalizeBattle(items[6], '#AAA')!.winner).toBe(1));
  it('gives the same key whoever the owner is', () => {
    expect(normalizeBattle(items[0], '#AAA')!.key).toBe(normalizeBattle(items[0], '#FFF')!.key);
  });
  it('returns null for garbage input', () => expect(normalizeBattle({ foo: 1 }, '#AAA')).toBeNull());
});

describe('matchKey', () => {
  it('sorts tags', () => expect(matchKey('t', ['#B', '#A'])).toBe('t|#A,#B'));
});

describe('player stats', () => {
  it('maps battle stats per player', () => {
    expect(normalizeBattle(items[0], '#AAA')!.teams[0][0].st).toEqual({ k: 3, d: 1, dd: 24000, dt: 18000, h: 500, ms: 1, mt: 'goals' });
  });
  it('leaves st undefined when the battle has no stats', () => {
    expect(normalizeBattle(items[1], '#EEE')!.teams[0][0].st).toBeUndefined();
  });
});

describe('map id', () => {
  it('keeps event.id as mapId for map pictures', () => {
    expect(normalizeBattle(items[0], '#AAA')!.mapId).toBe(1);
  });
});
