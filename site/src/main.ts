/// <reference types="vite/client" />
import { recommend, suggestBans, assistantMode, type Rec, type Slot } from '../../src/engine/recommend';
import { nextTurn, pickSequence, sides } from '../../src/engine/draftOrder';
import type { StatsFile } from '../../src/stats/aggregate';
import { TIERS, type Tier } from '../../src/shared/types';
import { tierOf } from '../../src/shared/tiers';
import { parseSpeech } from '../../src/engine/voice';

type Meta = { generatedAt: string; rawMatches: number; gamesPerTier: Record<Tier, number>; mapPool: { map: string; mode: string; id: number | null }[]; brawlerIds?: Record<string, number> };

// Pictures from Brawlify's public CDN (free to use, assets from the game and Supercell's fan kit).
const brawlerImg = (b: string) => { const id = meta?.brawlerIds?.[b]; return id ? `https://cdn.brawlify.com/brawlers/borderless/${id}.png` : ''; };
const mapImg = (id: number | null) => (id ? `https://cdn.brawlify.com/maps/regular/${id}.png` : '');
type Agg = { games: number; wins: number; k: number | null; d: number | null; dd: number | null };
type Personal = { games: number; wins: number; rank: number | null; brawlers: Record<string, Agg>; maps: Record<string, { mode: string; games: number; wins: number }> };
type Unlocked = Record<string, { gadgets: [string[], number]; starPowers: [string[], number]; gears: [string[], number]; hyperCharges: [string[], number] }>;
type PlayerInfo = {
  tag: string; name: string; rank: number | null; playable: string[]; mastery: Record<string, number>;
  masteryLevel: Record<string, 'exp' | 'nov'>; unlocked: Unlocked; personal: Personal; tracked: boolean;
  ranked?: { rank: number | null; name: string | null; elo: number | null; seasonBest: string | null; allTimeBest: string | null };
  account?: { trophies: number; highestTrophies: number; prestige: number; level: number; wins3v3: number };
  brawlers?: { name: string; trophies: number; prestige: number; power: number }[];
};

const TIER_LABEL: Record<Tier, string> = {
  'bronze-gold': 'Bronze à Or', diamond: 'Diamant', mythic: 'Mythique', legendary: 'Légendaire', 'masters+': 'Masters et Pro',
};
const MODE_LABEL: Record<string, string> = {
  gemGrab: 'Razzia de gemmes', brawlBall: 'Brawl Ball', heist: 'Braquage', bounty: 'Prime', hotZone: 'Zone réservée', knockout: 'Hors-jeu',
};
const MAX_BANS: Record<string, number> = { 'team-fill': 0, 'ban-then-fill': 3, 'full-draft': 6 };
const SCALE = [0.35, 0.7]; // shared axis of every interval drawing
// In production the stats come straight from the GitHub repo, refreshed every hour by the collector.
const STATS = import.meta.env.PROD ? 'https://raw.githubusercontent.com/samsam261011/feuille-de-draft/main/site/public/stats/' : './stats/';

const app = document.getElementById('app')!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nice = (b: string) => b.toLowerCase().replace(/(^|[\s.&-])([a-z])/g, (m) => m.toUpperCase());
const pct = (x: number) => (x * 100).toFixed(1).replace('.', ',') + ' %';

// ---------- state (filters live in the URL) ----------
const params = new URLSearchParams(location.hash.split('?')[1] ?? '');
const state = {
  route: (location.hash.match(/^#\/(\w+)/)?.[1] ?? 'draft') as 'draft' | 'prep' | 'method' | 'me',
  tier: (TIERS.includes(params.get('tier') as Tier) ? params.get('tier') : 'mythic') as Tier,
  map: params.get('map') ?? '',
  solo: true,
  weStart: true,
  bans: [] as string[],
  picks: [] as string[],
  bansDone: false, // the game reveals all bans at once, before any pick: clicks fill bans first until done
  player: null as PlayerInfo | null,
};
let meta: Meta | null = null;
const files = new Map<Tier, StatsFile>();
let loadError = '';

function syncUrl() {
  const q = new URLSearchParams({ tier: state.tier, ...(state.map ? { map: state.map } : {}) });
  history.replaceState(null, '', `#/${state.route}?${q}`);
}

async function loadTier(t: Tier) {
  if (files.has(t)) return files.get(t)!;
  const r = await fetch(`${STATS}${t.replace('+', '-plus')}.json`);
  if (!r.ok) throw new Error(`stats ${t}: ${r.status}`);
  const f = (await r.json()) as StatsFile;
  files.set(t, f);
  return f;
}

async function boot() {
  app.innerHTML = skeleton();
  try {
    const r = await fetch(`${STATS}meta.json`);
    if (!r.ok) throw new Error('meta ' + r.status);
    meta = await r.json();
    await Promise.all([loadTier(state.tier), loadTier('masters+')]);
  } catch (e) {
    loadError = String(e);
  }
  render();
}

// ---------- rendering ----------
function render() {
  document.querySelectorAll<HTMLAnchorElement>('.tabs a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.route === state.route));
  if (loadError) { app.innerHTML = errorView(); return; }
  app.innerHTML = state.route === 'prep' ? prepView() : state.route === 'method' ? methodView() : state.route === 'me' ? profileView() : draftView();
  syncUrl();
}

function skeleton() {
  return `<div class="sheet" aria-busy="true"><div class="sk sk--block"></div><div class="sk sk--table"></div></div>`;
}

function errorView() {
  return `<section class="state" role="alert"><h1>Stats indisponibles</h1>
    <p>Les fichiers de stats n'ont pas pu être chargés (${esc(loadError)}). Lance une collecte puis le calcul des stats, et recharge la page.</p>
    <button type="button" class="btn" data-act="reload">Recharger</button></section>`;
}

function controlsBlock(withDraftControls: boolean) {
  const pool = meta?.mapPool ?? [];
  const mode = assistantMode(state.tier);
  return `
  <div class="titleblock">
    <fieldset class="cell cell--full">
      <legend>Rang</legend>
      <div class="seg">${TIERS.map((t) => `<label class="seg__opt"><input type="radio" name="tier" value="${t}" ${t === state.tier ? 'checked' : ''}><span>${TIER_LABEL[t]}</span></label>`).join('')}</div>
    </fieldset>
    <div class="cell cell--full">
      <span class="cell__k">Map</span>
      ${state.map ? `<div class="mapsel">
          ${mapImg(pool.find((m) => m.map === state.map)?.id ?? null) ? `<img src="${mapImg(pool.find((m) => m.map === state.map)!.id)}" alt="" width="48" height="64" loading="lazy">` : ''}
          <span><b>${esc(state.map)}</b><br><span class="muted">${esc(MODE_LABEL[pool.find((m) => m.map === state.map)?.mode ?? ''] ?? '')}</span></span>
          <button type="button" class="btn btn--quiet" data-act="changemap">Changer de map</button></div>`
        : `<div class="mapgrid">${pool.map((m) => `<button type="button" class="mapbtn" data-map="${esc(m.map)}">
            ${mapImg(m.id) ? `<img src="${mapImg(m.id)}" alt="" width="96" height="128" loading="lazy">` : '<span class="mapbtn__noimg"></span>'}
            <span class="mapbtn__name">${esc(m.map)}</span><span class="mapbtn__mode">${esc(MODE_LABEL[m.mode] ?? m.mode)}</span></button>`).join('')}</div>`}
    </div>
    ${withDraftControls ? `
    <fieldset class="cell">
      <legend>Partie</legend>
      <label class="radio"><input type="radio" name="solo" value="1" ${state.solo ? 'checked' : ''}> Solo</label>
      <label class="radio"><input type="radio" name="solo" value="0" ${!state.solo ? 'checked' : ''}> Groupe</label>
    </fieldset>
    ${mode === 'full-draft' ? `
    <fieldset class="cell">
      <legend>Qui pick en premier</legend>
      <label class="radio"><input type="radio" name="start" value="1" ${state.weStart ? 'checked' : ''}> Nous</label>
      <label class="radio"><input type="radio" name="start" value="0" ${!state.weStart ? 'checked' : ''}> Eux</label>
    </fieldset>` : ''}` : ''}
  </div>`;
}

function draftView() {
  const mode = assistantMode(state.tier);
  const maxBans = MAX_BANS[mode];
  const phase = phaseOf();
  const stats = files.get(state.tier);
  const ref = files.get('masters+');
  const mapKnown = !!(stats && state.map && stats.maps[state.map]);

  // who is the next pick for, and what slot logic applies
  let allies: string[], enemies: string[], slot: Slot, turnNote: string;
  if (mode === 'full-draft') {
    ({ allies, enemies } = sides(state.weStart, state.picks));
    const turn = nextTurn(state.weStart, state.picks.length);
    const nextOurs = pickSequence(state.weStart).findIndex((s, i) => i >= state.picks.length && s === 'us');
    slot = nextOurs === 0 ? 'first' : nextOurs === 5 ? 'last' : 'middle';
    turnNote = !turn ? 'Draft complet.' : turn.side === 'us' ? `À vous : pick ${turn.index + 1} sur 6.` : `Au tour d'en face : pick ${turn.index + 1} sur 6.`;
  } else {
    allies = state.picks; enemies = []; slot = 'first';
    turnNote = mode === 'ban-then-fill'
      ? 'Diamant : une manche, les bans adverses sont cachés, puis tout le monde choisit à l’aveugle.'
      : 'Bronze à Or : pas de ban, tu vois seulement les choix de tes coéquipiers.';
  }

  if (maxBans && phase === 'bans') turnNote = mode === 'full-draft'
    ? 'Bans : ils tombent tous en même temps. Clique-les dans n’importe quel ordre.'
    : 'Bans de ton équipe : ceux d’en face sont cachés. Clique-les dans n’importe quel ordre.';
  const pool = meta?.mapPool ?? [];
  const byMode = new Map<string, typeof pool>();
  for (const m of pool) (byMode.get(m.mode) ?? byMode.set(m.mode, []).get(m.mode)!).push(m);
  const seg = (name: string, opts: [string, string, boolean][]) =>
    `<div class="seg seg--bar" role="radiogroup">${opts.map(([v, l, on]) => `<label class="seg__opt"><input type="radio" name="${name}" value="${v}" ${on ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;

  const settings = `<div class="cockpit__settings">
    <div class="setting"><span class="setting__k">Rang</span>${seg('tier', TIERS.map((t) => [t, TIER_LABEL[t], t === state.tier]))}</div>
    <div class="setting"><span class="setting__k">Partie</span>${seg('solo', [['1', 'Solo', state.solo], ['0', 'Groupe', !state.solo]])}</div>
    ${mode === 'full-draft' ? `<div class="setting"><span class="setting__k">1er pick</span>${seg('start', [['1', 'Nous', state.weStart], ['0', 'Eux', !state.weStart]])}</div>` : ''}
    <div class="setting voice"><span class="setting__k">Saisie à la voix</span>
      <button type="button" class="btn ${voice.on ? '' : 'btn--quiet'}" data-act="voice" aria-pressed="${voice.on}" ${voiceSupported ? '' : 'disabled'}>${voice.on ? 'Voix activée' : 'Activer la voix'}</button>
      <output class="voice__heard" aria-live="polite">${esc(voice.status)}</output>
      ${voice.fix ? `<span class="voice__fix"><span class="setting__k">Pas ${esc(nice(voice.fix.name))} ?</span>${voice.fix.alts.map((a) => `<button type="button" class="btn btn--quiet" data-fix="${esc(a)}">${esc(nice(a))}</button>`).join('')}</span>` : ''}
    </div>
  </div>`;

  const maps = `<section class="pane pane--maps" aria-labelledby="maps-h">
    <div class="pane__head"><h2 id="maps-h"><span class="step num">1</span>Map</h2>${state.map ? `<span class="turn">${esc(state.map)}</span>` : ''}</div>
    <div class="mapmodes">${[...byMode].map(([md, ms]) => `<div class="mapmode"><span class="mapmode__k">${esc(MODE_LABEL[md] ?? md)}</span>
      <div class="mapmode__row">${ms.map((m) => `<button type="button" class="mapbtn ${m.map === state.map ? 'is-on' : ''}" data-map="${esc(m.map)}" aria-pressed="${m.map === state.map}" title="${esc(m.map)}">
        ${mapImg(m.id) ? `<img src="${mapImg(m.id)}" alt="" width="64" height="64" loading="lazy">` : '<span class="mapbtn__noimg"></span>'}
        <span class="mapbtn__name">${esc(m.map)}</span></button>`).join('')}</div></div>`).join('')}</div>
  </section>`;

  const draft = `<section class="pane pane--draft" aria-labelledby="draft-h">
    <div class="pane__head"><h2 id="draft-h"><span class="step num">2</span>${maxBans ? 'Bans puis picks' : 'Picks'}</h2><span class="turn">${esc(turnNote)}</span></div>
    ${maxBans ? `<div class="banrow ${phase === 'bans' ? 'is-active' : ''}" aria-label="${mode === 'full-draft' ? 'Bans, tous en même temps' : 'Bans de ton équipe'}" role="group">
      <ol class="strip strip--bans" style="--n:${maxBans}">${Array.from({ length: maxBans }, (_, i) => { const b = state.bans[i]; const img = b ? brawlerImg(b) : '';
        return `<li class="slot ${phase === 'bans' && i === state.bans.length ? 'slot--next' : ''}">${b ? `${img ? `<img src="${img}" alt="" width="32" height="32">` : ''}<span class="slot__name">${esc(nice(b))}</span>` : '<span class="slot__empty">ban</span>'}</li>`; }).join('')}</ol>
      ${phase === 'bans' ? `<button type="button" class="btn btn--quiet" data-act="bans-done">Bans finis, aux picks</button>` : `<button type="button" class="btn btn--quiet" data-act="bans-edit" ${state.picks.length ? 'disabled' : ''}>Modifier les bans</button>`}
    </div>` : ''}
    <span class="setting__k">${mode === 'full-draft' ? 'Picks, dans l’ordre' : 'Picks de ton équipe'}</span>
    <ol class="strip ${phase === 'bans' ? 'is-waiting' : ''}">${(mode === 'full-draft' ? pickSequence(state.weStart) : ['us', 'us']).map((side, i) => {
      const b = state.picks[i]; const img = b ? brawlerImg(b) : '';
      return `<li class="slot ${side === 'us' ? 'slot--us' : 'slot--them'} ${i === state.picks.length && phase === 'picks' ? 'slot--next' : ''}">
        <span class="slot__side">${side === 'us' ? 'Nous' : 'Eux'}</span>
        ${b ? `${img ? `<img src="${img}" alt="" width="40" height="40">` : ''}<span class="slot__name">${esc(nice(b))}</span>` : '<span class="slot__empty">à venir</span>'}</li>`; }).join('')}</ol>
    <form class="entry" id="entry" autocomplete="off">
      <div class="entry__row">
        <input id="brawler" name="brawler" type="search" aria-label="Filtrer les brawleurs" placeholder="Filtrer" spellcheck="false" ${mapKnown ? '' : 'disabled'}>
        <button type="button" class="btn btn--quiet" data-act="undo" ${state.bans.length + state.picks.length ? '' : 'disabled'}>Annuler</button>
        <button type="button" class="btn btn--quiet" data-act="reset" ${state.bans.length + state.picks.length ? '' : 'disabled'}>Nouveau</button>
      </div>
      <p class="hint" id="entry-msg" aria-live="polite"></p>
      <div class="bgrid ${mapKnown ? '' : 'is-off'}" id="bgrid">${pickerOrder().map((b) => {
        const taken = [...state.bans, ...state.picks].includes(b);
        const img = brawlerImg(b);
        return `<button type="button" class="bbtn" data-pick="${esc(b)}" data-name="${esc(b.toLowerCase())}" ${taken || !mapKnown ? 'disabled' : ''} title="${esc(nice(b))}">
          ${img ? `<img src="${img}" alt="" width="44" height="44" loading="lazy">` : ''}<span>${esc(nice(b))}</span></button>`; }).join('')}</div>
    </form>
  </section>`;

  let advice: string;
  if (!stats) advice = '';
  else if (!state.map) advice = `<ol class="howto"><li><b>Clique la map</b> dès qu’elle s’affiche dans le jeu.</li><li><b>Clique chaque pick</b> adverse quand il tombe.</li><li><b>Prends le n°1</b> quand c’est ton tour.</li></ol>`;
  else if (!mapKnown) advice = `<p>Pas encore de parties ${TIER_LABEL[state.tier]} sur « ${esc(state.map)} ». Choisis une autre map.</p>`;
  else {
    let banBlock = '';
    if (maxBans && state.picks.length === 0) {
      const bans = suggestBans({ tier: state.tier, map: state.map, solo: state.solo, bans: state.bans, allies: [], enemies: [], slot }, stats);
      banBlock = `<div class="banadv"><span class="setting__k">Bans conseillés, prends le premier libre</span>
        <ol class="banchips">${bans.slice(0, 4).map((b) => { const img = brawlerImg(b);
          return `<li>${img ? `<img src="${img}" alt="" width="28" height="28">` : ''}<span class="name">${esc(nice(b))}</span></li>`; }).join('')}</ol></div>`;
    }
    const personal = state.player ? Object.fromEntries(Object.entries(state.player.personal.brawlers).map(([b, a]) => [b, { games: a.games, wins: a.wins }])) : undefined;
    const recs = recommend({ tier: state.tier, map: state.map, solo: state.solo, bans: state.bans, allies, enemies, slot,
      pool: state.player?.playable, mastery: state.player?.mastery, masteryLevel: state.player?.masteryLevel, personal }, stats, ref ?? stats);
    advice = banBlock + topThree(recs) + `<details class="more"><summary>Pourquoi ces choix, chiffres et repères</summary>${recsTable(recs, slot, mode === 'full-draft' && !state.solo)}</details>`;
  }

  return `<div class="cockpit">
    ${settings}
    ${maps}
    ${draft}
    <section class="pane pane--advice" aria-labelledby="adv3-h"><h2 id="adv3-h"><span class="step num">3</span>Ton pick</h2>${advice}</section>
  </div>`;
}

/** The answer at a glance: three choices, a big name and a big number each. */
function topThree(recs: Rec[]) {
  if (!recs.length) return '<p>Aucun choix possible : tes brawleurs jouables sont pris ou bannis.</p>';
  return `<ol class="top3">${recs.slice(0, 3).map((r, i) => { const img = brawlerImg(r.brawler);
    const why = r.reasons.slice(1)[0] ?? (r.level === 'mode' ? 'peu de parties sur cette map' : 'fort sur cette map à ton rang');
    return `<li class="pick ${i === 0 ? 'pick--best' : ''} ${r.level === 'mode' ? 'is-thin' : ''}">
      ${img ? `<img src="${img}" alt="" width="56" height="56">` : '<span class="pick__noimg"></span>'}
      <div class="pick__body">
        <span class="pick__name">${esc(nice(r.brawler))}</span>
        <span class="pick__why">${esc(why)}${r.tie ? ', à égalité' : ''}${r.trap ? ', piège à ton rang' : ''}</span>
      </div>
      <span class="pick__pct num">${pct(r.w)}</span>
      <button type="button" class="btn ${i === 0 ? '' : 'btn--quiet'} pick__take" data-take="${esc(r.brawler)}">Je le prends</button>
    </li>`; }).join('')}</ol>`;
}

function emptyAdvice(title: string, line: string) {
  return `<section class="advice advice--empty"><h2>${esc(title)}</h2><p>${esc(line)}</p></section>`;
}

function interval(lo: number, hi: number, w: number) {
  const x = (v: number) => Math.max(0, Math.min(100, ((v - SCALE[0]) / (SCALE[1] - SCALE[0])) * 100));
  return `<span class="iv" role="img" aria-label="entre ${pct(lo)} et ${pct(hi)}">
    <span class="dim" style="left:${x(lo)}%;right:${100 - x(hi)}%"></span><span class="iv__mark" style="left:${x(w)}%"></span></span>`;
}

const STAT_LABEL: Record<string, string> = { goals: 'buts', gemsCollected: 'gemmes', bountyStars: 'étoiles', damageDealtToSafe: 'dégâts au coffre', hotZoneTime: 's en zone' };

function benchLine(r: Rec) {
  const a = r.avg;
  if (!a || a.n < 10) return '';
  const fmt = (x: number) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  const ms = a.ms !== null && a.mt ? `, ${fmt(a.ms)} ${STAT_LABEL[a.mt] ?? a.mt}` : '';
  return `<p class="card__bench">En moyenne à ton rang sur cette map : ${fmt(a.k)} kills, ${fmt(a.d)} morts, ${fmt(a.dd)} dégâts${ms} <span class="muted">(sur ${Math.round(a.n)} parties)</span>.</p>`;
}

function unlockedLine(b: string) {
  const u = state.player?.unlocked[b];
  if (!u) return '';
  const part = (label: string, [own, total]: [string[], number]) => total ? `${label} ${own.length} sur ${total}` : '';
  const bits = [part('gadgets', u.gadgets), part('pouvoirs stars', u.starPowers), part('équipements', u.gears), part('hypercharge', u.hyperCharges)].filter(Boolean);
  return bits.length ? `<p class="card__own">Tu as débloqué : ${bits.join(', ')}.</p>` : '';
}

function recsTable(recs: Rec[], slot: Slot, group: boolean) {
  if (!recs.length) return emptyAdvice('Aucun choix possible', 'Tous tes brawleurs jouables sont pris ou bannis, ou ton compte n’en a aucun au niveau 11.');
  const slotLine = { first: 'Premier pick : un choix fort et difficile à contrer.', middle: 'Pick du milieu : équilibre entre contrer et rester sûr.', last: 'Dernier pick : on vise le contre des adversaires connus.' }[slot];
  const who = { exp: 'chez les joueurs qui le maîtrisent, comme toi', nov: 'chez les joueurs qui le découvrent, comme toi', all: 'chez tous les joueurs' };
  return `<section class="advice" aria-labelledby="adv-h">
    <h2 id="adv-h">${group ? 'Pick conseillé pour ton équipe' : 'Ton pick'}</h2>
    <p class="lead">${slotLine}</p>
    <ol class="cards">${recs.map((r, i) => `<li class="card ${r.level === 'mode' ? 'is-thin' : ''}">
      <div class="card__head">
        <span class="card__rank num">${i + 1}</span>
        <h3 class="card__name">${esc(nice(r.brawler))}</h3>
        <span class="card__pct num">${pct(r.w)}</span>
        <button type="button" class="btn card__take" data-take="${esc(r.brawler)}">Je le prends</button>
      </div>
      <p class="card__says">${i === 0 && !r.tie ? 'Le meilleur choix ici. ' : r.tie ? 'À égalité avec les autres choix marqués : l’écart est trop faible pour trancher. ' : ''}Il gagne ${pct(r.w)} de ses parties sur cette map ${TIER_LABEL[state.tier] === 'Masters et Pro' ? 'en Masters et Pro' : 'en ' + TIER_LABEL[state.tier]}, ${who[r.basis]} <span class="muted">(${Math.round(r.n)} parties sur cette map${r.level === 'mode' ? ', c’est peu : le chiffre s’appuie surtout sur les autres maps du mode' : ''})</span>.</p>
      ${r.reasons.slice(1).length ? `<p class="card__why">${r.reasons.slice(1).map(esc).join(', ')}.</p>` : ''}
      ${r.you && r.you.games ? `<p class="card__you">Toi avec lui cette saison : ${r.you.wins} victoires sur ${r.you.games} parties.</p>` : ''}
      ${benchLine(r)}
      ${unlockedLine(r.brawler)}
      <div class="card__iv"><span class="muted">Fourchette probable</span>${interval(r.lo, r.hi, r.w)}<span class="muted num">${pct(Math.max(0, r.lo))} à ${pct(Math.min(1, r.hi))}</span></div>
    </li>`).join('')}</ol>
  </section>`;
}

const RANK_FR: Record<string, string> = { BRONZE: 'Bronze', SILVER: 'Argent', GOLD: 'Or', DIAMOND: 'Diamant', MYTHIC: 'Mythique', LEGENDARY: 'Légendaire', MASTERS: 'Masters', PRO: 'Pro' };
const rankFr = (n: string | null | undefined) => (n ? n.replace(/^[A-Z]+/, (w) => RANK_FR[w] ?? w) : 'n/d');
const fmtN = (x: number) => x.toLocaleString('fr-FR');

function profileView() {
  const p = state.player;
  if (!p) return `<section class="state"><h1>Mon profil</h1><p>Entre ton tag joueur en haut à droite (il est sous ton nom dans ton profil en jeu, il commence par #). Tu verras ton rang, ta saison classée et chaque brawleur comparé aux joueurs de ton rang.</p></section>`;
  const s = p.personal;
  const t = p.rank ? tierOf(p.rank) : null;
  const stats = t ? files.get(t) : undefined;
  const r = p.ranked, a = p.account;
  const fmt = (x: number | null) => (x === null ? 'n/d' : x.toLocaleString('fr-FR', { maximumFractionDigits: 1 }));
  const tierAvg = (b: string) => {
    if (!stats) return null;
    let w = 0, n = 0, k = 0, kn = 0;
    for (const m of Object.values(stats.maps)) { const x = m.brawlers[b]; if (!x) continue; w += x.w * x.n; n += x.n; if (x.avg) { k += x.avg.k * x.avg.n; kn += x.avg.n; } }
    return n ? { w: w / n, k: kn ? k / kn : null } : null;
  };

  const head = `<h1>${esc(p.name)}</h1>
    <dl class="facts">
      <div><dt>Rang classé</dt><dd>${esc(rankFr(r?.name))}${r?.elo ? ` <span class="muted num">${fmtN(r.elo)} Elo</span>` : ''}</dd></div>
      <div><dt>Meilleur rang de la saison</dt><dd>${esc(rankFr(r?.seasonBest))}</dd></div>
      <div><dt>Meilleur rang de tous les temps</dt><dd>${esc(rankFr(r?.allTimeBest))}</dd></div>
      ${a ? `<div><dt>Trophées</dt><dd class="num">${fmtN(a.trophies)}</dd></div>
      <div><dt>Prestige total</dt><dd class="num">${fmtN(a.prestige)}</dd></div>
      <div><dt>Victoires 3c3</dt><dd class="num">${fmtN(a.wins3v3)}</dd></div>` : ''}
    </dl>`;

  const season = s.games
    ? `<h2>Ta saison classée</h2>
      <p class="lead">${s.games} parties, ${pct(s.wins / s.games)} de victoires${t ? `, comparées aux joueurs ${TIER_LABEL[t]}` : ''}.${p.tracked ? ' Ton historique est complété toutes les heures.' : ''}</p>
      <table class="recs recs--full"><thead><tr><th scope="col">Brawleur</th><th scope="col" class="r">Parties</th><th scope="col" class="r">Toi</th><th scope="col" class="r">Ton rang</th><th scope="col" class="r">Tes kills</th><th scope="col" class="r">Kills à ton rang</th></tr></thead>
      <tbody>${Object.entries(s.brawlers).sort((x, y) => y[1].games - x[1].games).map(([b, g]) => { const ref = tierAvg(b); return `<tr><th scope="row">${esc(nice(b))}</th>
        <td class="r num">${g.games}</td><td class="r num">${pct(g.wins / g.games)}</td><td class="r num">${ref ? pct(ref.w) : 'n/d'}</td>
        <td class="r num">${fmt(g.k)}</td><td class="r num">${ref && ref.k !== null ? fmt(ref.k) : 'n/d'}</td></tr>`; }).join('')}</tbody></table>
      <p class="hint">Sur peu de parties, ton pourcentage bouge beaucoup : compare-le à partir d’une dizaine.</p>
      <h2>Par map</h2>
      <table class="recs recs--narrow"><thead><tr><th scope="col">Map</th><th scope="col">Mode</th><th scope="col" class="r">Parties</th><th scope="col" class="r">Victoires</th></tr></thead>
      <tbody>${Object.entries(s.maps).sort((x, y) => y[1].games - x[1].games).map(([m, x]) => `<tr><th scope="row">${esc(m)}</th><td>${esc(MODE_LABEL[x.mode] ?? x.mode)}</td><td class="r num">${x.games}</td><td class="r num">${pct(x.wins / x.games)}</td></tr>`).join('')}</tbody></table>`
    : `<h2>Ta saison classée</h2>
      <p class="lead">Aucune partie classée dans tes 25 dernières parties. ${p.tracked ? 'Ton tag est maintenant suivi : tes prochaines parties classées apparaîtront ici, relues toutes les heures.' : 'Joue une partie classée puis recharge ton tag.'}</p>`;

  const roster = (p.brawlers ?? []).slice(0, 30);
  const mastery = roster.length ? `<h2>Tes brawleurs les plus joués</h2>
    <table class="recs recs--full"><thead><tr><th scope="col">Brawleur</th><th scope="col" class="r">Trophées</th><th scope="col" class="r">Prestige</th><th scope="col" class="r">Niveau</th><th scope="col">Maîtrise</th><th scope="col">Débloqué</th></tr></thead>
    <tbody>${roster.map((b) => { const u = p.unlocked[b.name];
      const un = u ? [u.gadgets, u.starPowers, u.hyperCharges].map(([own, tot], i) => tot ? `${own.length}/${tot} ${['gadgets', 'pouvoirs stars', 'hypercharge'][i]}` : '').filter(Boolean).join(', ') : '';
      return `<tr><th scope="row">${esc(nice(b.name))}</th><td class="r num">${fmtN(b.trophies)}</td><td class="r num">${b.prestige}</td><td class="r num">${b.power}</td>
        <td>${p.masteryLevel[b.name] === 'exp' ? 'maîtrisé' : 'en découverte'}</td><td class="why">${esc(un)}</td></tr>`; }).join('')}</tbody></table>` : '';

  return `<article class="profile">${head}${season}${mastery}</article>`;
}

function prepView() {
  const stats = files.get(state.tier)!;
  const ref = files.get('masters+')!;
  const m = state.map ? stats.maps[state.map] : undefined;
  const body = !state.map ? emptyAdvice('Choisis une map', 'Tous les brawleurs de la map, à ton rang, comparés aux Masters et Pro.')
    : !m ? emptyAdvice('Pas encore de parties sur cette map', 'Choisis une map de la liste.')
    : `<section class="advice"><h2>${esc(state.map)}</h2>
      <p class="lead">${esc(MODE_LABEL[m.mode] ?? m.mode)}, ${Math.round(m.games)} parties ${TIER_LABEL[state.tier]}.</p>
      <table class="recs recs--full"><thead><tr><th scope="col">Brawleur</th><th scope="col" class="r">Victoire</th><th scope="col">Fourchette</th><th scope="col" class="r">Parties</th><th scope="col" class="r">Pris</th><th scope="col" class="r">Banni</th><th scope="col" class="r">Masters et Pro</th></tr></thead>
      <tbody>${Object.entries(m.brawlers).sort((a, b) => (b[1].n >= 30 ? 1 : 0) - (a[1].n >= 30 ? 1 : 0) || b[1].w - a[1].w).map(([b, s]) => {
        const rw = ref.maps[state.map]?.brawlers[b]?.w;
        return `<tr class="${s.level === 'mode' ? 'is-thin' : ''}"><th scope="row"><span class="name">${esc(nice(b))}</span>${s.stale ? '<span class="flag">avant le patch</span>' : ''}</th>
          <td class="r num">${pct(s.w)}</td><td>${interval(s.lo, s.hi, s.w)}</td><td class="r num">${Math.round(s.n)}</td>
          <td class="r num">${pct(s.pick)}</td><td class="r num">${pct(m.bans[b] ?? 0)}</td><td class="r num">${rw === undefined ? 'n/d' : pct(rw)}</td></tr>`;
      }).join('')}</tbody></table>
      <p class="hint">Lignes atténuées : moins de 30 parties sur cette map, le chiffre s’appuie surtout sur le mode.</p></section>`;
  return `<div class="sheet"><div class="col col--left">${controlsBlock(false)}</div><div class="col col--right">${body}</div></div>`;
}

function methodView() {
  const g = meta!.gamesPerTier;
  const when = new Date(meta!.generatedAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
  return `<article class="prose">
    <h1>D’où viennent les chiffres</h1>
    <p class="lead">Des parties classées réelles, lues dans l’API officielle, comptées par rang.</p>
    <table class="recs recs--narrow"><caption>Parties analysées, mise à jour du ${esc(when)}</caption>
      <thead><tr><th scope="col">Rang</th><th scope="col" class="r">Parties</th></tr></thead>
      <tbody>${TIERS.map((t) => `<tr><th scope="row">${TIER_LABEL[t]}</th><td class="r num">${g[t] ?? 0}</td></tr>`).join('')}</tbody></table>
    <h2>Ce qui est compté</h2>
    <p>Chaque partie est comptée une fois, même vue chez six joueurs. Les trois manches d’un BO3 valent une série. Un même joueur pèse au plus 30 parties par brawleur et par map. Les égalités ne comptent pas.</p>
    <p>Le rang d’une partie est le rang médian du lobby. Avec peu de parties, un taux est ramené vers celui du même brawleur sur les autres maps, puis sur les autres rangs.</p>
    <h2>Les limites</h2>
    <p>L’API ne donne pas l’ordre des picks : la position joue sur le score, pas sur les pourcentages. Un contre est une association, pas une preuve : le meilleur joueur pick souvent en dernier.</p>
  </article>`;
}

/** Brawlers for the picker: most picked on this map at this rank first. */
function pickerOrder(): string[] {
  const m = files.get(state.tier)?.maps[state.map];
  const all = allBrawlers();
  return m ? all.sort((a, b) => (m.brawlers[b]?.pick ?? 0) - (m.brawlers[a]?.pick ?? 0)) : all;
}

/** Same as a click, without re-rendering (voice batches several names). */
function addBrawlerSilent(name: string) {
  if ([...state.bans, ...state.picks].includes(name)) return;
  const mode = assistantMode(state.tier);
  if (phaseOf() === 'bans') { state.bans.push(name); if (state.bans.length >= MAX_BANS[mode]) state.bansDone = true; }
  else if (state.picks.length < (mode === 'full-draft' ? 6 : 2)) state.picks.push(name);
}

function addBrawler(name: string) {
  const msg = document.getElementById('entry-msg');
  if ([...state.bans, ...state.picks].includes(name)) { if (msg) msg.textContent = `${nice(name)} est déjà pris ou banni.`; return; }
  const mode = assistantMode(state.tier);
  if (phaseOf() === 'bans') { state.bans.push(name); if (state.bans.length >= MAX_BANS[mode]) state.bansDone = true; }
  else if (state.picks.length < (mode === 'full-draft' ? 6 : 2)) state.picks.push(name);
  render();
}

function allBrawlers(): string[] {
  const s = files.get(state.tier);
  const set = new Set<string>();
  if (s) for (const m of Object.values(s.maps)) for (const b of Object.keys(m.brawlers)) set.add(b);
  return [...set].sort();
}

function phaseOf(): 'bans' | 'picks' {
  return !state.bansDone && state.picks.length === 0 && state.bans.length < MAX_BANS[assistantMode(state.tier)] ? 'bans' : 'picks';
}

// ---------- events ----------
app.addEventListener('change', async (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name === 'tier') { state.tier = t.value as Tier; state.bans = []; state.picks = []; state.bansDone = false; await loadTier(state.tier).catch((x) => (loadError = String(x))); render(); }
  if (t.name === 'solo') { state.solo = t.value === '1'; render(); }
  if (t.name === 'start') { state.weStart = t.value === '1'; render(); }
});

function undo() { if (state.picks.length) state.picks.pop(); else { state.bans.pop(); state.bansDone = false; } render(); }
function resetDraft() { state.bans = []; state.picks = []; state.bansDone = false; render(); }

// ---------- voice: say the map, the bans, then the picks ----------
const SR: any = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
const voiceSupported = !!SR;
const voice = { on: false, status: voiceSupported ? '' : 'La voix demande Chrome, Edge ou Safari.', rec: null as any, fix: null as null | { name: string; alts: string[] } };

function applyHeard(alternatives: string[]) {
  const taken = new Set([...state.bans, ...state.picks]);
  const available = allBrawlers().filter((b) => !taken.has(b)); // a name already used can't be said again
  const heard = parseSpeech(alternatives, available, (meta?.mapPool ?? []).map((m) => m.map));
  voice.fix = null;
  if (!heard.length) { voice.status = `Entendu : « ${alternatives[0].trim()} », aucun nom reconnu`; render(); return; }
  const done: string[] = [];
  for (const h of heard) {
    if (h.kind === 'map') { state.map = h.value; done.push(h.value); }
    else if (h.kind === 'brawler') {
      if (state.map) {
        addBrawlerSilent(h.value); done.push(nice(h.value));
        // not fully sure: keep the best guess, offer the next two as one-click fixes
        if ((h.score ?? 1) < 0.9 && h.alts?.length) voice.fix = { name: h.value, alts: h.alts };
      }
    }
    else if (h.value === 'undo') { if (state.picks.length) state.picks.pop(); else { state.bans.pop(); state.bansDone = false; } done.push('annulé'); }
    else if (h.value === 'bans-done') { state.bansDone = true; done.push('bans finis'); }
    else if (h.value === 'reset') { state.bans = []; state.picks = []; state.bansDone = false; done.push('nouveau draft'); }
  }
  voice.status = done.length ? `Compris : ${done.join(', ')}` : 'Choisis d’abord la map (dis son nom).';
  render();
}

function startVoice() {
  const rec = new SR();
  rec.lang = 'fr-FR'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 5;
  rec.onresult = (e: any) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) applyHeard(Array.from({ length: r.length }, (_, k) => r[k].transcript));
      else { voice.status = `J’écoute : « ${r[0].transcript.trim()} »`; const o = document.querySelector('.voice__heard'); if (o) o.textContent = voice.status; }
    }
  };
  rec.onerror = (e: any) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { voice.on = false; voice.status = 'Micro refusé : autorise-le dans le navigateur.'; render(); }
  };
  rec.onend = () => { if (voice.on) { try { rec.start(); } catch { /* already restarting */ } } }; // browsers stop after a silence
  voice.rec = rec; voice.on = true; voice.status = 'J’écoute : dis la map, puis les bans, puis les picks.';
  rec.start(); render();
}

function stopVoice() { voice.on = false; voice.rec?.stop(); voice.status = ''; render(); }

// Enter in the filter adds the first brawler still visible (keyboard shortcut).
app.addEventListener('submit', (e) => {
  e.preventDefault();
  const first = document.querySelector<HTMLButtonElement>('#bgrid .bbtn:not([hidden]):not(:disabled)');
  const msg = document.getElementById('entry-msg')!;
  if (!first) { msg.textContent = 'Aucun brawleur ne correspond à ce filtre.'; return; }
  addBrawler(first.dataset.pick!);
  document.getElementById('brawler')?.focus();
});

app.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id !== 'brawler') return;
  const q = t.value.trim().toLowerCase();
  document.querySelectorAll<HTMLButtonElement>('#bgrid .bbtn').forEach((b) => { b.hidden = !!q && !b.dataset.name!.includes(q); });
});

app.addEventListener('click', (e) => {
  const el = e.target as HTMLElement;
  const fix = el.closest<HTMLButtonElement>('[data-fix]');
  if (fix && voice.fix) {
    const from = voice.fix.name, to = fix.dataset.fix!;
    for (const list of [state.bans, state.picks]) { const i = list.indexOf(from); if (i >= 0) list[i] = to; }
    voice.status = `Corrigé : ${nice(to)}`; voice.fix = null; render(); return;
  }
  const take = el.closest<HTMLButtonElement>('[data-take]');
  if (take) { state.bansDone = true; addBrawler(take.dataset.take!); return; } // "Je le prends" is always our pick
  const pick = el.closest<HTMLButtonElement>('[data-pick]');
  if (pick && !pick.disabled) { addBrawler(pick.dataset.pick!); return; }
  const mapBtn = el.closest<HTMLElement>('[data-map]');
  if (mapBtn) { state.map = mapBtn.dataset.map!; render(); return; }
  const act = el.closest<HTMLElement>('[data-act]')?.dataset.act;
  if (act === 'changemap') { state.map = ''; render(); return; }
  if (act === 'undo') undo();
  if (act === 'voice') { if (voice.on) stopVoice(); else startVoice(); }
  if (act === 'bans-done') { state.bansDone = true; render(); }
  if (act === 'bans-edit') { state.bansDone = false; state.picks = []; render(); }
  if (act === 'reset') resetDraft();
  if (act === 'reload') location.reload();
});

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'z' && state.route === 'draft') { e.preventDefault(); (document.querySelector('[data-act="undo"]') as HTMLButtonElement | null)?.click(); }
});

window.addEventListener('hashchange', () => {
  state.route = (location.hash.match(/^#\/(\w+)/)?.[1] ?? 'draft') as typeof state.route;
  render();
});

// ---------- player tag ----------
document.getElementById('tagform')!.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('tag') as HTMLInputElement;
  const btn = document.getElementById('tagbtn') as HTMLButtonElement;
  const out = document.getElementById('tagstatus')!;
  if (!input.value.trim()) { out.textContent = 'Entre ton tag, par exemple #2PP.'; return; }
  btn.setAttribute('aria-busy', 'true'); btn.disabled = true; out.textContent = 'Lecture du compte…';
  try {
    const url = '/api/player/' + encodeURIComponent(input.value.trim());
    let r = await fetch(url).catch(() => null);
    if (!r || r.status >= 500) { await new Promise((ok) => setTimeout(ok, 800)); r = await fetch(url).catch(() => null); } // one retry on a hiccup
    if (!r) throw new Error('Pas de connexion : vérifie ton internet et réessaie.');
    if (r.status === 404) throw new Error('Tag introuvable : vérifie-le dans ton profil en jeu.');
    if (!r.ok) throw new Error('Le serveur de Brawl Stars n’a pas répondu. Réessaie dans quelques secondes.');
    state.player = await r.json();
    const t = state.player!.rank ? tierOf(state.player!.rank) : null;
    if (t) { state.tier = t; await loadTier(t); }
    out.textContent = `${state.player!.name}, ${state.player!.playable.length} brawleurs jouables${t ? ', ' + TIER_LABEL[t] : ''}`;
    localStorage.setItem('tag', input.value.trim());
    render();
  } catch (x) {
    out.textContent = (x as Error).message;
  } finally {
    btn.removeAttribute('aria-busy'); btn.disabled = false;
  }
});
(document.getElementById('tag') as HTMLInputElement).value = localStorage.getItem('tag') ?? '';

boot();
