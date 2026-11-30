/**
 * Client 2026-11-30 (one rule for every voice of the app — story lines, members' {name} lines, the name said at once,
 * {bati}'s chat answers, OBOLON / the characters, the ダチ voices): a line may be WRITTEN with 「…」「、、、」「………」, but
 * the voice must not keep a long silence for them — the voice fell far behind the words. Two halves:
 *
 *  1. pauseText — the words SENT to the voice service: a run of 「、」「…」「・・」「。。」 (and the like) becomes one 「、」
 *     between words, and nothing at the start, at the end or next to 。！？. The words on screen stay as written.
 *  2. cutPauses — the sound that comes back, as plain samples (the callers decode / encode it with ffmpeg): the silence
 *     before the first word goes but `headKeepSec`, any pause longer than `overSec` becomes `keepSec` (half of it from
 *     each side: the last word's decay and the next one's breath), the tail after the last word becomes `tailKeepSec`.
 *     Done here rather than by ffmpeg's silenceremove: that filter changed in ffmpeg 6.1 (the API's image has 5.1, the
 *     workflows 6.1) and kept about twice the pause there. The speed and the pitch are not touched (tempo.json holds).
 *
 * Not for singing (a text with [singing]: Fish sings it — its rests are the music) nor for a recording of the client's
 * own (KIMORIN's hum): the callers leave those out.
 */

export interface PauseCut {
  /** below this is silence (dBFS of a short window; the lines are levelled to −18 LUFS, breath / room noise is under it) */
  thresholdDb: number;
  /** a pause longer than this is cut down … */
  overSec: number;
  /** … to this (「間はつめるが、息つぎは残す」) */
  keepSec: number;
  /** the silence kept before the first word and after the last */
  headKeepSec: number;
  tailKeepSec: number;
  /** the window the level is measured in */
  windowSec: number;
  /** each join is crossfaded over this long (no click) */
  fadeSec: number;
}
export const PAUSE_CUT: PauseCut = { thresholdDb: -40, overSec: 0.25, keepSec: 0.15, headKeepSec: 0.04, tailKeepSec: 0.12, windowSec: 0.01, fadeSec: 0.004 };

/** a text Fish sings (its rests are the music): left as it is, and its sound is not cut */
export const isSung = (text: string): boolean => /\[singing\]/i.test(text);

// every way a pause is written: ellipses (… ‥, ・・, ..., 。。), 、 and ， — with spaces between them
const ELLIPSIS = /[…‥]+|・{2,}|\.{3,}|．{2,}|。{2,}/g;
const RUN = /(?:[、，,][ 　]*){2,}|(?:[、，,][ 　]*)*…(?:[ 　、，,…]*)/g;
// a pause next to these is said by the mark itself (or by the end): nothing more is needed
const ENDS = /[。！？!?♪」』）)\]\n]/;
// … and a pause right after an opening bracket is no pause either
const STARTS = /[「『（(\[]/;

/**
 * The words as the voice is to read them (pauses: one 「、」 at most). Idempotent; a sung text is returned unchanged.
 *   「そう、、、か。」→「そう、か。」 「oboloとは、、、」→「oboloとは」 「……ピンポン♪」→「ピンポン♪」 「え……？」→「え？」
 */
export function pauseText(text: string): string {
  if (isSung(text)) return text;
  const t = text.replace(ELLIPSIS, '…');
  const out = t.replace(RUN, (run: string, at: number, all: string) => {
    const before = all.slice(0, at).trimEnd();
    const after = all.slice(at + run.length).trimStart();
    const prev = before.slice(-1);
    if (!before || !after || ENDS.test(prev) || STARTS.test(prev) || ENDS.test(after.charAt(0))) return '';
    return '、';
  });
  const said = out.replace(/[ 　]{2,}/g, ' ').replace(/^[ 　]+|[ 　]+$/g, '');
  // a line that is nothing but a pause (「……」) is sent as written: the voice service needs some words
  return said || text;
}

/** the silent stretches of a voice (sample indices, end exclusive) */
export function silences(pcm: Int16Array, rate: number, c: PauseCut = PAUSE_CUT): { from: number; to: number }[] {
  const win = Math.max(1, Math.round(rate * c.windowSec));
  const limit = 32768 * Math.pow(10, c.thresholdDb / 20);
  const out: { from: number; to: number }[] = [];
  let start = -1;
  for (let i = 0; i < pcm.length; i += win) {
    const end = Math.min(pcm.length, i + win);
    let sum = 0;
    for (let j = i; j < end; j++) sum += pcm[j] * pcm[j];
    const quiet = Math.sqrt(sum / (end - i)) < limit;
    if (quiet && start < 0) start = i;
    if (!quiet && start >= 0) {
      out.push({ from: start, to: i });
      start = -1;
    }
  }
  if (start >= 0) out.push({ from: start, to: pcm.length });
  return out;
}

/**
 * The voice with its long silences cut (see the top of this file). Returns the same array when there is nothing to
 * cut, and the voice as it was when it is all silence (nothing is ever made empty here).
 */
export function cutPauses(pcm: Int16Array, rate: number, c: PauseCut = PAUSE_CUT): Int16Array {
  const gaps = silences(pcm, rate, c);
  if (!gaps.length || (gaps.length === 1 && gaps[0].from === 0 && gaps[0].to === pcm.length)) return pcm;
  const s = (sec: number) => Math.round(sec * rate);
  // the stretches removed
  const drop: { from: number; to: number }[] = [];
  for (const g of gaps) {
    const len = g.to - g.from;
    if (g.from === 0) {
      if (len > s(c.headKeepSec)) drop.push({ from: 0, to: g.to - s(c.headKeepSec) });
    } else if (g.to === pcm.length) {
      if (len > s(c.tailKeepSec)) drop.push({ from: g.from + s(c.tailKeepSec), to: pcm.length });
    } else if (len > s(c.overSec)) {
      const half = s(c.keepSec / 2);
      drop.push({ from: g.from + half, to: g.to - half });
    }
  }
  if (!drop.length) return pcm;
  const fade = Math.max(0, s(c.fadeSec));
  const out = new Int16Array(pcm.length);
  let n = 0;
  let at = 0;
  for (const d of drop) {
    // copy what is kept before this cut
    out.set(pcm.subarray(at, d.from), n);
    n += d.from - at;
    at = d.to;
    // a short crossfade over the join (both sides are near silence: this only takes the edge off)
    const f = Math.min(fade, n, pcm.length - at);
    for (let k = 0; k < f; k++) {
      const w = (k + 1) / (f + 1);
      out[n - f + k] = Math.round(out[n - f + k] * (1 - w) + pcm[at + k] * w);
    }
    at += f;
  }
  out.set(pcm.subarray(at), n);
  n += pcm.length - at;
  return out.slice(0, n);
}
