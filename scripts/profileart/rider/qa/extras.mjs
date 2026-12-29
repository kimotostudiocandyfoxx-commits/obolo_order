// node extras.mjs <port> <outdir> : loop videos (before | after, q34), 360 / 430 stills and 64 / 128 px sprite bakes
import { createRequire } from 'node:module'; import { mkdirSync, writeFileSync } from 'node:fs'; import { spawn } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire('/tmp/claude-0/m3d-tools/')('sharp');
const [port, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const BEFORE_J = { seatedSkin: false, tune: { hemK: 1, tailK: 1, footL: [0.09, 0.26], footR: [-0.09, 0.26], footDy: -0.03, spread: 0.32 } }, BEFORE = { seatedSkin: false, tune: { hemK: 1, tailK: 1 } }, AFTER = {};
const launch = () => chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const open = async (b, w, h, dsf) => { const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage(); p.on('pageerror', (e) => console.error('pageerror', e.message)); await p.goto(`http://localhost:${port}/page.html?w=${w}&h=${h}&dsf=${dsf}`); await p.waitForFunction(() => window.__r?.ready, null, { timeout: 120000 }); return p; };
const b = await launch();
// 1. loops: frames -> ffmpeg (stdin, jpeg), 4 s flight loop at 30 fps (the lag channels settle over the first loop, record the second)
{ const p = await open(b, 390, 844, 1);
  for (const form of ['jupiter', 'mercury']) for (const animal of ['dog', 'wolf']) { const clips = [];
    for (const [vl, over] of [['before', form === 'jupiter' ? BEFORE_J : BEFORE], ['after', AFTER]]) { const f = `${out}/tmp-${form}-${animal}-${vl}.mp4`; clips.push(f);
      const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-i', '-', '-vf', 'crop=390:400:0:230', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '28', f]); const done = new Promise((r) => ff.on('close', r));
      await p.evaluate(async ([f, a, o]) => window.__r.load({ form: f, animal: a, colour: 'sakura', over: o }), [form, animal, over]); await p.evaluate(() => { let t = 0; for (let i = 0; i < 120; i++) { window.__r.flyStep(t, 1 / 30, 1.6); t += 1 / 30; } });
      for (let i = 0; i < 120; i++) { await p.evaluate((i) => { window.__r.flyStep(4 + i / 30, 1 / 30, 1.6); window.__r.draw('q34', 2.2, true); }, i); ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 80 })); } ff.stdin.end(); await done; }
    await new Promise((r) => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', clips[0], '-i', clips[1], '-filter_complex', 'hstack=inputs=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '28', `${out}/loop-${form}-${animal}-before-after-iphone390x844.mp4`]).on('close', r)); console.error('loop', form, animal); } }
// 2. other iPhone widths, q34 + front, before | after (dog, wolf)
for (const [w, h] of [[360, 780], [430, 932]]) { const p = await open(b, w, h, 3);
  for (const form of ['jupiter', 'mercury']) { const tiles = [];
    for (const animal of ['dog', 'wolf']) for (const [vl, over] of [['before', form === 'jupiter' ? BEFORE_J : BEFORE], ['after', AFTER]]) { await p.evaluate(async ([f, a, o]) => window.__r.load({ form: f, animal: a, colour: 'sakura', over: o }), [form, animal, over]); await p.evaluate(() => { let t = 0; for (let i = 0; i < 160; i++) { window.__r.flyStep(t, 1 / 30, 1.6); t += 1 / 30; } });
      for (const cam of ['q34', 'front']) { await p.evaluate((c) => window.__r.draw(c, 2.2, true), cam); const png = await p.screenshot(); tiles.push(await sharp(png).extract({ left: 0, top: Math.round(h * 3 * 0.27), width: w * 3, height: Math.round(h * 3 * 0.41) }).resize(300).png().toBuffer()); } }
    const th = (await sharp(tiles[0]).metadata()).height; await sharp({ create: { width: 300 * 4, height: th * 2, channels: 3, background: '#fff' } }).composite(tiles.map((t, i) => ({ input: t, left: (i % 4) * 300, top: Math.floor(i / 4) * th }))).jpeg({ quality: 80 }).toFile(`${out}/${form}-iphone${w}x${h}-x3-before-after.jpg`); console.error('width', w, form); } }
// 3. sprites 64 / 128 (bakeRiderSprite, preset q3): rows = animals, cols = before 64, after 64, before 128, after 128 (64 shown x2 nearest) on a green card
{ const p = await open(b, 390, 844, 1); const animals = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala'];
  for (const form of ['jupiter', 'mercury']) { const rows = [];
    for (const a of animals) { const cells = [];
      for (const px of [64, 128]) for (const [vl, over] of [['before', form === 'jupiter' ? BEFORE_J : BEFORE], ['after', AFTER]]) { await p.evaluate(async ([f, a, o]) => window.__r.load({ form: f, animal: a, colour: 'sakura', over: o }), [form, a, over]); await p.evaluate(() => { let t = 0; for (let i = 0; i < 100; i++) { window.__r.flyStep(t, 1 / 30, 1.6); t += 1 / 30; } });
        const r = await p.evaluate(([px, fit]) => window.__r.bake(px, 'q3', ['', '', '', ''], fit), [px, form === 'jupiter' ? 'all' : 'rider']); const png = Buffer.from(r.url.split(',')[1], 'base64'); cells.push(await sharp(png).resize(128, 128, { kernel: 'nearest' }).png().toBuffer()); }
      rows.push(await sharp({ create: { width: 128 * 4, height: 128, channels: 3, background: '#6fbf73' } }).composite(cells.map((c, i) => ({ input: c, left: i * 128, top: 0 }))).png().toBuffer()); }
    await sharp({ create: { width: 128 * 4, height: 128 * 8, channels: 3, background: '#6fbf73' } }).composite(rows.map((r, i) => ({ input: r, left: 0, top: i * 128 }))).jpeg({ quality: 85 }).toFile(`${out}/sprites-${form}-64-128px-before-after.jpg`); console.error('sprites', form); } }
await b.close();
