/**
 * Renders Saturn サイファーモード samples (one cypher per mode with cast voices, each effect alone, and the server
 * option — ffmpeg rubberband — for comparison) into a folder. Uses the same pure code as the app.
 *   npx tsx scripts/show-modes/render-samples.ts <outDir> [castKey ...]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyPreset, autotune, pitchShift, SCALES, stretch, type Stereo } from '../../apps/web/lib/player/cypher/dsp';
import { synthBeat } from '../../apps/web/lib/player/cypher/beats';
import { CYPHER_MODES, barSeconds, rootHz } from '../../apps/web/lib/player/cypher/modes';
import { envelope, phrasesOf, planRound } from '../../apps/web/lib/player/cypher/plan';

const SR = 44100;
const out = process.argv[2] ?? 'cypher-out';
const keys = process.argv.slice(3).length ? process.argv.slice(3) : ['kimorin', 'mikie', 'sapon', 'gari'];
mkdirSync(out, { recursive: true });

function decode(file: string, filters?: string): Float32Array {
  const args = ['-v', 'error', '-i', file, ...(filters ? ['-af', filters] : []), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'];
  const buf = execFileSync('ffmpeg', args, { maxBuffer: 1 << 28 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4).slice();
}

function wav(path: string, ch: Float32Array[]) {
  const n = ch[0].length;
  const c = ch.length;
  const b = Buffer.alloc(44 + n * c * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * c * 2, 4);
  b.write('WAVE', 8);
  b.write('fmt ', 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(c, 22);
  b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * c * 2, 28);
  b.writeUInt16LE(c * 2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * c * 2, 40);
  for (let k = 0; k < n; k++) for (let j = 0; j < c; j++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, ch[j][k])) * 32767), 44 + (k * c + j) * 2);
  writeFileSync(path, b);
}
const mp3 = (wavPath: string) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wavPath, '-b:a', '192k', wavPath.replace(/\.wav$/, '.mp3')]);

const castDir = 'apps/web/public/planets/cast';
const voices = keys.map((k) => ({ key: k, x: decode(join(castDir, k, 'saturn.mp3')) }));
const timings: string[] = [];

// 1. each effect alone on the first voice, and the server option
const v0 = voices[0].x;
wav(join(out, 'fx-0-dry.wav'), [v0]);
for (const m of CYPHER_MODES) {
  const t = performance.now();
  const s = applyPreset(v0, SR, m.voice, { rootHz: rootHz(m.beat.key.root), scale: SCALES[m.beat.key.scale] });
  timings.push(`${m.voice}: ${(performance.now() - t).toFixed(0)} ms for ${(v0.length / SR).toFixed(1)} s`);
  wav(join(out, `fx-${m.id}-${m.voice}.wav`), s);
}
wav(join(out, 'cmp-psola-minus3.wav'), [pitchShift(v0, SR, -3)]);
wav(join(out, 'cmp-psola-autotune-plus3.wav'), [autotune(v0, SR, { rootHz: rootHz('F#'), scale: SCALES.minor, semitones: 3, retune: 0.95 })]);
const tr = performance.now();
wav(join(out, 'cmp-rubberband-minus3.wav'), [decode(join(castDir, voices[0].key, 'saturn.mp3'), 'rubberband=pitch=0.8409:formant=preserved')]);
timings.push(`rubberband (ffmpeg, server) -3: ${(performance.now() - tr).toFixed(0)} ms incl. decode`);
wav(join(out, 'cmp-rubberband-plus3.wav'), [decode(join(castDir, voices[0].key, 'saturn.mp3'), 'rubberband=pitch=1.1892:formant=preserved')]);

// 2. a cypher per mode: intro, then each voice on the beat
for (const m of CYPHER_MODES) {
  const [bl, br]: Stereo = synthBeat(m, SR);
  const bar = barSeconds(m.beat);
  const intro = m.beat.introBars * bar;
  const loop = m.beat.loopBars * bar;
  const fx = voices.map((v) => applyPreset(v.x, SR, m.voice, { rootHz: rootHz(m.beat.key.root), scale: SCALES[m.beat.key.scale] }));
  const takes = voices.map((v) => phrasesOf(envelope(v.x, SR), 0.01, bar * 1.05));
  const turns = planRound(takes, m.beat, intro);
  const total = Math.max(intro + loop * 2, (turns[turns.length - 1]?.end ?? 0) + bar * 1.5);
  const n = Math.round(total * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const introN = Math.round(intro * SR);
  const loopN = Math.round(loop * SR);
  for (let k = 0; k < n; k++) {
    const src = k < introN ? k : introN + ((k - introN) % loopN);
    L[k] += bl[src] ?? 0;
    R[k] += br[src] ?? 0;
  }
  for (const turn of turns) {
    const s = fx[turn.who];
    turn.placed.forEach((p, i) => {
      const a = Math.round(p.from * SR);
      const tailS = i === turn.placed.length - 1 ? 0.9 : 0.12;
      const b = Math.min(s[0].length, Math.round((p.to + tailS) * SR));
      let segL = s[0].slice(a, b);
      let segR = s[1].slice(a, b);
      if (p.stretch !== 1) {
        segL = stretch(segL, SR, p.stretch);
        segR = stretch(segR, SR, p.stretch);
      }
      const f = Math.round(SR * 0.008);
      for (let k = 0; k < f && k < segL.length; k++) {
        const e = segL.length - 1 - k;
        segL[k] *= k / f;
        segR[k] *= k / f;
        segL[e] *= k / f;
        segR[e] *= k / f;
      }
      const at = Math.round(p.at * SR);
      for (let k = 0; k < segL.length && at + k < n; k++) {
        L[at + k] += segL[k] * 0.9;
        R[at + k] += segR[k] * 0.9;
      }
    });
  }
  let peak = 0;
  for (let k = 0; k < n; k++) peak = Math.max(peak, Math.abs(L[k]), Math.abs(R[k]));
  if (peak > 0.98)
    for (let k = 0; k < n; k++) {
      L[k] *= 0.98 / peak;
      R[k] *= 0.98 / peak;
    }
  const p = join(out, `cypher-${m.id}.wav`);
  wav(p, [L, R]);
  mp3(p);
  wav(join(out, `beat-${m.id}.wav`), [bl, br]);
  timings.push(`${m.id}: ${turns.map((t) => `${voices[t.who].key} ${t.placed.length} phrase(s) @${t.start.toFixed(2)}s→${t.end.toFixed(2)}s`).join(', ')}`);
}
writeFileSync(join(out, 'timings.txt'), timings.join('\n') + '\n');
console.log(timings.join('\n'));
