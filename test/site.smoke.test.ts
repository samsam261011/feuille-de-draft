// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const html = readFileSync('site/index.html', 'utf8');
const hasStats = existsSync('site/public/stats/meta.json');
const tick = () => new Promise((r) => setTimeout(r, 20));

describe.runIf(hasStats)('site smoke test on real stats', () => {
  let map = '';
  beforeAll(async () => {
    document.body.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script type="module"'));
    globalThis.fetch = (async (url: string) => {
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

  it('opens on the ban phase with suggestions for Mythic', () => {
    expect(document.querySelector('.register h2')?.textContent).toMatch(/draft/i);
    expect(document.querySelectorAll('.banlist li').length).toBeGreaterThan(0);
  });

  it('after skipping bans and entering one enemy pick, shows ranked picks with intervals', async () => {
    (document.querySelector('[data-act="skipbans"]') as HTMLButtonElement).click();
    (document.querySelector('input[name="start"][value="0"]') as HTMLInputElement).click();
    (document.querySelector('input[name="start"][value="0"]') as HTMLInputElement).dispatchEvent(new Event('change', { bubbles: true }));
    const first = document.querySelector('.banlist') ? '' : (document.querySelector('#brawlers option') as HTMLOptionElement).value;
    const input = document.getElementById('brawler') as HTMLInputElement;
    input.value = first;
    document.getElementById('entry')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await tick();
    const pickRow = [...document.querySelectorAll('.row')].at(-1)!;
    expect(pickRow.querySelectorAll('.slot')[0].textContent).toMatch(new RegExp(first, 'i'));
    const rows = document.querySelectorAll('.recs tbody tr');
    expect(rows.length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.recs .iv .dim').length).toBe(rows.length);
    expect(document.querySelector('.advice h2')?.textContent).toMatch(/pick/i);
  });

  it('rejects an unknown brawler with a message', async () => {
    const input = document.getElementById('brawler') as HTMLInputElement;
    input.value = 'zzzz';
    document.getElementById('entry')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await tick();
    expect(document.getElementById('entry-msg')!.textContent).toMatch(/aucun brawleur/);
  });

  it('renders the method page with real game counts', async () => {
    location.hash = '#/method';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await tick();
    expect(document.querySelector('.prose h1')?.textContent).toMatch(/chiffres/);
    expect(document.querySelectorAll('.prose tbody tr').length).toBe(5);
  });
});
