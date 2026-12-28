// Offline: finds the baked ω mouth of each profile model and writes apps/web/public/chat3d/mouth.json (see apps/web/lib/chat3d/mouthCalib.ts).
//   node scripts/e2e/chat3d-calibrate.mjs <harness url, default http://localhost:8961/calib.html> <out json> [dog,cat,human,...]
// The harness page is built with esbuild from scripts/chat3d/calib-entry.ts (see design/spec/moon-core/CHAT-3D.md, "how to reproduce"). Software GL is fine, only ray casts run.
import { createRequire } from 'node:module'; import { writeFileSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [url = 'http://localhost:8961/calib.html', out = 'apps/web/public/chat3d/mouth.json', list = 'dog,cat,human'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const p = await (await b.newContext()).newPage(); await p.goto(url); await p.waitForFunction(() => window.__ready);
const table = {}, log = {};
for (const w of list.split(',')) {
  const t0 = Date.now(); const r = await p.evaluate((a) => window.__calib(a, { debug: false, xr: 0.13, yLo: 0.6, yHi: 0.88, step: 0.002 }), w); const c = r.dbg[0];
  log[w] = c ? { ok: c.fillOk >= 0.8, hw: c.hw, hhRatio: +(c.hh / c.hw).toFixed(2), fillOk: c.fillOk, fitResidual: c.fitResidual, ms: Date.now() - t0 } : { ok: false };
  if (c) { const { fillUv, fillOk, fitResidual, cells, step, ...keep } = c; table[w] = keep; }
}
writeFileSync(out, JSON.stringify(table, null, 1)); console.log(JSON.stringify(log, null, 1)); await b.close();
