// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const html = readFileSync('site/index.html', 'utf8');
const hasStats = existsSync('site/public/stats/meta.json');
const fakePlayer = {
  tag: '#TEST', name: 'Testeur', rank: 14, playable: [], mastery: {}, masteryLevel: { GUS: 'exp' }, unlocked: {}, tracked: true,
  ranked: { rank: 14, name: 'MYTHIC II', elo: 4200, seasonBest: 'MYTHIC III', allTimeBest: 'LEGENDARY I' },
  account: { trophies: 50000, highestTrophies: 51000, prestige: 20, level: 200, wins3v3: 9000 },
  brawlers: [{ name: 'GUS', trophies: 1200, prestige: 1, power: 11 }],
  personal: { games: 12, wins: 7, rank: 14, brawlers: { GUS: { games: 12, wins: 7, k: 3.2, d: 1.5, dd: 21000 } }, maps: { 'Hard Rock Mine': { mode: 'gemGrab', games: 12, wins: 7 } } },
};
const tick = () => new Promise((r) => setTimeout(r, 20));

describe.runIf(hasStats)('site smoke test on real stats', () => {
  let map = '';
  beforeAll(async () => {
    document.body.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script type="module"'));
    globalThis.fetch = (async (url: string) => {
      if (String(url).startsWith('/api/player/')) return new Response(JSON.stringify(fakePlayer), { status: 200 });
      const path = 'site/public/' + String(url).replace(/^\.\//, '');
      return new Response(readFileSync(decodeURIComponent(path), 'utf8'), { status: 200 });
    }) as any;
    const meta = JSON.parse(readFileSync('site/public/stats/meta.json', 'utf8'));
    const mythic = JSON.parse(readFileSync('site/public/stats/mythic.json', 'utf8'));
    map = meta.mapPool.map((m: any) => m.map).find((m: string) => mythic.maps[m]);
    // fake speech recognition, driven by the tests
    (window as any).webkitSpeechRecognition = class { lang = ''; continuous = false; interimResults = false; onresult: any; onend: any; onerror: any;
      start() { (window as any).__rec = this; } stop() {} };
    location.hash = `#/draft?tier=mythic&map=${encodeURIComponent(map)}`;
    await import('../site/src/main');
    for (let i = 0; i < 20 && !document.querySelector('.cockpit'); i++) await tick();
  });

  it('shows ban advice and pick advice right after the map, with no ban to enter', () => {
    expect(document.querySelector('#draft-h')?.textContent).toMatch(/picks/i);
    expect(document.querySelectorAll('.banchips li').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.top3 .pick').length).toBe(3);
    expect(document.querySelectorAll('.mapmodes .mapbtn').length).toBeGreaterThan(5);
    expect(document.querySelector('.mapbtn.is-on')).not.toBeNull();
  });

  it('takes a recommended brawler in one click on its card', async () => {
    const take = document.querySelector('.top3 .pick__take') as HTMLButtonElement;
    const name = take.dataset.take!;
    take.click();
    await tick();
    const pickRow = document.querySelector('.strip:not(.strip--bans)')!;
    expect(pickRow.textContent!.toUpperCase()).toContain(name);
    expect(document.querySelector('.strip--bans')!.textContent!.toUpperCase()).not.toContain(name);
    (document.querySelector('[data-act="reset"]') as HTMLButtonElement).click();
    await tick();
  });

  it('sends the first clicks to the bans row, all at once and in any order, then to picks', async () => {
    const grid = () => [...document.querySelectorAll('#bgrid .bbtn:not(:disabled)')] as HTMLButtonElement[];
    const b1 = grid()[3].dataset.pick!; grid()[3].click(); await tick();
    expect(document.querySelector('.strip--bans')!.textContent!.toUpperCase()).toContain(b1);
    expect(document.querySelector('.strip:not(.strip--bans)')!.textContent).not.toMatch(new RegExp(b1, 'i'));
    (document.querySelector('[data-act="bans-done"]') as HTMLButtonElement).click(); await tick();
    expect(document.querySelector('[data-act="bans-edit"]')).not.toBeNull();
    (document.querySelector('[data-act="reset"]') as HTMLButtonElement).click(); await tick();
  });

  it('after skipping bans and entering one enemy pick, shows ranked picks with intervals', async () => {
    (document.querySelector('[data-act="bans-done"]') as HTMLButtonElement).click(); await tick();
    (document.querySelector('input[name="start"][value="0"]') as HTMLInputElement).click();
    (document.querySelector('input[name="start"][value="0"]') as HTMLInputElement).dispatchEvent(new Event('change', { bubbles: true }));
    const btn = document.querySelector('#bgrid .bbtn:not(:disabled)') as HTMLButtonElement;
    const first = btn.dataset.pick!;
    btn.click();
    await tick();
    const pickRow = document.querySelector('.strip:not(.strip--bans)')!;
    expect(pickRow.querySelectorAll('.slot')[0].textContent!.toUpperCase()).toContain(first);
    expect((document.querySelector(`#bgrid [data-pick="${first}"]`) as HTMLButtonElement).disabled).toBe(true);
    const cards = document.querySelectorAll('.cards .card');
    expect(cards.length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.card .iv .dim').length).toBe(cards.length);
    expect(cards[0].querySelector('.card__says')!.textContent).toMatch(/gagne .* de ses parties sur cette map/);
    expect(document.querySelector('.pane--advice h2')?.textContent).toMatch(/pick/i);
  });

  it('filters the grid and explains when nothing matches', async () => {
    const input = document.getElementById('brawler') as HTMLInputElement;
    input.value = 'zzzz';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(document.querySelectorAll('#bgrid .bbtn:not([hidden])').length).toBe(0);
    document.getElementById('entry')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await tick();
    expect(document.getElementById('entry-msg')!.textContent).toMatch(/Aucun brawleur/);
  });

  it('switches map with one click, the grid staying in place', async () => {
    const other = [...document.querySelectorAll('.mapmodes .mapbtn')].find((b) => !b.classList.contains('is-on')) as HTMLButtonElement;
    other.click();
    await tick();
    expect(document.querySelector('.mapbtn.is-on')!.getAttribute('data-map')).toBe(other.dataset.map);
    expect(document.querySelectorAll('.mapmodes .mapbtn').length).toBeGreaterThan(5);
  });

  it('fills bans then picks from what the player says', async () => {
    (document.querySelector('[data-act="reset"]') as HTMLButtonElement | null)?.click(); await tick();
    (document.querySelector('[data-act="voice"]') as HTMLButtonElement).click(); await tick();
    const say = async (t: string, ...alts: string[]) => { (window as any).__rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }, ...alts.map((a) => ({ transcript: a }))], { isFinal: true })] }); await tick(); };
    const names = [...document.querySelectorAll('#bgrid .bbtn')].map((b) => (b as HTMLElement).dataset.pick!);
    await say(`${names[5].toLowerCase()} et ${names[6].toLowerCase()}`);
    expect(document.querySelector('.strip--bans')!.textContent!.toUpperCase()).toContain(names[5]);
    expect(document.querySelector('.strip--bans')!.textContent!.toUpperCase()).toContain(names[6]);
    await say('bans finis');
    await say(names[7].toLowerCase());
    expect(document.querySelector('.strip:not(.strip--bans)')!.textContent!.toUpperCase()).toContain(names[7]);
    expect(document.querySelector('.voice__heard')!.textContent).toMatch(/Compris/);
    await say('la cade', 'arcade');
    expect(document.querySelector('.strip:not(.strip--bans)')!.textContent!.toUpperCase()).toContain('8-BIT');
    await say('annule');
    await say('mortisse');
    const fixBtn = document.querySelector('[data-fix]') as HTMLButtonElement | null;
    if (fixBtn) { const alt = fixBtn.dataset.fix!; fixBtn.click(); await tick(); expect(document.querySelector('.strip:not(.strip--bans)')!.textContent!.toUpperCase()).toContain(alt); }
    await say('annule');
    await say('annule');
    expect(document.querySelector('.strip:not(.strip--bans)')!.textContent!.toUpperCase()).not.toContain(names[7]);
    (document.querySelector('[data-act="voice"]') as HTMLButtonElement).click(); await tick();
  });

  it('shows an invitation on the profile tab before a tag is loaded', async () => {
    location.hash = '#/me';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await tick();
    expect(document.querySelector('.state')!.textContent).toMatch(/Entre ton tag/);
  });

  it('shows the player season after loading a tag', async () => {
    (document.getElementById('tag') as HTMLInputElement).value = '#TEST';
    document.getElementById('tagform')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    for (let i = 0; i < 20 && !document.querySelector('.profile'); i++) await tick();
    expect(document.querySelector('.profile h1')!.textContent).toBe('Testeur');
    expect(document.querySelector('.profile .lead')!.textContent).toMatch(/12 parties/);
    expect(document.querySelector('.facts')!.textContent).toMatch(/Mythique II/);
    expect(document.querySelector('.facts')!.textContent).toMatch(/Légendaire I/);
    expect(document.querySelector('.profile tbody th')!.textContent).toMatch(/Gus/);
  });

  it('renders the method page with real game counts', async () => {
    location.hash = '#/method';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await tick();
    expect(document.querySelector('.prose h1')?.textContent).toMatch(/chiffres/);
    expect(document.querySelectorAll('.prose tbody tr').length).toBe(5);
  });
});
