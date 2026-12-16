import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const req = createRequire('/tmp/claude-0/wt-mini3d/apps/web/package.json');
const { chromium } = req('@playwright/test');
const BASE = 'http://localhost:3931/lab/mini3d';
const cfgs = [];
for (const n of [8, 12, 20, 100, 300]) {
  for (const skin of ['ball', 'limbs', 'wings', 'jelly']) cfgs.push(`skin=${skin}&n=${n}`);
  cfgs.push(`skin=body&acc=balloon&n=${n}`, `skin=mini&acc=balloon&n=${n}`, `skin=mini&acc=wings&n=${n}`, `mode=bb&n=${n}`, `mode=rig&n=${n}`, `mode=dom&n=${n}`, `mode=css&n=${n}`);
}
for (const a of ['draws', 'uniq', 'skinned', 'trans', 'lambert', 'shadow']) for (const n of [20, 100]) cfgs.push(`skin=limbs&ablate=${a}&n=${n}`);
cfgs.push('skin=limbs&ink=1&n=20', 'skin=limbs&ink=1&n=100', 'skin=limbs&respawn=1&n=12', 'skin=limbs&respawn=1&n=100', 'skin=limbs&grow=cycle&n=100');
const only = process.argv[2];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const out = [];
for (const c of cfgs) {
  if (only && !c.includes(only)) continue;
  const p = await b.newPage({ viewport: { width: 390, height: 780 } });
  try {
    await p.goto(`${BASE}?${c}`, { waitUntil: 'load', timeout: 240000 });
    await p.waitForFunction(() => window.__m3 && window.__m3.frames > 3, null, { timeout: 120000 });
    await p.waitForTimeout(1200);
    await p.evaluate(() => window.__m3reset());
    await p.waitForTimeout(3500);
    const s = await p.evaluate(() => ({ ...window.__m3 }));
    const r = { c, fps: +(s.frames / (s.ms / 1000)).toFixed(1), msFrame: +(s.ms / s.frames).toFixed(1), jsRender: +(s.render / s.frames).toFixed(2), jsUpdate: +(s.update / s.frames).toFixed(2), calls: s.calls, tris: s.tris, built: Math.round(s.built), note: s.note };
    out.push(r); console.log(JSON.stringify(r));
  } catch (e) { console.log(c, 'ERR', String(e).slice(0, 100)); out.push({ c, err: 1 }); }
  await p.close();
  writeFileSync('/tmp/claude-0/mini3d-s/bench.json', JSON.stringify(out, null, 1));
}
await b.close();
