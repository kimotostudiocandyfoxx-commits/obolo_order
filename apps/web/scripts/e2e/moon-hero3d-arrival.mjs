// Moon hero lane: arrival -> control hand-off WITHOUT a swap, then boarding (tap-in / tap-out) with the animal hero. usage: node moon-hero3d-arrival.mjs <WxH> <dsf> <outdir> "<query>" [fps=8]
// frames: the descent (every 3rd), the door + walk-out + hand-off (every step at fps), the controls, the tap-in / tap-out; JPEG frames are dropped after the webm + contact sheet.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { open, shot } from './moon-hero3d-lib.mjs';
const [size = '390x844', dsf = '1', out = '/dev/shm/hero3d/arr', q = 'animal=wolf&colour=mint&look=soft&robe=ombre', fpsS = '8'] = process.argv.slice(2);
const fps = Number(fpsS), dt = 1 / 24, every = Math.round(24 / fps);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const { b, page, step, ev } = await open({ size, dsf: Number(dsf), q: q + '&arrival=1' });
let fi = 0; const log = []; let peak = { draws: 0, tris: 0 };
const A = () => ev('(() => { const a = window.__moon3d.world.arrival(); const h = window.__moon3d.world.heroInfo(); return { phase: a.play?.phase ?? null, t: a.play?.t ?? 0, shown: h.shown, kind: h.kind, clip: h.clip, v: h.v, x: h.x, z: h.z, yaw: h.yaw, scale: h.scale, door: window.__moon3d.world.rocket ? window.__moon3d.world.rocket.door.openness() : -1 }; })()');
const snap = (name) => shot(page, out, `f${String(fi++).padStart(4, '0')}-${name}`);
const samp = async () => { const s = await ev('(() => { const s = window.__moon3d.world.stats(); return { draws: s.draws, tris: s.tris }; })()'); peak = { draws: Math.max(peak.draws, s.draws), tris: Math.max(peak.tris, s.tris) }; };
// 1) the arrival: descent (sparse frames), out (every frame at fps), give, done
let n = 0, phaseSeen = [], shownAtPhase = {};
for (let i = 0; i < 24 * 40; i++) {
  await step(1, dt); const a = await A(); if (phaseSeen.at(-1) !== a.phase) { phaseSeen.push(a.phase); log.push({ at: +(i * dt).toFixed(2), ...a }); }
  shownAtPhase[a.phase] = shownAtPhase[a.phase] || a.shown;
  if (i % 8 === 0) await samp();
  const dense = a.phase === 'out' || a.phase === 'give' || (a.phase === null && n < 24 * 2.5);
  if ((dense && i % every === 0) || (!dense && i % (every * 3) === 0 && a.phase !== null)) await snap(a.phase ?? 'ctl');
  if (a.phase === null) { n++; if (n > 24 * 2.5) break; }
}
const handoff = await A();
// 2) the controls on the same animal: walk left, run right
await page.keyboard.down('ArrowLeft'); for (let i = 0; i < 36; i++) { await step(1, dt); if (i % every === 0) await snap('ctl-walk'); } await page.keyboard.up('ArrowLeft');
const afterWalk = await A();
await page.keyboard.down('Shift'); await page.keyboard.down('ArrowRight'); for (let i = 0; i < 24; i++) { await step(1, dt); if (i % every === 0) await snap('ctl-run'); } await page.keyboard.up('ArrowRight'); await page.keyboard.up('Shift');
for (let i = 0; i < 24; i++) await step(1, dt);
// 3) boarding: tap the rocket (the hero walks to the door, goes in), then out again
const stage = () => ev('window.__moon3d.world.rocket.stage()');
await ev('window.__moon3d.world.rocket.tap()'); const stages = [];
for (let i = 0; i < 24 * 14; i++) { await step(1, dt); const s = await stage(); if (stages.at(-1) !== s) stages.push(s); if (i % every === 0) await snap('board-in'); if (s === 'inside') { for (let k = 0; k < 6; k++) { await step(1, dt); await snap('board-inside'); } break; } if (i % 8 === 0) await samp(); }
const heroInside = await A();
await ev('window.__moon3d.world.rocket.tap()');
for (let i = 0; i < 24 * 14; i++) { await step(1, dt); const s = await stage(); if (stages.at(-1) !== s) stages.push(s); if (i % every === 0) await snap('board-out'); if (s === 'idle') { for (let k = 0; k < 8; k++) { await step(1, dt); if (k % 2 === 0) await snap('board-after'); } break; } }
const end = await A(); await samp();
const res = { size, dsf, q, phases: log, shownAtPhase, handoff, afterWalk, heroInside, stages, end, peak, frames: fi };
fs.writeFileSync(`${out}/readout.json`, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-pattern_type', 'glob', '-i', `${out}/f*.jpg`, '-c:v', 'libvpx-vp9', '-crf', '38', '-b:v', '0', '-pix_fmt', 'yuv420p', `${out}/arrival-boarding.webm`]);
await b.close();
const names = fs.readdirSync(out).filter((x) => x.startsWith('f') && x.endsWith('.jpg')).sort();
const pickBy = (re, k) => { const of = names.filter((x) => re.test(x)); return Array.from({ length: Math.min(k, of.length) }, (_, i) => of[Math.floor(((i + 0.5) * of.length) / Math.min(k, of.length))]); };
const sheet = [...pickBy(/-descend/, 3), ...pickBy(/-land/, 1), ...pickBy(/-out/, 4), ...pickBy(/-give/, 1), ...pickBy(/-ctl/, 2), ...pickBy(/board-in/, 2), ...pickBy(/board-inside/, 1), ...pickBy(/board-out/, 1)];
if (sheet.length) execFileSync('montage', [...sheet.map((x) => `${out}/${x}`), '-tile', '8x', '-geometry', '195x422+2+2', '-quality', '80', `${out}/contact.jpg`]);
for (const x of names) fs.rmSync(`${out}/${x}`);
