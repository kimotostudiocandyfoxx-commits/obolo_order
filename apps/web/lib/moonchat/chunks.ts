import { speakSeconds } from './mouth';

/**
 * A long message floats as short lines (the chat keeps lines short): cut after 。！？… and line breaks, then pack up to `max` characters;
 * a run with no stop is cut at a comma or, last, at `max`. Joined, the chunks give the text back (whitespace at the cuts aside).
 */
export function chunkText(text: string, max = 44): string[] {
  const t = (text ?? '').replace(/\r/g, '').trim();
  if (!t) return [];
  const sentences = t.split(/(?<=[。！？!?…\n])/u).map((s) => s.replace(/\n/g, '').trim()).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  const push = () => { if (cur) out.push(cur); cur = ''; };
  const add = (s: string) => {
    if ([...cur].length + [...s].length <= max) cur += s;
    else { push(); cur = s; }
  };
  for (const s of sentences) {
    if ([...s].length <= max) { add(s); continue; }
    // a long sentence: at commas, else by length
    for (const part of s.split(/(?<=[、，,])/u)) {
      const cs = [...part];
      if (cs.length <= max) add(part);
      else for (let i = 0; i < cs.length; i += max) add(cs.slice(i, i + max).join(''));
    }
  }
  push();
  return out;
}

/**
 * When each character of a message appears when it is played as `chunks` (the chat's voice pace): chunk k starts after the earlier chunks
 * (their speaking time + a short gap), and its characters follow at min(0.14 s, its speaking time / its length). Returns seconds for a
 * character index of the whole text (the chunks joined). Used to turn the sender's marks (character positions) into times.
 */
export function charTimes(chunks: string[]): (i: number) => number {
  const starts: { from: number; at: number; per: number }[] = [];
  let at = 0;
  let from = 0;
  for (const c of chunks) {
    const n = [...c].length || 1;
    const dur = speakSeconds(c);
    starts.push({ from, at, per: Math.min(0.14, dur / n) });
    from += [...c].length;
    at += dur + 0.15;
  }
  return (i: number) => {
    let k = starts[0];
    for (const s of starts) if (i >= s.from) k = s;
    return k ? k.at + (i - k.from) * k.per : 0;
  };
}
/** the time the last chunk is done */
export const scheduleEnd = (chunks: string[]): number => chunks.reduce((a, c) => a + speakSeconds(c) + 0.15, 0);
