// Hero front view (LOCAL ONLY): puts the plaza's debug camera in FRONT of the 3D hero (the scene object 'moon-hero') and takes a still, next to the same member's flat chat figure, so the 3D stand-in head and the flat chibi pair can be compared by eye.
// Env: OUT (/tmp/claude-0/lt-out), TAG, WHO (A,B,C), MEMBER (a kit head id to override the hero's head, e.g. p2 = the old fixed hero head), CORE_URL, WEB_URL
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
const WEB = process.env.WEB_URL ?? 'http://localhost:3871';
const OUT = `${process.env.OUT ?? '/tmp/claude-0/lt-out'}/${process.env.TAG ?? 'hero'}`; mkdirSync(OUT, { recursive: true });
const S = JSON.parse(readFileSync((process.env.OUT ?? '/tmp/claude-0/lt-out') + '/sessions.json', 'utf8'));
const { chromium } = createRequire('/opt/node-tools/')('playwright-core');
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
for (const who of (process.env.WHO ?? 'B,C').split(',')) {
  const s = S[who];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript((x) => localStorage.setItem('obolo.core.session', JSON.stringify(x)), { token: s.token, expiresAt: s.expiresAt, userId: s.userId });
  const p = await ctx.newPage(); const hide = () => p.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
  await p.goto(`${WEB}/enter?core=1${process.env.MEMBER ? '&member=' + process.env.MEMBER : ''}`, { waitUntil: 'load', timeout: 180000 }); await hide();
  await p.waitForSelector('[data-moon3d][data-core="1"]', { timeout: 150000 }); await p.waitForFunction(() => !!window.__moon3d, null, { timeout: 150000 }); await p.waitForTimeout(9000);
  const pos = await p.evaluate(() => { const o = window.__moon3d.world.scene.getObjectByName('moon-hero'); if (!o) return null; o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return { x: e[12], y: e[13], z: e[14] }; }).catch((e) => String(e));
  console.log(who, JSON.stringify(pos));
  const d = Number(process.env.DIST ?? 0.55), h = Number(process.env.H ?? 0.42);
  if (pos && typeof pos === 'object') { await p.evaluate(({ pos, d, h }) => window.__moon3d.world.debugCam([pos.x, pos.y + h, pos.z + d], [pos.x, pos.y + h - 0.02, pos.z]), { pos, d, h }); await p.waitForTimeout(1500); }
  await p.screenshot({ path: `${OUT}/${who}-hero-front.png` });
  await ctx.close();
}
await b.close();
