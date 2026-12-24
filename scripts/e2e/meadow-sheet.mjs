// Contact sheet of the gate front's ground painting variants (?meadow=a..e): the same viewpoints per variant, per screen size (iPhone portrait first).
// Needs the same two servers as gate-lab.mjs and a session from it (OUT/session.txt, written by gate-lab). Run: flock /tmp/claude-0/heavy.lock node scripts/e2e/meadow-sheet.mjs
// Env: OUT (stills + sheets), SESSION_FROM (dir with session.txt), VARIANTS=a,b,c,d,e, SIZES=390x844,360x740,430x932, DSF=3, SHARP, WEB, PW_CHROME, EXTRA (extra query, e.g. &gate=proc)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
const OUT = process.env.OUT ?? '/tmp/claude-0/meadow-out/sheet';
const WEB = process.env.WEB ?? 'http://localhost:3943';
const SESSION = readFileSync(`${process.env.SESSION_FROM ?? '/tmp/claude-0/meadow-out/r1'}/session.txt`, 'utf8');
const VARIANTS = (process.env.VARIANTS ?? 'a,b,c,d,e').split(',');
const SIZES = (process.env.SIZES ?? '390x844,360x740,430x932').split(',').map((s) => s.split('x').map(Number));
const DSF = Number(process.env.DSF ?? 3);
const sharp = createRequire(process.env.SHARP ?? '/tmp/claude-0/meadow-wt/node_modules/.pnpm/sharp@0.35.5_@types+node@22.20.5/node_modules/')('sharp');
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
mkdirSync(`${OUT}/shots`, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// views: the walking camera at arrival; a low look at the meadow beside the path; the path's edge from near the camera; mid way up the path
const VIEWS = [['arrival', null], ['meadow', [[-2.5, 1.7, 11], [-3.5, 0.2, 3], 62]], ['ground', [[-4.5, 7.5, 7], [-5, 0, 0.5], 62]], ['edge', [[0.3, 2.2, 5], [0, 0.2, -7], 60]]];
const files = {};
for (const [w, h] of SIZES) for (const v of VARIANTS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true });
  await ctx.addInitScript((s) => { try { localStorage.setItem('obolo.core.session', s); sessionStorage.setItem('obolo.core', '1'); } catch { /* */ } }, SESSION);
  const page = await ctx.newPage();
  await page.goto(`${WEB}/temple?core=1&area=gate&meadow=${v}${process.env.EXTRA ?? ''}`, { waitUntil: 'load', timeout: 240000 });
  await page.waitForSelector('[data-temple][data-temple-ready="1"]', { timeout: 240000 });
  await page.waitForFunction(() => !!window.__temple?.world.stats().heroReady, null, { timeout: 120000 });
  await page.addStyleTag({ content: 'nextjs-portal,[data-temple-exit]{display:none!important}' });
  await page.evaluate(() => window.__temple.world.skipIntro()); await sleep(2500);
  for (const [name, cam] of VIEWS) {
    if (cam) await page.evaluate(([p, l, f]) => { const wd = window.__temple.world; wd.cam.fov = f; wd.cam.updateProjectionMatrix(); wd.debugCam(p, l); }, cam), await sleep(1500);
    const f = `${OUT}/shots/${v}-${w}x${h}-${name}.png`; await page.screenshot({ path: f }); (files[`${w}x${h}`] ??= {})[`${v}-${name}`] = f;
  }
  await ctx.close();
}
await browser.close();
// sheets: one per size, a column per variant, a row per view
for (const [w, h] of SIZES) {
  const cw = 300, ch = Math.round((cw * h) / w), pad = 8, lab = 22;
  const W = VARIANTS.length * (cw + pad) + pad, H = VIEWS.length * (ch + pad) + pad + lab;
  const comps = [];
  for (let c = 0; c < VARIANTS.length; c++) {
    comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${lab}"><text x="${cw / 2}" y="16" font-size="16" font-family="sans-serif" font-weight="bold" text-anchor="middle" fill="#444">${VARIANTS[c].toUpperCase()}</text></svg>`), left: pad + c * (cw + pad), top: 2 });
    for (let r = 0; r < VIEWS.length; r++) comps.push({ input: await sharp(files[`${w}x${h}`][`${VARIANTS[c]}-${VIEWS[r][0]}`]).resize(cw, ch).toBuffer(), left: pad + c * (cw + pad), top: lab + pad + r * (ch + pad) });
  }
  await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } }).composite(comps).webp({ quality: 88 }).toFile(`${OUT}/meadow-sheet-${w}x${h}.webp`);
  console.log('sheet', `${OUT}/meadow-sheet-${w}x${h}.webp`);
}
