// Moon hero lane: the friends crowd (8 animals: every kind, 3+ colours / looks / robe patterns) + the hero; budgets and the animal pool. usage: node moon-hero3d-crowd.mjs <WxH> <dsf> <outdir> "<query>"
import fs from 'node:fs'; import { open, shot } from './moon-hero3d-lib.mjs';
const [size = '390x844', dsf = '1', out = '/dev/shm/hero3d/crowd', q = 'animal=cat&colour=sky&animals=1&friends=8&rocket=0'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const { b, page, step, ev } = await open({ size, dsf: Number(dsf), q });
await ev('window.__moon3d.world.debugShowAll(true)');
let ok = false; for (let i = 0; i < 30 && !ok; i++) { await step(12); await page.waitForTimeout(1500); const c = await ev('window.__moon3d.world.animalCrowd()'); ok = c.live + c.sprites >= 8; } // the models load / the thumbs bake on the side: wait for all 8
// stand in the middle of the crowd: the hero walks to the centroid of the friends (teleport), then a few seconds for the wanderers to settle round it
await ev('(() => { const w = window.__moon3d.world, U = window.__moon3d.U; w.teleport(6 * U, -8 * U); })()'); await step(24 * 4); await page.waitForTimeout(2500); await step(12); // in front of the ring's north friends (Jupiter units)
const t0 = Date.now(); await step(48); const msPerStep = (Date.now() - t0) / 48;
const crowd = await ev('window.__moon3d.world.animalCrowd()'); const stats = await ev('(() => { const s = window.__moon3d.world.stats(); return { draws: s.draws, tris: s.tris, geometries: s.geometries, textures: s.textures }; })()');
const friends = await ev('window.__moon3d.world.friendsInfo()');
await shot(page, out, 'crowd-a'); await step(24 * 4); await shot(page, out, 'crowd-b');
// the labels' anchors (proj head) vs the live heads: every friend's head anchor must sit above its figure
const proj = await ev('window.__proj');
const res = { size, dsf, q, crowd, stats, msPerStepIncludingSoftwareGL: +msPerStep.toFixed(1), friendsRisen: friends.filter((f) => f.k > 0.9).length, anchors: proj?.map((p) => ({ id: p.id, x: Math.round(p.x), y: Math.round(p.y), vis: p.vis })) };
fs.writeFileSync(`${out}/readout.json`, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res)); await b.close();
