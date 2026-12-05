// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const html = readFileSync('site/index.html', 'utf8');
const hasStats = existsSync('site/public/stats/meta.json');
const fakePlayer = {
  tag: '#TEST', name: 'Testeur', rank: 14, playable: [], mastery: {}, masteryLevel: { GUS: 'exp' }, unlocked: {}, tracked: true,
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
    location.hash = `#/draft?tier=mythic&map=${encodeURIComponent(map)}`;
    await import('../site/src/main');
    for (let i = 0; i < 20 && !document.querySelector('.register'); i++) await tick();
  });

  it('shows ban advice and pick advice right after the map, with no ban to enter', () => {
    expect(document.querySelector('.register h2')?.textContent).toMatch(/draft/i);
    expect(document.querySelectorAll('.banchips li').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.cards .card').length).toBeGreaterThan(0);
  });

  it('takes a recommended brawler in one click on its card', async () => {
    const take = document.querySelector('.card .card__take') as HTMLButtonElement;
    const name = take.dataset.pick!;
    take.click();
    await tick();
    const pickRow = [...document.querySelectorAll('.row')].at(-1)!;
    expect(pickRow.textContent!.toUpperCase()).toContain(name);
    (document.querySelector('[data-act="undo"]') as HTMLButtonElement).click();
    await tick();
  });

  it('after skipping bans and entering one enemy pick, shows ranked picks with intervals', async () => {
    (document.querySelector('input[name="start"][value="0"]') as HTMLInputElement).click();
    (document.querySelector('input[name="start"][value="0"]') as HTMLInputElement).dispatchEvent(new Event('change', { bubbles: true }));
    const btn = document.querySelector('#bgrid .bbtn:not(:disabled)') as HTMLButtonElement;
    const first = btn.dataset.pick!;
    btn.click();
    await tick();
    const pickRow = [...document.querySelectorAll('.row')].at(-1)!;
    expect(pickRow.querySelectorAll('.slot')[0].textContent!.toUpperCase()).toContain(first);
    expect((document.querySelector(`#bgrid [data-pick="${first}"]`) as HTMLButtonElement).disabled).toBe(true);
    const cards = document.querySelectorAll('.cards .card');
    expect(cards.length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.card .iv .dim').length).toBe(cards.length);
    expect(cards[0].querySelector('.card__says')!.textContent).toMatch(/gagne .* de ses parties sur cette map/);
    expect(document.querySelector('.advice h2')?.textContent).toMatch(/pick/i);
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

  it('lets you change the map with a click', async () => {
    (document.querySelector('[data-act="changemap"]') as HTMLButtonElement).click();
    await tick();
    const mapBtns = document.querySelectorAll('.mapgrid .mapbtn');
    expect(mapBtns.length).toBeGreaterThan(5);
    (mapBtns[0] as HTMLButtonElement).click();
    await tick();
    expect(document.querySelector('.mapsel b')!.textContent).toBe((mapBtns[0] as HTMLElement).dataset.map);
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
    expect(document.querySelector('.profile .lead')!.textContent).toMatch(/12 parties classées/);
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
