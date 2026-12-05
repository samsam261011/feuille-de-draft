import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { parseSpeech } from '../src/engine/voice';
import { SPOKEN } from '../src/engine/voiceAliases';

const metaPath = 'site/public/stats/meta.json';
const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : null;
const names: string[] = meta ? Object.keys(meta.brawlerIds ?? {}) : [];
const maps: string[] = meta ? meta.mapPool.map((m: any) => m.map) : [];
const one = (t: string) => parseSpeech(t, names, maps).map((h) => h.value);

describe.runIf(names.length > 100)('voice corpus on the real 109 brawlers', () => {
  it('every API name, said as written, is itself', () => {
    const bad = names.filter((n) => one(n.toLowerCase()).join() !== n);
    expect(bad).toEqual([]);
  });
  it('every map name is itself', () => {
    const bad = maps.filter((m) => one(m.toLowerCase()).join() !== m);
    expect(bad).toEqual([]);
  });
  it('every spoken form (French names, nicknames, phonetic spellings) is its brawler', () => {
    const bad: string[] = [];
    for (const [b, forms] of Object.entries(SPOKEN)) {
      if (!names.includes(b)) continue;
      for (const f of forms) { const r = one(f); if (r.join() !== b) bad.push(`${f} -> ${r.join() || 'rien'} (attendu ${b})`); }
    }
    expect(bad).toEqual([]);
  });
  it('understands whole sentences with French names', () => {
    expect(one('ils ont pris arcade et corbac')).toEqual(['8-BIT', 'CROW']);
    expect(one('ban émeri, médor et wally')).toEqual(['SANDY', 'RUFFS', 'SPROUT']);
    expect(one('el costo puis ricochet')).toEqual(['EL PRIMO', 'RICO']);
    expect(one('djinn gaël bartaba')).toEqual(['GENE', 'GALE', 'BARLEY']);
  });
  it('survives typical recognition slips', () => {
    for (const [said, want] of [['mortisse', 'MORTIS'], ['colte', 'COLT'], ['spaïk', 'SPIKE'], ['baïronne', 'BYRON'], ['squik', 'SQUEAK'],
      ['chéli', 'SHELLY'], ['ouilo', 'WILLOW'], ['dinamaïk', 'DYNAMIKE'], ['tcheuk', 'CHUCK'], ['griffe', 'GRIFF'], ['léon', 'LEON'],
      ['corbeau', 'CROW'], ['frank', 'FRANK'], ['edgard', 'EDGAR'], ['angélo', 'ANGELO'], ['mélodie', 'MELODIE']] as const)
      expect(one(said)).toEqual([want]);
  });
  it('picks the best of several recogniser alternatives', () => {
    expect(parseSpeech(['la cade', 'arcade'], names, maps).map((h) => h.value)).toEqual(['8-BIT']);
  });
  it('never turns everyday words into a brawler', () => {
    const noise = ['bonjour', 'attends', 'vas-y', 'trop fort', "c'est bon", 'allez', 'merci', 'génial', 'pourquoi', 'je sais pas', 'regarde', 'attention', 'vite', 'bien joué'];
    const bad = noise.filter((n) => one(n).length);
    expect(bad).toEqual([]);
  });
  it('only proposes brawlers still available', () => {
    const available = names.filter((n) => n !== 'COLT');
    expect(parseSpeech('colt', available, maps).map((h) => h.value)).not.toContain('COLT');
  });
});
