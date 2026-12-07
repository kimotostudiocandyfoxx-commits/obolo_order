import { barSeconds, rootHz, type CypherMode } from './modes';
import { biquad, filter, type Stereo } from './dsp';

/**
 * The placeholder beats (until the client's own files arrive): short drum-and-bass loops synthesised in code, so
 * they are royalty-free and exactly the mode's BPM. Rendered once into a stereo buffer: the intro bars, then the loop
 * bars (the engine loops only the loop part). Pure (no DOM) — the same code renders the samples in Node.
 */

type Hit = { t: number; v: number };

function rnd(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
}

function addAt(dst: Float32Array, src: Float32Array, at: number, gain: number) {
  const n = Math.min(src.length, dst.length - at);
  for (let k = 0; k < n; k++) if (at + k >= 0) dst[at + k] += src[k] * gain;
}

function kick(sr: number, punch = 1): Float32Array {
  const n = Math.round(sr * 0.45);
  const y = new Float32Array(n);
  let ph = 0;
  for (let k = 0; k < n; k++) {
    const t = k / sr;
    const f = 45 + 110 * Math.exp(-t * 28 * punch);
    ph += (2 * Math.PI * f) / sr;
    y[k] = Math.sin(ph) * Math.exp(-t * 7) + (k < sr * 0.004 ? 0.5 * (1 - k / (sr * 0.004)) : 0);
  }
  return y;
}

function snare(sr: number, seed: number, tone = 190): Float32Array {
  const n = Math.round(sr * 0.25);
  const r = rnd(seed);
  const noise = new Float32Array(n);
  for (let k = 0; k < n; k++) noise[k] = r() * Math.exp((-k / sr) * 18);
  const bright = filter(noise, biquad('bandpass', sr, 3200, 0.7));
  const y = new Float32Array(n);
  for (let k = 0; k < n; k++) y[k] = bright[k] * 1.6 + Math.sin((2 * Math.PI * tone * k) / sr) * Math.exp((-k / sr) * 30) * 0.6;
  return y;
}

function hat(sr: number, seed: number, open = false): Float32Array {
  const n = Math.round(sr * (open ? 0.3 : 0.06));
  const r = rnd(seed);
  const y = new Float32Array(n);
  for (let k = 0; k < n; k++) y[k] = r() * Math.exp((-k / sr) * (open ? 9 : 70));
  return filter(y, biquad('highpass', sr, 7000, 0.7));
}

function clap(sr: number, seed: number): Float32Array {
  const n = Math.round(sr * 0.22);
  const r = rnd(seed);
  const y = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const t = k / sr;
    const burst = [0, 0.011, 0.022].some((b) => t >= b && t < b + 0.008) ? 1 : 0;
    y[k] = r() * (burst + Math.exp(-t * 16) * 0.6);
  }
  return filter(y, biquad('bandpass', sr, 1500, 0.8));
}

function tone(sr: number, hz: number, dur: number, kind: 'sine' | 'saw' | 'tri', o: { attack?: number; release?: number } = {}): Float32Array {
  const n = Math.round(sr * dur);
  const y = new Float32Array(n);
  const at = (o.attack ?? 0.005) * sr;
  const rl = (o.release ?? 0.08) * sr;
  for (let k = 0; k < n; k++) {
    const p = (hz * k) / sr;
    const ph = p - Math.floor(p);
    const v = kind === 'sine' ? Math.sin(2 * Math.PI * p) : kind === 'saw' ? 2 * ph - 1 : 1 - 4 * Math.abs(ph - 0.5);
    const env = Math.min(1, k / at, (n - k) / rl);
    y[k] = v * Math.max(0, env);
  }
  return y;
}

/** chord tones (semitones from the root) per bar, 4 bars */
const PROGRESSIONS: Record<CypherMode['synth'], number[][]> = {
  four: [[0, 3, 7], [-4, 0, 3], [-9, -5, -2], [-2, 2, 5]], // i – VI – III – VII (minor)
  boombap: [[0, 3, 7, 10], [0, 3, 7, 10], [5, 8, 12, 15], [3, 7, 10, 14]],
  emotrap: [[0, 3, 7], [-4, 0, 3], [-9, -5, -2], [-2, 2, 5]],
  lofi: [[0, 4, 7, 11], [-3, 0, 4, 7], [5, 9, 12, 16], [7, 11, 14, 17]], // Imaj7 – vi7 – IVmaj7 – V7
};

/** a mode's placeholder: intro bars + loop bars, stereo */
export function synthBeat(mode: CypherMode, sr: number): Stereo {
  const b = mode.beat;
  const bar = barSeconds(b);
  const beat = bar / b.beatsPerBar;
  const bars = b.introBars + b.loopBars;
  const len = Math.round(bar * bars * sr);
  const drums = new Float32Array(len);
  const music = new Float32Array(len);
  const at = (sec: number) => Math.round(sec * sr);
  const root = rootHz(b.key.root);
  const K = kick(sr, mode.synth === 'four' ? 1.2 : 1);
  const S = snare(sr, 7, mode.synth === 'lofi' ? 240 : 190);
  const C = clap(sr, 11);
  const HC = hat(sr, 3);
  const HO = hat(sr, 5, true);
  const prog = PROGRESSIONS[mode.synth];
  const swing = mode.synth === 'boombap' || mode.synth === 'lofi' ? 0.12 : 0;
  for (let bi = 0; bi < bars; bi++) {
    const t0 = bi * bar;
    const intro = bi < b.introBars;
    const kicks: Hit[] = [];
    const snares: Hit[] = [];
    const hats: Hit[] = [];
    switch (mode.synth) {
      case 'four':
        for (let q = 0; q < 4; q++) kicks.push({ t: q, v: 1 });
        snares.push({ t: 1, v: 0.8 }, { t: 3, v: 0.8 });
        for (let q = 0; q < 4; q++) hats.push({ t: q + 0.5, v: 0.5 });
        break;
      case 'boombap':
        kicks.push({ t: 0, v: 1 }, { t: 1.75, v: 0.7 }, { t: 2.5, v: 0.9 });
        snares.push({ t: 1, v: 1 }, { t: 3, v: 1 });
        for (let e = 0; e < 8; e++) hats.push({ t: e / 2, v: e % 2 ? 0.3 : 0.5 });
        break;
      case 'emotrap':
        // half-time: the snare on beat 3, rolling hats
        kicks.push({ t: 0, v: 1 }, { t: 1.5, v: 0.8 }, { t: 3.25, v: 0.6 });
        snares.push({ t: 2, v: 1 });
        for (let s = 0; s < 16; s++) hats.push({ t: s / 4, v: s % 4 === 0 ? 0.45 : 0.28 });
        if (bi % 2 === 1) for (let s = 0; s < 6; s++) hats.push({ t: 3.5 + s / 12, v: 0.25 });
        break;
      case 'lofi':
        kicks.push({ t: 0, v: 0.8 }, { t: 2.5, v: 0.6 });
        snares.push({ t: 1, v: 0.55 }, { t: 3, v: 0.55 });
        for (let e = 0; e < 8; e++) hats.push({ t: e / 2, v: 0.22 });
        break;
    }
    const pos = (h: Hit) => t0 + (h.t + (swing && (h.t * 2) % 2 === 1 ? swing : 0)) * beat;
    if (!intro) {
      for (const h of kicks) addAt(drums, K, at(pos(h)), 0.9 * h.v);
      for (const h of snares) addAt(drums, mode.synth === 'four' ? C : S, at(pos(h)), 0.5 * h.v);
    }
    for (const h of hats) addAt(drums, mode.synth === 'four' && h.t % 1 === 0.5 ? HO : HC, at(pos(h)), (intro ? 0.15 : 0.22) * h.v);
    // chords (pad) and bass, every bar, the intro too
    const chord = prog[bi % prog.length];
    for (const semi of chord) {
      const hz = root * Math.pow(2, semi / 12) * (mode.synth === 'emotrap' ? 2 : 1);
      const kind = mode.synth === 'four' ? 'saw' : mode.synth === 'emotrap' ? 'tri' : 'sine';
      const pad = tone(sr, hz, bar, kind, { attack: mode.synth === 'four' ? 0.01 : 0.15, release: 0.2 });
      addAt(music, pad, at(t0), 0.07);
    }
    if (!intro) {
      const bassHz = (root / 2) * Math.pow(2, chord[0] / 12);
      const steps = mode.synth === 'four' ? [0.5, 1.5, 2.5, 3.5] : mode.synth === 'emotrap' ? [0, 1.5] : [0, 2];
      const dur = mode.synth === 'emotrap' ? beat * 1.4 : beat * 0.9;
      for (const s of steps) addAt(music, tone(sr, bassHz, dur, 'sine', { release: 0.06 }), at(t0 + s * beat), 0.35);
    }
  }
  let m = mode.synth === 'four' ? filter(music, biquad('lowpass', sr, 2600, 0.9)) : filter(music, biquad('lowpass', sr, 1800, 0.7));
  if (mode.synth === 'lofi') {
    // vinyl crackle
    const r = rnd(99);
    for (let k = 0; k < len; k++) if (r() > 0.9993) m[k] += r() * 0.15;
    m = filter(m, biquad('lowpass', sr, 3800, 0.6));
  }
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  for (let k = 0; k < len; k++) {
    const d = drums[k];
    L[k] = d + m[k] * 1.05;
    R[k] = d + m[k] * 0.95;
  }
  // gentle bus limit
  let peak = 0;
  for (let k = 0; k < len; k++) peak = Math.max(peak, Math.abs(L[k]), Math.abs(R[k]));
  const g = peak > 0 ? 0.8 / peak : 1;
  for (let k = 0; k < len; k++) {
    L[k] *= g;
    R[k] *= g;
  }
  return [L, R];
}
