/**
 * Offline mixer for Saturn サイファーモード demos: the same plan / dsp / beats code as the app, rendered to a file.
 * Shared by render-samples.ts and render-demo.ts.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCALES, stretch, type Stereo, type VoicePreset } from '../../apps/web/lib/player/cypher/dsp';
import { processTake } from '../../apps/web/lib/player/cypher/fx';
import { synthBeat } from '../../apps/web/lib/player/cypher/beats';
import { barSeconds, dealVoices, downbeatOf, loopOf, rootHz, type CypherMode } from '../../apps/web/lib/player/cypher/modes';
import { planRound, type Turn } from '../../apps/web/lib/player/cypher/plan';

export const SR = 44100;

export function decode(file: string, o: { stereo?: boolean; filters?: string } = {}): Float32Array[] {
  const ch = o.stereo ? 2 : 1;
  const args = ['-v', 'error', '-i', file, ...(o.filters ? ['-af', o.filters] : []), '-ac', String(ch), '-ar', String(SR), '-f', 'f32le', '-'];
  const buf = execFileSync('ffmpeg', args, { maxBuffer: 1 << 30 });
  const all = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  if (ch === 1) return [all.slice()];
  const n = all.length / 2;
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    L[k] = all[2 * k];
    R[k] = all[2 * k + 1];
  }
  return [L, R];
}

export function wav(path: string, ch: Float32Array[]) {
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

export const toMp3 = (wavPath: string, mp3Path = wavPath.replace(/\.wav$/, '.mp3')) => {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wavPath, '-b:a', '192k', mp3Path]);
  return mp3Path;
};

/** a seeded random (the same deal every render) */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

export interface MixResult {
  L: Float32Array;
  R: Float32Array;
  turns: Turn[];
  voices: VoicePreset[];
}

/** one cypher round: the mode's beat (its file or the placeholder) with each voice laid on the beat, through its preset */
export function mixCypher(mode: CypherMode, takes: Float32Array[], o: { seed?: number; webRoot?: string; tailBars?: number } = {}): MixResult {
  const [bl, br]: Stereo = mode.beat.src ? (decode(join(o.webRoot ?? 'apps/web/public', mode.beat.src), { stereo: true }) as Stereo) : synthBeat(mode, SR);
  const bar = barSeconds(mode.beat);
  const loop = loopOf(mode.beat);
  const voices = dealVoices(mode, takes.length, seeded(o.seed ?? 7));
  // the same step as the app's worker: sped up to the mode's tempo, through the voice, cut into phrases
  const ready = takes.map((x, i) => processTake({ x, sr: SR, preset: voices[i], rootHz: rootHz(mode.beat.key.root), scale: SCALES[mode.beat.key.scale], speed: mode.speed, maxPhraseS: bar * 1.05 }));
  const fx: Stereo[] = ready.map((r) => [r.L, r.R]);
  const turns = planRound(ready.map((r) => r.phrases), mode.beat, downbeatOf(mode.beat), { phraseStep: mode.phraseStep });
  const end = (turns[turns.length - 1]?.end ?? downbeatOf(mode.beat)) + bar * (o.tailBars ?? 2);
  const n = Math.round(end * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const a = Math.round(loop.from * SR);
  const z = Math.min(bl.length, Math.round(loop.to * SR));
  const g = Math.pow(10, mode.beat.gainDb / 20);
  for (let k = 0; k < n; k++) {
    const src = k < z ? k : a + ((k - z) % (z - a));
    L[k] = (bl[src] ?? 0) * g;
    R[k] = (br[src] ?? 0) * g;
  }
  // the beat dips under each voice (as the engine's beat gain does), back up after
  const duck = Math.pow(10, mode.duckDb / 20);
  const env = new Float32Array(n).fill(1);
  for (const turn of turns) {
    const a0 = Math.round((turn.start - 0.05) * SR);
    const a1 = Math.round((turn.end + 0.1) * SR);
    const ramp = Math.round(0.08 * SR);
    for (let k = Math.max(0, a0 - ramp); k < Math.min(n, a1 + ramp * 3); k++) {
      const into = Math.min(1, Math.max(0, (k - (a0 - ramp)) / ramp));
      const out = k > a1 ? Math.max(0, 1 - (k - a1) / (ramp * 3)) : 1;
      env[k] = Math.min(env[k], 1 - (1 - duck) * into * out);
    }
  }
  for (let k = 0; k < n; k++) {
    L[k] *= env[k];
    R[k] *= env[k];
  }
  // the DJ scratch just before each hand-over (the same sound as the app's: a swept tone with grit)
  const scratch = new Float32Array(Math.round(0.32 * SR));
  let ph = 0;
  for (let k = 0; k < scratch.length; k++) {
    const t = k / SR;
    const sweep = Math.sin(t * Math.PI * 2 * 6.2);
    ph += (260 + 900 * Math.abs(sweep)) / SR;
    const e = Math.sin(Math.PI * Math.min(1, t / 0.32)) * (0.55 + 0.45 * Math.abs(sweep));
    scratch[k] = ((Math.sin(2 * Math.PI * ph) + 0.35 * Math.sin(4 * Math.PI * ph)) * 0.5 + (Math.random() * 2 - 1) * 0.35 * Math.abs(sweep)) * e * 0.55 * 0.55;
  }
  turns.slice(1).forEach((turn) => {
    const at = Math.round((turn.start - 0.3) * SR);
    for (let k = 0; k < scratch.length && at + k < n; k++) if (at + k >= 0) {
      L[at + k] += scratch[k];
      R[at + k] += scratch[k];
    }
  });
  for (const turn of turns) {
    const s = fx[turn.who];
    turn.placed.forEach((p, i) => {
      const from = Math.round(p.from * SR);
      const tailS = i === turn.placed.length - 1 ? 0.9 : 0.12;
      const to = Math.min(s[0].length, Math.round((p.to + tailS) * SR));
      let segL: Float32Array = s[0].slice(from, to);
      let segR: Float32Array = s[1].slice(from, to);
      if (Math.abs(p.stretch - 1) > 0.02) {
        segL = stretch(segL, SR, p.stretch);
        segR = stretch(segR, SR, p.stretch);
      }
      const f = Math.min(Math.round(SR * 0.008), Math.floor(segL.length / 2));
      for (let k = 0; k < f; k++) {
        const e = segL.length - 1 - k;
        segL[k] *= k / f;
        segR[k] *= k / f;
        segL[e] *= k / f;
        segR[e] *= k / f;
      }
      const at = Math.round(p.at * SR);
      for (let k = 0; k < segL.length && at + k < n; k++) {
        L[at + k] += segL[k] * 0.95;
        R[at + k] += segR[k] * 0.95;
      }
    });
  }
  // fade the last bar, limit the peak
  const fade = Math.round(bar * SR);
  for (let k = 0; k < fade && k < n; k++) {
    const gg = k / fade;
    L[n - 1 - k] *= gg;
    R[n - 1 - k] *= gg;
  }
  let peak = 0;
  for (let k = 0; k < n; k++) peak = Math.max(peak, Math.abs(L[k]), Math.abs(R[k]));
  if (peak > 0.98)
    for (let k = 0; k < n; k++) {
      L[k] *= 0.98 / peak;
      R[k] *= 0.98 / peak;
    }
  return { L, R, turns, voices };
}
