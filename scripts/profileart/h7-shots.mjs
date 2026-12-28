// Hair round 7 QA: render arbitrary specs/yaws from the harness. node h7-shots.mjs <out.jpg> <json:[{spec,yaw,opt}]> [cols] [tileW] [tileH] [port] [w] [h] [dsf]
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [out, jobsArg, cols = '4', tw = '292', th = '632', port = '8961', W = '390', H = '844', D = '2'] = process.argv.slice(2);
const jobs = JSON.parse(jobsArg.startsWith('@') ? (await import('node:fs')).readFileSync(jobsArg.slice(1), 'utf8') : jobsArg);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const p = await (await browser.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +D })).newPage(); p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 300)));
await p.goto(`http://localhost:${port}/page.html?w=${W}&h=${H}&dsf=${D}${process.env.H7_Q ?? ''}`); await p.waitForFunction(() => window.__h3d?.ready, null, { timeout: 300000 });
const tiles = []; for (const j of jobs) { await p.evaluate(([s, y, o]) => window.__h3d.show(s, y, o), [j.spec, j.yaw ?? 0, j.opt ?? {}]); tiles.push(await p.screenshot()); }
const rows = Math.ceil(tiles.length / +cols), comps = []; for (const [i, t] of tiles.entries()) comps.push({ input: await sharp(t).resize(+tw, +th, { fit: 'fill' }).toBuffer(), left: (i % +cols) * +tw, top: Math.floor(i / +cols) * +th });
await sharp({ create: { width: +tw * +cols, height: +th * rows, channels: 3, background: '#e8e0c8' } }).composite(comps).jpeg({ quality: 88 }).toFile(out); console.log('wrote', out); await browser.close();
