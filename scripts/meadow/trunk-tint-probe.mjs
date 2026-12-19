#!/usr/bin/env node
/**
 * Member colour probe (owner 12/19: the colour went onto My Tree's trunk / roots / stairs): renders the plaza with each of the 8 member
 * colours and with none, reads the rendered pixels at points on the trunk, the stairs and the crown, and checks that the trunk and stairs
 * keep the base tree's hue (within HUE_TOL degrees) while the crown does change. Exit 1 on a failure.
 *   node scripts/meadow/trunk-tint-probe.mjs [--base http://localhost:3417] [--stages 3,8]
 * Needs the dev server (cd apps/web && npx next dev -p 3417) and headless Chrome (the same flags as scripts/screens/run.mjs).
 */
import { chromium } from '../../apps/web/node_modules/@playwright/test/index.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://localhost:3417');
const STAGES = arg('stages', '3,8').split(',').map(Number);
const COLORS = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'];
const HUE_TOL = 14;
// unit-space points on the My Tree GLB (height 1, local +X = the door side): beside the door on the trunk, the stairs, the crown front
const POINTS = { trunkL: [0.2, 0.16, -0.17], trunkR: [0.2, 0.16, 0.17], stairs: [0.36, 0.03, 0], crown: [0.3, 0.45, -0.42] };

const hue = ([r, g, b]) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h * 60;
};
const dh = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function sample(stage, color) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const q = `world=meadow&hint=off&q=hi&mytreestage=${stage}&off=hud,hero,friends,friends3d,idleframes&pitch=6&dist=16&ahead=1${color ? `&mcolor=${color}` : ''}`;
  await p.goto(`${BASE}/lab/trip-jupiter?${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  for (let i = 0; i < 120; i++) { await p.waitForTimeout(500); if (await p.evaluate(() => !!window.__meadow?.ready)) break; }
  await p.evaluate(() => { const m = window.__meadow; m.st.x = 0; m.st.z = 10; });
  await p.waitForTimeout(4500);
  const out = await p.evaluate((pts) => {
    const m = window.__meadow;
    const H = m.homeStats?.()?.scale * 9 || 9;
    const r = m.renderer, gl = r.getContext();
    r.render(m.scene, m.cam);
    const res = {};
    for (const [k, [x, y, z]] of Object.entries(pts)) {
      // HOME_YAW = -PI/2: local +X -> world +Z, local +Z -> world -X
      const v = new m.cam.position.constructor(-z * H, y * H, x * H).project(m.cam);
      const px = Math.round(((v.x + 1) / 2) * gl.drawingBufferWidth), py = Math.round(((v.y + 1) / 2) * gl.drawingBufferHeight);
      const buf = new Uint8Array(4 * 25);
      gl.readPixels(px - 2, py - 2, 5, 5, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      let R = 0, G = 0, B = 0;
      for (let i = 0; i < 25; i++) (R += buf[i * 4]), (G += buf[i * 4 + 1]), (B += buf[i * 4 + 2]);
      res[k] = [R / 25, G / 25, B / 25];
    }
    return res;
  }, POINTS);
  await p.close();
  return out;
}
let bad = 0, crownMoved = 0;
for (const s of STAGES) {
  const base = await sample(s, null);
  for (const c of COLORS) {
    const got = await sample(s, c);
    const row = Object.keys(POINTS).map((k) => {
      const d = dh(hue(got[k]), hue(base[k]));
      const isCrown = k === 'crown';
      if (isCrown && c !== 'wakaba' && d > 20) crownMoved++;
      const ok = isCrown ? true : d <= HUE_TOL;
      if (!ok) bad++;
      return `${k} ${d.toFixed(0)}deg${ok ? '' : ' FAIL'}`;
    });
    console.log(`stage ${s} ${c.padEnd(7)} ${row.join('  ')}`);
  }
}
await browser.close();
// sanity: the probe really looks at the tree (the crown takes the colour somewhere; at high stages the crown point may leave the view)
if (!crownMoved) (bad++, console.log('the crown never changed colour: the probe is not looking at the tree'));
console.log(bad ? `${bad} trunk / stairs samples changed hue` : 'ok: trunk and stairs keep the base colours under every member colour');
process.exit(bad ? 1 : 0);
