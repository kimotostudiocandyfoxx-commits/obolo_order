// turn video frames of the best styles side by side (iPhone portrait columns): node ah_turn.mjs <outdir> <animal> <style,style,style> [frames=60]  -> outdir/f%03d.jpg (then ffmpeg)
import { shoot, closeBrowser, sharp } from './ah-shots.mjs';
import { mkdirSync } from 'node:fs';
const [out, animal, stylesS, nS = '60'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const FITY = { cat: 0.78, rabbit: 0.74, dog: 0.8, hamster: 0.775, sheep: 0.8, wolf: 0.8, deer: 0.85, koala: 0.8 };
const styles = stylesS.split(','), n = +nS, per = [];
for (const st of styles) { const jobs = Array.from({ length: n }, (_, i) => ({ colour: 'sakura', yaw: (i * 360) / n, y: FITY[animal] - 0.1, dist: 2.4, fov: 22, hair: { hull: `cat-${st}`, colour: 'chestnut', opts: animal === 'cat' ? {} : { from: 'cat' } } })); per.push((await shoot(animal, 390, 844, 1, jobs)).bufs); }
for (let i = 0; i < n; i++) await sharp({ create: { width: 390 * styles.length, height: 844, channels: 3, background: '#f3ecd9' } }).composite(per.map((b, k) => ({ input: b[i], left: k * 390, top: 0 }))).jpeg({ quality: 88 }).toFile(`${out}/f${String(i).padStart(3, '0')}.jpg`);
await closeBrowser();
