// node reg.mjs cfg.json out.png -> renders head alone orthographic (alpha) and prints bounds
import http from 'node:http'; import { readFileSync, existsSync, writeFileSync } from 'node:fs'; import { extname, join } from 'node:path'; import { createRequire } from 'node:module';
const ROOT = '/tmp/claude-0/wt-m3head'; const THREE = join(ROOT, 'apps/web/node_modules/three');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.json': 'application/json' };
const [cfgf, out] = process.argv.slice(2); const cfg = JSON.parse(readFileSync(cfgf, 'utf8'));
const srv = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); let f = u.pathname === '/' ? join(ROOT, 'apps/web/public/lab/member3d-head/viewer.html') : u.pathname.startsWith('/three/') ? join(THREE, u.pathname.slice(7)) : u.pathname.startsWith('/f/') ? join(ROOT, 'apps/web/public/lab/member3d-head', u.pathname.slice(3)) : u.pathname.startsWith('/r/') ? join(ROOT, decodeURIComponent(u.pathname.slice(3))) : null; if (!f || !existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f)); }).listen(0);
await new Promise((r) => srv.on('listening', r)); const port = srv.address().port;
const { chromium } = createRequire(join(ROOT, 'apps/web/package.json'))('@playwright/test');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await b.newPage({ viewport: { width: 390, height: 520 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`http://localhost:${port}/`); await page.waitForFunction('window.__loaded');
const s = cfg.setup; const url = (p) => '/r/' + p; s.body = url(s.body); s.head = url(s.head);
await page.evaluate((s) => window.setup(s), s); await page.waitForFunction('window.__ready');
const o = await page.evaluate(() => window.orthoHead());
writeFileSync(out, Buffer.from(o.url.split(',')[1], 'base64')); console.log(JSON.stringify({ bounds: o.bounds, size: o.size }));
await b.close(); srv.close();
