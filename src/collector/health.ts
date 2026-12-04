// npx tsx src/collector/health.ts  — exits 1 when collection looks stopped (GitHub then emails the owner)
export type Heartbeat = { lastRun: number; newMatches: number; zeroRuns: number };

export function isStale(hb: Heartbeat, now: number, maxHours = 6): boolean {
  return now - hb.lastRun > maxHours * 3600_000 || hb.zeroRuns >= 3;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { readFile } = await import('node:fs/promises');
  const hb: Heartbeat = JSON.parse(await readFile('data/heartbeat.json', 'utf8'));
  if (isStale(hb, Date.now())) { console.error('Collection looks stopped:', hb); process.exit(1); }
  console.log('Collection healthy:', hb);
}
