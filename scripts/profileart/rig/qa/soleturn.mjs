// sole turn video (mp4, 30 fps): columns = animals, row 1 = before, row 2 = after; the camera orbits the feet once (yaw 0..360) while the pitch dips under the soles and comes back; iPhone portrait framing cropped to the legs
//   node qa/soleturn.mjs <animals> <out.mp4> [portBefore=8957] [portAfter=8958] [seconds=6] [colour=fuji]
import { createRequire } from 'node:module'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright-core'); const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [animals, out, pb = '8957', pa = '8958', secArg = '6', colour = 'fuji'] = process.argv.slice(2); const A = animals.split(','); const frames = Math.round(+secArg * 30); const TW = 260;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const open = async (port) => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage(); await p.goto(`http://localhost:${port}/page.html?dsf=1`); await p.waitForFunction(() => window.__w?.ready); return p; };
const pages = [await open(pb), await open(pa)]; const dir = mkdtempSync(`${tmpdir()}/soleturn-`); const TH = Math.round(TW * 540 / 390);
for (let c = 0; c < A.length; c++) for (let r = 0; r < 2; r++) { const p = pages[r]; await p.evaluate(([a, col]) => window.__w.load(a, col), [A[c], colour]);
  for (let f = 0; f < frames; f++) { const t = f / frames; const yaw = 360 * t; const pitch = 8 - 58 * Math.sin(Math.PI * t) ** 2; await p.evaluate(([yaw, pitch]) => { window.__w.cam('front', { yaw, pitch, dist: 1.6, fov: 22, y: 0.13 }); window.__w.draw(); }, [yaw, pitch]);
    await sharp(await p.screenshot()).extract({ left: 0, top: 150, width: 390, height: 540 }).resize(TW).png().toFile(`${dir}/t${c}_${r}_${String(f).padStart(4, '0')}.png`); } }
for (let f = 0; f < frames; f++) { const comp = []; for (let c = 0; c < A.length; c++) for (let r = 0; r < 2; r++) comp.push({ input: `${dir}/t${c}_${r}_${String(f).padStart(4, '0')}.png`, left: c * TW, top: r * TH });
  await sharp({ create: { width: TW * A.length, height: 2 * TH, channels: 3, background: '#fff' } }).composite(comp).png().toFile(`${dir}/f${String(f).padStart(4, '0')}.png`); }
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', `${dir}/f%04d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '28', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', out]); rmSync(dir, { recursive: true, force: true }); await b.close();
