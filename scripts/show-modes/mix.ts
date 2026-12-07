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
import { CYPHER_SFX } from '../../apps/web/lib/player/cypher/sfxTable';
import { SFX_VOLUME_GAIN, SFX_VOLUME_DEFAULT } from '../../apps/web/lib/sfxVolume';

/** the effects at the app's default 効果音の音量 (小) */
const FXV = SFX_VOLUME_GAIN[SFX_VOLUME_DEFAULT];

export const SR = 44100;
/** the mix's peak before its master stage (measurement) */
export const lastPeak = { value: 0 };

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

/** 32-bit float WAV (no clipping, no 16-bit rounding before the final master) */
export function wavFloat(path: string, ch: Float32Array[]) {
  const n = ch[0].length;
  const c = ch.length;
  const b = Buffer.alloc(44 + n * c * 4);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * c * 4, 4);
  b.write('WAVE', 8);
  b.write('fmt ', 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(3, 20);
  b.writeUInt16LE(c, 22);
  b.writeUInt32LE(SR, 24);
  b.writeUInt32LE(SR * c * 4, 28);
  b.writeUInt16LE(c * 4, 32);
  b.writeUInt16LE(32, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * c * 4, 40);
  for (let k = 0; k < n; k++) for (let j = 0; j < c; j++) b.writeFloatLE(ch[j][k], 44 + (k * c + j) * 4);
  writeFileSync(path, b);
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
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wavPath, '-c:a', 'libmp3lame', '-b:a', '320k', mp3Path]);
  return mp3Path;
};

/**
 * The demo's master (client 2026-12-07, demo 3): one clean gain to about −14 LUFS from the float mix, then a true-peak
 * limiter at −1 dBTP that only catches the odd peak, then a 320 kbps mp3 (the old demos went 263 kbps mp3 → 192 kbps).
 */
export function master(floatWav: string, mp3Path: string, lufs = -14) {
  const meas = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i '${floatWav}' -af ebur128 -f null - 2>&1 | grep -E '^ +I:' | tail -1`]).toString();
  const now = Number(/I:\s+(-?[\d.]+)/.exec(meas)?.[1] ?? lufs);
  const gainDb = lufs - now;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', floatWav, '-af', `volume=${gainDb.toFixed(2)}dB,alimiter=limit=0.891:attack=5:release=80:level=false`, '-c:a', 'libmp3lame', '-b:a', '320k', mp3Path]);
  return { gainDb, from: now };
}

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
/** a recorded one-shot from public/sfx (mono or stereo → stereo at SR), or null */
function sfx(webRoot: string, path: string | undefined): Float32Array[] | null {
  if (!path) return null;
  try {
    return decode(join(webRoot, path), { stereo: true });
  } catch {
    return null;
  }
}

export function mixCypher(
  mode: CypherMode,
  takes: Float32Array[],
  o: {
    seed?: number;
    webRoot?: string;
    tailBars?: number;
    /** cypher 3: the drop (muffled intro + riser + horn), the beat cut before the last person, recorded cheers and applause */
    show?: { cheersAt?: number[] };
  } = {},
): MixResult {
  const [bl, br]: Stereo = mode.beat.src ? (decode(join(o.webRoot ?? 'apps/web/public', mode.beat.src), { stereo: true }) as Stereo) : synthBeat(mode, SR);
  const bar = barSeconds(mode.beat);
  const loop = loopOf(mode.beat);
  const voices = dealVoices(mode, takes.length, seeded(o.seed ?? 7));
  // the same step as the app's worker: sped up to the mode's tempo, through the voice, cut into phrases
  const ready = takes.map((x, i) => processTake({ x, sr: SR, preset: voices[i], rootHz: rootHz(mode.beat.key.root), scale: SCALES[mode.beat.key.scale], speed: mode.speed, maxPhraseS: bar * 1.05 }));
  const fx: Stereo[] = ready.map((r) => [r.L, r.R]);
  const turns = planRound(ready.map((r) => r.phrases), mode.beat, downbeatOf(mode.beat), { phraseStep: mode.phraseStep, cutBeforeLast: !!o.show });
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
    // the same shape as the engine's: down from 0.15 s before the voice (τ 0.1 s), back after it (τ 0.3 s)
    const a0 = Math.round((turn.start - 0.15) * SR);
    const a1 = Math.round((turn.end + 0.15) * SR);
    for (let k = Math.max(0, a0); k < Math.min(n, a1 + Math.round(1.5 * SR)); k++) {
      const into = 1 - Math.exp(-(k - a0) / (0.1 * SR));
      const out = k > a1 ? Math.exp(-(k - a1) / (0.3 * SR)) : 1;
      env[k] = Math.min(env[k], 1 - (1 - duck) * into * out);
    }
  }
  if (o.show) {
    // the drop: the beat muffled (a two-pole low-pass at ~420 Hz) until the first voice's bar line
    const first = downbeatOf(mode.beat);
    const a1 = Math.exp((-2 * Math.PI * 420) / SR);
    let l1 = 0, l2 = 0, r1 = 0, r2 = 0;
    for (let k = 0; k < Math.min(n, Math.round(first * SR)); k++) {
      l1 = (1 - a1) * L[k] + a1 * l1;
      l2 = (1 - a1) * l1 + a1 * l2;
      r1 = (1 - a1) * R[k] + a1 * r1;
      r2 = (1 - a1) * r1 + a1 * r2;
      L[k] = l2 * 1.4;
      R[k] = r2 * 1.4;
    }
    // the beat cut before the last person
    const cut = turns.cut;
    if (cut) for (let k = Math.round(cut.from * SR); k < Math.min(n, Math.round(cut.to * SR)); k++) env[k] *= 0.04;
  }
  for (let k = 0; k < n; k++) {
    L[k] *= env[k];
    R[k] *= env[k];
  }
  if (o.show) {
    const root = o.webRoot ?? 'apps/web/public';
    const add = (buf: Float32Array[] | null, at: number, gain0: number) => {
      if (!buf) return;
      const gain = gain0 * FXV;
      const a0 = Math.round(at * SR);
      for (let k = 0; k < buf[0].length && a0 + k < n; k++)
        if (a0 + k >= 0) {
          L[a0 + k] += buf[0][k] * gain;
          R[a0 + k] += (buf[1] ?? buf[0])[k] * gain;
        }
    };
    const first = downbeatOf(mode.beat);
    const riser = sfx(root, CYPHER_SFX.riser[0]);
    if (riser) add(riser, first - Math.min(riser[0].length / SR, first - 0.1), 0.55);
    const horns = CYPHER_SFX.horn.map((p) => sfx(root, p));
    const crowds = CYPHER_SFX.crowd.map((p) => sfx(root, p));
    add(horns[0], first, 0.45);
    const cut = turns.cut;
    if (cut) {
      add(sfx(root, CYPHER_SFX.shocked[0]), cut.from + 0.05, 0.8);
      if (riser) add(riser, Math.max(cut.from, cut.to - riser[0].length / SR), 0.5);
      add(horns[1] ?? horns[0], cut.to, 0.5);
    }
    // cheer taps (a streak on the second one: the other horn on top)
    (o.show.cheersAt ?? []).forEach((t, i) => {
      add(horns[i % horns.length], t, 0.62);
      if (i % 2 === 1) add(horns[(i + 1) % horns.length], t + 0.12, 0.45);
      add(crowds[i % crowds.length], t + 0.05, 0.75);
    });
    // the end of the round: applause
    const last = turns[turns.length - 1];
    if (last) {
      add(sfx(root, CYPHER_SFX.applause[0]), last.end + 0.3, 0.85);
      add(horns[0], last.end + 0.35, 0.5);
    }
  }
  // the DJ scratch just before each hand-over: the recorded ones in turn (the app's table), ending before the voice
  const root0 = o.webRoot ?? 'apps/web/public';
  const scratches = CYPHER_SFX.scratch.map((p) => sfx(root0, p)).filter((x): x is Float32Array[] => !!x);
  turns.slice(1).forEach((turn, i) => {
    const sc = scratches[i % Math.max(1, scratches.length)];
    if (!sc) return;
    const dur = sc[0].length / SR;
    const at = Math.round((turn.start - Math.min(0.5, dur + 0.02)) * SR);
    for (let k = 0; k < sc[0].length && at + k < n; k++) if (at + k >= 0) {
      L[at + k] += sc[0][k] * FXV;
      R[at + k] += (sc[1] ?? sc[0])[k] * FXV;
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
        L[at + k] += segL[k];
        R[at + k] += segR[k];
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
  lastPeak.value = peak;
  return { L, R, turns, voices };
}
