// Emote evidence: frame-stepped lab (det=1), 5 emotes x 5 frames as one contact sheet + the mouth states of one avatar on a turned head. Needs sharp (M3D_TOOLS).
//   node scripts/e2e/chat3d-emotes.mjs <outdir> [base url] [kind]
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [out, base = 'http://localhost:8961', kind = 'dog'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
await page.goto(`${base}/lab.html?scenario=close&kind=${kind}&det=1&hud=1`); await page.waitForFunction(() => window.__chat3d?.ready, null, { timeout: 180000 });
const tiles = []; const EM = { happy: [0.05, 0.25, 0.5, 0.8, 1.3], surprised: [0.02, 0.1, 0.3, 0.7, 1.1], thinking: [0.1, 0.4, 0.8, 1.4, 2.0], nod: [0.05, 0.15, 0.25, 0.4, 0.55], tilt: [0.1, 0.3, 0.7, 1.2, 1.6] };
let t0 = 20; await page.evaluate((t) => window.__chat3d.step(t), t0); await page.evaluate(() => window.__chat3d.state('closed'));
for (const [name, ts] of Object.entries(EM)) {
  t0 += 5; await page.evaluate((t) => { window.__chat3d.step(t - 0.2); }, t0); await page.evaluate((n) => window.__chat3d.emote(n), name);
  for (const dt of ts) { await page.evaluate((t) => window.__chat3d.step(t), t0 + dt); tiles.push(await sharp(await page.screenshot()).resize(195, 422).png().toBuffer()); }
}
const cols = 5, tw = 195, th = 422; await sharp({ create: { width: cols * tw, height: 5 * th, channels: 3, background: '#fff' } }).composite(tiles.map((b, i) => ({ input: b, left: (i % cols) * tw, top: Math.floor(i / cols) * th }))).jpeg({ quality: 84 }).toFile(`${out}/emotes-${kind}.jpg`);
console.log('emotes', `${out}/emotes-${kind}.jpg`); await browser.close();
