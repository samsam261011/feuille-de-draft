import { SPOKEN } from './voiceAliases';

/** Turns what speech recognition heard (French) into maps, brawlers and commands, in the order they were said. */
export type Heard = { kind: 'brawler' | 'map' | 'command'; value: string; score?: number; alts?: string[] };

const COMMANDS: [RegExp, string][] = [
  [/\b(annule|annuler|retour|efface|corrige)\b/, 'undo'],
  [/\b(bans? finis?|fini les bans|aux picks|passe aux picks)\b/, 'bans-done'],
  [/\b(nouveau|nouvelle partie|recommence)\b/, 'reset'],
];
// Words that are never names: skipping them avoids false matches ("et", "le", "pick"…)
// Frequent French words: never matched to a name (protects "bien joué", "merci", "c'est bon"…)
const STOPWORDS = 'je tu on vous ce c cest est sont suis es ai as avons ont fait faire va vas vais y allez allons aller ca cela ici la bas pas plus moins tres trop bien mal bon bonne mauvais fort forte vite lent merci salut bonjour bonsoir attends attend attendez regarde regardez vois voir sais savoir pense crois veux peux dois oui non si mais ou donc car ni que qui quoi quand comment pourquoi ou dans sur sous par pour sans chez vers contre tout tous toute toutes rien personne quelque chose genre truc joue jouer joué gagne perdu perdre gg wp nul trop putain merde mince zut allo hein quoi bah ben bref voila voilà maintenant encore deja toujours jamais'.split(' ');
const FILLER = new Set([...STOPWORDS, 'et', 'puis', 'le', 'la', 'les', 'un', 'une', 'de', 'des', 'du', 'ban', 'bans', 'pick', 'picks', 'prend', 'prends', 'il', 'elle', 'ils', 'a', 'eux', 'nous', 'en', 'face', 'avec', 'euh', 'alors', 'ok', 'oui', 'non', 'aussi', 'map', 'carte']);

const WORDS: Record<string, string> = { huit: '8', bits: 'bit', monsieur: 'mr', mister: 'mr' };

export function normalize(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[&.\-',!?@]/g, ' ').replace(/\s+/g, ' ').trim()
    .split(' ').map((w) => WORDS[w] ?? w).join(' ')
    // letters spelled one by one ("a r k a d", "r t") become one word
    .replace(/\b[a-z0-9](?: [a-z0-9]\b)+/g, (m) => m.replace(/ /g, ''));
}

/** A rough French phonetic key: two spellings that sound alike get the same (or a very close) key. */
export function phonetic(s: string): string {
  let x = normalize(s).replace(/ /g, '');
  const rules: [RegExp, string][] = [
    [/ph/g, 'f'], [/th/g, 't'], [/ck/g, 'k'], [/qu/g, 'k'], [/q/g, 'k'], [/c(?=[eiy])/g, 's'], [/c/g, 'k'],
    [/sh|sch/g, 'ch'], [/tch/g, 'ch'], [/dj/g, 'j'], [/g(?=[eiy])/g, 'j'], [/x/g, 'ks'], [/z/g, 's'], [/w/g, 'u'],
    [/eau|au/g, 'o'], [/oo|ou/g, 'u'], [/ee|ea|ie|y/g, 'i'], [/ai|ei|er$|et$|ez$/g, 'e'], [/eu/g, 'e'],
    [/an|en|am|em/g, 'a'], [/ain|ein|in|un/g, 'i'], [/h/g, ''],
  ];
  for (const [re, to] of rules) x = x.replace(re, to);
  x = x.replace(/(.)\1+/g, '$1');               // doubled letters
  if (x.length > 3) x = x.replace(/[estdx]$/, ''); // silent final letter
  return x;
}

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

type Cand = { text: string; phon: string; heard: Heard };

function candidates(brawlers: string[], maps: string[]): Cand[] {
  const out: Cand[] = [];
  const add = (form: string, heard: Heard) => out.push({ text: normalize(form), phon: phonetic(form), heard });
  for (const b of brawlers) {
    add(b, { kind: 'brawler', value: b });
    for (const f of SPOKEN[b] ?? []) add(f, { kind: 'brawler', value: b });
  }
  for (const m of maps) add(m, { kind: 'map', value: m });
  return out;
}

const sim = (a: string, b: string) => 1 - lev(a, b) / Math.max(a.length, b.length, 1);

/** Score of a spoken phrase against a candidate: exact text, else the better of spelling and sound similarity. */
function score(phrase: string, c: Cand): number {
  if (phrase === c.text) return 1;
  const p = phonetic(phrase);
  if (p === c.phon) return 0.97;
  if (phrase.length < 3 || c.text.length < 3) return 0; // very short words must match exactly or by sound
  return Math.max(sim(phrase, c.text), sim(p, c.phon) - 0.03);
}

const THRESHOLD = 0.8;

function parseOne(transcript: string, cands: Cand[]): { heard: Heard[]; total: number } {
  let text = normalize(transcript);
  const found: { at: number; heard: Heard }[] = [];
  for (const [re, cmd] of COMMANDS) {
    const m = re.exec(text);
    if (m) { found.push({ at: m.index, heard: { kind: 'command', value: cmd, score: 1 } }); text = text.slice(0, m.index) + ' '.repeat(m[0].length) + text.slice(m.index + m[0].length); }
  }
  const tokens: { w: string; at: number }[] = [];
  for (const m of text.matchAll(/\S+/g)) tokens.push({ w: m[0], at: m.index! });
  let total = found.length; // commands count as sure matches
  for (let i = 0; i < tokens.length; ) {
    if (FILLER.has(tokens[i].w)) { i++; continue; }
    let best: { len: number; s: number; c: Cand } | null = null;
    const ranked = new Map<string, number>();
    for (let len = Math.min(4, tokens.length - i); len >= 1; len--) {
      const phrase = tokens.slice(i, i + len).map((t) => t.w).join(' ');
      for (const c of cands) {
        const s = score(phrase, c) + (len > 1 ? 0.001 * len : 0);
        if (c.heard.kind === 'brawler') ranked.set(c.heard.value, Math.max(ranked.get(c.heard.value) ?? 0, s));
        if (s >= THRESHOLD && (!best || s > best.s)) best = { len, s, c };
      }
    }
    if (best) {
      const alts = [...ranked].filter(([v]) => v !== best!.c.heard.value).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([v]) => v);
      found.push({ at: tokens[i].at, heard: { ...best.c.heard, score: Math.min(1, best.s), ...(best.c.heard.kind === 'brawler' ? { alts } : {}) } });
      total += best.s; i += best.len;
    } else i++;
  }
  return { heard: found.sort((a, b) => a.at - b.at).map((f) => f.heard), total };
}

/**
 * Parse one transcript, or several recogniser alternatives (best first): the alternative that yields
 * the most and most confident names wins. `brawlers` should be the ones still available.
 */
export function parseSpeech(transcripts: string | string[], brawlers: string[], maps: string[]): Heard[] {
  const list = (Array.isArray(transcripts) ? transcripts : [transcripts]).filter(Boolean);
  const cands = candidates(brawlers, maps);
  let best: { heard: Heard[]; total: number } = { heard: [], total: 0 };
  list.forEach((t, rank) => {
    const r = parseOne(t, cands);
    const total = r.total - rank * 0.01; // prefer the recogniser's own ranking on ties
    if (total > best.total) best = { heard: r.heard, total };
  });
  return best.heard;
}
