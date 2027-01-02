// node scripts/planetfeel/measure.mjs <builddir> <outdir> [--only saturn,mars] [--quick] [--table = only print what feel.json holds]  ->  <outdir>/<planet>-{start,ride,arrive,top}.jpg + <outdir>/feel.json (merged), the table on stdout.
// Every planet with the same animal (dog) on an iPhone in portrait (390 x 844). All numbers come from the running scene: the last camera, the bend uniforms of the materials, the animal's own vertices, the ride stepped at 60 Hz.
import { createRequire } from 'node:module'; import { createServer } from 'node:http'; import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs'; import path from 'node:path';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; }; const [dir, out] = args; mkdirSync(out, { recursive: true });
const ALL = ['jupiter', 'mercury', 'saturn', 'venus', 'mars', 'uranus', 'neptune', 'pluto'], only = args.includes('--table') ? [] : opt('--only')?.split(',') ?? ALL;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.css': 'text/css' };
const srv = createServer((q, r) => { const f = path.join(dir, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!existsSync(f) || statSync(f).isDirectory()) return void r.writeHead(404).end(); r.writeHead(200, { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); }); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const QUERY = { jupiter: 'animalplaza=1&sky=off&debug=1', mercury: 'animalplaza=1&sky=off&debug=1', mars: 'stayout=1' };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });

/** runs in the page: everything that can be read from the last rendered frame */
const PROBE = () => {
  const { THREE, scene, camera, renderer } = window.__feel, F = window.__facts, A = window[F.api], s = A.st ?? A.state(); scene.updateMatrixWorld(true); camera.updateMatrixWorld();
  let u = null; scene.traverseVisible((o) => { for (const m of [o.material].flat()) { if (!m) continue; const x = renderer.properties.get(m).uniforms; if (!x) continue; if (x.uVK) u = { k: x.uVK.value, r0: x.uVR0.value, fx: x.uVF.value.x, fz: x.uVF.value.y }; else if (x.uBend && x.uFocus && !u) u = { k: x.uBend.value, r0: 0, fx: x.uFocus.value.x, fz: x.uFocus.value.y }; } });
  const v = new THREE.Vector3(); let best = null;
  scene.traverseVisible((o) => { if (!o.isSkinnedMesh) return; o.getVertexPosition(0, v).applyMatrix4(o.matrixWorld); const d = Math.hypot(v.x - s.x, v.z - s.z); if (d < 4 && (!best || d < best.d)) best = { o, d }; });
  const boxOf = (o) => { const b = { x0: 9, x1: -9, y0: 9, y1: -9, w0: 1e9, w1: -1e9 }; const one = (m) => { const n = m.geometry.attributes.position.count, st = Math.max(1, Math.floor(n / 4000)); for (let i = 0; i < n; i += st) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld); b.w0 = Math.min(b.w0, v.y); b.w1 = Math.max(b.w1, v.y); v.project(camera); b.x0 = Math.min(b.x0, v.x); b.x1 = Math.max(b.x1, v.x); b.y0 = Math.min(b.y0, v.y); b.y1 = Math.max(b.y1, v.y); } }; if (o.isSkinnedMesh) one(o); else o.traverseVisible((m) => { if (m.isMesh && !m.isInstancedMesh && m.name !== 'rein') one(m); }); return { h: (b.y1 - b.y0) / 2, cy: 0.5 - (b.y1 + b.y0) / 4, world: b.w1 - b.w0 }; };
  let animal = null, ride = null; if (best) { animal = boxOf(best.o); let g = best.o; while (g && g.name !== 'rider') g = g.parent; if (g?.parent) ride = boxOf(g.parent); }
  // the ground's silhouette straight ahead: the highest screen point of the bent ground
  const dirv = new THREE.Vector3(); camera.getWorldDirection(dirv); const fl = Math.hypot(dirv.x, dirv.z) || 1; let hy = -9, hd = 0; if (u) for (let d = 2; d < 600; d += 1) { const x = camera.position.x + (dirv.x / fl) * d, z = camera.position.z + (dirv.z / fl) * d, q = Math.max(0, Math.hypot(x - u.fx, z - u.fz) - u.r0); v.set(x, -u.k * q * q, z).project(camera); if (v.z < 1 && v.y > hy) { hy = v.y; hd = d; } }
  return { t: s.t ?? 0, x: s.x, z: s.z, mode: s.mode ?? '', speed: s.speed ?? Math.hypot(s.vx ?? 0, s.vz ?? 0), bend: u, cam: { h: camera.position.y, back: camera.position.z - s.z, pitch: (-Math.asin(dirv.y) * 180) / Math.PI, fov: camera.fov, dist: Math.hypot(camera.position.x - s.x, camera.position.y, camera.position.z - s.z) }, animal, ride, sky: (1 - hy) / 2, horizonAt: hd, fog: scene.fog ? [scene.fog.near, scene.fog.far] : null };
};
const r2 = (x, n = 2) => (x === null || x === undefined || Number.isNaN(x) ? null : +x.toFixed(n));
/** scale-free numbers: "animal" = the seated dog's own height in world units, so planets drawn at different sizes compare */
const derive = (r) => {
  const F = r.facts, B = r.start.bend, a = r.ride.animal?.world ?? NaN, drop = (d) => B.k * Math.max(0, d - B.r0) ** 2, pc = (x) => r2(100 * (x ?? NaN), 1);
  return { animalRidePct: pc(r.ride.animal?.h), animalStartPct: pc(r.start.animal?.h), animalPlacePct: pc(r.arrive.animal?.h), animalYPct: pc(r.ride.animal?.cy), withMountPct: pc(r.ride.ride?.h), neighbourSec: r2(r.tNeighbour, 1), startToMySec: r2(r.tMy, 1), turnRadPerSec: r2(F.turn, 1), fullSpeedSec: r2(F.cruise / F.accel, 2), animalsPerSec: r2(F.cruise / a, 1), ringPerCentreH: r2(F.ringR / F.centreH),
    k: B.k, flatCore: B.r0, planetRadiusInAnimals: B.r0 ? null : r2(1 / (2 * B.k * a), 0), ringWrap: r2(2 * B.k * Math.max(0, F.ringR - B.r0)), dropPerCentreH: r2(drop(F.ringR) / F.centreH), horizonDipDeg: r2((Math.atan(2 * Math.sqrt(r.ride.cam.h * B.k)) * 180) / Math.PI, 0), skyPct: r2(100 * r.ride.sky, 0), camHInAnimals: r2(r.ride.cam.h / a, 1), camDistInAnimals: r2(r.ride.cam.dist / a, 1), pitchDeg: r2(r.ride.cam.pitch, 0), fov: r2(r.ride.cam.fov, 0), openGroundInAnimals: r2((F.ringR - F.myR - F.oshiR) / a, 1), fogFarPerRing: r.ride.fog ? r2(r.ride.fog[1] / F.ringR, 1) : null };
};
const results = existsSync(`${out}/feel.json`) ? JSON.parse(readFileSync(`${out}/feel.json`, 'utf8')) : {};
for (const planet of only) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true }); const page = await ctx.newPage(); page.on('pageerror', (e) => console.log(planet, 'PAGEERROR', e.message.slice(0, 200)));
  try {
    let F; const open = async () => {
      await page.goto(`${base}/${planet}.html?manual=1&animal=dog&${QUERY[planet] ?? ''}`); await page.waitForFunction(() => window.__facts && typeof window[window.__facts.api]?.step === 'function', null, { timeout: 120000 }); F = await page.evaluate(() => window.__facts); };
    await open();
    const meadow = F.api === '__meadow', ev = (f, a) => page.evaluate(f, a), step = (s) => ev((x) => window[window.__facts.api].step(x), s), probe = () => ev(PROBE);
    const shot = (n) => page.screenshot({ path: `${out}/${planet}-${n}.jpg`, type: 'jpeg', quality: 88 });
    const warm = async () => {
      for (let i = 0; i < 120; i++) { await step(0.1); await page.waitForTimeout(250); if (await ev(() => { const A = window[window.__facts.api]; if (A.st) return A.ready; const s = A.state(); return !!(s.riderReady ?? s.ready); })) break; } await page.waitForTimeout(1500); await step(4); await page.waitForTimeout(600); await step(0.2); };
    await warm();
    const start = await probe(); await shot('start');
    const steerTo = async (t, stop, each) => { // Jupiter / Mercury: hold the thumb toward the target, like a player
      const t0 = await ev(() => window.__meadow.st.t); let down = false; for (let i = 0; i < 300; i++) { const p = await ev((q) => { const { THREE, camera } = window.__feel, s = window.__meadow.st, v = new THREE.Vector3(s.x, 1, s.z).project(camera); return { x: (v.x * 0.5 + 0.5) * 390, y: (0.5 - v.y * 0.5) * 844, dx: q.x - s.x, dz: q.z - s.z, t: s.t }; }, t); const d = Math.hypot(p.dx, p.dz); if (d < stop) { await page.mouse.up(); return p.t - t0; } const X = Math.max(4, Math.min(386, p.x + (p.dx / d) * 120)), Y = Math.max(4, Math.min(840, p.y + (p.dz / d) * 120)); await page.mouse.move(X, Y); if (!down) { await page.mouse.down(); down = true; await page.waitForTimeout(200); await page.mouse.move(X + 2, Y); } await step(0.05); await each?.(d); } await page.mouse.up(); return NaN; };
    const a = F.sites[3], b = F.sites[2]; let neighbour, home, ride, arrive;
    if (meadow) {
      const put = (x, z) => ev(([x, z]) => { const s = window.__meadow.st; s.x = x; s.z = z; s.vx = s.vz = 0; s.dash = null; }, [x, z]);
      await put(a.x, a.z + 3.6); await step(2); const L = Math.hypot(a.x - b.x, a.z + 3.6 - b.z); let done = false; neighbour = await steerTo(b, 4, async (d) => { if (!done && d < L * 0.55) { done = true; ride = await probe(); await shot('ride'); } }); await step(1.5); arrive = await probe(); await shot('arrive');
      home = async () => { await put(0, F.startD); await step(1); return steerTo({ x: 0, z: 0 }, 5.5); };
    } else {
      const inRide = `(() => { const s = window['${F.api}'].state(); return ${planet === 'saturn' ? "s.mode !== 'parked'" : "['ride','swim'].includes(s.mode) && s.moving !== false" /* Venus: nobody gets off by arriving, the ride ends when it stands still */}; })()`;
      const go = (p) => ev(([p, sat]) => { const A = window[window.__facts.api]; if (sat) p.id === 'my' ? A.house() : A.door(p.id); else A.go(p.x, p.z); }, [p, planet === 'saturn']);
      const until = async (max, each) => { let t = 0; while (t < max) { await step(0.1); t += 0.1; if (!(await ev(inRide))) return t; await each?.(); } return NaN; };
      home = async () => { await ev((z) => window[window.__facts.api].tp?.(0, z, Math.PI), F.startD); await step(0.5); await go({ x: 0, z: 0, id: 'my' }); await step(0.05); return until(40); };
      if (planet === 'saturn') { await go(a); await step(0.05); await until(60); await step(1); await go(b); await step(0.05); } else { const l = Math.hypot(a.x, a.z); await ev(([a, h]) => { const A = window[window.__facts.api]; if (A.leave) A.leave(); if (A.stand) A.stand(); }, [a, 0]); await step(3); await ev(([x, z, h]) => window[window.__facts.api].tp(x, z, h), [a.x - (a.x / l) * (F.oshiR + 0.6), a.z - (a.z / l) * (F.oshiR + 0.6), Math.atan2(-a.x, -a.z)]); await step(1.2); await go(b); }
      let best = 1e9; const mid = [(a.x + b.x) / 2, (a.z + b.z) / 2]; let shotDone = false, prev = 1e9; neighbour = await until(40, async () => { if (shotDone) return; const s = await ev(() => { const s = window[window.__facts.api].state(); return [s.x, s.z]; }); const d = Math.abs(Math.hypot(s[0] - b.x, s[1] - b.z) - Math.hypot(s[0] - a.x, s[1] - a.z)); if (d > prev && prev < 3 && !shotDone || d < 0.6) { shotDone = true; ride = await probe(); await shot('ride'); } prev = d; best = Math.min(best, d); }); void mid;
      if (!ride) ride = await probe(); await step(2); await page.waitForTimeout(500); await step(0.1); arrive = await probe(); await shot('arrive');
    }
    let toMy = NaN; if (!args.includes('--quick')) { await ev((h) => { const A = window[window.__facts.api]; if (A.st) { A.st.x = 0; A.st.z = 12; } else A.tp?.(0, 20, Math.PI); window.__feelTop = { h }; }, F.ringR * 3.3); await step(0.5); await step(3); await shot('top'); await open(); await warm(); toMy = await home(); }
    results[planet] = { facts: { ...F, sites: undefined }, start, ride, arrive, tNeighbour: neighbour, tMy: toMy };
    writeFileSync(`${out}/feel.json`, JSON.stringify(results, null, 1)); console.log(planet, JSON.stringify(derive(results[planet])));
  } catch (e) { console.log(planet, 'FAILED', String(e.message).slice(0, 400)); await page.screenshot({ path: `${out}/${planet}-fail.jpg`, type: 'jpeg' }).catch(() => undefined); }
  await ctx.close();
}
await browser.close(); srv.close();
const table = Object.fromEntries(Object.entries(results).map(([p, r]) => [p, derive(r)])), keys = Object.keys(Object.values(table)[0] ?? {}); console.log(['measure'.padEnd(24), ...ALL.map((p) => p.padStart(8))].join('')); for (const k of keys) console.log([k.padEnd(24), ...ALL.map((p) => String(table[p]?.[k] ?? '-').padStart(8))].join(''));
