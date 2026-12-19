// Capture sheets of the lab planet-mini scene with the e2e heads registered (cfg.extra = members.json URL under
// apps/web/public). Same as scripts/planet-mini/cap.mjs, paths from env: ESBUILD, THREE_DIR, PW_FROM, M3D_TOOLS, CAP_TMP.
//   node scripts/head3d/cap.mjs cfg.json out.jpg   cfg: { w, h, cols, extra, shots: [{ label, s }], heads?, bench? }
import http from 'node:http'; import { readFileSync, existsSync } from 'node:fs'; import { extname, join, resolve } from 'node:path'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process';
const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const ESB = process.env.ESBUILD || '/tmp/claude-0/wt-r19/node_modules/.pnpm/esbuild@0.25.12/node_modules/esbuild/bin/esbuild';
const TMP = process.env.CAP_TMP || '/tmp/head3d-cap'; (await import('node:fs')).mkdirSync(TMP, { recursive: true }); const BUNDLE = `${TMP}/bundle.js`;
execFileSync(ESB, [join(ROOT, 'scripts/head3d/harness/entry.ts'), '--bundle', '--format=esm', `--outfile=${BUNDLE}`, '--log-level=warning', '--target=es2022', `--alias:@obolo/shared=${join(ROOT, 'packages/shared/src/head3dSeat.ts')}`, `--alias:three=${process.env.THREE_DIR || join(ROOT, 'apps/web/node_modules/three')}`], { stdio: 'inherit', cwd: process.env.THREE_DIR ? ROOT : join(ROOT, 'apps/web') });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const [cfgf, out] = process.argv.slice(2); const cfg = JSON.parse(readFileSync(cfgf, 'utf8'));
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const f = u.pathname === '/' ? null : u.pathname === '/bundle.js' ? BUNDLE : join(ROOT, 'apps/web/public', decodeURIComponent(u.pathname));
  if (u.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><meta charset=utf-8><style>html,body{margin:0;background:#efe8d8;overflow:hidden}</style><script type=module src=/bundle.js></script>'); }
  if (!f || !existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
}).listen(0);
await new Promise((r) => srv.on('listening', r));
const port = srv.address().port;
const { chromium } = createRequire(process.env.PW_FROM || join(ROOT, 'apps/web/package.json'))('@playwright/test');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const W = cfg.w || 360, H = cfg.h || 480;
const page = await b.newPage({ viewport: { width: W, height: H } });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.text().slice(0, 300)); }); page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`http://localhost:${port}/?s=${encodeURIComponent(JSON.stringify(cfg.shots[0].s))}${cfg.extra ? '&extra=' + encodeURIComponent(cfg.extra) : ''}`);
await page.waitForFunction('window.__ready || window.__err', null, { timeout: 90000 });
const err = await page.evaluate('window.__err'); if (err) { console.log('ERR', err); process.exit(1); }
const imgs = [];
for (const sh of cfg.shots) { if (sh.play) await page.evaluate(() => window.pm.play()); if (sh.s) await page.evaluate((s) => window.pm.set(s), sh.s); if (sh.wait) await page.waitForTimeout(sh.wait); imgs.push(Buffer.from((await page.evaluate(() => window.pm.shot())).split(',')[1], 'base64')); if (cfg.saveDir) (await import('node:fs')).writeFileSync(`${cfg.saveDir}/${sh.save ?? imgs.length - 1}.png`, imgs[imgs.length - 1]); }
console.log(JSON.stringify(await page.evaluate(() => window.pm.info())));
for (const id of cfg.heads ?? []) { await page.evaluate((s) => window.pm.set(s), { member: id, planet: 'none', clip: 'idle', t: 0 }); const h = await page.evaluate(() => window.pm.headShot()); const f = `${TMP}/head-${id}.png`; (await import('node:fs')).writeFileSync(f, Buffer.from(h.data.split(',')[1], 'base64')); console.log(`HEAD ${id} ` + JSON.stringify({ png: f, x0: h.x0, y1: h.y1, upp: h.upp })); }
for (const bn of cfg.bench ?? []) { await page.evaluate((s) => window.pm.set(s), bn.s); await page.evaluate(() => window.pm.bench(10)); const ms = await page.evaluate((f) => window.pm.bench(f), bn.frames ?? 40); const inf = await page.evaluate(() => window.pm.info()); console.log('BENCH', bn.label, JSON.stringify({ ms: +ms.toFixed(1), calls: inf.calls, tris: inf.tris })); }
await b.close(); srv.close();
const sharp = createRequire((process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools') + '/x.js')('sharp');
const cols = cfg.cols || imgs.length, rows = Math.ceil(imgs.length / cols);
const labels = cfg.shots.map((s, k) => ({ input: Buffer.from(`<svg width="${W}" height="22"><text x="6" y="16" font-size="13" font-family="sans-serif" fill="#333">${(s.label || '').replace(/&/g, '&amp;')}</text></svg>`), left: (k % cols) * W, top: Math.floor(k / cols) * H }));
await sharp({ create: { width: W * cols, height: H * rows, channels: 3, background: '#fff' } }).composite([...imgs.map((i, k) => ({ input: i, left: (k % cols) * W, top: Math.floor(k / cols) * H })), ...labels]).jpeg({ quality: 86 }).toFile(out);
console.log('ok', out);
