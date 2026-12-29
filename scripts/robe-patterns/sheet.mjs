// 3D contact sheets of the robe patterns (harness page, playwright, software GL). Not shipped.
//   node sheet.mjs <out.jpg> <cols> <tileW> <animal:colour:robe[:yaw[:look]],...>    env: M3D_TOOLS (sharp), RP_PORT (default 8987), W H DSF (default 390 844 3), RP_ROWLABEL=1
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [out, colsS, twS, spec] = process.argv.slice(2); const cols = +colsS, tw = +twS;
const PORT = process.env.RP_PORT ?? '8987', W = +(process.env.W ?? 390), H = +(process.env.H ?? 844), DSF = +(process.env.DSF ?? 3), FOV = process.env.FOV;
const FOVQ = process.env.FOV; const jobs = spec.split(',').map((s) => { const [animal, colour, robe, yaw = '0', look = 'normal'] = s.split(':'); return { animal, colour, robe, yaw, look }; });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const th = Math.round(tw * H / W); const tiles = []; const cache = new Map();
for (const animal of [...new Set(jobs.map((j) => j.animal))]) {
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF })).newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR ' + e.message.slice(0, 200)));
  await page.goto(`http://localhost:${PORT}/page.html?base=data&animal=${animal}&w=${W}&h=${H}&dsf=${DSF}${process.env.RP_QS ?? ''}`);
  await page.waitForFunction(() => window.__a3d?.ready, null, { timeout: 120000 });
  for (const [i, j] of jobs.entries()) if (j.animal === animal) {
    await page.evaluate((j) => window.__a3d.show(j.colour, +j.yaw, { look: j.look, robe: j.robe, ...(window.__fov ? {} : {}) }), j);
    tiles[i] = await sharp(await page.screenshot()).resize(tw, th).png().toBuffer();
  }
  await page.context().close();
}
const rows = Math.ceil(tiles.length / cols);
await sharp({ create: { width: cols * tw, height: rows * th, channels: 3, background: '#e8e0c8' } }).composite(tiles.map((t, i) => ({ input: t, left: (i % cols) * tw, top: Math.floor(i / cols) * th }))).jpeg({ quality: 86 }).toFile(out);
await browser.close(); console.log('wrote', out);
