import { open, shot } from './moon-hero3d-lib.mjs';
const [size = '390x844', dsf = '1', out = '/dev/shm/hero3d/probe', q = 'animal=dog&rocket=0'] = process.argv.slice(2);
const { b, step, ev, page } = await open({ size, dsf: Number(dsf), q });
await step(24);
console.log('hero', JSON.stringify(await ev('window.__moon3d.world.heroInfo()')));
console.log('stats', JSON.stringify(await ev('(() => { const s = window.__moon3d.world.stats(); return { draws: s.draws, tris: s.tris }; })()')));
await shot(page, out, 'idle'); await b.close();
