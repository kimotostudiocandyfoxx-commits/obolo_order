// Moon hero lane: the sofa (walk to it, lie down, get up) with the animal hero. usage: node moon-hero3d-sofa.mjs <WxH> <dsf> <outdir> "<query>"
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { open, shot } from './moon-hero3d-lib.mjs';
const [size = '390x844', dsf = '1', out = '/dev/shm/hero3d/sofa', q = 'animal=dog&colour=sakura&rocket=0'] = process.argv.slice(2);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const { b, page, step, ev } = await open({ size, dsf: Number(dsf), q });
const H = () => ev('(() => { const h = window.__moon3d.world.heroInfo(); return { clip: h.clip, shown: h.shown, y: h.y, phase: window.__moon3d.world.phase() }; })()');
let fi = 0; const log = [];
await step(12); await ev('window.__moon3d.world.sit(0)');
for (let i = 0; i < 24 * 9; i++) { await step(1, 1 / 24); if (i % 12 === 0) { await shot(page, out, `f${String(fi++).padStart(3, '0')}-sit`); log.push({ i, ...(await H()) }); } }
await ev('window.__moon3d.world.stand()');
for (let i = 0; i < 24 * 6; i++) { await step(1, 1 / 24); if (i % 12 === 0) { await shot(page, out, `f${String(fi++).padStart(3, '0')}-stand`); log.push({ i, ...(await H()) }); } }
fs.writeFileSync(`${out}/readout.json`, JSON.stringify(log, null, 1)); console.log(JSON.stringify(log));
const names = fs.readdirSync(out).filter((x) => x.endsWith('.jpg')).sort();
execFileSync('montage', [...names.map((x) => `${out}/${x}`), '-tile', '8x', '-geometry', '195x422+2+2', '-quality', '80', `${out}/contact.jpg`]);
for (const x of names) fs.rmSync(`${out}/${x}`);
await b.close();
