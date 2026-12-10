/**
 * Client 2026-12-10 (「マイク入力をしてたら必ず変換ミスが起きる」): mending what the phone's recogniser mishears, at ¥0
 * almost always.
 *
 *  1. Always on, free: the app's own words and the member's ダチ / group names are put right just after recognition
 *     (コロりん / 転りん → コロリン), and every word the member has fixed once (heard → chosen) is put right next time.
 *  2. A tapped word gets numbered candidates — learned pairs first, then the in-app homophone dictionary (reading → kanji,
 *     apps/web/public/dict/homophones.json, built from IPADIC), then ひらがな / カタカナ. 「2番」 picks one by voice.
 *  3. Only when asked (a small AI call, a daily cap): more candidates for a word, or the whole sentence mended.
 *
 * The rules here are pure (shared by the web composer and the API's checks).
 */
import { z } from 'zod';

/** one mending the member made: what was heard → what they chose (n: how many times; at: last time, ms) */
export type VoiceFixPair = { from: string; to: string; n: number; at: number };

/** at most this many pairs are kept per member (the least used, oldest go first) */
export const VOICE_FIX_PAIRS_MAX = 500;
/** a heard word / its mending is at most this long */
export const VOICE_FIX_WORD_MAX = 24;
/** AI mendings (a word's candidates or a whole sentence) per member per day */
export const VOICE_FIX_AI_DAILY_CAP = 30;

const KATA = /[ァ-ヶ]/g;
const HIRA = /[ぁ-ゖ]/g;
export const toHira = (s: string) => s.replace(KATA, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const toKata = (s: string) => s.replace(HIRA, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
const isKana = (s: string) => /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(s);

/**
 * The app's own words and the ways the recogniser writes them instead. A spelling is put right only as a whole word in
 * the sentence — its neighbours are not letters of a longer word made of the same script.
 */
export const APP_WORDS: { to: string; from: string[] }[] = [
  { to: 'コロリン', from: ['ころりん', 'コロりん', '転りん', 'ころリン', 'コロリーン'] },
  { to: 'ブルーナ', from: ['ぶるーな', 'ブルナ', 'ぶるな', 'ブルーなー'] },
  { to: 'ダチ', from: ['だち'] },
  { to: 'KIMORIN⭐︎', from: ['キモリン', 'きもりん', 'キモりん', '木森', 'きもりーん', 'KIMORIN'] },
  { to: 'MIKIE⭐︎DRILL', from: ['ミキエ', 'みきえ', 'ミキエドリル', 'みきえドリル', '幹江'] },
  { to: 'MISAKO⭐︎', from: ['ミサコ', 'みさこ', '美佐子'] },
  { to: 'オボロン', from: ['おぼろん', '朧ん'] },
  { to: 'オボロ', from: ['おぼろ', '朧'] },
  { to: 'スペルブック', from: ['すぺるぶっく', 'スペルブ', 'スペル book'] },
  { to: 'スペル', from: ['すぺる'] },
  { to: 'マナ', from: ['まな'] },
  { to: 'Obolo Order', from: ['オボロオーダー', 'おぼろオーダー', 'オボロ オーダー'] },
];

export type FixNames = { name: string; reading?: string | null }[];

/** a name's spellings the recogniser may give: its reading in ひらがな / カタカナ (a kanji or latin name) */
function nameSpellings(n: { name: string; reading?: string | null }): string[] {
  const out = new Set<string>();
  const r = n.reading?.trim();
  if (r) {
    out.add(toHira(r));
    out.add(toKata(r));
  }
  if (isKana(n.name)) {
    out.add(toHira(n.name));
    out.add(toKata(n.name));
  }
  out.delete(n.name);
  return [...out].filter((s) => s.length >= 2);
}

/** every rule in force: learned pairs (most used first), then the member's names, then the app words — longest heard first */
export function fixRules(pairs: VoiceFixPair[] = [], names: FixNames = [], bati?: string | null): { from: string; to: string }[] {
  const rules: { from: string; to: string }[] = [];
  for (const p of [...pairs].sort((a, b) => b.n - a.n || b.at - a.at)) if (p.from && p.to && p.from !== p.to) rules.push({ from: p.from, to: p.to });
  const all = bati?.trim() ? [...names, { name: bati.trim(), reading: null }] : names;
  for (const n of all) for (const s of nameSpellings(n)) rules.push({ from: s, to: n.name });
  for (const w of APP_WORDS) for (const f of w.from) rules.push({ from: f, to: w.to });
  const seen = new Set<string>();
  return rules.filter((r) => (seen.has(r.from) ? false : (seen.add(r.from), true))).sort((a, b) => b.from.length - a.from.length);
}

const scriptOf = (c: string | undefined) => (!c ? '' : /\p{Script=Han}/u.test(c) ? 'H' : /\p{Script=Hiragana}/u.test(c) ? 'h' : /\p{Script=Katakana}|ー/u.test(c) ? 'k' : /[A-Za-z0-9]/.test(c) ? 'a' : '');

/** a match is a whole word: not glued to more letters of the same script as its own edge (コロリンゴ is not コロリン+ゴ) */
function wholeWord(text: string, i: number, len: number): boolean {
  const first = text[i];
  const last = text[i + len - 1];
  const before = text[i - 1];
  const after = text[i + len];
  // a hiragana neighbour: a long spelling (4+) stands on its own; a short one only beside a particle (まなを yes, まなぶ no)
  const allHira = /^[\p{Script=Hiragana}ー]+$/u.test(text.slice(i, i + len));
  const hiraOk = (c: string) => len >= 4 || !allHira || PARTICLE.test(c);
  if (before && scriptOf(before) && scriptOf(before) === scriptOf(first) && scriptOf(first) !== 'H') {
    if (scriptOf(first) !== 'h' || !hiraOk(before)) return false;
  }
  if (after && scriptOf(after) && scriptOf(after) === scriptOf(last) && scriptOf(last) !== 'H') {
    if (scriptOf(last) !== 'h' || !hiraOk(after)) return false;
  }
  return true;
}
const PARTICLE = /^[はがをにでとのもへやよねかさっ]$/u;

export type FixChange = { at: number; from: string; to: string };

/** the free mending, run on what was heard: every rule in force, as whole words, never inside a word already mended */
export function applyVoiceFixes(text: string, rules: { from: string; to: string }[]): { text: string; changes: FixChange[] } {
  if (!text || !rules.length) return { text, changes: [] };
  const hits: FixChange[] = [];
  const taken: [number, number][] = [];
  for (const r of rules) {
    let from = 0;
    for (;;) {
      const i = text.indexOf(r.from, from);
      if (i < 0) break;
      from = i + 1;
      const j = i + r.from.length;
      if (taken.some(([a, b]) => i < b && j > a)) continue;
      if (!wholeWord(text, i, r.from.length)) continue;
      // already right where it stands (the rule's answer begins here): leave it
      if (text.startsWith(r.to, i)) continue;
      hits.push({ at: i, from: r.from, to: r.to });
      taken.push([i, j]);
    }
  }
  if (!hits.length) return { text, changes: [] };
  hits.sort((a, b) => a.at - b.at);
  let out = '';
  let pos = 0;
  const changes: FixChange[] = [];
  for (const h of hits) {
    out += text.slice(pos, h.at);
    changes.push({ at: out.length, from: h.from, to: h.to });
    out += h.to;
    pos = h.at + h.from.length;
  }
  return { text: out + text.slice(pos), changes };
}

/** a mending learned (or counted once more); the list stays within VOICE_FIX_PAIRS_MAX */
export function learnFix(pairs: VoiceFixPair[], from: string, to: string, now = Date.now()): VoiceFixPair[] {
  const f = from.trim().slice(0, VOICE_FIX_WORD_MAX);
  const t = to.trim().slice(0, VOICE_FIX_WORD_MAX);
  if (!f || !t || f === t) return pairs;
  const kept = pairs.filter((p) => p.from !== f);
  const old = pairs.find((p) => p.from === f && p.to === t);
  return trimPairs([{ from: f, to: t, n: (old?.n ?? 0) + 1, at: now }, ...kept]);
}

/** two lists made one (this device and the server): per heard word the later choice wins, the counts add up */
export function mergeFixPairs(a: VoiceFixPair[], b: VoiceFixPair[]): VoiceFixPair[] {
  const by = new Map<string, VoiceFixPair>();
  for (const p of [...a, ...b]) {
    if (!p?.from || !p.to) continue;
    const o = by.get(p.from);
    if (!o) by.set(p.from, { ...p });
    else if (o.to === p.to) by.set(p.from, { ...o, n: Math.max(o.n, p.n), at: Math.max(o.at, p.at) });
    else by.set(p.from, p.at >= o.at ? { ...p } : o);
  }
  return trimPairs([...by.values()]);
}

function trimPairs(pairs: VoiceFixPair[]): VoiceFixPair[] {
  if (pairs.length <= VOICE_FIX_PAIRS_MAX) return pairs;
  return [...pairs].sort((x, y) => y.n - x.n || y.at - x.at).slice(0, VOICE_FIX_PAIRS_MAX);
}

/** a list from storage or the wire, made safe (bad rows dropped, lengths capped) */
export function readFixPairs(raw: unknown): VoiceFixPair[] {
  const list = typeof raw === 'string' ? safeJson(raw) : raw;
  if (!Array.isArray(list)) return [];
  const out: VoiceFixPair[] = [];
  for (const p of list) {
    if (!p || typeof p !== 'object') continue;
    const { from, to, n, at } = p as Record<string, unknown>;
    if (typeof from !== 'string' || typeof to !== 'string' || !from.trim() || !to.trim() || from === to) continue;
    out.push({ from: from.slice(0, VOICE_FIX_WORD_MAX), to: to.slice(0, VOICE_FIX_WORD_MAX), n: typeof n === 'number' && n > 0 ? Math.min(9999, Math.floor(n)) : 1, at: typeof at === 'number' && at > 0 ? at : 0 });
  }
  return trimPairs(mergeFixPairs([], out));
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

/**
 * A tapped word's candidates, free sources first, no repeats, the word itself left out: learned choices for this word,
 * the dictionary's words of the same reading(s), then ひらがな and カタカナ of the reading.
 */
export function freeCandidates(word: string, o: { pairs?: VoiceFixPair[]; readingsOf?: (w: string) => string[]; wordsOf?: (reading: string) => string[]; max?: number }): string[] {
  const w = word.trim();
  if (!w) return [];
  const out: string[] = [];
  const add = (s: string) => {
    const t = s.trim();
    if (t && t !== w && !out.includes(t)) out.push(t);
  };
  for (const p of [...(o.pairs ?? [])].sort((a, b) => b.n - a.n || b.at - a.at)) if (p.from === w) add(p.to);
  const readings = isKana(w) ? [toHira(w)] : (o.readingsOf?.(w) ?? []);
  for (const r of readings) for (const s of o.wordsOf?.(r) ?? []) add(s);
  for (const r of readings.length ? readings : isKana(w) ? [w] : []) {
    add(toHira(r));
    add(toKata(r));
  }
  return out.slice(0, o.max ?? 8);
}

const NUM_WORDS: Record<string, number> = { いち: 1, に: 2, さん: 3, よん: 4, し: 4, ご: 5, ろく: 6, なな: 7, しち: 7, はち: 8, きゅう: 9, く: 9 };
const ZEN = (s: string) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

export type FixCommand = { kind: 'pick'; n: number } | { kind: 'replace'; from: string; to: string } | { kind: 'script'; word: string; script: 'kata' | 'hira' };

/**
 * A spoken mending, read from words the recogniser gave (no punctuation, a little noise around):
 *  「2番」「にばん」「2」 → pick candidate 2; 「AじゃなくてB」「AではなくB」「AをBに(して/かえて)」 → replace;
 *  「Aはカタカナ」「Aをひらがなで」 → that word's script. Anything else: null (it is just words).
 */
export function parseFixCommand(said: string): FixCommand | null {
  const t = ZEN(said.normalize('NFKC')).replace(/[。、！!？?\s「」]/g, '').replace(/(です|でした|だよ|ね|よ)$/u, '');
  if (!t) return null;
  const num = /^(?:(\d)|(いち|に|さん|よん|し|ご|ろく|なな|しち|はち|きゅう|く))(?:ばん|番|番目|ばんめ|こめ|個目)?(?:で|に(?:して)?|がいい)?$/u.exec(t);
  if (num) {
    const n = num[1] ? Number(num[1]) : NUM_WORDS[num[2]];
    if (n >= 1 && n <= 9 && (num[1] || /ばん|番|個目|こめ/.test(t) || t.length <= 3)) return { kind: 'pick', n };
  }
  const script = /^(.{1,24}?)(?:は|を)(カタカナ|かたかな|片仮名|ひらがな|平仮名)(?:で|に(?:して)?)?$/u.exec(t);
  if (script) return { kind: 'script', word: script[1], script: /カタカナ|かたかな|片仮名/.test(script[2]) ? 'kata' : 'hira' };
  const not = /^(.{1,24}?)(?:じゃなくて|じゃなく|ではなくて|ではなく)(.{1,24})$/u.exec(t);
  if (not) return { kind: 'replace', from: not[1], to: not[2].replace(/(?:に(?:して|かえて|変えて)?|で)$/u, '') || not[2] };
  const swap = /^(.{1,24}?)を(.{1,24}?)に(?:して|かえて|変えて|直して|なおして)$/u.exec(t);
  if (swap) return { kind: 'replace', from: swap[1], to: swap[2] };
  return null;
}

/** a script mending: the word's reading (from the dictionary, else itself) in カタカナ / ひらがな */
export function inScript(word: string, script: 'kata' | 'hira', readingsOf?: (w: string) => string[]): string {
  const r = isKana(word) ? word : (readingsOf?.(word)[0] ?? word);
  return script === 'kata' ? toKata(r) : toHira(r);
}

/** the word around a caret (or the stretch itself): its start and end in the text, by the platform's word breaker */
export function wordAt(text: string, sel: { a: number; b: number }, segment?: (s: string) => { index: number; segment: string; isWordLike?: boolean }[]): { a: number; b: number } | null {
  if (!text) return null;
  if (sel.a !== sel.b) return { a: Math.min(sel.a, sel.b), b: Math.max(sel.a, sel.b) };
  const segs = segment?.(text) ?? fallbackSegments(text);
  const p = sel.a;
  // the word the caret is in, else the word just before it
  let best: { a: number; b: number } | null = null;
  for (const s of segs) {
    if (s.isWordLike === false) continue;
    const a = s.index;
    const b = s.index + s.segment.length;
    if (p > a && p < b) return { a, b };
    if (b === p) best = { a, b };
    if (a === p && !best) best = { a, b };
  }
  return best;
}

/** without Intl.Segmenter: runs of the same script */
function fallbackSegments(text: string): { index: number; segment: string; isWordLike: boolean }[] {
  const out: { index: number; segment: string; isWordLike: boolean }[] = [];
  let i = 0;
  while (i < text.length) {
    const sc = scriptOf(text[i]);
    let j = i + 1;
    while (j < text.length && scriptOf(text[j]) === sc && sc) j++;
    out.push({ index: i, segment: text.slice(i, j), isWordLike: !!sc });
    i = j;
  }
  return out;
}

/** PUT /me/voice-fixes: this device's list (merged with the kept one) */
export const VoiceFixPairsBody = z.object({
  pairs: z.array(z.object({ from: z.string().min(1).max(VOICE_FIX_WORD_MAX), to: z.string().min(1).max(VOICE_FIX_WORD_MAX), n: z.number().int().min(1).max(9999), at: z.number().min(0) })).max(VOICE_FIX_PAIRS_MAX),
});

/** POST /me/voice-fix/ai: more candidates for one word, or the whole sentence mended (only when the member asks) */
export const VoiceFixAiBody = z.object({
  mode: z.enum(['word', 'sentence']),
  text: z.string().trim().min(1).max(300),
  word: z.string().trim().min(1).max(VOICE_FIX_WORD_MAX).optional(),
});
export type VoiceFixAiBody = z.infer<typeof VoiceFixAiBody>;
export type VoiceFixAiResult = { mode: 'word'; candidates: string[]; left: number } | { mode: 'sentence'; text: string; left: number };

/** a whole-sentence mending shown as pieces: kept text and changed stretches (each can be put back with a tap) */
export type FixPiece = { same: string } | { was: string; now: string };
export function diffPieces(before: string, after: string): FixPiece[] {
  const a = [...before];
  const b = [...after];
  // longest common subsequence by characters (sentences are short: at most 300)
  const n = a.length;
  const m = b.length;
  const L: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: FixPiece[] = [];
  let i = 0;
  let j = 0;
  let was = '';
  let now = '';
  const flush = () => {
    if (was || now) out.push({ was, now });
    was = '';
    now = '';
  };
  const same = (c: string) => {
    flush();
    const last = out[out.length - 1];
    if (last && 'same' in last) last.same += c;
    else out.push({ same: c });
  };
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      same(a[i]);
      i++;
      j++;
    } else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) now += b[j++];
    else was += a[i++];
  }
  flush();
  return out;
}

/** the sentence from its pieces, each changed stretch taken as mended or put back */
export const joinPieces = (pieces: FixPiece[], putBack: Set<number> = new Set()) => pieces.map((p, i) => ('same' in p ? p.same : putBack.has(i) ? p.was : p.now)).join('');
