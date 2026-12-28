// Phone-viewport check of the cat's chest: 390x844 CSS px, device scale 3 (iPhone portrait), the figure 350 css px wide like the flow's stage; 8 colours x 3 looks -> one sheet (chest strip, 50 %).
//   FULL_DIR=<dir with cat-<colour>-<look>.png from cat-sakura-qa.mjs>  node scripts/profile/cat-sakura-phone.mjs <outJpg>
// needs playwright-core + chromium (as the other screenshot tools: /opt/node-tools, /opt/pw-browsers) and sharp (M3D_TOOLS).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { COLOURS, sharp } from './io.mjs';
const require = createRequire('/opt/node-tools/'); const { chromium } = require('playwright-core');
const DIR = process.env.FULL_DIR; const OUT = process.argv[2]; const LOOKS = ['soft', 'normal', 'bold'];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }); const page = await ctx.newPage();
const strips = []; let first = null;
for (const c of COLOURS) for (const l of LOOKS) {
  await page.setContent(`<meta name=viewport content="width=device-width,initial-scale=1"><body style="margin:0;background:#fbfdf3"><img id=f src="data:image/png;base64,${readFileSync(`${DIR}/cat-${c}-${l}.png`).toString('base64')}" style="display:block;margin:20px auto 0;width:350px"></body>`); await page.waitForFunction(() => document.getElementById('f').complete);
  const clip = { x: 0, y: 20 + 560 * 350 / 1024, width: 390, height: 260 * 350 / 1024 }; // art rows 560..820 = the clasp and tassels
  const buf = await page.screenshot({ clip }); strips.push(buf);
  if (!first && c === 'ruri' && l === 'normal') first = await page.screenshot({ fullPage: false });
}
await browser.close();
const w = 585, h = 133; const comps = strips.map((b, i) => ({ input: b, left: (i % 3) * (w + 4), top: Math.floor(i / 3) * (h + 4) }));
const resized = await Promise.all(strips.map((b) => sharp(b).resize(w, h).png().toBuffer()));
await sharp({ create: { width: 3 * (w + 4), height: 8 * (h + 4), channels: 3, background: '#fff' } }).composite(resized.map((input, i) => ({ input, left: (i % 3) * (w + 4), top: Math.floor(i / 3) * (h + 4) }))).jpeg({ quality: 88 }).toFile(OUT);
if (first) await sharp(first).jpeg({ quality: 85 }).toFile(OUT.replace(/\.jpg$/, '-fullscreen-ruri.jpg'));
console.log('wrote', OUT);
