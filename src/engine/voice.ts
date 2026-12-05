/** Turns what speech recognition heard (French) into maps, brawlers and commands, in the order they were said. */
export type Heard = { kind: 'brawler' | 'map' | 'command'; value: string };

const COMMANDS: [RegExp, string][] = [
  [/\b(annule|annuler|retour|efface)\b/, 'undo'],
  [/\b(bans? finis?|fini les bans|aux picks|passe aux picks)\b/, 'bans-done'],
  [/\b(nouveau|nouvelle partie|recommence)\b/, 'reset'],
];

/** How French speakers say (or the recogniser writes) some names. */
const ALIASES: Record<string, string> = {
  pipeur: 'PIPER', paipeur: 'PIPER', jean: 'GENE', djin: 'GENE', gin: 'GENE', jine: 'GENE',
  'mister p': 'MR. P', 'monsieur p': 'MR. P', 'mr p': 'MR. P', 'r t': 'R-T', 'air t': 'R-T', 'ertee': 'R-T',
  'el primo': 'EL PRIMO', 'jay yong': 'JAE-YONG', 'jae yong': 'JAE-YONG',
};

const WORDS: Record<string, string> = { huit: '8', bits: 'bit', monsieur: 'mr', mister: 'mr' };

export function normalize(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[&.\-',!?]/g, ' ').replace(/\s+/g, ' ').trim()
    .split(' ').map((w) => WORDS[w] ?? w).join(' ');
}

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

type Cand = { key: string; heard: Heard };

function candidates(brawlers: string[], maps: string[]): Cand[] {
  const out: Cand[] = [];
  for (const b of brawlers) out.push({ key: normalize(b), heard: { kind: 'brawler', value: b } });
  // first word of a multi-word name, when long and unique ("larry", "thunder")
  const firsts = new Map<string, string[]>();
  for (const b of brawlers) { const w = normalize(b).split(' '); if (w.length > 1 && w[0].length >= 4) firsts.set(w[0], [...(firsts.get(w[0]) ?? []), b]); }
  for (const [w, bs] of firsts) if (bs.length === 1) out.push({ key: w, heard: { kind: 'brawler', value: bs[0] } });
  for (const [k, v] of Object.entries(ALIASES)) if (brawlers.includes(v)) out.push({ key: normalize(k), heard: { kind: 'brawler', value: v } });
  for (const m of maps) out.push({ key: normalize(m), heard: { kind: 'map', value: m } });
  return out;
}

export function parseSpeech(transcript: string, brawlers: string[], maps: string[]): Heard[] {
  let text = normalize(transcript);
  const found: { at: number; heard: Heard }[] = [];
  for (const [re, cmd] of COMMANDS) {
    const m = re.exec(text);
    if (m) { found.push({ at: m.index, heard: { kind: 'command', value: cmd } }); text = text.slice(0, m.index) + ' '.repeat(m[0].length) + text.slice(m.index + m[0].length); }
  }
  const tokens: { w: string; at: number }[] = [];
  for (const m of text.matchAll(/\S+/g)) tokens.push({ w: m[0], at: m.index! });
  const cands = candidates(brawlers, maps);

  for (let i = 0; i < tokens.length; ) {
    let best: { len: number; score: number; heard: Heard } | null = null;
    for (let len = Math.min(4, tokens.length - i); len >= 1; len--) {
      const phrase = tokens.slice(i, i + len).map((t) => t.w).join(' ');
      for (const c of cands) {
        let score: number;
        if (phrase === c.key) score = 1;
        else if (phrase.length >= 4 && c.key.length >= 4) score = 1 - lev(phrase, c.key) / Math.max(phrase.length, c.key.length);
        else continue;
        if (score >= 0.75 && (!best || score > best.score || (score === best.score && len > best.len))) best = { len, score, heard: c.heard };
      }
    }
    if (best) { found.push({ at: tokens[i].at, heard: best.heard }); i += best.len; }
    else i++;
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.heard);
}
