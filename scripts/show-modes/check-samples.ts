/**
 * Measures the rendered effect samples: median pitch, and how much of the voice sits on the beat's scale (autotune).
 *   npx tsx scripts/show-modes/check-samples.ts <samplesDir>
 */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pitchTrack, SCALES, snapToScale } from '../../apps/web/lib/player/cypher/dsp';
import { rootHz } from '../../apps/web/lib/player/cypher/modes';

const SR = 44100;
const dir = process.argv[2] ?? 'cypher-out';
const dec = (f: string) => {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', join(dir, f), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
};
const med = (a: Float32Array) => {
  const v = Array.from(a).filter((x) => x > 0).sort((p, q) => p - q);
  return v[Math.floor(v.length / 2)] ?? 0;
};
const root = rootHz('F#');
for (const f of ['fx-0-dry.wav', 'fx-hiphop-rapper.wav', 'cmp-psola-minus3.wav', 'cmp-rubberband-minus3.wav', 'fx-emo-emo.wav', 'cmp-psola-autotune-plus3.wav', 'cmp-rubberband-plus3.wav']) {
  const t = pitchTrack(dec(f), SR);
  let near = 0;
  let all = 0;
  for (const hz of t.f0) {
    if (!hz) continue;
    all++;
    if (Math.abs(1200 * Math.log2(hz / snapToScale(hz, root, SCALES.minor))) < 35) near++;
  }
  console.log(`${f.padEnd(32)} median f0 ${med(t.f0).toFixed(1)} Hz  voiced ${all}  on F# minor (±35c) ${((near / Math.max(1, all)) * 100).toFixed(0)}%`);
}
