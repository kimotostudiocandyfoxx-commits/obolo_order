// raised-arm pose sheet (many animals x poses x views in ONE browser session):
//   node qa/sleevesheet.mjs <out.jpg> <animals,..> '<[[name,{bone:[rx,ry,rz]RAD},..]]>' [views=front,q34] [crop=0,0.2,1,0.85] [colour=mint] [dsf=2] [tileW=260]
// (RIG_PORT: server of the rig harness page.html, default 8961;  rows = animals, columns = pose x view)
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [out, animalsArg, posesArg, viewsArg = 'front,q34', cropArg = '0,0.2,1,0.85', colour = 'mint', dsfArg = '2', tw = '260'] = process.argv.slice(2);
const poses = JSON.parse(posesArg); const crop = cropArg.split(',').map(Number); const views = viewsArg.split(',');
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +dsfArg })).newPage();
await page.goto(`http://localhost:${process.env.RIG_PORT ?? 8961}/page.html?dsf=${dsfArg}`); await page.waitForFunction(() => window.__w?.ready);
const rows = [];
for (const an of animalsArg.split(',')) {
  await page.evaluate(([a, c]) => window.__w.load(a, c), [an, colour]); const tiles = []; const t0 = Date.now();
  for (const [name, p] of poses) for (const v of views) {
    await page.evaluate(([e, v]) => { window.__w.pose(e); window.__w.cam(v); window.__w.draw(); }, [p, v]); const png = await page.screenshot(); const m = await sharp(png).metadata();
    tiles.push(await sharp(png).extract({ left: Math.round(crop[0] * m.width), top: Math.round(crop[1] * m.height), width: Math.round((crop[2] - crop[0]) * m.width), height: Math.round((crop[3] - crop[1]) * m.height) }).resize(+tw).png().toBuffer());
  }
  const th = (await sharp(tiles[0]).metadata()).height; rows.push(await sharp({ create: { width: +tw * tiles.length, height: th, channels: 3, background: '#fff' } }).composite(tiles.map((b, i) => ({ input: b, left: i * +tw, top: 0 }))).png().toBuffer()); console.error(an, Date.now() - t0, 'ms');
}
const th = (await sharp(rows[0]).metadata()).height; await sharp({ create: { width: +tw * poses.length * views.length, height: th * rows.length, channels: 3, background: '#fff' } }).composite(rows.map((b, i) => ({ input: b, left: 0, top: i * th }))).jpeg({ quality: 82 }).toFile(out);
await browser.close();
