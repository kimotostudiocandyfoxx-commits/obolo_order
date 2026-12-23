// node scripts/head3d/accept/run.mjs <outDir> <id=path-to-head.glb> ...   -> <outDir>/<id>.png (front render of the Moon body with that head)
// env: TOOLS=/tmp/claude-0/h3-tools (three, esbuild, playwright-core), PUBLIC=<apps/web/public of a checkout, read only>
import http from 'node:http'; import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'; import { extname, join, resolve } from 'node:path'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process';
const ROOT = resolve(new URL('../../..', import.meta.url).pathname);
const TOOLS = process.env.TOOLS || '/tmp/claude-0/h3-tools'; const PUB = process.env.PUBLIC || '/home/user/obolo_order/apps/web/public';
const [outDir, ...heads] = process.argv.slice(2); mkdirSync(outDir, { recursive: true });
const BUNDLE = `${outDir}/bundle.js`;
execFileSync(`${TOOLS}/node_modules/.bin/esbuild`, [join(ROOT, 'scripts/head3d/accept/entry.ts'), '--bundle', '--format=esm', `--outfile=${BUNDLE}`, '--log-level=warning', '--target=es2022', `--alias:@=${join(ROOT, 'apps/web')}`], { stdio: 'inherit', env: { ...process.env, NODE_PATH: `${TOOLS}/node_modules` } });
const map = Object.fromEntries(heads.map((h) => h.split('=')));
const MIME = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); const p = decodeURIComponent(u.pathname);
  if (p === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><meta charset=utf-8><style>html,body{margin:0}</style><script type=module src=/bundle.js></script>'); }
  const hm = p.match(/^\/lab\/planet-mini\/heads\/ft\/(.+)\.glb$/);
  const wt = join(ROOT, 'apps/web/public', p); // this checkout's own public files first (new bodies / heads), then the read-only full tree
  const f = p === '/bundle.js' ? BUNDLE : hm ? map[hm[1].replace(/\/s$/, '')] : existsSync(wt) ? wt : join(PUB, p);
  if (!f || !existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
}).listen(0); await new Promise((r) => srv.on('listening', r));
const { chromium } = createRequire(`${TOOLS}/x.js`)('playwright-core');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const fitOf = JSON.parse(process.env.FITS || '{}');
const VARS = (process.env.VARIANTS || '').split(',').filter(Boolean).map((x) => x.split(':')); if (!VARS.length) VARS.push([process.env.MC || '', process.env.ROBE || 'whitish']);
for (const id of Object.keys(map)) for (const [vmc, vrobe] of VARS) {
  const page = await b.newPage({ viewport: { width: 512, height: 768 } });
  page.on('pageerror', (e) => console.log('pageerror', e.message)); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.text().slice(0, 600)); });
  await page.goto(`http://localhost:${srv.address().port}/?m=${encodeURIComponent('ft/' + id + (process.env.TIER === 's' ? '/s' : ''))}&h=768${process.env.BODY ? '&body=' + process.env.BODY : ''}${process.env.DBG ? '&dbg=' + process.env.DBG : ''}${vmc ? '&mc=' + vmc + '&robe=' + vrobe : ''}${process.env.VIEW ? '&view=' + process.env.VIEW : ''}${process.env.MODE ? '&mode=' + process.env.MODE + '&steps=' + (process.env.STEPS || 10) : ''}${fitOf[id] ? '&s=' + fitOf[id].s + '&dy=' + fitOf[id].dy + '&dx=' + (fitOf[id].dx ?? 0) + '&yaw=' + (fitOf[id].yaw ?? 0) + '&roll=' + (fitOf[id].roll ?? 0) + (fitOf[id].chin != null ? '&chin=' + fitOf[id].chin : '') + (fitOf[id].glasses && !process.env.BAKED ? '&gl=' + encodeURIComponent(JSON.stringify(fitOf[id].glasses)) : '') : ''}`);
  await page.waitForFunction('window.ready', null, { timeout: 90000 }); console.log(id, 'ready', JSON.stringify(await page.evaluate('window.ready.then(v=>[v,window.box])')));
  writeFileSync(`${outDir}/${id}${process.env.DBG ? '.dbg' + process.env.DBG : ''}${VARS.length > 1 || vmc ? '.' + (vmc || 'red') + '.' + vrobe : ''}.png`, Buffer.from((await page.evaluate('window.shot()')).split(',')[1], 'base64')); await page.close();
}
await b.close(); srv.close();
