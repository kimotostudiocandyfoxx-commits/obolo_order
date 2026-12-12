/**
 * client 2026-12-12 (chat style lab, /lab/chat-style) — the talk sound for the AC personas: instead of the old
 * character blips, each spoken character rings a clear note and the line becomes a little melody. The notes come from
 * a major pentatonic scale, so any text sounds musical; each persona type has its own instrument (the bard a lute,
 * the priestess bells, the star navigator a music box…) and its own key. Everything is synthesised with Web Audio —
 * no samples, nothing to license, no cost. Soft and short so a long chat never tires; it follows the talks' mute.
 *
 * The note plan (`melodyOf`) is pure and deterministic (the same line always sings the same tune); `playMelody`
 * schedules it on a live or an offline AudioContext (the lab renders the demo's sound offline for its recording).
 */

export type Timbre = 'harp' | 'bells' | 'musicbox' | 'lute' | 'celesta' | 'glass' | 'chime' | 'flute';
export const TIMBRES: readonly Timbre[] = ['harp', 'bells', 'musicbox', 'lute', 'celesta', 'glass', 'chime', 'flute'];

/** the persona types (the 8 AC personas) and their instruments */
export const PERSONA_TIMBRE: Record<string, Timbre> = {
  oracle: 'bells', // 光の神官
  street: 'harp', // ストリートの旅人
  navigator: 'musicbox', // 星の航海士
  battlemage: 'chime', // 戦いの魔法使い
  alchemist: 'glass', // 錬金術師
  archmage: 'celesta', // 大魔導士
  monk: 'flute', // 月の修道士
  bard: 'lute', // 月の吟遊詩人
};

const hash = (s: string) => [...s].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7);

/** a persona's instrument: its type when known, else one picked from its id */
export function timbreOf(personaType: string | null | undefined, id: string): Timbre {
  return (personaType && PERSONA_TIMBRE[personaType]) || TIMBRES[hash(id) % TIMBRES.length];
}

/** the persona's key (a MIDI root note around C5–A5), so two speakers in a row never sing in the same key */
export function rootOf(id: string): number {
  return 72 + [0, 2, 4, 5, 7, 9][hash(id) % 6];
}

const PENTA = [0, 2, 4, 7, 9];
/** a scale step (any integer) → semitones above the root */
export function stepToSemi(step: number): number {
  const oct = Math.floor(step / 5);
  return oct * 12 + PENTA[((step % 5) + 5) % 5];
}

export type Note = { t: number; midi: number; vel: number; dur: number };

/** characters that ring a note (not spaces, punctuation or small kana) */
const SILENT = /[\s、。,.!！?？…‥・「」『』（）()〜~ーっッゃゅょャュョぁぃぅぇぉァィゥェォ♪☆★]/;

/**
 * The tune of one line: one note per two ringing characters (the reveal runs at `msPerChar`), moving by small steps
 * so it sounds like a phrase; a comma rests, the end lands on the root (or rises for a question). A "!" makes the
 * last notes louder and a laugh (笑 / w) adds a quick sparkle up.
 */
export function melodyOf(text: string, id: string, msPerChar = 55): Note[] {
  const root = rootOf(id);
  const chars = [...(text ?? '')];
  const notes: Note[] = [];
  let step = 2;
  let ring = 0;
  const seed = hash(id + text);
  chars.forEach((ch, i) => {
    if (SILENT.test(ch)) {
      if (/[、,]/.test(ch)) step = 2; // a comma: back home
      return;
    }
    ring++;
    if (ring % 2 === 0) return;
    const r = (seed + ch.charCodeAt(0) * 7 + i * 13) % 7;
    step += [-2, -1, -1, 0, 1, 1, 2][r];
    step = Math.max(-1, Math.min(7, step));
    notes.push({ t: (i * msPerChar) / 1000, midi: root + stepToSemi(step), vel: 0.55 + ((seed >> (i % 8)) & 3) * 0.08, dur: 0.18 });
  });
  if (!notes.length) return notes;
  const end = (chars.length * msPerChar) / 1000;
  const question = /[?？]\s*$/.test(text);
  const bang = /[!！]/.test(text);
  // the cadence: home (or up a step for a question), a little longer
  notes.push({ t: end, midi: root + stepToSemi(question ? 4 : bang ? 5 : 0), vel: bang ? 0.85 : 0.6, dur: 0.5 });
  if (bang) for (const n of notes.slice(-3)) n.vel = Math.min(1, n.vel + 0.2);
  if (/笑|ｗ|w{2,}|ww/.test(text)) [7, 9, 12].forEach((s, k) => notes.push({ t: end + 0.08 * (k + 1), midi: root + s, vel: 0.4, dur: 0.15 }));
  return notes;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

type Partial = { mul: number; amp: number; type?: OscillatorType };
const VOICE: Record<Timbre, { partials: Partial[]; attack: number; decay: number; oct: number; filter?: number; vibrato?: number }> = {
  harp: { partials: [{ mul: 1, amp: 1, type: 'triangle' }, { mul: 2, amp: 0.25 }], attack: 0.004, decay: 0.9, oct: 0 },
  bells: { partials: [{ mul: 1, amp: 1 }, { mul: 2.76, amp: 0.45 }, { mul: 5.4, amp: 0.2 }, { mul: 8.93, amp: 0.08 }], attack: 0.002, decay: 1.6, oct: 0 },
  musicbox: { partials: [{ mul: 1, amp: 1 }, { mul: 4, amp: 0.3 }, { mul: 10, amp: 0.06 }], attack: 0.002, decay: 0.7, oct: 12 },
  lute: { partials: [{ mul: 1, amp: 0.9, type: 'sawtooth' }, { mul: 2, amp: 0.2, type: 'triangle' }], attack: 0.004, decay: 0.6, oct: -12, filter: 1800 },
  celesta: { partials: [{ mul: 1, amp: 1 }, { mul: 4, amp: 0.22 }], attack: 0.003, decay: 1.0, oct: 12 },
  glass: { partials: [{ mul: 1, amp: 1 }, { mul: 1.003, amp: 0.7 }, { mul: 3, amp: 0.12 }], attack: 0.04, decay: 1.2, oct: 0 },
  chime: { partials: [{ mul: 1, amp: 1 }, { mul: 2.4, amp: 0.4 }, { mul: 6.2, amp: 0.15 }], attack: 0.002, decay: 1.2, oct: 0 },
  flute: { partials: [{ mul: 1, amp: 1 }, { mul: 2, amp: 0.12 }], attack: 0.035, decay: 0.5, oct: 0, vibrato: 5 },
};

const irCache: WeakMap<BaseAudioContext, AudioBuffer> = new WeakMap();
/** a soft synthetic hall (1.4 s of decaying noise) so the notes shimmer */
function hall(c: BaseAudioContext): AudioBuffer {
  const got = irCache.get(c);
  if (got) return got;
  const len = Math.floor(c.sampleRate * 1.4);
  const b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let s = 12345 + ch;
    for (let i = 0; i < len; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      d[i] = ((s / 0x7fffffff) * 2 - 1) * (1 - i / len) ** 3;
    }
  }
  irCache.set(c, b);
  return b;
}

/** a bus for the melodies: dry + a little hall, soft overall (volume ≈ 0.16 peak per note) */
export function melodyBus(c: BaseAudioContext, dest: AudioNode, volume = 1): AudioNode {
  const input = c.createGain();
  input.gain.value = 0.16 * volume;
  const dry = c.createGain();
  dry.gain.value = 0.8;
  const wet = c.createGain();
  wet.gain.value = 0.35;
  const verb = c.createConvolver();
  verb.buffer = hall(c);
  input.connect(dry).connect(dest);
  input.connect(verb).connect(wet).connect(dest);
  return input;
}

/** schedule one tune on `bus` from time `t0` (seconds on the context's clock) */
export function playMelody(c: BaseAudioContext, bus: AudioNode, notes: Note[], timbre: Timbre, t0: number) {
  const v = VOICE[timbre];
  for (const n of notes) {
    const t = t0 + n.t;
    const f = hz(n.midi + v.oct);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, n.vel), t + v.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + v.attack + v.decay * (0.6 + n.dur));
    let head: AudioNode = g;
    if (v.filter) {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(v.filter, t);
      lp.frequency.exponentialRampToValueAtTime(500, t + v.decay);
      g.connect(lp);
      head = lp;
    }
    head.connect(bus);
    const stop = t + v.attack + v.decay * (0.6 + n.dur) + 0.05;
    for (const p of v.partials) {
      const o = c.createOscillator();
      o.type = p.type ?? 'sine';
      o.frequency.setValueAtTime(f * p.mul, t);
      const a = c.createGain();
      a.gain.value = p.amp / v.partials.length;
      if (v.vibrato) {
        const lfo = c.createOscillator();
        lfo.frequency.value = v.vibrato;
        const depth = c.createGain();
        depth.gain.value = f * p.mul * 0.006;
        lfo.connect(depth).connect(o.frequency);
        lfo.start(t);
        lfo.stop(stop);
      }
      o.connect(a).connect(g);
      o.start(t);
      o.stop(stop);
    }
  }
}

/** the reveal time of a line (s) — the bubble types at msPerChar and the cadence rings at the end */
export const lineSeconds = (text: string, msPerChar = 55) => ([...text].length * msPerChar) / 1000 + 0.5;
