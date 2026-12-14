/**
 * Lip sync for any painted rig (members, KIMORIN, the cast) — client 2026-12-14 「話す口が自然に見えるように」.
 *
 * Visemes (the mouth shapes every character paints or fits once):
 *   rest  the painted mouth           m     lips pressed (m/b/p, っ, ん before m/b/p, phrase ends)
 *   i     small open, corners out     e     small-mid open
 *   a     mid open, the jaw drops     o     round, corners in, open
 *   u     small round, corners in     wide  smile-i (corners out and up)
 *
 * Driven by the line's text (Japanese kana → morae → visemes, spread over the voice's length) — a voice provider's
 * timings, when it gives them, replace the even spread — else by the audio level and its brightness (low = o/u,
 * high = i/e). Motion rules: no mora shorter than 1/8 s (≤ 8 morae a second: faster lines merge morae), each viseme
 * starts ~45 ms before its sound (anticipation), neighbours blend over ~75 ms (co-articulation), small seeded
 * variation in timing and opening, the lips close at every phrase end, and phrase starts are reported for a nod and
 * a blink. Pure maths: no DOM, so the renderer, the lab and the tests share it.
 */

export type Viseme = 'rest' | 'm' | 'i' | 'e' | 'a' | 'o' | 'u' | 'wide';
export const VISEMES: Viseme[] = ['rest', 'm', 'i', 'e', 'a', 'o', 'u', 'wide'];

/** one mouth key: from `t0` (s) the mouth heads to `v` with this opening scale (0.8–1.1) */
export interface MouthKey {
  t: number;
  v: Viseme;
  amp: number;
}

export interface LipTrack {
  keys: MouthKey[];
  /** phrase starts (s): a small nod and, now and then, a blink */
  phrases: number[];
  /** the speaking length (s) */
  dur: number;
}

/** the current mouth: blend `a` → `b` by `k` (0..1), opening scale `amp` */
export interface MouthPose {
  a: Viseme;
  b: Viseme;
  k: number;
  amp: number;
}

const MAX_MORAE_PER_S = 8;
const LEAD = 0.045;
const BLEND = 0.075;
const PAUSE_COMMA = 1.6; // in morae
const PAUSE_STOP = 2.6;

const VOWEL: Record<string, Viseme> = { a: 'a', i: 'i', u: 'u', e: 'e', o: 'o' };

/** hiragana / katakana rows: kana → [consonant, vowel] */
const KANA: Record<string, [string, string]> = {};
(() => {
  const rows: [string, string][] = [
    ['あいうえお', ''], ['かきくけこ', 'k'], ['がぎぐげご', 'g'], ['さしすせそ', 's'], ['ざじずぜぞ', 'z'], ['たちつてと', 't'],
    ['だぢづでど', 'd'], ['なにぬねの', 'n'], ['はひふへほ', 'h'], ['ばびぶべぼ', 'b'], ['ぱぴぷぺぽ', 'p'], ['まみむめも', 'm'],
    ['やいゆえよ', 'y'], ['らりるれろ', 'r'], ['わいうえを', 'w'], ['ぁぃぅぇぉ', ''],
  ];
  const vs = 'aiueo';
  for (const [row, c] of rows)
    [...row].forEach((k, i) => {
      if (!KANA[k]) KANA[k] = [c, vs[i]];
      const kata = String.fromCharCode(k.charCodeAt(0) + 0x60);
      if (!KANA[kata]) KANA[kata] = [c, vs[i]];
    });
  for (const [k, v] of [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o'], ['ャ', 'a'], ['ュ', 'u'], ['ョ', 'o'], ['ゎ', 'a'], ['ヮ', 'a'], ['ヴ', 'u'], ['ゔ', 'u']] as const) KANA[k] = ['', v];
})();

type Mora = { v: Viseme; closeFirst: boolean; pause?: number; amp: number };

/** text → morae. Kanji and other letters (no reading given) count as about 1.6 morae each with a rotating vowel. */
export function morae(text: string): Mora[] {
  const out: Mora[] = [];
  const s = [...text.normalize('NFKC')];
  const rot: Viseme[] = ['a', 'o', 'i', 'e', 'u'];
  let ri = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const next = s[i + 1] ?? '';
    if ('、,，'.includes(ch)) { out.push({ v: 'm', closeFirst: false, pause: PAUSE_COMMA, amp: 0 }); continue; }
    if ('。.！!？?…'.includes(ch)) { out.push({ v: 'm', closeFirst: false, pause: PAUSE_STOP, amp: 0 }); continue; }
    if (/\s/.test(ch)) { out.push({ v: 'rest', closeFirst: false, pause: 0.8, amp: 0 }); continue; }
    if ('ーｰ〜~'.includes(ch)) {
      const last = out[out.length - 1];
      if (last && !last.pause) out.push({ ...last, closeFirst: false });
      continue;
    }
    if ('っッ'.includes(ch)) { out.push({ v: 'm', closeFirst: false, amp: 0.4 }); continue; }
    if ('んン'.includes(ch)) {
      const nk = KANA[next];
      out.push({ v: nk && nk[0] !== '' && 'mbp'.includes(nk[0]) ? 'm' : 'u', closeFirst: false, amp: 0.55 });
      continue;
    }
    const k = KANA[ch];
    if (k) {
      // a small ya/yu/yo after i-row kana (きゃ) replaces that mora's vowel
      if ('ゃゅょャュョ'.includes(ch) && out.length) {
        out[out.length - 1].v = VOWEL[k[1]];
        continue;
      }
      const v = VOWEL[k[1]] ?? 'a';
      out.push({ v, closeFirst: k[0] !== '' && 'mbp'.includes(k[0]), amp: 1 });
      continue;
    }
    // kanji / latin: ~1.6 morae, rotating vowels (a reading, when given, is better)
    if (/\p{L}|\p{N}/u.test(ch)) {
      out.push({ v: rot[ri++ % rot.length], closeFirst: false, amp: 0.95 });
      if (/\p{Script=Han}/u.test(ch) && i % 3 !== 2) out.push({ v: rot[ri++ % rot.length], closeFirst: false, amp: 0.85 });
    }
  }
  return out;
}

/** a small seeded random (stable per line) */
function rng(seed: number) {
  let x = (seed >>> 0) || 1;
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/**
 * The line → mouth keys over `dur` seconds (the voice's length). `timings`, when a provider gives per-mora (or per-kana)
 * start times in seconds, replace the even spread.
 */
export function track(text: string, dur: number, o: { seed?: number; timings?: number[] } = {}): LipTrack {
  let ms = morae(text);
  const r = rng(o.seed ?? text.length * 7919);
  // too fast for real speech: merge neighbours until ≤ 8 sounding morae a second
  const sounding = () => ms.filter((m) => !m.pause).length;
  const pauseUnits = () => ms.reduce((a, m) => a + (m.pause ?? 0), 0);
  while (sounding() > 1 && sounding() / Math.max(0.2, dur * (sounding() / (sounding() + pauseUnits()))) > MAX_MORAE_PER_S) {
    const keep: Mora[] = [];
    let skip = false;
    for (const m of ms) {
      if (!m.pause && skip) { skip = false; continue; }
      keep.push(m);
      if (!m.pause) skip = true;
    }
    if (keep.length === ms.length) break;
    ms = keep;
  }
  const units = ms.reduce((a, m) => a + (m.pause ?? 1), 0) || 1;
  const unit = dur / units;
  const keys: MouthKey[] = [];
  const phrases: number[] = [0];
  let t = 0;
  let ti = 0;
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    const len = (m.pause ?? 1) * unit * (m.pause ? 1 : 0.88 + r() * 0.24);
    const at = o.timings && !m.pause && o.timings[ti] != null ? o.timings[ti] : t;
    if (!m.pause) ti++;
    if (m.pause) {
      keys.push({ t: Math.max(0, at - LEAD), v: m.v, amp: 1 });
      if (m.pause >= PAUSE_COMMA && at + len < dur - 0.05) phrases.push(at + len);
    } else {
      if (m.closeFirst) keys.push({ t: Math.max(0, at - LEAD), v: 'm', amp: 1 });
      keys.push({ t: Math.max(0, at - LEAD + (m.closeFirst ? len * 0.32 : 0)), v: m.v, amp: m.amp * (0.86 + r() * 0.22) });
    }
    t = at + len;
  }
  keys.push({ t: Math.max(0, dur - LEAD * 0.5), v: 'm', amp: 1 });
  keys.push({ t: dur + 0.12, v: 'rest', amp: 1 });
  keys.sort((a, b) => a.t - b.t);
  return { keys, phrases, dur };
}

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** the mouth at time `t` (s) of a track: the previous key's shape blending into the current one over BLEND */
export function mouthAt(tr: LipTrack, t: number): MouthPose {
  const ks = tr.keys;
  if (!ks.length || t < ks[0].t) return { a: 'rest', b: 'rest', k: 0, amp: 1 };
  let i = 0;
  while (i + 1 < ks.length && ks[i + 1].t <= t) i++;
  const cur = ks[i];
  const prev = ks[i - 1] ?? { v: 'rest' as Viseme, amp: 1, t: cur.t };
  const k = ease((t - cur.t) / BLEND);
  return { a: prev.v, b: cur.v, k, amp: prev.amp + (cur.amp - prev.amp) * k };
}

/**
 * No text: the audio's level (0..1) and brightness (spectral centroid 0..1) pick the shape, held ≥ 90 ms so it never
 * flaps faster than syllables. Feed it every frame; it keeps its own state.
 */
export function audioDriver() {
  let cur: Viseme = 'rest';
  let prev: Viseme = 'rest';
  let since = 0;
  let last = 0;
  return (t: number, level: number, bright: number): MouthPose => {
    let want: Viseme;
    if (level < 0.06) want = cur === 'rest' ? 'rest' : 'm';
    else if (level < 0.16) want = bright > 0.55 ? 'i' : bright < 0.3 ? 'u' : 'e';
    else want = bright > 0.6 ? 'e' : bright < 0.32 ? 'o' : 'a';
    if (want !== cur && t - since >= 0.09) {
      prev = cur;
      cur = want;
      since = t;
    }
    last = t;
    return { a: prev, b: cur, k: ease((last - since) / BLEND), amp: Math.min(1.1, 0.7 + level * 1.4) };
  };
}

/** a head micro-nod at phrase starts: a small down-and-back over 0.35 s (radians) */
export function nodAt(tr: LipTrack, t: number): number {
  let r = 0;
  for (const p of tr.phrases) {
    const x = (t - p) / 0.35;
    if (x > 0 && x < 1) r += -0.035 * Math.sin(Math.PI * x);
  }
  return r;
}
