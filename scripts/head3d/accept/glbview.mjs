// node scripts/head3d/accept/glbview.mjs <glb> <out.png> [yaws=0,90,180,270]   4-angle sheet of any GLB (three + playwright from TOOLS)
import http from 'node:http'; import { readFileSync, existsSync, writeFileSync } from 'node:fs'; import { resolve, join } from 'node:path'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process';
const ROOT = resolve(new URL('../../..', import.meta.url).pathname), TOOLS = process.env.TOOLS || '/tmp/claude-0/h3-tools';
const [glb, out, yaws = '0,90,180,270'] = process.argv.slice(2);
const B = out + '.bundle.js';
execFileSync(`${TOOLS}/node_modules/.bin/esbuild`, [join(ROOT, 'scripts/head3d/accept/glbview.ts'), '--bundle', '--format=esm', `--outfile=${B}`, '--log-level=warning'], { env: { ...process.env, NODE_PATH: `${TOOLS}/node_modules` } });
const srv = http.createServer((req, res) => { const p = new URL(req.url, 'http://x').pathname; if (p === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><style>html,body{margin:0}</style><script type=module src=/b.js></script>'); } const f = p === '/b.js' ? B : p === '/m.glb' ? glb : null; if (!f || !existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': p === '/b.js' ? 'text/javascript' : 'model/gltf-binary' }); res.end(readFileSync(f)); }).listen(0); await new Promise((r) => srv.on('listening', r));
const { chromium } = createRequire(`${TOOLS}/x.js`)('playwright-core');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const imgs = [];
for (const y of yaws.split(',')) { const page = await b.newPage({ viewport: { width: 400, height: 600 } }); page.on('pageerror', (e) => console.log('pageerror', e.message)); await page.goto(`http://localhost:${srv.address().port}/?u=/m.glb&yaw=${y}&w=400`); await page.waitForFunction('window.ready', null, { timeout: 90000 }); await page.evaluate('window.ready'); imgs.push(Buffer.from((await page.evaluate('window.shot()')).split(',')[1], 'base64')); await page.close(); }
await b.close(); srv.close();
const sharp = createRequire('/tmp/claude-0/m3d-tools/x.js')('sharp');
await sharp({ create: { width: 400 * imgs.length, height: 600, channels: 3, background: '#ebe6d7' } }).composite(imgs.map((i, k) => ({ input: i, left: k * 400, top: 0 }))).jpeg({ quality: 88 }).toFile(out);
