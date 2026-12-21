// Renders the 2D pictures of Bati for each planet from the real 3D models (the planet-mini scene), transparent, 768 px tall, no glow.
//   node scripts/moonassets/render-bati-2d.mjs [--base http://localhost:3000] [--planets jupiter,mercury,moon] [--view q3]
// needs `pnpm --filter web dev` running (page /lab/bati2d) and playwright-core + chromium (software GL is fine) and python3 + Pillow (crop, webp).
// Output: apps/web/public/lab/bati/<planet>.webp. The talking variant (<planet>-talk.webp) is not rendered: the models have no mouth rig, so the chat reuses the quiet picture and only nods.
// moon is rendered from public/lab/moon/bati-moon.glb (the winged Moon Bati) into public/lab/moon/bati-original.webp (the path the registry uses); the planets go to public/lab/bati/.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(process.env.PW_ROOT ?? '/opt/node-tools/');
const { chromium } = require('playwright-core');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:3000');
const planets = arg('planets', 'jupiter,mercury').split(',');
const view = arg('view', 'q3');
const pub = join(dirname(fileURLToPath(import.meta.url)), '../../apps/web/public/lab');
mkdirSync(join(pub, 'bati'), { recursive: true });
const outOf = (p) => (p === 'moon' ? join(pub, 'moon') : join(pub, 'bati'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 800, height: 800 }, deviceScaleFactor: 1 })).newPage();
for (const p of planets) {
  await page.goto(`${base}/lab/bati2d?planet=${p}&view=${view}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForSelector('canvas[data-ready]', { timeout: 240000 });
  // the app shell paints its own backdrop: clear every ancestor of the canvas and hide everything else, so only the canvas' own alpha is left
  await page.evaluate(() => {
    const c = document.querySelector('canvas');
    const keep = new Set();
    for (let n = c; n; n = n.parentElement) keep.add(n);
    document.querySelectorAll('body *').forEach((e) => { if (!keep.has(e) && !c.contains(e)) e.style.display = 'none'; });
    keep.forEach((e) => { if (e !== c) { e.style.setProperty('background', 'transparent', 'important'); e.style.setProperty('background-image', 'none', 'important'); } });
    document.documentElement.style.setProperty('background', 'transparent', 'important');
    document.querySelectorAll('body::before').forEach(() => {});
  });
  await page.addStyleTag({ content: 'body::before,body::after,html::before,html::after{display:none!important;background:none!important}' });
  const out = outOf(p);
  const png = join(out, `${p}.full.png`);
  await page.locator('canvas').screenshot({ path: png, omitBackground: true });
  // crop to the figure, pad, fit to 768 tall, webp (quality lowered until <= 120 KB)
  execFileSync('python3', ['-I', '-c', `
import sys,os
from PIL import Image
src,dst=sys.argv[1],sys.argv[2]
im=Image.open(src).convert('RGBA'); bb=im.getchannel('A').point(lambda v:255 if v>8 else 0).getbbox(); im=im.crop(bb)
pad=int(max(im.size)*0.03); c=Image.new('RGBA',(im.width+2*pad,im.height+2*pad),(0,0,0,0)); c.paste(im,(pad,pad)); im=c
h=768; im=im.resize((round(im.width*h/im.height),h),Image.LANCZOS)
for q in (90,82,74,66,58,50):
    im.save(dst,quality=q,method=6)
    if os.path.getsize(dst)<=120*1024: break
`, png, join(out, p === 'moon' ? 'bati-original.webp' : `${p}.webp`)]);
  execFileSync('rm', ['-f', png]);
  console.log('rendered', p);
}
await browser.close();
