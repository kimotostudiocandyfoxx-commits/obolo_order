// Screenshots of GLB files at 390x780 with a tiny local server (three comes from apps/web/node_modules).
// Usage: node scripts/model3d/shots.mjs out.png style:dist:yaw=file.glb [...]   (cells are tiled left to right)
//   e.g. node shots.mjs sheet.png raw:close:0=a.glb raw:game:0=a.glb wire:close:0=a.glb
import http from 'node:http';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { extname, resolve, join } from 'node:path';
import { createRequire } from 'node:module';
const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const THREE = join(ROOT, 'apps/web/node_modules/three');
const VIEWER = join(ROOT, 'scripts/model3d/viewer/index.html');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const [out, ...cells] = process.argv.slice(2);
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let f = u.pathname === '/' ? VIEWER : u.pathname.startsWith('/three/') ? join(THREE, u.pathname.slice(7)) : u.pathname.startsWith('/f/') ? decodeURIComponent(u.pathname.slice(2)) : null;
  if (!f || !existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
}).listen(0);
await new Promise((r) => srv.on('listening', r));
const port = srv.address().port;
const req = createRequire(join(ROOT, 'apps/web/package.json'));
const { chromium } = req('@playwright/test');
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const shots = [];
for (const c of cells) {
  const [spec, file] = c.split('=');
  const [style, dist, yaw] = spec.split(':');
  const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
  await page.goto(`http://localhost:${port}/?glb=/f${resolve(file)}&style=${style}&dist=${dist}&yaw=${yaw || 0}${process.env.BG ? `&bg=${encodeURIComponent(process.env.BG)}` : ""}`);
  await page.waitForFunction('window.__ready', null, { timeout: 60000 });
  console.log(file, spec, await page.title());
  shots.push(await page.screenshot({ type: 'png' }));
  await page.close();
}
await browser.close(); srv.close();
const sharp = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'))('sharp');
await sharp({ create: { width: 390 * shots.length, height: 780, channels: 3, background: '#fff' } }).composite(shots.map((b, i) => ({ input: b, left: i * 390, top: 0 }))).jpeg({ quality: 85 }).toFile(out);
