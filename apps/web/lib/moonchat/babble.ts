import { speakSeconds } from './mouth';
import { BATI_VOICE_ID, hashId } from './voice';

/**
 * Babble: the chat characters do not speak real (generated / cloned) voices — that costs money and sends text away. Instead, like Animal Crossing,
 * a short cute syllable-blip plays per mora while a line's text appears: unintelligible, expressive, per-character timbre and pitch. Free, on device.
 * Everything here is synthesized with WebAudio at play time (0 yen, no assets). The schedule (which blip when, which pitch) is PURE and tested;
 * the small WebAudio player at the bottom only renders a schedule. Spec: design/spec/moon-core/VOICE-READING.md ("Babble").
 */

export type Vowel = 0 | 1 | 2 | 3 | 4; // a i u e o

/** a character's babble voice: derived from the id (like lib/moonchat/voice.ts), or one of the hand-made presets */
export type BabbleProfile = {
  id: string;
  /** centre pitch in Hz of the 'a' blip */
  baseHz: number;
  /** how far the melody wanders, 1 = about an octave over the pentatonic notes */
  spread: number;
  /** triangle share of the body (the rest is sine): more = brighter */
  tri: number;
  /** level of the soft bell partial (an inharmonic overtone): more = sparkly */
  bell: number;
  /** signed slide inside each blip in semitones (positive = chirps up) */
  glide: number;
  /** blip length in seconds (40–70 ms) */
  len: number;
  /** vibrato rate (Hz) and depth (cents) */
  vibHz: number;
  vibCents: number;
  /** soft low-pass cutoff (Hz) and the strength (dB) of the formant-ish vowel peak */
  cutoff: number;
  formantDb: number;
  /** blip loudness before the master volume (kept low) */
  gain: number;
};

export type BabbleOptions = {
  /** 'normal' (about 8 blips/s at most on average, hard cap 12) or 'sparse' (about 5/s) */
  density?: 'normal' | 'sparse';
  /** how long the line takes to appear in seconds; default: the reveal pace (mouth.speakSeconds) */
  duration?: number;
  /** tiny "bubble appears" pop at the start of the line. OFF by default */
  bubblePop?: boolean;
  /** tiny sparkle (for a sticker) after the line. OFF by default */
  sparkle?: boolean;
};

export type Blip = {
  /** seconds from the line start */
  t: number;
  /** seconds */
  dur: number;
  /** start frequency in Hz; the blip slides `glide` semitones over its length */
  freq: number;
  glide: number;
  gain: number;
  tri: number;
  bell: number;
  /** 0..4 (a i u e o): where the formant-ish peak sits; -1 = none */
  vowel: number;
  vibHz: number;
  vibCents: number;
  cutoff: number;
  formantDb: number;
  /** which part of the line this is: 'mora' (babble), or an effect */
  kind: 'mora' | 'pop' | 'sparkle';
  /** the accent: q = rising end of a ？, e = ！, f = lifted sentence-final particle */
  accent?: 'q' | 'e' | 'f';
};

export type BabbleSchedule = { blips: Blip[]; duration: number; /** the seconds at which each character (code point) of the text appears */ charAt: number[]; /** how many characters could have been voiced before thinning */ voiced: number };

/* ------------------------------------------------------------------ profiles */

export type BabblePreset = { key: string; name: string; note: string; profile: BabbleProfile };

const P = (id: string, p: Omit<BabbleProfile, 'id'>): BabbleProfile => ({ id, ...p });
/** Bati: high, sparkly, bell-like, a little chirp up, quick */
export const BATI_BABBLE: BabbleProfile = P(BATI_VOICE_ID, { baseHz: 880, spread: 1, tri: 0.18, bell: 0.5, glide: 1.1, len: 0.05, vibHz: 6.5, vibCents: 14, cutoff: 5200, formantDb: 4, gain: 0.2 });
/** friends: soft-round mid, bright small high, calm lower */
export const FRIEND_MARU: BabbleProfile = P('maru', { baseHz: 523, spread: 0.9, tri: 0.1, bell: 0.08, glide: 0.3, len: 0.066, vibHz: 5, vibCents: 8, cutoff: 1900, formantDb: 6, gain: 0.26 });
export const FRIEND_KIRA: BabbleProfile = P('kira', { baseHz: 740, spread: 1.1, tri: 0.5, bell: 0.15, glide: 0.5, len: 0.044, vibHz: 7.5, vibCents: 6, cutoff: 3600, formantDb: 5, gain: 0.18 });
export const FRIEND_SHIZUKA: BabbleProfile = P('shizuka', { baseHz: 330, spread: 0.8, tri: 0.38, bell: 0, glide: -0.45, len: 0.07, vibHz: 4.2, vibCents: 10, cutoff: 1250, formantDb: 7, gain: 0.3 });

export const BABBLE_PRESETS: BabblePreset[] = [
  { key: 'bati', name: 'バティ', note: 'たかくて きらきら', profile: BATI_BABBLE },
  { key: 'maru', name: 'まる', note: 'やわらかい まんなか', profile: FRIEND_MARU },
  { key: 'kira', name: 'きら', note: 'ちいさくて あかるい', profile: FRIEND_KIRA },
  { key: 'shizuka', name: 'しずか', note: 'おちついた ひくめ', profile: FRIEND_SHIZUKA },
];

const FRIEND_BASES = [FRIEND_MARU, FRIEND_KIRA, FRIEND_SHIZUKA];
/** a friend's babble voice from the id: always the same; one of the friend presets, detuned a little (±1.5 semitones) so friends differ from each other */
export function babbleProfileFor(id: string): BabbleProfile {
  if (id === BATI_VOICE_ID) return { ...BATI_BABBLE };
  const h = hashId(id);
  const base = FRIEND_BASES[h % FRIEND_BASES.length];
  const det = (((h >>> 8) % 1000) / 999 - 0.5) * 3;
  return { ...base, id, baseHz: Math.round(base.baseHz * 2 ** (det / 12) * 10) / 10 };
}

/* ------------------------------------------------------------------ text -> events */

// hiragana rows by vowel (a i u e o); a space = no such kana
const ROWS = ['あいうえお', 'かきくけこ', 'がぎぐげご', 'さしすせそ', 'ざじずぜぞ', 'たちつてと', 'だぢづでど', 'なにぬねの', 'はひふへほ', 'ばびぶべぼ', 'ぱぴぷぺぽ', 'まみむめも', 'や ゆ よ', 'らりるれろ', 'わ   を', 'ぁぃぅぇぉ'];
const KANA = new Map<string, { vowel: Vowel; row: number }>();
ROWS.forEach((r, row) => [...r].forEach((c, v) => { if (c !== ' ') KANA.set(c, { vowel: v as Vowel, row }); }));
KANA.set('ゔ', { vowel: 2, row: 2 });
/** the five notes of a major pentatonic (C D E G A) assigned to the vowels: a=C, i=E, u=D, e=G, o=A, in semitones above the base */
const VOWEL_SEMI = [0, 4, 2, 7, 9];
const SMALL = new Set([...'ゃゅょゎ']); // fold into the mora before
const SMALL_VOWEL: Record<string, Vowel> = { ゃ: 0, ゅ: 2, ょ: 4, ゎ: 0 };
const PAUSE_SHORT = new Set([...'、，,・…‥']);
const PAUSE_END = new Set([...'。．.！？!?']);
const SILENT = new Set([...'♪♫♬♡♥☆★〜~*「」『』（）()[]{}"\'“”‘’']);
const FINAL = new Set([...'ねよわなぞぜさ']);
const SHARP_ROWS = new Set([1, 5, 10, 3]); // k t p s: a little crisper and louder

const toHira = (c: string): string => { const x = c.codePointAt(0)!; return x >= 0x30a1 && x <= 0x30f6 ? String.fromCodePoint(x - 0x60) : c; };

type Ev =
  | { k: 'mora'; i: number; w: number; vowel: Vowel; row: number; n: boolean; long: number; accent?: 'q' | 'e' | 'f'; sentence: number }
  | { k: 'pause'; i: number; w: number };

const W_COMMA = 1.6, W_END = 2.4, W_SPACE = 0.5, W_SMALLTSU = 0.5, W_SILENT = 0.3;

function toEvents(chars: string[]): Ev[] {
  const ev: Ev[] = [];
  let sentence = 0;
  let lastMora: (Ev & { k: 'mora' }) | null = null;
  const lift = (a: 'q' | 'e' | 'f') => {
    if (!lastMora) return;
    const rank = { f: 1, e: 2, q: 3 } as const;
    if (!lastMora.accent || rank[a] > rank[lastMora.accent]) lastMora.accent = a;
  };
  chars.forEach((raw, i) => {
    const c = toHira(raw);
    if (/\s/.test(c)) { ev.push({ k: 'pause', i, w: W_SPACE }); return; }
    if (PAUSE_END.has(c)) {
      ev.push({ k: 'pause', i, w: W_END });
      if (c === '？' || c === '?') lift('q'); else if (c === '！' || c === '!') lift('e');
      return;
    }
    if (PAUSE_SHORT.has(c)) { ev.push({ k: 'pause', i, w: W_COMMA }); return; }
    if (SILENT.has(c)) { ev.push({ k: 'pause', i, w: W_SILENT }); return; }
    if (c === 'っ') { ev.push({ k: 'pause', i, w: W_SMALLTSU }); return; }
    if (c === 'ー') { if (lastMora) lastMora.long = 1; ev.push({ k: 'pause', i, w: 0.8 }); return; }
    if (SMALL.has(c)) { if (lastMora) lastMora.vowel = SMALL_VOWEL[c]; ev.push({ k: 'pause', i, w: 0.35 }); return; }
    let m: Ev & { k: 'mora' };
    const kana = KANA.get(c);
    if (kana) m = { k: 'mora', i, w: 1, vowel: kana.vowel, row: kana.row, n: false, long: 0, sentence };
    else if (c === 'ん') m = { k: 'mora', i, w: 1, vowel: 2, row: 7, n: true, long: 0, sentence };
    else if (/[aeiou]/i.test(c)) m = { k: 'mora', i, w: 1, vowel: ('aiueo'.indexOf(c.toLowerCase())) as Vowel, row: 0, n: false, long: 0, sentence };
    else if (/[\p{L}\p{N}]/u.test(c)) m = { k: 'mora', i, w: 1, vowel: ((c.codePointAt(0)! % 5) as Vowel), row: c.codePointAt(0)! % 16, n: false, long: 0, sentence };
    else { ev.push({ k: 'pause', i, w: W_SILENT }); return; }
    // a sentence-final particle (ね よ わ ...) lifts a little: when the next voiced thing is a sentence mark or the end
    if (FINAL.has(c)) {
      let j = i + 1; while (j < chars.length && (/\s/.test(chars[j]) || SILENT.has(chars[j]))) j++;
      if (j >= chars.length || PAUSE_END.has(chars[j])) m.accent = 'f';
    }
    ev.push(m); lastMora = m;
  });
  // sentence numbers: a mark ends a sentence
  let s = 0; let afterMark = false;
  for (const e of ev) {
    if (e.k === 'mora') { if (afterMark) { s++; afterMark = false; } e.sentence = s; }
    else if (PAUSE_END.has(chars[e.i])) afterMark = true;
  }
  void sentence;
  return ev;
}

/* ------------------------------------------------------------------ schedule */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const fin = (v: number, d: number) => (Number.isFinite(v) ? v : d);
const hz = (base: number, semis: number) => clamp(fin(base, 440) * 2 ** (clamp(fin(semis, 0), -14, 26) / 12), 110, 4200);

/** hard cap, blips per second */
export const MAX_BLIPS_PER_SEC = 12;
const TARGET_RATE = { normal: 8, sparse: 5 } as const;

/**
 * The blip schedule of a line: one blip per mora (kana / kanji / letter), on the reveal pace, with pauses at commas / stops / spaces, a rising end
 * after 「？」, a stronger higher end after 「！」, a little lift on sentence-final ね・よ…; pitch walks over a pentatonic scale chosen by each
 * character's vowel, with a gentle arch per sentence and a tiny deterministic jitter. Thinned to stay pleasant (see TARGET_RATE, MAX_BLIPS_PER_SEC).
 * Same text + profile + options always give the same schedule.
 */
export function babbleSchedule(text: string, profile: BabbleProfile, opts: BabbleOptions = {}): BabbleSchedule {
  const chars = [...text];
  const duration = clamp(fin(opts.duration ?? speakSeconds(text), 0.45), 0.2, 12);
  const ev = toEvents(chars);
  const totalW = ev.reduce((a, e) => a + e.w, 0) || 1;
  const unit = duration / totalW;
  const start: number[] = []; // by event
  let acc = 0; for (const e of ev) { start.push(acc * unit); acc += e.w; }
  const charAt = chars.map(() => 0);
  ev.forEach((e, k) => { charAt[e.i] = start[k]; });

  const moras = ev.map((e, k) => ({ e, t: start[k] })).filter((x): x is { e: Ev & { k: 'mora' }; t: number } => x.e.k === 'mora');
  const voiced = moras.length;

  // thin: keep accents; otherwise keep a fraction so the average rate stays near the target, then enforce the hard minimum gap
  const target = TARGET_RATE[opts.density ?? 'normal'];
  const rate = voiced / duration;
  const keepFrac = rate > target ? target / rate : 1;
  let credit = 0;
  let kept = moras.filter((m, idx) => {
    if (m.e.accent || idx === moras.length - 1) return true;
    credit += keepFrac; if (credit >= 1) { credit -= 1; return true; }
    return false;
  });
  const minGap = 1 / MAX_BLIPS_PER_SEC;
  const out: typeof kept = [];
  for (const m of kept) {
    const prev = out[out.length - 1];
    if (prev && m.t - prev.t < minGap) { if (m.e.accent && !prev.e.accent) out[out.length - 1] = m; continue; }
    out.push(m);
  }
  kept = out;

  const seed = hashId(`${profile.id}|${text}`);
  const jit = (n: number) => ((Math.imul(seed ^ Math.imul(n + 1, 0x9e3779b1), 2246822519) >>> 0) % 1000) / 999 - 0.5;
  // per-sentence position of each kept mora, for the arch
  const bySentence = new Map<number, number>();
  kept.forEach((m) => bySentence.set(m.e.sentence, (bySentence.get(m.e.sentence) ?? 0) + 1));
  const seen = new Map<number, number>();

  const blips: Blip[] = kept.map((m, n) => {
    const e = m.e;
    const cnt = bySentence.get(e.sentence) ?? 1;
    const idx = seen.get(e.sentence) ?? 0; seen.set(e.sentence, idx + 1);
    const pos = cnt > 1 ? idx / (cnt - 1) : 0.5;
    const arch = 1.1 * Math.sin(Math.PI * pos) - 1.0 * pos;
    let semis = (e.n ? VOWEL_SEMI[2] - 7 : VOWEL_SEMI[e.vowel]) * profile.spread + arch * profile.spread + jit(n) * 0.3;
    let glide = profile.glide;
    let gain = profile.gain * (SHARP_ROWS.has(e.row) ? 1 : 0.88) * (e.n ? 0.75 : 1) * (0.92 + 0.16 * (jit(n + 977) + 0.5));
    let dur = clamp(profile.len, 0.04, 0.07) * (e.long ? 1.4 : 1) * (SHARP_ROWS.has(e.row) ? 0.92 : 1);
    const nextAccented = kept[n + 1]?.e.accent === 'q' && kept[n + 1].e.sentence === e.sentence;
    if (nextAccented) semis += 0.8; // a small step up into a question's end
    if (e.accent === 'q') { semis = Math.max(semis, 6 * profile.spread) + 3; glide += 5; dur *= 1.45; gain *= 1.08; }
    else if (e.accent === 'e') { semis = Math.max(semis, 3 * profile.spread) + 2; glide += 1; dur *= 1.2; gain *= 1.28; }
    else if (e.accent === 'f') { semis += 1.2; glide += 2; dur *= 1.15; }
    return {
      t: round(m.t, 4), dur: round(clamp(dur, 0.035, 0.11), 4), freq: round(hz(profile.baseHz, semis), 2), glide: round(clamp(glide, -6, 9), 3), gain: round(clamp(gain, 0.01, 0.6), 4),
      tri: clamp(profile.tri, 0, 1), bell: clamp(profile.bell, 0, 1), vowel: e.n ? 2 : e.vowel, vibHz: profile.vibHz, vibCents: profile.vibCents,
      cutoff: profile.cutoff, formantDb: profile.formantDb, kind: 'mora', accent: e.accent,
    };
  });

  if (opts.bubblePop) blips.unshift(...popBlips(0));
  if (opts.sparkle) blips.push(...sparkleBlips(duration + 0.12));
  blips.sort((a, b) => a.t - b.t);
  return { blips, duration, charAt, voiced };
}

const round = (v: number, d: number) => { const p = 10 ** d; return Math.round(v * p) / p; };

/* ------------------------------------------------------------------ tiny effect sounds (OFF by default) */

const fx = (o: Partial<Blip> & Pick<Blip, 't' | 'dur' | 'freq' | 'kind'>): Blip => ({ glide: 0, gain: 0.12, tri: 0, bell: 0, vowel: -1, vibHz: 0, vibCents: 0, cutoff: 6000, formantDb: 0, ...o });
/** a very small soft "bubble appears" pop: a quick round upward blip, quiet */
export const popBlips = (t: number): Blip[] => [fx({ t, dur: 0.07, freq: 380, glide: 8, gain: 0.14, kind: 'pop', cutoff: 2600 })];
/** a tiny sparkle for a sticker: three very short high notes going up */
export const sparkleBlips = (t: number): Blip[] => [2093, 2637, 3136].map((f, i) => fx({ t: t + i * 0.055, dur: 0.06, freq: f, gain: 0.07, bell: 0.35, kind: 'sparkle' }));

/* ------------------------------------------------------------------ conversation */

export type BabbleTurn = { who: string; text: string };
/** a conversation of alternating lines: each line starts after the previous one has finished plus a short natural gap (like reveal.ts) */
export function conversationPlan(turns: readonly BabbleTurn[], resolve: (who: string) => BabbleProfile, opts: BabbleOptions = {}, gap = 0.45): { who: string; text: string; start: number; schedule: BabbleSchedule }[] {
  let t = 0;
  return turns.map((u) => {
    const schedule = babbleSchedule(u.text, resolve(u.who), opts);
    const row = { who: u.who, text: u.text, start: t, schedule };
    t += schedule.duration + gap;
    return row;
  });
}

/* ------------------------------------------------------------------ WebAudio player (thin: only renders a schedule) */

type Ctx = AudioContext;
export type BabblePlayer = {
  /** call from a tap: creates / resumes the AudioContext (iOS needs a user gesture); resolves to whether sound can play */
  unlock: () => Promise<boolean>;
  /** play a line now (or `delay` seconds from now); returns a stop function */
  play: (text: string, profile: BabbleProfile, opts?: BabbleOptions & { delay?: number }) => { duration: number; schedule: BabbleSchedule; stop: () => void };
  /** play ready-made blips (an effect) */
  playBlips: (blips: Blip[], delay?: number) => () => void;
  setVolume: (v: number) => void;
  stopAll: () => void;
  /** the AudioContext state ('none' until the first unlock) */
  state: () => AudioContextState | 'none';
};

/** counters for the ?babbledebug=1 status (what the owner can read on the iPad) */
export const babbleDebug = { lastText: '', lines: 0, blips: 0, oscStarted: 0, unlockCalls: 0, lastUnlock: '' };

export function createBabblePlayer(volume = 0.6): BabblePlayer {
  let ctx: Ctx | null = null;
  let master: GainNode | null = null;
  let vol = clamp(volume, 0, 1);
  const stops = new Set<() => void>();

  const ensure = (): Ctx | null => {
    if (ctx) return ctx;
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); // a soft limiter: layered blips never clip
    comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.12;
    master = ctx.createGain(); master.gain.value = vol * vol; // a perceptual curve
    master.connect(comp); comp.connect(ctx.destination);
    return ctx;
  };

  const render = (c: Ctx, b: Blip, at: number): (() => void) => {
    const attack = Math.min(0.012, b.dur * 0.3); // soft, click-free
    const end = at + b.dur;
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, at);
    out.gain.linearRampToValueAtTime(b.gain, at + attack);
    out.gain.setTargetAtTime(0.0001, at + attack + b.dur * 0.25, b.dur * 0.22);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = b.cutoff; lp.Q.value = 0.5;
    let head: AudioNode = lp;
    lp.connect(out);
    if (b.vowel >= 0 && b.formantDb > 0) { // formant-ish vowel colour: one soft peak (a: low, i: high)
      const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = [900, 2300, 1100, 1900, 1300][b.vowel]; pk.Q.value = 1.1; pk.gain.value = b.formantDb;
      pk.connect(lp); head = pk;
    }
    const end2 = b.freq * 2 ** (b.glide / 12);
    const oscs: OscillatorNode[] = [];
    const part = (type: OscillatorType, mul: number, level: number) => {
      if (level <= 0.001) return;
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(b.freq * mul, at);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, end2 * mul), end);
      const g = c.createGain(); g.gain.value = level;
      o.connect(g); g.connect(head);
      if (b.vibCents > 0 && b.vibHz > 0) {
        const l = c.createOscillator(); l.frequency.value = b.vibHz; const lg = c.createGain(); lg.gain.value = b.vibCents;
        l.connect(lg); lg.connect(o.detune); l.start(at); l.stop(end + 0.05); oscs.push(l);
      }
      o.start(at); o.stop(end + 0.05); oscs.push(o); babbleDebug.oscStarted++;
    };
    part('sine', 1, 1 - b.tri);
    part('triangle', 1, b.tri);
    part('sine', 2.76, b.bell * 0.5); // bell-like inharmonic overtone
    out.connect(master!);
    return () => { // a stop fades out in ~20 ms (no click)
      try { const now = c.currentTime; out.gain.cancelScheduledValues(now); out.gain.setTargetAtTime(0.0001, now, 0.008); oscs.forEach((o) => o.stop(now + 0.06)); } catch { /* already stopped */ }
    };
  };

  const playBlips = (blips: readonly Blip[], delay = 0): (() => void) => {
    const c = ensure(); if (!c || !master) return () => {};
    const t0 = c.currentTime + 0.03 + Math.max(0, delay);
    babbleDebug.blips += blips.length;
    const killers = blips.map((b) => render(c, b, t0 + b.t));
    const stop = () => { killers.forEach((k) => k()); stops.delete(stop); };
    stops.add(stop);
    const last = blips.reduce((a, b) => Math.max(a, b.t + b.dur), 0);
    setTimeout(() => stops.delete(stop), (last + delay + 0.4) * 1000);
    return stop;
  };

  return {
    /**
     * MUST run synchronously inside a tap handler (iOS): create the context, ask for resume() right away (no await before it), queue a silent tick in
     * the same gesture. Every call asks again (a resume() asked outside a real gesture stays pending on iOS, so it must never be reused). Resolves true
     * once the context is running, or false after 0.7 s.
     */
    unlock() {
      babbleDebug.unlockCalls++;
      const c = ensure(); if (!c) { babbleDebug.lastUnlock = 'no AudioContext'; return Promise.resolve(false); }
      let p: Promise<void> | null = null;
      try {
        // iOS: let the page's sound play even with the ring/silent switch on (Safari 16.4+), where supported
        const nav = navigator as Navigator & { audioSession?: { type: string } };
        if (nav.audioSession) nav.audioSession.type = 'playback';
      } catch { /* ignore */ }
      try { if (c.state !== 'running') p = c.resume(); } catch { /* ignore */ }
      try { const b = c.createBuffer(1, 1, 22050); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } catch { /* ignore */ }
      if (!p) { babbleDebug.lastUnlock = c.state; return Promise.resolve(c.state === 'running'); }
      return Promise.race([p.then(() => c.state === 'running').catch(() => false), new Promise<boolean>((r) => setTimeout(() => r(c.state === 'running'), 700))]).then((ok) => { babbleDebug.lastUnlock = c.state; return ok; });
    },
    state() { return ctx ? ctx.state : 'none'; },
    play(text, profile, opts = {}) {
      const schedule = babbleSchedule(text, profile, opts);
      babbleDebug.lines++; babbleDebug.lastText = text;
      const stop = playBlips(schedule.blips, opts.delay ?? 0);
      return { duration: schedule.duration, schedule, stop };
    },
    playBlips,
    setVolume(v) { vol = clamp(fin(v, 0.6), 0, 1); if (master && ctx) master.gain.setTargetAtTime(vol * vol, ctx.currentTime, 0.02); },
    stopAll() { [...stops].forEach((s) => s()); },
  };
}
