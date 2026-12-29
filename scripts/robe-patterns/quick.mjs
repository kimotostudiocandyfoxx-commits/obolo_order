// quick: node quick.mjs out.png animal colour yaw [robe]
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const [out, animal, colour, yaw = '0', robe = '', look = 'normal'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const w = 390, h = 844, dsf = +(process.env.DSF ?? 2);
const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage();
p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 200)));
await p.goto(`http://localhost:8987/page.html?base=data&animal=${animal}&w=${w}&h=${h}&dsf=${dsf}`);
await p.waitForFunction(() => window.__a3d?.ready, null, { timeout: 120000 });
await p.evaluate(([c, y, r, l]) => window.__a3d.show(c, +y, { look: l, robe: r || undefined }), [colour, yaw, robe, look]);
await p.screenshot({ path: out }); await b.close();
