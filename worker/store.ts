import type { Row } from './personal';

/** Minimal D1 surface we use (Cloudflare's D1Database satisfies it). */
export type D1Like = {
  prepare(sql: string): { bind(...v: unknown[]): { run(): Promise<unknown>; all<T>(): Promise<{ results: T[] }> } };
  batch(stmts: unknown[]): Promise<unknown>;
};

const COLS = ['tag', 'key', 'time', 'map', 'mode', 'brawler', 'win', 'rank', 'k', 'd', 'dd', 'dt', 'h', 'ms', 'mt'] as const;

/** Insert rows (duplicates ignored thanks to the (tag, key) primary key). */
export async function saveRows(db: D1Like, rows: Row[]) {
  if (!rows.length) return;
  const sql = `INSERT OR IGNORE INTO battles (${COLS.join(',')}) VALUES (${COLS.map(() => '?').join(',')})`;
  await db.batch(rows.map((r) => db.prepare(sql).bind(...COLS.map((c) => r[c]))));
}

export async function track(db: D1Like, tag: string, now: string) {
  await db.prepare('INSERT INTO tracked (tag, added, refreshed) VALUES (?, ?, ?) ON CONFLICT(tag) DO UPDATE SET refreshed = excluded.refreshed').bind(tag, now, now).run();
}

export async function loadRows(db: D1Like, tag: string, since: string): Promise<Row[]> {
  return (await db.prepare('SELECT * FROM battles WHERE tag = ? AND time >= ? ORDER BY time').bind(tag, since).all<Row>()).results;
}

export async function staleTags(db: D1Like, limit: number): Promise<string[]> {
  return (await db.prepare('SELECT tag FROM tracked ORDER BY refreshed LIMIT ?').bind(limit).all<{ tag: string }>()).results.map((r) => r.tag);
}
