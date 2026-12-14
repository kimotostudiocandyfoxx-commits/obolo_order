import { type Mora, type Vowel, toMorae } from './kana';

/**
 * Voice bank synth (client 2026-12-14): a chat line read aloud in the member's own voice, on the device, at ¥0 a
 * message. The bank is one small audio file with every Japanese mora cut out of the member's voice (made once — see
 * design/style-ac/voice/voicebank.md) plus an index. Here the morae are laid one after another with short
 * crossfades, a phrase melody (falling statements, rising questions), a little per-mora pitch and time variation and
 * a world-style chain (a formant lift, soft shimmer reverb) that keeps it charming and hides the joins.
 * Two styles: 'clear' (close to real words) and 'cute' (fast, high, sing-song). Every mora also comes out as a timed
 * event (with its vowel) so the lip-sync can follow.
 */
export type Style = 'clear' | 'cute';
export type Unit = { s: number; d: number; src: 'c' | 'f' };
export type BankIndex = { id: string; label: string; audio: string; sr: number; units: Record<string, Unit[]>; bytes?: number };
export type Bank = BankIndex & { buffer: AudioBuffer };
export type SynthEvent = { t: number; d: number; mora: string; vowel: Vowel | 'rest'; unit?: Unit; rate: number; gain: number };
export type Plan = { events: SynthEvent[]; total: number };

export async function loadBank(ctx: BaseAudioContext, indexUrl: string): Promise<Bank> {
  const idx = (await (await fetch(indexUrl)).json()) as BankIndex;
  const url = new URL(idx.audio, new URL(indexUrl, typeof location === 'undefined' ? 'http://x/' : location.href)).toString();
  const buf = await (await fetch(url)).arrayBuffer();
  const buffer = await ctx.decodeAudioData(buf);
  return { ...idx, buffer, bytes: buf.byteLength };
}

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const VOWEL_MORA: Record<Vowel, string> = { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お', n: 'ん' };
const ST = (s: number) => Math.pow(2, s / 12);

export const STYLE = {
  clear: { speed: 1.12, base: 0, jitter: 0.35, minStep: 0.085, maxStep: 0.14, decl: 2.2, prefer: 'c' as const, wet: 0.1, formant: 2.5 },
  cute: { speed: 1, base: 3.5, jitter: 1.8, minStep: 0.066, maxStep: 0.074, decl: 1.2, prefer: 'f' as const, wet: 0.17, formant: 4.5 },
};

/** the morae laid out in time: start, length, pitch (as a playback rate), level */
export function plan(bank: Pick<BankIndex, 'units'>, input: string | Mora[], style: Style, seed = 1): Plan {
  const S = STYLE[style];
  const r = rng(seed);
  const ms = typeof input === 'string' ? toMorae(input) : input;
  const events: SynthEvent[] = [];
  let t = 0.03;
  // phrases: runs of morae between pauses, for the melody
  let phrase: number[] = [];
  const closePhrase = (end?: 'statement' | 'question' | 'exclaim') => {
    const n = phrase.length;
    phrase.forEach((ei, i) => {
      const e = events[ei];
      let semis = S.base + 0.8 - S.decl * (n > 1 ? i / (n - 1) : 0) + (i === 0 ? 0.5 : 0);
      if (end === 'question' && i >= n - 2) semis += i === n - 1 ? 4.2 : 2;
      if (end === 'exclaim' && i === n - 1) { semis += 1.6; e.gain *= 1.2; }
      if (end === 'statement' && i === n - 1) e.gain *= 0.85;
      semis += (r() * 2 - 1) * S.jitter;
      e.rate = ST(semis);
    });
    phrase = [];
  };
  let lastVowel: Vowel = 'a';
  for (const m of ms) {
    if (m.k === 'pause') {
      closePhrase(m.end);
      events.push({ t, d: m.ms / 1000, mora: '', vowel: 'rest', rate: 1, gain: 0 });
      t += (m.ms / 1000) * (style === 'cute' ? 0.7 : 1);
      continue;
    }
    if (m.k === 'stop') {
      events.push({ t, d: 0.05, mora: 'っ', vowel: 'rest', rate: 1, gain: 0 });
      t += style === 'cute' ? 0.035 : 0.06;
      continue;
    }
    const key = m.k === 'long' ? VOWEL_MORA[lastVowel] : m.m;
    const vowel: Vowel = m.k === 'long' ? lastVowel : m.vowel;
    const list = bank.units[key] ?? bank.units[key[0]] ?? bank.units[VOWEL_MORA[vowel]] ?? [];
    if (!list.length) continue;
    const pref = list.filter((u) => u.src === S.prefer);
    const pool = pref.length ? pref : list;
    const unit = pool[Math.floor(r() * pool.length)];
    const natural = unit.d / S.speed;
    let step = Math.min(S.maxStep, Math.max(S.minStep, natural * 0.86));
    if (m.k === 'long') step *= 1.15;
    step *= 1 + (r() * 2 - 1) * (style === 'cute' ? 0.12 : 0.06);
    phrase.push(events.length);
    events.push({ t, d: step, mora: key, vowel, unit, rate: 1, gain: m.k === 'long' ? 0.75 : 1 });
    t += step;
    lastVowel = vowel;
  }
  closePhrase();
  return { events, total: t + 0.25 };
}

const impulse = (ctx: BaseAudioContext, secs: number) => {
  const len = Math.floor(ctx.sampleRate * secs);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  const r = rng(7);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const x = i / len;
      // a soft room with a faint high shimmer
      d[i] = (r() * 2 - 1) * Math.pow(1 - x, 3) * (0.6 + 0.4 * Math.sin(i * 0.002 + ch));
    }
  }
  return b;
};

/** schedule a plan on a context (live or offline); returns the time it ends */
export function render(ctx: BaseAudioContext, bank: Bank, p: Plan, style: Style, dest: AudioNode = ctx.destination, when = 0): number {
  const S = STYLE[style];
  const bus = ctx.createGain();
  bus.gain.value = 0.9;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 90;
  const formant = ctx.createBiquadFilter();
  formant.type = 'peaking';
  formant.frequency.value = style === 'cute' ? 3000 : 2500;
  formant.Q.value = 1.1;
  formant.gain.value = S.formant;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.ratio.value = 4;
  comp.attack.value = 0.002;
  // headroom after the compressor (round 1 peaked at 0 dBFS with a few clicks on the high 'cute' takes)
  const out = ctx.createGain();
  out.gain.value = 0.72;
  out.connect(dest);
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx, style === 'cute' ? 0.7 : 0.5);
  const wet = ctx.createGain();
  wet.gain.value = S.wet;
  bus.connect(hp).connect(formant).connect(comp).connect(out);
  comp.connect(verb).connect(wet).connect(out);
  const X = 0.022; // crossfade
  for (const e of p.events) {
    if (!e.unit || e.gain <= 0) continue;
    const src = ctx.createBufferSource();
    src.buffer = bank.buffer;
    src.playbackRate.value = e.rate;
    const g = ctx.createGain();
    const t0 = when + e.t;
    const len = Math.min(e.unit.d / e.rate, e.d + X);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(e.gain, t0 + 0.006);
    g.gain.setValueAtTime(e.gain, Math.max(t0 + 0.007, t0 + len - X));
    g.gain.linearRampToValueAtTime(0, t0 + len);
    src.connect(g).connect(bus);
    src.start(t0, e.unit.s, len * e.rate + 0.005);
  }
  return when + p.total;
}

/** the line rendered to a buffer (for samples and tests) */
export async function renderOffline(bank: Bank, text: string, style: Style, seed = 1): Promise<{ buffer: AudioBuffer; plan: Plan }> {
  const p = plan(bank, text, style, seed);
  const ctx = new OfflineAudioContext(1, Math.ceil((p.total + 0.6) * 44100), 44100);
  render(ctx, bank, p, style);
  return { buffer: await ctx.startRendering(), plan: p };
}

export function wav(buf: AudioBuffer): ArrayBuffer {
  const d = buf.getChannelData(0);
  const out = new DataView(new ArrayBuffer(44 + d.length * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + d.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * 2, true);
  out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 0x7fff, true);
  return out.buffer;
}
