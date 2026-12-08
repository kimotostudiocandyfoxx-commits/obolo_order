import { z } from 'zod';
import { talkRuns, talkSentences, type TalkBeat } from './talk';

/**
 * ミニ声 (client 2026-12-09: 「こっちの路線で行こう。動物違いはあった方がいいよね」). An ordinary ダチ voice message sends
 * no recording any more: only the words and a small voice spec. Each phone makes the voice itself from the words — one
 * short voiced blip per mora, an original sound design (no sample of any game), coloured by the sender's animal, their
 * pitch step and a quirk of their own. This file is the pure plan (what to sound when); apps/web lib/voice/miniVoice.ts
 * renders it with Web Audio. The sound follows scripts/voice-style-samples/babble.py (the samples the client chose).
 *
 * The proposals the client took (2026-12-09):
 *  1 the feelings: each sentence's face (TalkBeat) moves the pitch, the pace and the bounce
 *  2 the mouth and the words keep time with the blips (`chars`: when each character of the plain words shows)
 *  3 a quirk of one's own: a small melodic motif and a pace/timbre tilt from the member's seed (stable)
 *  4 笑 / w → a little giggle, … → a sigh
 *  5 the voice stops after about 3 s (the rest is words only); a tap stops it
 *  6 marked words (**, ^^, !!) louder and higher
 * The pitch step is chosen by the member (ひくめ / ふつう / たかめ; first measured from their own voice on the phone) —
 * never a gender label.
 */

export const MINI_ANIMALS = ['neko', 'kuma', 'usagi', 'kitsune', 'inu', 'panda', 'risu', 'ookami'] as const;
export type MiniAnimal = (typeof MINI_ANIMALS)[number];
export const MINI_ANIMAL_LABEL: Record<MiniAnimal, string> = { neko: 'ねこ', kuma: 'くま', usagi: 'うさぎ', kitsune: 'きつね', inu: 'いぬ', panda: 'パンダ', risu: 'りす', ookami: 'おおかみ' };
export const MINI_PITCHES = ['low', 'mid', 'high'] as const;
export type MiniPitch = (typeof MINI_PITCHES)[number];
export const MINI_PITCH_LABEL: Record<MiniPitch, string> = { low: 'ひくめ', mid: 'ふつう', high: 'たかめ' };

/** what travels with a message (the receiver's phone makes the voice from it and the words) */
export const MiniVoiceSpec = z.object({
  animal: z.enum(MINI_ANIMALS),
  pitch: z.enum(MINI_PITCHES),
  seed: z.number().int().min(0).max(0xffffffff),
});
export type MiniVoiceSpec = z.infer<typeof MiniVoiceSpec>;
export const isMiniVoiceSpec = (v: unknown): v is MiniVoiceSpec => MiniVoiceSpec.safeParse(v).success;

/** an animal's timbre (babble.py ANIMALS; the four new ones made the same way) */
export interface MiniTimbre {
  /** formant scale (smaller animal = higher) */
  formant: number;
  /** upper harmonics */
  bright: number;
  /** air beside the voice */
  breath: number;
  /** pace */
  rate: number;
  /** pitch zig-zag between blips */
  bounce: number;
  /** soft low-pass (woolly) */
  warm: number;
  /** a blip's length (s) */
  blip: number;
  /** the animal's own pitch tilt on the member's step */
  tilt: number;
}
export const MINI_TIMBRE: Record<MiniAnimal, MiniTimbre> = {
  // light, rounded, quick
  neko: { formant: 1.18, bright: 0.85, breath: 0.02, rate: 1.14, bounce: 0.6, warm: 0, blip: 0.07, tilt: 1 },
  // low, soft, woolly
  kuma: { formant: 0.88, bright: 0.55, breath: 0.08, rate: 0.86, bounce: 0, warm: 0.5, blip: 0.095, tilt: 0.86 },
  // high, airy, bouncy
  usagi: { formant: 1.3, bright: 1.1, breath: 0.12, rate: 1.08, bounce: 1.4, warm: 0, blip: 0.072, tilt: 1.12 },
  // crisp, a little sly
  kitsune: { formant: 1.15, bright: 1.0, breath: 0.04, rate: 1.1, bounce: 0.3, warm: 0, blip: 0.072, tilt: 1.04 },
  // friendly, bouncy
  inu: { formant: 1.05, bright: 0.9, breath: 0.03, rate: 1.05, bounce: 0.9, warm: 0.1, blip: 0.075, tilt: 0.96 },
  // round, mellow
  panda: { formant: 0.95, bright: 0.6, breath: 0.05, rate: 0.9, bounce: 0.2, warm: 0.35, blip: 0.09, tilt: 0.9 },
  // tiny, quick
  risu: { formant: 1.35, bright: 1.15, breath: 0.05, rate: 1.25, bounce: 1.0, warm: 0, blip: 0.06, tilt: 1.18 },
  // low, cool
  ookami: { formant: 0.9, bright: 0.8, breath: 0.06, rate: 0.92, bounce: 0, warm: 0.2, blip: 0.088, tilt: 0.88 },
};
/** the base pitch of a step (Hz); the animal tilts it (babble.py used 300–640) */
export const MINI_PITCH_HZ: Record<MiniPitch, number> = { low: 310, mid: 440, high: 580 };

/** the member's own speaking pitch (median F0, measured on the phone) → the step it starts at */
export function miniPitchOf(medianHz: number | null | undefined): MiniPitch {
  if (!medianHz || !Number.isFinite(medianHz)) return 'mid';
  return medianHz < 160 ? 'low' : medianHz > 225 ? 'high' : 'mid';
}

/** a stable seed for a member (their id hashed) */
export function miniSeedOf(id: string): number {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  return h >>> 0;
}

/** small, seeded randomness (the same message sounds the same on every phone) */
export function miniRandom(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- words → morae ----------
export type MiniVowel = 'a' | 'i' | 'u' | 'e' | 'o' | 'N';
/** one sound of the words: a mora (consonant + vowel), っ (a held breath), ー (held), or a mark's pause */
export interface MiniMora {
  /** consonant ('' none); 'Q' っ; '-' ー; '|' a pause */
  c: string;
  v: MiniVowel | '';
  /** for a pause: the mark ('、' '。' '！' '？' '…' ' ') */
  mark?: string;
  /** which character of the plain words it comes from */
  at: number;
}

const ROWS: [string, string][] = [
  ['あいうえお', ''], ['かきくけこ', 'k'], ['がぎぐげご', 'g'], ['さしすせそ', 's'], ['ざじずぜぞ', 'z'], ['たちつてと', 't'], ['だぢづでど', 'd'],
  ['なにぬねの', 'n'], ['はひふへほ', 'h'], ['ばびぶべぼ', 'b'], ['ぱぴぷぺぽ', 'p'], ['まみむめも', 'm'], ['らりるれろ', 'r'], ['ぁぃぅぇぉ', ''],
];
const KANA = new Map<string, [string, MiniVowel]>();
for (const [row, c] of ROWS) [...row].forEach((ch, k) => KANA.set(ch, [c, 'aiueo'[k] as MiniVowel]));
for (const [ch, c, v] of [['や', 'y', 'a'], ['ゆ', 'y', 'u'], ['よ', 'y', 'o'], ['わ', 'w', 'a'], ['を', '', 'o'], ['し', 'sh', 'i'], ['ち', 'ch', 'i'], ['つ', 'ts', 'u'], ['じ', 'j', 'i'], ['ふ', 'f', 'u'], ['ゔ', 'b', 'u']] as const) KANA.set(ch, [c, v]);
const SMALL_Y: Record<string, MiniVowel> = { ゃ: 'a', ゅ: 'u', ょ: 'o' };
const PAUSE = /[、。！？!?…,.\s]/;
const CONS = ['k', 's', 't', 'n', 'h', 'm', 'r', 'y', 'g', 'd', 'b', 'p', 'w', ''];

/** katakana → hiragana */
const hira = (ch: string) => {
  const c = ch.codePointAt(0)!;
  return c >= 0x30a1 && c <= 0x30f6 ? String.fromCodePoint(c - 0x60) : ch;
};
const hashCh = (ch: string) => {
  let h = 2166136261;
  h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  return h;
};

/**
 * the plain words → morae. Kana as read; a kanji (no reading here — the babble is not meant to be understood) is two
 * morae chosen from the character itself (the same kanji always sounds the same); a Latin letter or a digit one.
 */
export function miniMorae(plain: string): MiniMora[] {
  const chars = [...plain];
  const out: MiniMora[] = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = hira(chars[i]);
    const next = hira(chars[i + 1] ?? '');
    const k = KANA.get(ch);
    if (k) {
      let [c, v] = k;
      if (SMALL_Y[next]) {
        v = SMALL_Y[next];
        c = c === 'sh' || c === 'ch' || c === 'j' ? c : `${c}y`;
      }
      out.push({ c, v, at: i });
    } else if (SMALL_Y[ch]) {
      // its sound went with the kana before it
      continue;
    } else if (ch === 'ん') out.push({ c: '', v: 'N', at: i });
    else if (ch === 'っ') out.push({ c: 'Q', v: '', at: i });
    else if (ch === 'ー' || ch === '〜' || ch === '~') out.push({ c: '-', v: '', at: i });
    else if (PAUSE.test(ch)) out.push({ c: '|', v: '', mark: ch === '!' ? '！' : ch === '?' ? '？' : ch === ',' ? '、' : ch === '.' ? '。' : /\s/.test(ch) ? ' ' : ch, at: i });
    else if (/[一-鿿㐀-䶿々]/.test(ch)) {
      const h = hashCh(ch);
      out.push({ c: CONS[h % CONS.length], v: 'aiueo'[(h >>> 4) % 5] as MiniVowel, at: i });
      out.push({ c: CONS[(h >>> 8) % CONS.length], v: (h >>> 12) % 4 === 0 ? 'N' : ('aiueo'[(h >>> 14) % 5] as MiniVowel), at: i });
    } else if (/[a-z0-9ａ-ｚ０-９]/i.test(ch)) {
      const h = hashCh(ch.toLowerCase());
      out.push({ c: CONS[h % CONS.length], v: 'aiueo'[(h >>> 4) % 5] as MiniVowel, at: i });
    }
    // anything else (emoji, symbols): silent
  }
  return out;
}

// ---------- the plan ----------
export type MiniBlipKind = 'blip' | 'giggle' | 'sigh';
export interface MiniBlip {
  /** start (s) */
  t: number;
  dur: number;
  f0: number;
  f0End: number;
  v: MiniVowel;
  c: string;
  amp: number;
  kind: MiniBlipKind;
}
export interface MiniPlan {
  blips: MiniBlip[];
  /** when each character of the plain words shows (ms), the voice's own pace while it sounds, then the typed pace */
  chars: number[];
  /** the voice's length (s) */
  dur: number;
  /** it stopped before the words did (the rest shows as words) */
  cut: boolean;
  timbre: MiniTimbre;
}
/** the viewer's 演出 dial (apps/web lib/talk/chatFx.ts): ひかえめ is softer and shorter */
export type MiniDial = 'strong' | 'normal' | 'calm';
/** about 3 s of voice (proposal 5); ひかえめ about 2 s */
export const MINI_MAX_SECONDS: Record<MiniDial, number> = { strong: 3.2, normal: 3, calm: 2 };

const st = (semis: number) => 2 ** (semis / 12);

/** a sentence's feeling → how it sounds (proposal 1) */
export function feelOf(b: TalkBeat | undefined): { semis: number; rate: number; amp: number; bounce: number; endRise: number; jump: number } {
  const base = { semis: 0, rate: 1, amp: 1, bounce: 0, endRise: 0, jump: 0 };
  if (!b) return base;
  const f = { ...base };
  switch (b.face) {
    case 'smile':
      Object.assign(f, { semis: 1.8, rate: 1.06, bounce: 0.8 });
      break;
    case 'surprised':
      Object.assign(f, { semis: 2.5, rate: 1.08, jump: 4, amp: 1.05 });
      break;
    case 'sad':
      Object.assign(f, { semis: -2.4, rate: 0.82, amp: 0.82 });
      break;
    case 'thinking':
      Object.assign(f, { semis: -0.5, rate: 0.92, endRise: 2.2 });
      break;
    case 'shy':
      Object.assign(f, { semis: -0.6, rate: 0.95, amp: 0.78 });
      break;
  }
  if (b.motion === 'hop') f.bounce += 0.6;
  if (b.motion === 'tilt') f.endRise += 1.2;
  if (b.in === 'slam') Object.assign(f, { amp: Math.max(f.amp, 1.1), rate: f.rate * 1.1 });
  if (b.in === 'slow') f.rate *= 0.86;
  if (b.shape === 'whisper') f.amp *= 0.7;
  return f;
}

/** the plain character index → its sentence, and which characters are marked (proposal 6) */
function marksOf(text: string): { plain: string; loud: Set<number> } {
  const loud = new Set<number>();
  let plain = '';
  for (const r of talkRuns(text)) {
    const n = [...r.t].length;
    const from = [...plain].length;
    if (r.c === 'b' || r.c === 'big' || r.c === 'shout') for (let i = 0; i < n; i++) loud.add(from + i);
    plain += r.t;
  }
  return { plain, loud };
}

/**
 * The plan of one message's mini voice. `beats`: its sentences' faces (the message's `faces`); `dial`: the viewer's
 * 演出. Deterministic for the same words and spec.
 */
export function planMiniVoice(text: string, spec: MiniVoiceSpec, beats: readonly TalkBeat[] = [], dial: MiniDial = 'normal'): MiniPlan {
  const timbre = MINI_TIMBRE[spec.animal];
  const { plain, loud } = marksOf(text);
  const chars = [...plain];
  const rnd = miniRandom(spec.seed ^ miniSeedOf(plain));
  const own = miniRandom(spec.seed);
  // proposal 3: a quirk of one's own — a four-step motif and a small tilt of pace and pitch, the same every message
  const motif = [0, 1, 2, 3].map(() => (own() - 0.5) * 2.4);
  const paceTilt = 0.94 + own() * 0.12;
  const pitch = MINI_PITCH_HZ[spec.pitch] * timbre.tilt * (0.97 + own() * 0.06);
  const soft = dial === 'calm' ? 0.5 : dial === 'strong' ? 1.15 : 1;
  const maxS = MINI_MAX_SECONDS[dial];

  // each character's sentence (talkSentences cuts the same way the bubbles do)
  const sentOf: number[] = new Array(chars.length).fill(0);
  {
    let from = 0;
    talkSentences(plain).forEach((s, k) => {
      const i = plain.indexOf(s, from);
      if (i < 0) return;
      const a = [...plain.slice(0, i)].length;
      const b = a + [...s].length;
      for (let j = a; j < b && j < chars.length; j++) sentOf[j] = k;
      from = i + s.length;
    });
    for (let j = 1; j < chars.length; j++) if (sentOf[j] < sentOf[j - 1]) sentOf[j] = sentOf[j - 1];
  }
  // proposal 4: a sentence ending in 笑 / w laughs; … sighs
  const laughAt = new Set<number>();
  const re = /(笑+|[wｗ]{1,}|（笑）|\(笑\))(?=[。！？!?\s]*$|[。！？!?\s])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(plain))) {
    const a = [...plain.slice(0, m.index)].length;
    for (let j = a; j < a + [...m[0]].length; j++) laughAt.add(j);
  }

  // the morae, with one laugh event where each run of 笑 / w starts (its characters are not read)
  const morae: MiniMora[] = [];
  for (const x of miniMorae(plain)) if (!laughAt.has(x.at)) morae.push(x);
  for (const j of laughAt) if (!laughAt.has(j - 1)) morae.push({ c: '@', v: '', at: j });
  morae.sort((p, q) => p.at - q.at);
  const blips: MiniBlip[] = [];
  const charT: number[] = new Array(chars.length).fill(-1);
  let t = 0.05;
  let flip = 1;
  let cut = false;
  const total = morae.filter((x) => x.c !== '|' && x.c !== '@').length || 1;
  let k = 0;
  /** how many morae follow before the next pause */
  const restOf = (i: number) => {
    let n = 0;
    for (let j = i + 1; j < morae.length && morae[j].c !== '|'; j++) n++;
    return n;
  };
  const markAfter = (i: number) => {
    for (let j = i + 1; j < morae.length; j++) if (morae[j].c === '|') return morae[j].mark ?? '';
    return '';
  };
  for (let i = 0; i < morae.length; i++) {
    if (t > maxS) {
      cut = true;
      break;
    }
    const x = morae[i];
    const feel = feelOf(beats[Math.min(sentOf[x.at] ?? 0, Math.max(0, beats.length - 1))]);
    const rate = timbre.rate * paceTilt * feel.rate;
    if (charT[x.at] < 0) charT[x.at] = t * 1000;
    if (x.c === '@') {
      // a little giggle (proposal 4): four quick breathy blips, up and down
      for (let g = 0; g < 4; g++) {
        const gf = pitch * st(4 + (g % 2 ? -1 : 1.5) - g * 0.6);
        blips.push({ t, dur: 0.05, f0: gf, f0End: gf * st(-1), v: 'a', c: 'h', amp: 0.7 * soft, kind: 'giggle' });
        t += 0.075;
      }
      continue;
    }
    if (x.c === '|') {
      const mark = x.mark ?? '';
      // a sigh after … at a sentence's end (proposal 4)
      const next = morae[i + 1];
      if (mark === '…' && (!next || next.c === '|') && morae[i - 1]?.mark !== '…') {
        blips.push({ t, dur: 0.34, f0: pitch * 0.8, f0End: pitch * 0.6, v: 'a', c: 'h', amp: 0.42 * soft, kind: 'sigh' });
        t += 0.38;
      }
      const pause = ({ '、': 0.16, '。': 0.3, '！': 0.26, '？': 0.28, '…': 0.32, ' ': 0.06 } as Record<string, number>)[mark] ?? 0.1;
      t += pause / rate;
      continue;
    }
    const rest = restOf(i);
    const mark = markAfter(i);
    let semis = -2.2 * (k / total) + (rnd() - 0.5) * 1.4 + motif[k % 4] * 0.6 + feel.semis * soft;
    let dur = (timbre.blip / rate) * (0.85 + rnd() * 0.3);
    let amp = 0.8 + rnd() * 0.2;
    let glide = 0;
    const last = rest <= 1;
    if ((mark === '？' || mark === '?') && last) {
      semis += 3 + (rest === 0 ? 2.5 : 0);
      glide = 2.5;
    }
    if (mark === '！' || mark === '!') {
      semis += 1.5;
      if (last) (semis += 2), (amp = 1);
    }
    if (mark === '…' && rest <= 2) {
      dur *= 1.6;
      semis -= 1.5 * (3 - rest);
      glide = -1.5;
      amp *= 0.8;
    }
    if (last && feel.endRise) glide += feel.endRise * soft;
    if (k === 0 && feel.jump) semis += feel.jump * soft;
    const bounce = (timbre.bounce + feel.bounce) * soft;
    if (bounce) {
      flip = -flip;
      semis += bounce * flip * 0.8;
    }
    if (loud.has(x.at)) (semis += 2.5), (amp = Math.min(1.25, amp * 1.25));
    amp *= feel.amp * (dial === 'calm' ? 0.8 : 1);
    k++;
    if (x.c === 'Q') {
      t += dur * 0.7;
      continue;
    }
    const f0 = pitch * st(semis);
    if (x.c === '-') blips.push({ t, dur: dur * 0.9, f0: pitch * st(semis - 0.5), f0End: pitch * st(semis - 0.5), v: blips[blips.length - 1]?.v ?? 'a', c: '', amp: amp * 0.7, kind: 'blip' });
    else blips.push({ t, dur, f0, f0End: f0 * st(glide), v: x.v || 'a', c: x.c, amp, kind: 'blip' });
    t += dur + (0.006 + rnd() * 0.012) / rate;
  }
  const dur = blips.length ? Math.max(...blips.map((b) => b.t + b.dur)) + 0.05 : 0;
  // the characters' times: the voice's own while it sounds (a character with no sound shows with the one before);
  // past the last one voiced (the cut), the typed pace — 60 ms, a longer stop after a mark
  let lastVoiced = -1;
  for (let i = 0; i < chars.length; i++) if (charT[i] >= 0) lastVoiced = i;
  const out: number[] = [];
  let prev = 0;
  for (let i = 0; i < chars.length; i++) {
    const at = i <= lastVoiced ? (charT[i] >= 0 ? charT[i] : prev) : prev + (/[、。！？…!?]/.test(chars[i - 1] ?? '') ? 210 : 60);
    prev = Math.max(prev, Math.round(at));
    out.push(prev);
  }
  return { blips, chars: out, dur, cut, timbre };
}
