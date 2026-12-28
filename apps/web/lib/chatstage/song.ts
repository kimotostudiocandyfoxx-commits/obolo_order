// Chat stage: the "うたう" command. Pure logic: lyric check, a MOCK melody (no audio service is called), the song plan (notes, tempo, seconds), the level / beat clock the dance
// and the mouth read, and the dance choice. In production the plan's `notes` are replaced by the server's job result (audio url + seconds + bpm); the dance code stays the same.
import { REST3, type Pose3 } from '@/lib/chat3d/motion3d';
import { moodOf, type ChatMood } from '@/lib/talk/chatFx';

export const SONG = { maxSeconds: 30, maxChars: 100, minChars: 2, minBpm: 84, maxBpm: 160, leadIn: 0.5, tail: 0.8 } as const;

export type LyricProblem = 'empty' | 'long' | 'link' | 'number';
export const LYRIC_PROBLEM_JA: Record<LyricProblem, string> = { empty: 'ことばを いれてね', long: 'ながすぎるよ', link: 'リンクは うたえないよ', number: 'ばんごうは うたえないよ' };
/** the client pre-check only saves a round trip; the server's moderation of the lyrics is the authority */
export function checkLyrics(raw: string): { ok: true; text: string; chars: number } | { ok: false; problem: LyricProblem } {
  const text = raw.replace(/[ \t　]+/g, ' ').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join('\n');
  const chars = [...text.replace(/\s/g, '')].length;
  if (chars < SONG.minChars) return { ok: false, problem: 'empty' };
  if (/https?:\/\/|www\.|\.(com|jp|net)\b/i.test(text)) return { ok: false, problem: 'link' };
  if (/\d[\d\s-]{7,}\d/.test(text)) return { ok: false, problem: 'number' };
  if (chars > SONG.maxChars) return { ok: false, problem: 'long' };
  return { ok: true, text, chars };
}

export type Note = { t: number; dur: number; midi: number; /** the sung syllable (for the lyric line timing) */ ch: string; line: number };
export type LyricLine = { text: string; t0: number; t1: number };
export type SongPlan = { notes: Note[]; lines: LyricLine[]; bpm: number; beat: number; seconds: number; mood: ChatMood; dance: Dance };

const SMALL = /[ゃゅょぁぃぅぇぉっャュョァィゥェォッ]/;
const SKIP = /[\s、。，．,.!?！？…~〜・「」『』()（）]/;
const PENTA = [0, 2, 4, 7, 9];
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return h >>> 0; };

/** tempo from the feeling and the length: lively feelings are faster, calm ones slower; a long text speeds up so the song stays within the cap */
export function tempoFor(mood: ChatMood, syllables: number): number {
  const base: Partial<Record<ChatMood, number>> = { calm: 92, moved: 86, joy: 118, praise: 112, celebrate: 128, laugh: 124, magic: 104, surprise: 120, shock: 110, angry: 126, awkward: 98, fail: 90 };
  const b = base[mood] ?? 100;
  const need = ((syllables * 0.5 + 1) * 60) / (SONG.maxSeconds - SONG.leadIn - SONG.tail); // bpm at which the song just fits the cap
  return Math.round(Math.min(SONG.maxBpm, Math.max(SONG.minBpm, b, need)));
}

export function planSong(lyrics: string): SongPlan {
  const lines = lyrics.split('\n').filter(Boolean);
  const mood = moodOf(lyrics);
  const syl = [...lyrics].filter((c) => !SKIP.test(c) && !SMALL.test(c)).length;
  const bpm = tempoFor(mood, syl); const beat = 60 / bpm; const r = rng(hash(lyrics));
  const notes: Note[] = []; const outLines: LyricLine[] = []; let t = SONG.leadIn; let deg = 2;
  lines.forEach((ln, li) => {
    const t0 = t;
    for (const ch of [...ln]) {
      if (SMALL.test(ch) && notes.length) { notes[notes.length - 1].dur += beat * 0.25; t += beat * 0.25; continue; }
      if (ch === 'ー' && notes.length) { notes[notes.length - 1].dur += beat * 0.5; t += beat * 0.5; continue; }
      if (SKIP.test(ch)) { t += /[、。，．,.!?！？…]/.test(ch) ? beat * 0.5 : 0; continue; }
      deg = Math.max(0, Math.min(9, deg + (r() < 0.45 ? 0 : r() < 0.5 ? 1 : -1) + (r() < 0.12 ? 2 : 0)));
      const midi = 60 + 12 * Math.floor(deg / 5) + PENTA[deg % 5];
      notes.push({ t, dur: beat * 0.46, midi, ch, line: li }); t += beat * 0.5;
    }
    outLines.push({ text: ln, t0, t1: t }); t += beat * 0.5;
  });
  const seconds = Math.round((t + SONG.tail) * 10) / 10;
  return { notes, lines: outLines, bpm, beat, seconds, mood, dance: chooseDance(bpm, mood) };
}

const env = (x: number, a: number, d: number) => (x < 0 ? 0 : x < a ? x / a : Math.exp(-(x - a) / d));
/** loudness 0..1 of the song at time t (the same shape as an AnalyserNode RMS read: the real audio is read the same way) */
export function levelAt(p: SongPlan, t: number): number {
  let v = 0;
  for (const n of p.notes) { if (t < n.t - 0.01) break; if (t > n.t + n.dur + 0.2) continue; const x = t - n.t; v = Math.max(v, (x <= n.dur ? 1 : Math.exp(-(x - n.dur) / 0.06)) * env(x, 0.03, 10)); }
  return Math.min(1, v);
}
export function lineIndexAt(p: SongPlan, t: number): number {
  let k = -1; p.lines.forEach((l, i) => { if (t >= l.t0 - 0.05) k = i; }); return k;
}
/** the beat clock: beat index and the phase 0..1 inside it (the dance steps on it) */
export const beatAt = (p: SongPlan, t: number): { n: number; ph: number } => { const b = Math.max(0, t - SONG.leadIn) / p.beat; return { n: Math.floor(b), ph: b - Math.floor(b) }; };

export type Dance = 'sway' | 'step' | 'bounce' | 'wave' | 'spin' | 'pop';
export const DANCES: readonly Dance[] = ['sway', 'step', 'bounce', 'wave', 'spin', 'pop'];
export const DANCE_JA: Record<Dance, string> = { sway: 'ゆらゆら', step: 'ステップ', bounce: 'はねる', wave: 'ふりふり', spin: 'くるくる', pop: 'ぴょんぴょん' };
/** the dance is chosen by the tempo and the feeling of the words (so the same song always gives the same dance on both phones) */
export function chooseDance(bpm: number, mood: ChatMood): Dance {
  if (mood === 'moved' || mood === 'fail' || bpm < 88) return 'sway';
  if (mood === 'celebrate' || mood === 'magic') return bpm >= 112 ? 'spin' : 'wave';
  if (mood === 'laugh' || mood === 'surprise') return bpm >= 120 ? 'pop' : 'bounce';
  if (bpm < 104) return 'step';
  if (bpm < 118) return 'bounce';
  if (bpm < 134) return 'wave';
  return 'pop';
}

const TAU = Math.PI * 2;
const sm = (x: number) => x * x * (3 - 2 * x);
/** the dance as a pose (3D convention: y up in model units, x right, rot = roll about the neck, yaw about the vertical). Bounded; `reduced` = a small sway only. `t` = seconds into the song. `amp` scales the size (the back-view self figure is read from behind, so it dances bigger). */
export function dancePose(kind: Dance, t: number, p: Pick<SongPlan, 'beat'>, level = 0, reduced = false, side = 1, amp = 1): Pose3 {
  if (t < SONG.leadIn - 0.2) return REST3;
  const fade = sm(Math.min(1, Math.max(0, (t - (SONG.leadIn - 0.2)) / 0.4)));
  const b = Math.max(0, t - SONG.leadIn) / p.beat; const ph = b - Math.floor(b); const bar = Math.floor(b / 4);
  const s = Math.sin(TAU * b / 2) * side; // one side-to-side cycle every 2 beats
  const hop = Math.abs(Math.sin(Math.PI * ph)); const lv = 0.6 + 0.4 * level;
  let q: Pose3;
  if (reduced) q = { ...REST3, rot: 0.04 * s };
  else switch (kind) {
    case 'sway': q = { ...REST3, x: 0.05 * s, rot: 0.08 * s, yaw: 0.1 * s }; break;
    case 'step': q = { ...REST3, x: 0.07 * Math.sin(TAU * b / 4) * side, y: 0.018 * hop, rot: 0.06 * s, sy: 1 - 0.02 * (1 - hop) }; break;
    case 'bounce': q = { ...REST3, y: 0.07 * hop * lv, sy: 1 + 0.03 * hop - 0.04 * (1 - hop) * (1 - hop), sx: 1 - 0.015 * hop + 0.02 * (1 - hop) * (1 - hop), rot: 0.03 * s }; break;
    case 'wave': q = { ...REST3, rot: 0.16 * Math.sin(TAU * b / 2) * lv * side, pitch: 0.07 * Math.sin(TAU * b), x: 0.04 * Math.sin(TAU * b / 2) * side, y: 0.02 * hop }; break;
    case 'spin': { const turn = (bar % 2 === 1) ? sm(Math.min(1, (b - bar * 4) / 2)) : 0; q = { ...REST3, y: 0.05 * hop * lv, yaw: TAU * turn * side + 0.05 * s, rot: 0.04 * s }; break; }
    case 'pop': q = { ...REST3, y: 0.1 * hop * lv, x: 0.03 * (ph < 0.5 ? 1 : -1) * Math.sin(Math.PI * ph) * side, rot: 0.1 * (Math.floor(b) % 2 ? 1 : -1) * hop * side, sy: 1 + 0.04 * hop, sx: 1 - 0.02 * hop }; break;
  }
  const k = fade * amp; return { x: q.x * k, y: q.y * k, rot: q.rot * k, sx: 1 + (q.sx - 1) * k, sy: 1 + (q.sy - 1) * k, pitch: q.pitch * k, yaw: kind === 'spin' ? q.yaw * fade : q.yaw * k };
}

/** the generation job the server would run (async). The prototype's mock walks through these states. */
export type SongJob =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'generating'; since: number }
  | { state: 'ready'; seconds: number }
  | { state: 'failed'; why: 'busy' | 'flagged' | 'error' }
  | { state: 'short'; needTenths: number; haveTenths: number };
export const JOB_JA: Record<SongJob['state'], string> = { idle: '', checking: 'かくにんちゅう', generating: 'うたを つくっているよ', ready: 'できたよ', failed: 'うまくいかなかったよ', short: 'マナが たりないよ' };
export const FAIL_JA = { busy: 'いま こんでいるよ', flagged: 'この ことばは うたえないよ', error: 'うまくいかなかったよ' } as const;
/** the mock price: mana tenths per sung second (the real one comes from the server price rule: cost x 1.08) */
export const MOCK_SONG_TENTHS_PER_SEC = 2;
export const songPriceTenths = (seconds: number): number => Math.ceil(seconds) * MOCK_SONG_TENTHS_PER_SEC;
