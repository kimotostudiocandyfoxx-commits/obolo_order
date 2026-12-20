#!/usr/bin/env node
/**
 * Showtime's cinematic way in / out under a throttled CPU (owner R132: stutters on iPad). Opens the plaza, stands next to the sofa (or a
 * seat), taps in (Enter), waits until the first work plays, then leaves (Esc) and waits until the plaza is back. Records every frame
 * interval and every long task during each window. Budgets: no frame > 50 ms and no long task > 50 ms (CPU throttle 4x by default).
 *   node scripts/showtime/dive-perf.mjs [--base http://localhost:3417] [--planet jupiter|mercury] [--seat sofa|seat] [--size 390x844] [--cpu 4] [--extra '&showenter=dive']
 * The dev server must be running (or a production build). Software GL: the GPU work is CPU work here, so the absolute numbers are pessimistic;
 * compare runs on the same machine.
 */
import { chromium } from '../../apps/web/node_modules/@playwright/test/index.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://localhost:3417');
const planet = arg('planet', 'jupiter'), seat = arg('seat', 'sofa'), [w, h] = arg('size', '390x844').split('x').map(Number), cpu = Number(arg('cpu', 4)), extra = arg('extra', '');
const budget = Number(arg('budget', 50));
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
const url = planet === 'mercury' ? '/lab/planet/mercury?world=meadow' : '/lab/trip-jupiter?world=meadow';
await p.goto(`${BASE}${url}&hint=off&showhint=0&debug=1${extra}`, { timeout: 240000 });
for (let i = 0; i < 90; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => !!window.__meadow?.ready)) break; }
await p.waitForTimeout(6000);
await p.evaluate((which) => { const st = window.__meadow.st; const so = st.solids; const s = which === 'sofa' ? so[0] : so.filter((x) => x.half < 1).sort((a, b) => a.z - b.z)[0]; Object.assign(st, { x: s.x + Math.sin(s.yaw) * 2.2, z: s.z + Math.cos(s.yaw) * 2.2, vx: 0, vz: 0 }); }, seat);
await p.waitForTimeout(4000);
const cdp = await p.context().newCDPSession(p);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
await p.waitForTimeout(1500);
await p.evaluate(() => {
  window.__perf = { frames: [], long: [], marks: [] };
  let last = performance.now();
  const tick = (now) => { window.__perf.frames.push([now, now - last]); last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__perf.long.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: false }); } catch { /* none */ }
});
const mark = (k) => p.evaluate((k) => window.__perf.marks.push([k, performance.now()]), k);
const phase = () => p.evaluate(() => document.querySelector('[data-testid=showtime]')?.getAttribute('data-phase') ?? 'none');
await mark('in');
await p.keyboard.press('Enter');
for (let i = 0; i < 120; i++) { await p.waitForTimeout(250); if ((await phase()) === 'playing') break; }
await mark('in-end');
await p.waitForTimeout(2500);
await mark('out');
await p.keyboard.press('Escape');
for (let i = 0; i < 160; i++) { await p.waitForTimeout(250); const s = await p.evaluate(() => ({ show: !!document.querySelector('[data-testid=showtime]'), st: document.querySelector('[data-testid=dive-strokes]')?.getAttribute('data-phase') })); if (!s.show && s.st !== 'in') break; }
await p.waitForTimeout(1500);
await mark('out-end');
const r = await p.evaluate(() => window.__perf);
const at = (k) => r.marks.find((m) => m[0] === k)[1];
const win = (a, z) => {
  const fr = r.frames.filter(([t]) => t >= a && t <= z).map(([, d]) => d);
  const lt = r.long.filter(([t]) => t >= a && t <= z).map(([, d]) => d);
  fr.sort((x, y) => y - x);
  return { ms: Math.round(z - a), frames: fr.length, worstFrame: Math.round(fr[0] ?? 0), over50: fr.filter((d) => d > 50).length, over100: fr.filter((d) => d > 100).length, p95: Math.round(fr[Math.floor(fr.length * 0.05)] ?? 0), longTasks: lt.length, longest: Math.round(Math.max(0, ...lt)), longSum: Math.round(lt.reduce((s, x) => s + x, 0)) };
};
const res = { planet, seat, size: `${w}x${h}`, cpu, extra, in: win(at('in'), at('in-end')), out: win(at('out'), at('out-end')), errors: errs };
console.log(JSON.stringify(res));
const bad = res.in.worstFrame > budget || res.out.worstFrame > budget;
console.log(bad ? `OVER BUDGET (${budget} ms)` : 'within budget');
await b.close();
