/**
 * Dense-kanji legibility test (R131): the picked fan-word treatment must keep the counters open at the real on-screen glyph sizes (30 px mid, 60 px near).
 *   node scripts/screens/kanji.mjs [baseUrl]     (dev server running; run from the repo root; exits 1 on failure)
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('../../apps/web/node_modules/@playwright/test');
const base = process.argv[2] ?? 'http://localhost:3000', MIN = +(process.argv[3] ?? 0.4);
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 900, height: 700 } });
await p.goto(`${base}/lab/cutin-gallery?mode=kanji`, { waitUntil: 'load', timeout: 240000 });
await p.waitForFunction(() => window.__kanjiCheck, null, { timeout: 90000 });
const r = await p.evaluate(() => window.__kanjiCheck);
for (const x of r.rows) console.log(`${x.word} ${x.px}px  default ${x.defaultOpenness.toFixed(2)}  picked ${x.openness.toFixed(2)} (${r.treatments[x.picked]})`);
const bad = r.rows.filter((x) => x.openness < MIN);
console.log(`worst default ${r.worstDefault.toFixed(2)}  worst picked ${r.worstPicked.toFixed(2)}  threshold ${MIN}  ${bad.length ? 'FAIL ' + bad.map((x) => x.word + x.px).join(',') : 'ok'}`);
await b.close();
process.exit(bad.length ? 1 : 0);
