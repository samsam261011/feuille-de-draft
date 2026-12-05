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
    for (let i = 0; i < 20 && !document.querySelector('.wizard'); i++) await tick();
  });

  const q = (sel: string) => document.querySelector(sel) as HTMLElement;
  const picksText = () => q('.strip:not(.strip--bans)').textContent!.toUpperCase();

  it('asks who picks first right after the map (Mythic), one step on screen', () => {
    expect(q('#stage-h').textContent).toMatch(/premier/);
    expect(document.querySelectorAll('[data-start]').length).toBe(2);
    expect(q('.steps li.is-done .steps__value').textContent).toBe(map);
  });

  it('bans: 3 big suggestions, a click bans, then on to picks', async () => {
    q('[data-start="1"]').click(); await tick();
    expect(q('#stage-h').textContent).toMatch(/Bans/);
    const sugg = document.querySelectorAll('.bigpicks [data-pick]');
    expect(sugg.length).toBe(3);
    const name = (sugg[0] as HTMLElement).dataset.pick!;
    (sugg[0] as HTMLElement).click(); await tick();
    expect(q('.strip--bans').textContent!.toUpperCase()).toContain(name);
    q('[data-act="bans-done"]').click(); await tick();
    expect(q('#stage-h').textContent).toMatch(/Picks/);
  });

  it('our turn: only the 3 best picks, one click takes it; their turn: wait, or pick by hand', async () => {
    const takes = document.querySelectorAll('.bigpicks [data-take]');
    expect(takes.length).toBe(3);
    expect(document.querySelectorAll('.bigpick .bigpick__pct').length).toBe(3);
    const mine = (takes[0] as HTMLElement).dataset.take!;
    (takes[0] as HTMLElement).click(); await tick();
    expect(picksText()).toContain(mine);
    expect(q('.waiting h3').textContent).toMatch(/en face/);
    const hand = q('.manual #bgrid .bbtn:not(:disabled)') as HTMLButtonElement;
    const theirs = hand.dataset.pick!;
    hand.click(); await tick();
    expect(picksText()).toContain(theirs);
  });

  it('filters the manual grid and explains when nothing matches', async () => {
    const input = q('#brawler') as HTMLInputElement;
    input.value = 'zzzz';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(document.querySelectorAll('#bgrid .bbtn:not([hidden])').length).toBe(0);
    q('#entry').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await tick();
    expect(q('#entry-msg').textContent).toMatch(/Aucun brawleur/);
  });

  it('goes back to a previous step from the progress bar', async () => {
    (q('.steps li.is-done [data-goto="bans"]') as HTMLButtonElement).click(); await tick();
    expect(q('#stage-h').textContent).toMatch(/Bans/);
    q('[data-act="bans-done"]').click(); await tick();
  });

  it('runs a whole draft by voice: map, who starts, bans, picks', async () => {
    q('[data-act="reset"]').click(); await tick();
    expect(q('#stage-h').textContent).toMatch(/map/i);
    q('[data-act="voice"]').click(); await tick();
    const say = async (t: string, ...alts: string[]) => { (window as any).__rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }, ...alts.map((a) => ({ transcript: a }))], { isFinal: true })] }); await tick(); };
    await say(map.toLowerCase());
    expect(q('#stage-h').textContent).toMatch(/premier/);
    await say('eux');
    expect(q('#stage-h').textContent).toMatch(/Bans/);
    await say('mortis et piper');
    expect(q('.strip--bans').textContent!.toUpperCase()).toContain('MORTIS');
    await say('bans finis');
    await say('la cade', 'arcade');
    expect(picksText()).toContain('8-BIT');
    expect(q('.voice__heard').textContent).toMatch(/Compris/);
    await say('annule');
    expect(picksText()).not.toContain('8-BIT');
    q('[data-act="voice"]').click(); await tick();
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
