#!/usr/bin/env node
/**
 * Bakes the seated space's sky planet surfaces (Moon, Jupiter, Mercury; the adopted S1 watercolour) and the brush overlay to static files, so phones no longer
 * paint them on the CPU at startup (apps/web/components/moon3d/skyTex.ts is the painter; it stays only as the fallback when a baked file fails to load).
 *
 *   node scripts/moonassets/bake-sky-textures.mjs            (needs esbuild and playwright-core; Chromium path via CHROME or the default below)
 *
 * Output: apps/web/public/lab/moon/sky/{moon,jupiter,mercury}-{1024,1536}.webp (RGB, alpha forced to 255: the shader only reads .rgb) and brush.png (RGBA, lossless: G / B carry stroke directions).
 * The rows are written exactly as the DataTexture rows (row 0 = first painted row); the runtime loads them with flipY = false so the look is unchanged.
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '../../apps/web');
const req = createRequire(process.env.TOOLS || '/opt/node-tools/');
const { chromium } = req('playwright-core');
const esbuild = createRequire(path.resolve(here, '../../node_modules/.pnpm/node_modules/'))('esbuild');
const outDir = path.join(web, 'public/lab/moon/sky');
mkdirSync(outDir, { recursive: true });

const bundle = await esbuild.build({
  stdin: { contents: "import * as T from './components/moon3d/skyTex.ts'; window.__T = T;", resolveDir: web, loader: 'ts' },
  bundle: true, write: false, format: 'iife', platform: 'browser', alias: { '@': web }, logLevel: 'error',
});
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setContent('<canvas id=c></canvas>');
await page.addScriptTag({ content: bundle.outputFiles[0].text });
const Q = Number(process.env.WEBP_Q || 0.9);
const encode = (kind, w, h, brush) => page.evaluate(async ([kind, w, h, brush, Q]) => {
  const T = window.__T; let data;
  if (brush) data = T.brushData(128);
  else { const p = T.newPainter(kind, w, h); T.paintSlice(p, 1e9); data = p.data; }
  const cv = document.getElementById('c'); cv.width = brush ? 128 : w; cv.height = brush ? 128 : h;
  const px = new Uint8ClampedArray(data); if (!brush) for (let i = 3; i < px.length; i += 4) px[i] = 255;
  cv.getContext('2d').putImageData(new ImageData(px, cv.width, cv.height), 0, 0);
  const blob = await new Promise((r) => cv.toBlob(r, brush ? 'image/png' : 'image/webp', Q));
  const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
  return btoa(s);
}, [kind, w, h, brush, Q]);

for (const kind of ['moon', 'jupiter', 'mercury']) for (const w of [1024, 1536]) {
  const f = path.join(outDir, `${kind}-${w}.webp`);
  writeFileSync(f, Buffer.from(await encode(kind, w, w / 2, false), 'base64'));
  console.log(path.relative(web, f), Math.round(statSync(f).size / 1024) + ' KB');
}
const bf = path.join(outDir, 'brush.png');
writeFileSync(bf, Buffer.from(await encode('', 128, 128, true), 'base64'));
console.log(path.relative(web, bf), Math.round(statSync(bf).size / 1024) + ' KB');
await browser.close();
