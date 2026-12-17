/**
 * Runs the full scoring pipeline against the real APIs without AWS, prints a
 * summary, and writes public/sample-status.json (used by the UI's demo mode).
 *   OPENAQ_API_KEY=... npm run pipeline:local
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { GROUNDS } from '../shared/grounds.js';
import { formatWindowIST, recommend } from '../shared/pipeline.js';
import type { StatusResponse } from '../shared/types.js';
import { collect } from '../amplify/lib/collect.js';

if (!process.env.OPENAQ_API_KEY && existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m) process.env[m[1]] = m[2];
  }
}
const apiKey = process.env.OPENAQ_API_KEY;
if (!apiKey) throw new Error('Set OPENAQ_API_KEY (or put it in .env)');

const now = new Date();
const { stations, statuses } = await collect(GROUNDS, apiKey, now);

console.log(`${stations.length} live stations\n`);
for (const s of [...statuses].sort((a, b) => a.rank - b.rank)) {
  const e = s.estimate;
  console.log(`#${s.rank} ${s.name.padEnd(26)} pm2.5≈${e.pm25} [${e.low}–${e.high}] conf=${e.confidenceLabel}(${e.confidence}) model=${s.modelNowPm25} best=${s.bestWindow ? formatWindowIST(s.bestWindow, now) + ' @' + s.bestWindow.avgPm25 : '-'}`);
  console.log(`    ${e.confidenceReason}`);
  const c = s.calibration;
  console.log(`    calibration: ${c.method} a=${c.a} b=${c.b} n=${c.n} r2=${c.r2} via ${c.stationName ?? '-'}`);
}
const response: StatusResponse = {
  generatedAt: now.toISOString(),
  lastRunAt: now.toISOString(),
  grounds: statuses,
  stations,
  history: {},
  recommendation: recommend(statuses, (w) => formatWindowIST(w, now)),
};
console.log(`\nRecommendation: ${response.recommendation.headline}`);
writeFileSync('public/sample-status.json', JSON.stringify(response, null, 2));
