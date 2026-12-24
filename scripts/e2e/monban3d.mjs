// MONBAN 3D model check in the Temple hall (REAL core + web already running, session from a temple.mjs run: OUT/session.txt). LOCAL ONLY.
//   flock /tmp/claude-0/heavy.lock node scripts/e2e/monban3d.mjs     env: OUT, WEB, SESSION_FILE, SHARP (dir with node_modules/sharp), CONCEPT (dir with front/side/back.webp), TAG (output prefix, default m)
// Writes: OUT/shots/<TAG>-{front,side,back,q34,q34r}.png (close-ups, narrow lens), <TAG>-arrival.png, <TAG>-near.png, OUT/numbers-<TAG>.json (renderer.info, model vs ?monban=prim), OUT/video/<TAG>.webm,
// and OUT/monban-sheet-<TAG>.png (concept front/side/back above the 3D close-ups at the same angles).
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
const OUT = process.env.OUT ?? '/tmp/claude-0/m3d-out/e2e';
const WEB = process.env.WEB ?? 'http://localhost:3891';
const TAG = process.env.TAG ?? 'm';
const sharp = createRequire(process.env.SHARP ?? '/tmp/claude-0/m3d-tools/')('sharp');
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const session = readFileSync(process.env.SESSION_FILE ?? `${OUT}/session.txt`, 'utf8');
mkdirSync(`${OUT}/shots`, { recursive: true }); mkdirSync(`${OUT}/video`, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errs = [];
async function open(query, video = false) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...(video ? { recordVideo: { dir: `${OUT}/video/raw-${TAG}`, size: { width: 390, height: 844 } } } : {}) });
  await ctx.addInitScript((s) => { try { localStorage.setItem('obolo.core.session', s); sessionStorage.setItem('obolo.core', '1'); } catch { /* */ } }, session);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(`pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall|404|favicon|Failed to load resource|THREE\.WARNING|ReadPixels|Context/i.test(m.text())) errs.push(`console ${m.text().slice(0, 200)}`); if (/monban/i.test(m.text())) console.log('console:', m.text().slice(0, 200)); });
  await page.goto(`${WEB}/temple?core=1&${query}`, { waitUntil: 'load', timeout: 240000 });
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
  await page.waitForSelector('[data-temple][data-temple-ready="1"]', { timeout: 240000 });
  await page.waitForFunction(() => !!window.__temple?.world.stats().heroReady, null, { timeout: 240000 }).catch(() => {});
  return { ctx, page };
}
const stats = (p) => p.evaluate(() => window.__temple.world.stats());
const hideUi = (p) => p.addStyleTag({ content: '[data-temple-exit],[data-temple-label],[data-temple-bubble-wrap],[data-temple-bubble]{display:none!important}' });
const MX = 1.55, MZ = 4.9;

// ---- (1) numbers: the model vs the primitive (same view: the hall at the end of the swoop, hero beside MONBAN)
const numbers = {};
for (const [name, q] of process.env.VIDEO_ONLY || process.env.HEROH_ONLY ? [] : [['model', 'greet=0'], ['primitive', 'greet=0&monban=prim']]) {
  const { ctx, page } = await open(q);
  await page.evaluate(() => { const w = window.__temple.world; w.skipIntro(); w.teleport(-0.6, 8.2); });
  await sleep(name === 'model' ? 6000 : 3000); // the glb arrives (lazy) a moment after the hall
  const s = [];
  for (let i = 0; i < 3; i++) { await sleep(1200); s.push(await stats(page)); }
  numbers[name] = { draws: s.at(-1).draws, tris: s.at(-1).tris, geometries: s.at(-1).geometries, textures: s.at(-1).textures, fpsSoftwareGL: +(s.reduce((a, x) => a + x.fps, 0) / s.length).toFixed(1), cpuMs: +(s.reduce((a, x) => a + x.cpuMs, 0) / s.length).toFixed(2) };
  await page.screenshot({ path: `${OUT}/shots/${TAG}-near-${name}.png` });
  await ctx.close();
}
if (!process.env.VIDEO_ONLY) writeFileSync(`${OUT}/numbers-${TAG}.json`, JSON.stringify(numbers, null, 1));
console.log('NUMBERS', JSON.stringify(numbers));

// ---- (2) close-ups at the same angles as the concept turnaround (hero far away so MONBAN keeps his default facing)
if (!process.env.VIDEO_ONLY) {
  const { ctx, page } = await open('greet=0');
  await page.evaluate(() => { const w = window.__temple.world; w.skipIntro(); w.teleport(-4, 9.5); });
  await sleep(6000); await hideUi(page);
  const YAW = 0.25; // his default facing while nobody is near (monban.ts)
  const views = { front: 0, side: -90, back: 180, q34: 40, q34r: -40 }; // side: seen from MONBAN's left (his face points to the right of the picture; the sheet mirrors it to match the concept)
  for (const [name, deg] of Object.entries(views)) {
    const a = YAW + (deg * Math.PI) / 180, d = 4.8;
    await page.evaluate(([cx, cy, cz, lx, ly, lz]) => { const w = window.__temple.world; w.cam.fov = 24; w.cam.updateProjectionMatrix(); w.debugCam([cx, cy, cz], [lx, ly, lz]); }, [MX + Math.sin(a) * d, 0.95, MZ + Math.cos(a) * d, MX, 0.82, MZ]);
    await sleep(900);
    await page.screenshot({ path: `${OUT}/shots/${TAG}-${name}.png` });
  }
  await ctx.close();
}

// ---- (3) a short video: arrival swoop, MONBAN turns to the hero walking past, tap = dialogue
{
  const { ctx, page } = await open('', true);
  await sleep(3500);
  await page.evaluate(() => { window.__temple.world.skipIntro(); window.__temple.world.teleport(-2.5, 8.6); });
  await sleep(2000);
  await page.evaluate(() => window.__temple.world.teleport(0.2, 7.0)); await sleep(2200);
  await page.evaluate(() => window.__temple.tap({ kind: 'monban' })); await sleep(2500);
  await page.evaluate(() => window.__temple.world.teleport(3.2, 6.6)); await sleep(2500);
  await page.evaluate(() => window.__temple.world.teleport(-2.5, 8.8)); await sleep(2000);
  const v = page.video(); await ctx.close();
  try { renameSync(await v.path(), `${OUT}/video/${TAG}.webm`); } catch { /* */ }
}

// ---- (3b) VARIANTS=orig,v15,v25,v35: back-depth comparison close-ups (front, side, 3/4 back, back) per variant + a sheet with the concept side/back on top
if (process.env.VARIANTS && !process.env.VIDEO_ONLY) {
  const vb = await chromium.launch({ executablePath: process.env.PW_CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const W = 390, H = 560, YAW = 0.25, ANG = { front: 0, side: -90, back: 180, q34: -40 };
  const tiles = {};
  for (const v of process.env.VARIANTS.split(',')) {
    const ctx = await vb.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript((s) => { try { localStorage.setItem('obolo.core.session', s); sessionStorage.setItem('obolo.core', '1'); } catch { /* */ } }, session);
    const page = await ctx.newPage();
    await page.goto(`${WEB}/temple?core=1&greet=0&monban=${v}`, { waitUntil: 'load', timeout: 240000 });
    await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
    await page.waitForSelector('[data-temple][data-temple-ready="1"]', { timeout: 240000 });
    await page.evaluate(() => { const w = window.__temple.world; w.skipIntro(); w.teleport(-4, 9.5); });
    await sleep(6500); await hideUi(page);
    tiles[v] = [];
    for (const [name, deg] of Object.entries(ANG)) {
      const a = YAW + (deg * Math.PI) / 180, d = 4.8;
      await page.evaluate(([cx, cy, cz, lx, ly, lz]) => { const w = window.__temple.world; w.cam.fov = 24; w.cam.updateProjectionMatrix(); w.debugCam([cx, cy, cz], [lx, ly, lz]); }, [MX + Math.sin(a) * d, 0.95, MZ + Math.cos(a) * d, MX, 0.82, MZ]);
      await sleep(900);
      const f = `${OUT}/shots/${TAG}-var-${v}-${name}.png`; await page.screenshot({ path: f });
      let x = sharp(f).extract({ left: 0, top: Math.round(1688 * 0.07), width: 780, height: Math.round(1688 * 0.86) }).resize(W, H, { fit: 'contain', background: '#efe9f5' }); if (name === 'side') x = x.flop();
      tiles[v].push(await x.png().toBuffer());
    }
    await ctx.close();
  }
  await vb.close();
  const CON = process.env.CONCEPT ?? '/tmp/claude-0/wt-m3d/design/concepts/moon/bati-original-wings/job';
  const cons = await Promise.all(['front', 'side', 'back', 'front'].map((n, i) => sharp(`${CON}/${n}.webp`).resize(W, H, { fit: 'contain', background: '#ffffff' }).png().toBuffer()));
  const rows = [cons, ...Object.values(tiles)];
  await sharp({ create: { width: W * 4, height: H * rows.length, channels: 3, background: '#ffffff' } }).composite(rows.flatMap((r, y) => r.map((input, i) => ({ input, left: i * W, top: y * H })))).png().toFile(`${OUT}/monban-variants-${TAG}.png`);
  console.log('variants sheet written (rows: concept, ' + Object.keys(tiles).join(', ') + '; cols: front, side (mirrored), back, 3/4)');
}

// ---- (3c) HEROH=1.3,1.45,1.6: MONBAN next to the real hero (gameplay camera), one still per height
if (process.env.HEROH && !process.env.VIDEO_ONLY) {
  for (const hh of process.env.HEROH.split(',')) {
    const { ctx, page } = await open(`greet=0&monbanh=${hh}`);
    await page.evaluate(() => { const w = window.__temple.world; w.skipIntro(); w.teleport(0.3, 6.6); });
    await sleep(6500); await hideUi(page);
    await page.screenshot({ path: `${OUT}/shots/${TAG}-hero-h${hh}.png` });
    await ctx.close();
  }
}

await browser.close();

// ---- (4) the sheet: concept (front/side/back) above, the 3D close-ups below
if (!process.env.VIDEO_ONLY) try {
  const CON = process.env.CONCEPT ?? '/tmp/claude-0/wt-m3d/design/concepts/moon/bati-original-wings/job';
  const W = 390, H = 560;
  const crop = async (f) => { // cut the figure out of the still: pixels that differ from the soft background are hard, so take the middle band
    const m = await sharp(f).metadata(); const w = m.width, h = m.height;
    let x = sharp(f).extract({ left: 0, top: Math.round(h * 0.07), width: w, height: Math.round(h * 0.86) }).resize(W, H, { fit: 'contain', background: '#efe9f5' }); if (f.includes('-side')) x = x.flop(); return x.png().toBuffer();
  };
  const names = ['front', 'side', 'back'];
  const top = await Promise.all(names.map(async (n) => sharp(`${CON}/${n}.webp`).resize(W, H, { fit: 'contain', background: '#ffffff' }).png().toBuffer()));
  const bot = await Promise.all(names.map((n) => crop(`${OUT}/shots/${TAG}-${n}.png`)));
  await sharp({ create: { width: W * 3, height: H * 2, channels: 3, background: '#ffffff' } }).composite([...top.map((input, i) => ({ input, left: i * W, top: 0 })), ...bot.map((input, i) => ({ input, left: i * W, top: H }))]).png().toFile(`${OUT}/monban-sheet-${TAG}.png`);
  console.log('sheet written');
} catch (e) { console.log('sheet failed', String(e)); }
console.log(errs.length ? `ERRORS ${errs.slice(0, 5).join(' | ')}` : 'no page errors');
