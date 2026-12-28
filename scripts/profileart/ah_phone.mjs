// iPhone portrait (390x844) renders of hair on an animal: node ah_phone.mjs <out.jpg> <animal> <yaw[,yaw..]> <hullspec,..> [close=1] [dsf=2]    hullspec = id[@from][:colour]; env AH_PORT (harness server). Columns = specs x yaws.
import { shoot, grid, closeBrowser } from './ah-shots.mjs';
const [out, animal, yawsS, specS, close = '1', dsf = '2'] = process.argv.slice(2);
const FITY = { cat: 0.78, rabbit: 0.74, dog: 0.8, hamster: 0.775, sheep: 0.8, wolf: 0.8, deer: 0.85, koala: 0.8 };
const yaws = yawsS.split(',').map(Number);
const specs = specS.split(',').map(s => { const [a, col] = s.split(':'); const [id, from] = a.split('@'); return { id, from, col: col ?? 'chestnut' }; });
const jobs = []; for (const sp of specs) for (const yaw of yaws) jobs.push({ colour: 'sakura', yaw, y: close === '1' ? FITY[animal] - 0.02 : 0.52, dist: close === '1' ? 2.0 : undefined, fov: 22, hair: { hull: sp.id, colour: sp.col, opts: sp.from ? { from: sp.from } : {} } });
const { bufs } = await shoot(animal, 390, 844, +dsf, jobs);
await grid(bufs, jobs.length, 390 * +dsf, 844 * +dsf, out); await closeBrowser();
