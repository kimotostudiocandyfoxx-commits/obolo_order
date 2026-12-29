// Moon hero lane: the plaza walk film + measurements at a phone size. usage: node moon-hero3d-film.mjs <WxH> <dsf> <outdir> "<query>" [fps=12]
// idle -> walk -> run -> turn -> stop -> emote(wave) ; frames at a fixed step (manual time), per-frame gait read-outs, foot slide, draws / tris.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { open, shot } from './moon-hero3d-lib.mjs';
const [size = '390x844', dsf = '1', out = '/dev/shm/hero3d/film', q = 'animal=dog&rocket=0', fpsS = '12'] = process.argv.slice(2);
const fps = Number(fpsS), dt = 1 / 24, every = Math.round(24 / fps);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const { b, page, step, ev } = await open({ size, dsf: Number(dsf), q });
const rows = []; let fi = 0, prevFeet = null, prevPos = null;
const slide = { stanceFrames: 0, sumSlide: 0, maxSlide: 0, sumTravel: 0 }; const bySeg = {}; const steady = { n: 0, sum: 0, max: 0, travel: 0 }; let prevSpeed = 0, prevYaw = 0;
const seg = async (name, n, keys = []) => {
  for (const k of keys) await page.keyboard.down(k);
  for (let i = 0; i < n; i++) {
    await step(1, dt);
    const h = await ev('window.__moon3d.world.heroInfo()'); rows.push({ seg: name, clip: h.clip, v: +h.v.toFixed(3), speed: +h.speed.toFixed(3), figH: h.figH, yaw: +h.yaw.toFixed(3), x: h.x, z: h.z });
    if (h.feet) {
      if (prevFeet && prevPos) for (let f = 0; f < 2; f++) if (h.feet.stance[f] && prevFeet.stance[f]) { const d = Math.hypot(h.feet.pos[f][0] - prevFeet.pos[f][0], h.feet.pos[f][2] - prevFeet.pos[f][2]); slide.stanceFrames++; const bs = (bySeg[name] ??= { n: 0, sum: 0, max: 0, travel: 0, reach: 0 }); bs.n++; bs.sum += d; bs.max = Math.max(bs.max, d); bs.travel += Math.hypot(h.x - prevPos.x, h.z - prevPos.z); bs.reach = Math.max(bs.reach, h.feet.reachErr[f]); slide.sumSlide += d; if (Math.abs(h.speed - prevSpeed) < 0.01 && Math.abs(h.yaw - prevYaw) < 0.002 && h.speed > 0.5) { steady.n++; steady.sum += d; steady.max = Math.max(steady.max, d); steady.travel += Math.hypot(h.x - prevPos.x, h.z - prevPos.z); } slide.maxSlide = Math.max(slide.maxSlide, d); slide.sumTravel += Math.hypot(h.x - prevPos.x, h.z - prevPos.z); }
      prevFeet = h.feet; prevPos = { x: h.x, z: h.z }; prevSpeed = h.speed; prevYaw = h.yaw;
    }
    if (i % every === 0) await shot(page, out, `f${String(fi++).padStart(4, '0')}-${name}`);
  }
  for (const k of keys) await page.keyboard.up(k);
};
await seg('idle', 24);
await seg('walk', 72, ['ArrowLeft']);
await seg('stop', 12);
await seg('run', 60, ['Shift', 'ArrowRight']);
await seg('stop2', 16);
await seg('turn', 36, ['ArrowDown']);
await seg('stop3', 12);
await ev('window.__moon3d.world.emote("wave")'); await seg('emote', 44);
const st = await ev('(() => { const s = window.__moon3d.world.stats(); return { draws: s.draws, tris: s.tris, geometries: s.geometries, textures: s.textures, programs: s.programs }; })()');
const clips = {}; for (const r of rows) clips[r.seg + ':' + r.clip] = (clips[r.seg + ':' + r.clip] ?? 0) + 1;
// the legs follow the ground: loco speed (figure heights / s) x figure height vs the world speed
const walkRows = rows.filter((r) => r.seg === 'walk' && r.speed > 0.5), runRows = rows.filter((r) => r.seg === 'run' && r.speed > 0.5);
const mism = (rs) => rs.length ? Math.max(...rs.map((r) => Math.abs(r.v * r.figH - r.speed) / Math.max(1e-6, r.speed))) : null;
// slide per metre of travel of the stance foot (the planted foot should not move in world space: 0)
const res = { size, dsf, q, frames: fi, stats: st, clips, walkSpeed: walkRows.length ? walkRows[walkRows.length >> 1].speed : null, runSpeed: runRows.length ? runRows[runRows.length >> 1].speed : null, walkV: walkRows.length ? walkRows[walkRows.length >> 1].v : null, runV: runRows.length ? runRows[runRows.length >> 1].v : null, speedMismatchWalk: mism(walkRows), speedMismatchRun: mism(runRows), footSlideBySeg: Object.fromEntries(Object.entries(bySeg).map(([k, v]) => [k, { n: v.n, meanPerFrame: +(v.sum / v.n).toFixed(4), max: +v.max.toFixed(4), travelPerStancePair: +(v.travel / v.n).toFixed(4), slideOverTravel: v.travel > 0.01 ? +(v.sum / v.travel).toFixed(3) : null, maxReachErr: +v.reach.toFixed(4) }])), footSlideSteady: { stanceFramePairs: steady.n, meanPerFrame: +(steady.sum / Math.max(1, steady.n)).toFixed(5), maxPerFrame: +steady.max.toFixed(4), slideOverTravel: steady.travel > 0.01 ? +(steady.sum / steady.travel).toFixed(4) : null }, footSlide: { stanceFramePairs: slide.stanceFrames, meanPerFrame: slide.sumSlide / Math.max(1, slide.stanceFrames), maxPerFrame: slide.maxSlide, slideOverTravel: slide.sumSlide / Math.max(1e-6, slide.sumTravel) } };
fs.writeFileSync(`${out}/readout.json`, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-pattern_type', 'glob', '-i', `${out}/f*.jpg`, '-c:v', 'libvpx-vp9', '-crf', '38', '-b:v', '0', '-pix_fmt', 'yuv420p', `${out}/film.webm`]);
await b.close();
// a contact sheet (one frame per segment's middle) and drop the PNGs (the disk is tight): the webm + sheet + readout are the evidence
const names = fs.readdirSync(out).filter((n) => n.startsWith('f') && n.endsWith('.jpg')).sort();
const pick = ['idle', 'walk', 'walk', 'stop', 'run', 'run', 'stop2', 'turn', 'turn', 'emote', 'emote'].map((sg, i, a) => { const of = names.filter((n) => n.includes('-' + sg + '.jpg')); return of[Math.min(of.length - 1, Math.floor((of.length * (a.slice(0, i).filter((x) => x === sg).length + 0.5)) / a.filter((x) => x === sg).length))]; }).filter(Boolean);
if (pick.length) execFileSync('montage', [...pick.map((n) => `${out}/${n}`), '-tile', `${pick.length}x1`, '-geometry', '260x563+2+2', '-quality', '82', `${out}/contact.jpg`]);
for (const n of names) fs.rmSync(`${out}/${n}`);
