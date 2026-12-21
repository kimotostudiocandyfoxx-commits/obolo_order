import { chunkText } from './chunks';
import { fixLines } from './wrap';
import { DEFAULT_REVEAL, SPEED_DEFAULT, lineSeconds, revealTiming, type RevealStyle } from './revealStyle';

/**
 * STRICTLY SEQUENTIAL line reveal (owner 12/20: two lines must never start appearing at the same time). A message is split into DISPLAY LINES — each short
 * enough to fit one visual line at the current width and font size — and the lines appear ONE AT A TIME at the voice pace: the next line starts only after the
 * previous one has finished appearing plus a short natural gap, in order; messages that arrive together queue behind the current reveal. Pure numbers, tested.
 */
export const LINE_GAP_S = 0.1; // was 0.15 before the faster reveal (R136)
/** the wait after the last line of a message before the next message may begin */
export const MESSAGE_GAP_S = 0.3;
/** in reduced effects a line appears at once (a short fade), still one after another */
export const CALM_LINE_S = 0.3;

/** how many characters fit one visual line (kanji run bigger than kana in the manga typography: a conservative 1.3 em each) */
export const charsPerLine = (widthPx: number, basePx: number): number => Math.max(8, Math.floor(widthPx / (basePx * 1.3)));

/** a message as display lines: sentence ends first, then commas, then by length; every line is at most `cpl` characters; joined they give the text back */
export const splitDisplayLines = (text: string, cpl: number, extra = 0): string[] => fixLines(chunkText(text, cpl), cpl, extra);

export type RevealLine = { msg: number; line: number; text: string; start: number; end: number };

/**
 * The reveal schedule of a queue of messages (each a list of display lines): global seconds, one line at a time, `gap` between lines (and between
 * messages). `calm` = each line takes CALM_LINE_S instead of its voice-pace time.
 */
export function revealPlan(messages: readonly (readonly string[])[], o: { gap?: number; calm?: boolean; t0?: number; style?: RevealStyle; speed?: number } = {}): RevealLine[] {
  const gap = o.gap ?? LINE_GAP_S;
  let t = o.t0 ?? 0;
  const out: RevealLine[] = [];
  messages.forEach((lines, msg) =>
    lines.forEach((text, line) => {
      const dur = o.calm ? CALM_LINE_S : lineSeconds([...text].length, o.style ?? DEFAULT_REVEAL, o.speed ?? SPEED_DEFAULT);
      out.push({ msg, line, text, start: t, end: t + dur });
      t += dur + gap;
    }),
  );
  return out;
}

/** true when no two lines are revealing at the same time and they are in order */
export function sequential(plan: readonly RevealLine[]): boolean {
  for (let i = 1; i < plan.length; i++) if (plan[i].start < plan[i - 1].end - 1e-9) return false;
  return true;
}

/** the time the whole message has finished appearing (the figure keeps speaking until then) */
export const messageEnd = (lines: readonly string[], o: { style?: RevealStyle; speed?: number } = {}): number => { const p = revealPlan([lines], o); return p.length ? p[p.length - 1].end : 0; };

/**
 * The sender's marks (character positions of the whole text, the lines joined) as times on THE REVEAL schedule: character i of line k appears at the line's
 * start (same gaps as revealPlan) plus its own delay in that line, so the figure's sticker switches land when the words appear.
 */
export function markTime(lines: readonly string[], o: { style?: RevealStyle; speed?: number } = {}): (i: number) => number {
  const style = o.style ?? DEFAULT_REVEAL;
  const speed = o.speed ?? SPEED_DEFAULT;
  const plan = revealPlan([lines], { style, speed });
  const starts: { from: number; at: number; delays: number[] }[] = [];
  let from = 0;
  plan.forEach((l) => { const n = [...l.text].length; starts.push({ from, at: l.start, delays: revealTiming(n, style, speed).delays }); from += n; });
  return (i: number) => {
    let k = starts[0];
    for (const s of starts) if (i >= s.from) k = s;
    return k ? k.at + (k.delays[Math.min(k.delays.length - 1, i - k.from)] ?? 0) : 0;
  };
}

/**
 * The figure follows the REVEAL pace (not the old voice pace): its talk / sticker loop (`seconds`, `span`) ends when the lines have finished appearing and
 * the marks {at, slot} are timed against the per-character schedule. `ch` (the mark's character index) is kept by the adapter for this.
 */
export function retimeToReveal<P extends { seconds: number; span: number; slotMarks: { at: number; slot: string; ch?: number }[] }>(plan: P, lines: readonly string[], o: { style?: RevealStyle; speed?: number } = {}): P {
  const end = Math.max(0.5, messageEnd(lines, o));
  const t = markTime(lines, o);
  return { ...plan, seconds: end, span: end, slotMarks: plan.slotMarks.map((k) => (k.ch == null ? k : { ...k, at: t(k.ch) })) };
}
