// real chat-stage scene (harness/stage.tsx) screenshots in ONE browser session:
//   node qa/stageshots.mjs <outdir> <scenarios.json> [w=390] [h=844] [dsf=3] [port]   scenarios = [{name, partner:{kind,color,look?}, me:{...}, turn:0|1, frames:[{t, partner:{bones,extra}, me:{...}, emote:{who,move,at}}...]}]
// the dance bone layer is evaluated IN the page (danceBonesAt) when a frame has dance:{kind,t,beat,level,side}
import { createRequire } from 'node:module'; import { mkdirSync, readFileSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [outDir, scnFile, w = '390', h = '844', dsf = '3', port = process.env.STAGE_PORT ?? '8963'] = process.argv.slice(2); mkdirSync(outDir, { recursive: true }); const scn = JSON.parse(readFileSync(scnFile));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf })).newPage(); page.on('pageerror', (e) => console.error('pageerror', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text().slice(0, 200)); });
await page.goto(`http://localhost:${port}/page.html?w=${w}&h=${h}&dsf=${dsf}${process.env.STAGE_QS ?? ""}`); await page.waitForFunction(() => window.__s?.ready, null, { timeout: 120000 });
for (const sc of scn) { const t0 = Date.now(); await page.evaluate(async ([p, m]) => window.__s.load([p], m), [sc.partner, sc.me]); await page.evaluate((k) => window.__s.turn(k), sc.turn ?? 0); if (sc.layout) await page.evaluate((l) => window.__s.layout(l.cam, l.partner, l.me), sc.layout); let i = 0;
  for (const f of sc.frames) { await page.evaluate((f) => { const s = window.__s; if (f.partner) s.set(0, f.partner); if (f.me) s.set('self', f.me); if (f.meDance) s.dance('self', f.meDance.kind, f.meDance.t, f.meDance.beat, f.meDance.level, f.meDance.side); if (f.emote) s.emote(f.emote.who, f.emote.move); if (f.dance) s.dance(f.dance.who, f.dance.kind, f.dance.t, f.dance.beat, f.dance.level, f.dance.side); s.run(f.t - (f.warm ?? 0.3), f.t); }, f); await page.screenshot({ path: `${outDir}/${sc.name}-${String(i++).padStart(2, '0')}.png` }); }
  console.error(sc.name, Date.now() - t0, 'ms'); }
await browser.close();
