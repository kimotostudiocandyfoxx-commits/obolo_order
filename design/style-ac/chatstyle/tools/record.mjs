// frames of /lab/chat-style driven by window.__seek, plus its offline-rendered sound → mp4
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const [, , url, out, fps = '20'] = process.argv;
mkdirSync(`${out}/f`, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 1 });
await p.goto(url, { waitUntil: 'networkidle' });
await p.evaluate(() => document.fonts.ready);
await p.waitForTimeout(1500);
await p.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
const total = await p.evaluate(() => window.__total);
const wav = await p.evaluate(() => window.__renderAudio());
writeFileSync(`${out}/a.wav`, Buffer.from(wav, 'base64'));
const n = Math.ceil(total * Number(fps));
for (let i = 0; i < n; i++) {
  await p.evaluate((t) => window.__seek(t), i / Number(fps));
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await p.screenshot({ path: `${out}/f/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 88 });
}
console.log('frames', n, 'total', total);
await b.close();
