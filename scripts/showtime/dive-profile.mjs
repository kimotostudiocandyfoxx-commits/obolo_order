#!/usr/bin/env node
// lab: a CPU profile of the Showtime dive in (or out): self time by function, top 30 (node scripts/showtime/dive-profile.mjs --base ... [--dir in|out])
import { chromium } from '../../apps/web/node_modules/@playwright/test/index.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://localhost:3417'), dir = arg('dir', 'in'), planet = arg('planet', 'jupiter'), seat = arg('seat', 'sofa');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const url = planet === 'mercury' ? '/lab/planet/mercury?world=meadow' : '/lab/trip-jupiter?world=meadow';
await p.goto(`${BASE}${url}&hint=off&showhint=0&debug=1${arg('extra', '')}`, { timeout: 240000 });
for (let i = 0; i < 90; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => !!window.__meadow?.ready)) break; }
await p.waitForTimeout(6000);
await p.evaluate((which) => { const st = window.__meadow.st; const so = st.solids; const s = which === 'sofa' ? so[0] : so.filter((x) => x.half < 1).sort((a, b) => a.z - b.z)[0]; Object.assign(st, { x: s.x + Math.sin(s.yaw) * 2.2, z: s.z + Math.cos(s.yaw) * 2.2, vx: 0, vz: 0 }); }, seat);
await p.waitForTimeout(4000);
const cdp = await p.context().newCDPSession(p);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
const phase = () => p.evaluate(() => document.querySelector('[data-testid=showtime]')?.getAttribute('data-phase') ?? 'none');
if (dir === 'out') { await p.keyboard.press('Enter'); for (let i = 0; i < 120; i++) { await p.waitForTimeout(250); if ((await phase()) === 'playing') break; } await p.waitForTimeout(2000); }
await cdp.send('Profiler.start');
if (dir === 'in') { await p.keyboard.press('Enter'); for (let i = 0; i < 120; i++) { await p.waitForTimeout(250); if ((await phase()) === 'playing') break; } }
else { await p.keyboard.press('Escape'); for (let i = 0; i < 160; i++) { await p.waitForTimeout(250); const s = await p.evaluate(() => !!document.querySelector('[data-testid=showtime]')); if (!s) break; } await p.waitForTimeout(2000); }
const { profile } = await cdp.send('Profiler.stop');
const self = new Map();
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const dt = profile.timeDeltas; let total = 0;
profile.samples.forEach((id, i) => { const n = byId.get(id); const f = n.callFrame; const k = `${f.functionName || '(anon)'} ${(f.url || '').split('/').slice(-2).join('/')}:${f.lineNumber}`; const d = (dt[i] ?? 0) / 1000; total += d; self.set(k, (self.get(k) ?? 0) + d); });
console.log('total ms', Math.round(total));
// the longest busy stretch (no (idle) / (program) samples longer than 8 ms apart): its top frames, bottom-up and by the outermost app frame
{
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  let t = profile.startTime, best = { a: 0, b: 0, ms: 0 }, cur = null;
  const times = profile.samples.map((id, i) => (t += profile.timeDeltas[i] ?? 0));
  profile.samples.forEach((id, i) => {
    const f = byId.get(id).callFrame.functionName;
    const busy = f !== '(idle)';
    if (busy) { if (!cur) cur = { a: i, b: i }; cur.b = i; const ms = (times[cur.b] - times[cur.a]) / 1000; if (ms > best.ms) best = { ...cur, ms }; }
    else cur = null;
  });
  const outer = new Map();
  for (let i = best.a; i <= best.b; i++) {
    let id = profile.samples[i], app = null;
    while (id != null) { const fr = byId.get(id).callFrame; if (fr.url && /apps_web|components|lib_/.test(fr.url)) app = `${fr.functionName || '(anon)'} ${fr.url.split('/').pop()}:${fr.lineNumber}`; id = parent.get(id); }
    const k = app ?? '(no app frame)';
    outer.set(k, (outer.get(k) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
  }
  console.log('longest busy stretch ms', Math.round(best.ms), '- outermost app frames:');
  [...outer].sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([k, v]) => console.log('   ', Math.round(v).toString().padStart(6), k));
}
[...self].sort((a, b) => b[1] - a[1]).slice(0, 30).forEach(([k, v]) => console.log(Math.round(v).toString().padStart(6), k));
await b.close();
