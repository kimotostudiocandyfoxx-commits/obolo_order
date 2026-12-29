// Walking comparison in the temple (owner 2026-12-28): variant A (the Moon's pace in figure heights: the figure is drawn K times larger, the world speed is unchanged) against variant B (the figure keeps its size, the
// temple's world speed is played by the walk / run clips: "scurry"; C, the default: a figure between, with B's quick feet). Same scripted route, frame-STEPPED: the world is put into manual mode (templeWorld.setManual / step(dt)) and every output frame is exactly
// 1/FPS s of simulated time, so a slow software-GL render still plays at the designed speed. Writes per-run telemetry (hero px, on-screen ground speed, foot slide, cadence, draws / tris), frames and webm videos.
// Run:  flock /tmp/claude-0/heavy.lock node scripts/e2e/walk-compare.mjs      (needs `next dev --webpack -p 3925` in apps/web; the lab page /lab/templestart)
// Env:  BOOTH (1: keep the fitting booth, the default hides it for this comparison)  WEB (http://localhost:3925)  OUT  ANIMALS (dog,koala,wolf)  VARIANTS (A,B,C; default C)  AREAS (hall)  FPS (30)  DPR (3)  RECORD (1: frames + webm; 0: numbers only)  ROUTE (full|walk|run)  TURNS (1)  EXACT (1)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const WEB = process.env.WEB ?? 'http://localhost:3925';
const OUT = process.env.OUT ?? '/tmp/claude-0/walk-out/run';
const ANIMALS = (process.env.ANIMALS ?? 'dog,koala,wolf').split(',');
const VARIANTS = (process.env.VARIANTS ?? 'C').split(',');
const AREAS = (process.env.AREAS ?? 'hall').split(',');
const FPS = Number(process.env.FPS ?? 30), DPR = Number(process.env.DPR ?? 3), RECORD = process.env.RECORD !== '0', EXACT = process.env.EXACT !== '0';
const COLOURS = { dog: 'sky', koala: 'mint', wolf: 'sakura', cat: 'sakura', rabbit: 'sakura', sheep: 'mint', deer: 'sky', hamster: 'mint' };
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the routes (world units; the hall one is the nave beyond the booth, the corridor around the booth is kept open by walkRig.test.ts but hidden behind its dome): idle, walk with a 180 degree turn at the start and corner turns, a stop, a run, a run stop, a turn, a last walk, a stop.
const ROUTES = {
  hall: [
    { label: 'idle', dur: 1.0 },
    { label: 'walk-start (turn 90)', go: [[2.0, -1.8]] },
    { label: 'stop', dur: 0.8 },
    { label: 'walk-turn-left', go: [[2.0, -4.4]] },
    { label: 'stop', dur: 0.6 },
    { label: 'run', go: [[-2.0, -4.4]], run: true },
    { label: 'run-stop', dur: 0.9 },
    { label: 'walk-turn-back', go: [[-0.4, -2.0]] },
    { label: 'stop', dur: 1.3 },
  ],
  gate: [
    { label: 'idle', dur: 1.0 },
    { label: 'walk-start (turn 160)', go: [[-1.4, 3.4]] },
    { label: 'stop', dur: 0.9 },
    { label: 'run', go: [[-1.7, -1.5], [-1.8, -4.4]], run: true },
    { label: 'run-stop', dur: 0.9 },
    { label: 'walk-turn-right', go: [[-0.6, -6.0], [0.6, -7.2]] },
    { label: 'stop', dur: 1.3 },
  ],
};
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

let summaryStraight = null;
async function run(animal, variant, area) {
  const tag = `${area}-${animal}-${variant}`;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: DPR, hasTouch: true, isMobile: true, locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|GL Driver|GPU stall|ReadPixels/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  const q = `${process.env.BOOTH === '1' ? '' : 'booth=0&'}fresh=1&persist=0&dpr=${DPR}&step=${area === 'gate' ? 'gate&view=overhead' : 'rocket'}&animal=${animal}&colour=${COLOURS[animal] ?? 'sky'}&look=normal&walk=${variant}&reduced=1`;
  await page.goto(`${WEB}/lab/templestart?${q}`, { timeout: 300000 });
  await page.waitForFunction(() => document.querySelector('[data-templestart]')?.getAttribute('data-ready') === '1' && window.__tstart?.world()?.walkInfo().clip !== 'none', null, { timeout: 300000 });
  await sleep(1500);
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
  await page.evaluate((exact) => {
    const w = window.__tstart.world(); w.skipIntro(); w.setManual(true); w.setExactSpeed(exact);
    const L = document.createElement('div'); L.id = 'walk-label';
    L.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99999;font:700 13px/1.25 system-ui,sans-serif;color:#222;background:rgba(255,255,255,.82);padding:4px 8px;border-radius:8px;pointer-events:none;white-space:pre';
    document.body.appendChild(L);
    window.__walk = { prev: null, prevPos: null, prevScr: null, g0: null };
  }, EXACT);
  const dt = 1 / FPS;
  const rows = []; const route = ROUTES[area];
  const frameDir = `${OUT}/frames/${tag}`; if (RECORD) { rmSync(frameDir, { recursive: true, force: true }); mkdirSync(frameDir, { recursive: true }); }
  // a few settling frames (the figure loads in, the camera is at rest)
  for (let i = 0; i < 6; i++) await page.evaluate((d) => window.__tstart.world().step(d), dt);
  let n = 0; let simT = 0, shooting = false;
  const frame = async (label) => {
    const r = await page.evaluate(([d, label, variant, tSim, shoot]) => {
      const w = window.__tstart.world(), W = window.__walk; w.step(d);
      const h = w.hero(), info = w.walkInfo(), feet = w.feet(), canvas = document.querySelector('canvas');
      const S = (x, y, z) => w.screenOf(x, y, z);
      const foot = S(h.x, 0, h.z), head = S(h.x, info.figH, h.z);
      if (!W.g0) W.g0 = { x: h.x, z: h.z }; const ref = S(W.g0.x, 0, W.g0.z);
      // the ground under the hero in pixels per second (speed-compare.mjs's metric): where the previous frame's ground point under the feet is now (this camera) against where it was drawn (the previous camera)
      let gpx = 0; if (W.prevPos) { const a = S(W.prevPos.x, 0, W.prevPos.z); gpx = Math.hypot(a.x - W.prevScr.x, a.y - W.prevScr.y) / d; }
      W.prevScr = { x: foot.x, y: foot.y };
      W.prevPos = { x: h.x, z: h.z };
      let slide = [null, null];
      if (W.prev && feet && info.stance) {
        for (let k = 0; k < 2; k++) {
          const side = k === 0 ? 'l' : 'r', f = feet[side], p = W.prev.feet[side];
          if (info.stance[k] && W.prev.stance && W.prev.stance[k]) { const a = S(...f), b = S(...p); slide[k] = Math.hypot(a.x - b.x, a.y - b.y) / d; }
        }
      }
      W.prev = { feet, stance: info.stance };
      const st = w.stats();
      document.getElementById('walk-label').textContent = `${variant === 'A' ? 'A  Moon pace' : variant === 'C' ? 'C  chokochoko' : 'B  scurry'} (figure x${info.figScale.toFixed(2)})\n${tSim.toFixed(1)} s  ${label}\n${info.heightsPerSec.toFixed(2)} heights/s  ${info.clip}  ${info.cadence.toFixed(1)} Hz`;
      let img = null;
      if (shoot) { const c = document.querySelector('canvas'), o = (W.oc = W.oc || document.createElement('canvas')); o.width = c.width; o.height = c.height; const g = o.getContext('2d'); g.drawImage(c, 0, 0); const k = c.width / 390; g.font = `700 ${13 * k}px sans-serif`; const lines = document.getElementById('walk-label').textContent.split('\n'); g.fillStyle = 'rgba(255,255,255,.82)'; g.fillRect(8 * k, 8 * k, 250 * k, (lines.length * 16 + 8) * k); g.fillStyle = '#222'; lines.forEach((t, i) => g.fillText(t, 14 * k, (24 + i * 16) * k)); img = o.toDataURL('image/jpeg', 0.9).split(',')[1]; }
      return { img, x: h.x, z: h.z, speedU: info.speedU, hps: info.heightsPerSec, v: info.v, omega: info.omega, cadence: info.cadence, clip: info.clip, stance: info.stance, figH: info.figH, figScale: info.figScale, footX: foot.x, footY: foot.y, headY: head.y, refX: ref.x, refY: ref.y, gpx, slide, draws: st.draws, tris: st.tris };
    }, [dt, label, variant, simT, RECORD && shooting]);
    simT += dt; r.t = simT; r.seg = label; rows.push(r);
    if (r.img) { writeFileSync(`${frameDir}/f${String(n).padStart(4, '0')}.jpg`, Buffer.from(r.img, 'base64')); delete r.img; }
    n++;
  };
  // ---- the straight-line measurement (speed-compare.mjs's scenario: a held direction from rest, the ground point under the hero's start, window 0.8-1.5 s; then let go) ----
  const straight = {};
  for (const mode of ['walk', 'run']) {
    const start = area === 'gate' ? [0, 11.8] : [0, 9.9]; // the gate: down the middle of the path (rocks lie beside it; MONBAN stands at z 0.7)
    await page.evaluate(([x, z]) => { const w = window.__tstart.world(); w.teleport(x, z, Math.PI); window.__walk.prev = null; window.__walk.prevPos = null; window.__walk.g0 = null; w.driveInput({ dx: 0, dz: 0 }); }, start);
    for (let i = 0; i < 14; i++) await page.evaluate((d) => window.__tstart.world().step(d), dt); // the camera settles
    const rs0 = rows.length;
    await page.evaluate(([run]) => window.__tstart.world().driveInput({ dx: 0, dz: -1, run }), [mode === 'run']);
    const T = mode === 'run' ? 1.5 : 1.8;
    for (let i = 0, N = Math.round(T * FPS); i < N; i++) await frame(`straight-${mode}`);
    await page.evaluate(() => window.__tstart.world().driveInput({ dx: 0, dz: 0 }));
    for (let i = 0, N = Math.round(0.8 * FPS); i < N; i++) await frame(`straight-${mode}-stop`);
    const rs = rows.slice(rs0), t0 = rs[0].t - dt;
    const at = (t) => rs.reduce((b, r) => (Math.abs(r.t - t0 - t) < Math.abs(b.t - t0 - t) ? r : b), rs[0]);
    const a = at(0.7), b = at(1.3), mv = rs.filter((r) => /^straight-(walk|run)$/.test(r.seg));
    const steady = mv.filter((r) => r.t - t0 > 0.7);
    const slideOf = (q) => { const x = q.flatMap((r) => r.slide.filter((v) => v !== null)); return { mean: +mean(x).toFixed(2), p95: +pct(x, 0.95).toFixed(2), max: +Math.max(0, ...x).toFixed(2), n: x.length }; };
    straight[mode] = { groundPxPerSec: +mean(steady.filter((r) => r.t - t0 > 0.9).map((r) => r.gpx)).toFixed(1), refPointPxPerSec: +(Math.hypot(b.refX - a.refX, b.refY - a.refY) / (b.t - a.t)).toFixed(1), heightsPerSec: +mean(steady.map((r) => r.hps)).toFixed(3), worldUnitsPerSec: +mean(steady.map((r) => r.speedU)).toFixed(3), cadenceHz: +mean(steady.map((r) => r.cadence)).toFixed(2), strideHeights: +(mean(steady.map((r) => r.hps)) / mean(steady.map((r) => r.cadence))).toFixed(3), heroPx: +mean(steady.map((r) => Math.abs(r.footY - r.headY))).toFixed(1), clip: steady[steady.length - 1].clip, footSlideSteady: slideOf(steady), footSlideStart: slideOf(rs.filter((r) => /^straight-(walk|run)$/.test(r.seg) && r.t - t0 <= 0.7 && r.speedU > 0.3)), footSlideStop: slideOf(rs.filter((r) => /-stop$/.test(r.seg) && r.speedU > 0.3)) };
  }
  summaryStraight = straight;
  if (process.env.STRAIGHT_ONLY === '1') { await ctx.close(); rows.length = 0; return { tag, rows, errs, frameDir }; }
  // back to the booth exit / the gate arrival for the route
  await page.evaluate(() => { const w = window.__tstart.world(); w.teleport(0, 0); window.__walk.prev = null; window.__walk.prevPos = null; window.__walk.prevScr = null; });
  const home = area === 'gate' ? [0, 6.5, Math.PI] : [-2.1, -1.8, Math.PI]; // the hall: past the booth (the booth's dome hides the corridor behind it from the follow camera; see TEMPLE.md)
  await page.evaluate(([x, z, f]) => window.__tstart.world().teleport(x, z, f), home);
  for (let i = 0; i < 12; i++) await page.evaluate((d) => window.__tstart.world().step(d), dt);
  rows.length = 0; simT = 0; n = 0; shooting = true;
  if (RECORD) { rmSync(frameDir, { recursive: true, force: true }); mkdirSync(frameDir, { recursive: true }); }
  for (const seg of route) {
    if (seg.go) {
      // steer at the waypoints (analog direction, as a finger would): next waypoint within 0.3 units, done at the last one
      await page.evaluate(([wps, run]) => { window.__walk.wps = wps; window.__walk.wi = 0; window.__walk.run = run; }, [seg.go, !!seg.run]);
      for (let i = 0; i < 400; i++) {
        const done = await page.evaluate(() => { const W = window.__walk, w = window.__tstart.world(), h = w.hero(); let tgt = W.wps[W.wi]; while (tgt && Math.hypot(tgt[0] - h.x, tgt[1] - h.z) < 0.3) { W.wi++; tgt = W.wps[W.wi]; } if (!tgt) { w.driveInput(null); return true; } const dx = tgt[0] - h.x, dz = tgt[1] - h.z, l = Math.hypot(dx, dz); w.driveInput({ dx: dx / l, dz: dz / l, run: W.run }); return false; });
        if (done) break;
        await frame(seg.label);
      }
    } else {
      await page.evaluate(() => window.__tstart.world().driveInput({ dx: 0, dz: 0 }));
      for (let i = 0, N = Math.round(seg.dur * FPS); i < N; i++) await frame(seg.label);
    }
  }
  await page.evaluate(() => window.__tstart.world().driveInput(null));
  await ctx.close();
  return { tag, rows, errs, frameDir };
}

function analyse(rows) {
  const out = {};
  const grp = (re) => rows.filter((r) => re.test(r.seg));
  const stat = (rs, minFrac) => { const mx = Math.max(0, ...rs.map((r) => r.speedU)); return rs.filter((r) => r.speedU > minFrac * mx); };
  const slidesOf = (rs) => rs.flatMap((r) => r.slide.filter((x) => x !== null));
  const sl = (rs) => { const a = slidesOf(rs); return { mean: +mean(a).toFixed(2), p95: +pct(a, 0.95).toFixed(2), max: +Math.max(0, ...a).toFixed(2), n: a.length }; };
  for (const [name, re] of [['walk', /^walk/], ['run', /^run$/]]) {
    const rs = stat(grp(re), 0.93); if (rs.length < 3) continue;
    out[name] = { heightsPerSec: +mean(rs.map((r) => r.hps)).toFixed(3), worldUnitsPerSec: +mean(rs.map((r) => r.speedU)).toFixed(3), cadenceHz: +mean(rs.map((r) => r.cadence)).toFixed(2), strideHeights: +(mean(rs.map((r) => r.hps)) / mean(rs.map((r) => r.cadence))).toFixed(3), groundPxPerSec: +mean(rs.map((r) => r.gpx)).toFixed(1), heroPx: +mean(rs.map((r) => Math.abs(r.footY - r.headY))).toFixed(1), clip: rs[rs.length - 1].clip, frames: rs.length, footSlidePxPerSec: sl(rs) };
  }
  // the speed ramps (start / stop): the planted feet while the speed is between 15 % and 93 % of the maximum
  const mxAll = Math.max(...rows.map((r) => r.speedU));
  out.footSlideRamps = sl(rows.filter((r) => r.speedU > 0.15 * mxAll && r.speedU < 0.93 * mxAll));
  out.footSlideAll = sl(rows.filter((r) => r.speedU > 0.3));
  out.maxDraws = Math.max(...rows.map((r) => r.draws)); out.maxTris = Math.max(...rows.map((r) => r.tris)); out.maxHps = +Math.max(...rows.map((r) => r.hps)).toFixed(2);
  out.maxCadence = +Math.max(...rows.map((r) => r.cadence)).toFixed(2);
  return out;
}

const summary = {};
for (const area of AREAS) for (const animal of ANIMALS) for (const variant of VARIANTS) {
  const t0 = Date.now();
  const res = await run(animal, variant, area);
  const a = res.rows.length ? analyse(res.rows) : {}; summary[res.tag] = { straight: summaryStraight, ...a, errors: res.errs.slice(0, 5), seconds: +((Date.now() - t0) / 1000).toFixed(0) };
  writeFileSync(`${OUT}/${res.tag}.rows.json`, JSON.stringify(res.rows));
  console.log(res.tag, JSON.stringify(summary[res.tag]));
  if (RECORD && process.env.STRAIGHT_ONLY !== '1') {
    const files = readdirSync(res.frameDir).length;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${res.frameDir}/f%04d.jpg`, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '34', '-pix_fmt', 'yuv420p', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', `${OUT}/walk-${variant}-${area}-${animal}.webm`]);
    console.log('video', `walk-${variant}-${area}-${animal}.webm`, files, 'frames');
    // the filmstrip (every 0.4 s, 10 frames per row) from the frames, then the frames go (disk)
    const step = Math.round(FPS * 0.4), rowsN = Math.ceil(Math.floor(files / step) / 10);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${res.frameDir}/f%04d.jpg`, '-vf', `select='not(mod(n\\,${step}))',scale=234:-1,tile=10x${rowsN}`, '-frames:v', '1', '-q:v', '3', `${OUT}/strip-${variant}-${area}-${animal}.jpg`]);
    rmSync(res.frameDir, { recursive: true, force: true });
  }
}
writeFileSync(`${OUT}/summary-${AREAS.join('+')}.json`, JSON.stringify(summary, null, 1));
await browser.close();
