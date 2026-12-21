import { describe, expect, it } from 'vitest';
import { CALM_LINE_S, LINE_GAP_S, charsPerLine, markTime, messageEnd, retimeToReveal, revealPlan, sequential, splitDisplayLines } from './reveal';
import { lineSeconds, revealTiming } from './revealStyle';

const LONG = 'きょうね、月の魔法でお花がさいたの。ほんとにきれいだったから、あとでいっしょに見にいこうよ。ぜったい気に入ると思う！';

describe('sequential line reveal', () => {
  it('a wrapped long message is split into display lines that each fit one line, and reads back whole', () => {
    const cpl = charsPerLine(560, 32);
    expect(cpl).toBeGreaterThanOrEqual(8);
    const lines = splitDisplayLines(LONG, cpl);
    expect(lines.length).toBeGreaterThan(2);
    lines.forEach((l) => expect([...l].length).toBeLessThanOrEqual(cpl));
    expect(lines.join('')).toBe(LONG);
  });
  it('no two lines are revealing at the same time: each starts after the previous ends plus the gap', () => {
    const lines = splitDisplayLines(LONG, 14);
    const plan = revealPlan([lines]);
    expect(sequential(plan)).toBe(true);
    for (let i = 1; i < plan.length; i++) expect(plan[i].start).toBeCloseTo(plan[i - 1].end + LINE_GAP_S, 6);
    expect(plan[0].start).toBe(0);
    expect(plan[0].end).toBeCloseTo(lineSeconds([...lines[0]].length), 6);
  });
  it('messages that arrive together queue behind the current reveal, in order', () => {
    const a = splitDisplayLines('おはよう、げんき？きょうはいい天気だね', 10);
    const b = ['やったー！'];
    const c = splitDisplayLines('あとでね、またあとで会おうね', 10);
    const plan = revealPlan([a, b, c]);
    expect(sequential(plan)).toBe(true);
    expect(plan.map((l) => l.msg)).toEqual([...a.map(() => 0), 1, ...c.map(() => 2)]);
    const firstOfB = plan.find((l) => l.msg === 1)!;
    const lastOfA = plan.filter((l) => l.msg === 0).pop()!;
    expect(firstOfB.start).toBeGreaterThanOrEqual(lastOfA.end + LINE_GAP_S - 1e-9);
  });
  it('reduced effects: each line appears at once (a short fade) but still one after another', () => {
    const plan = revealPlan([splitDisplayLines(LONG, 14)], { calm: true });
    expect(sequential(plan)).toBe(true);
    plan.forEach((l) => expect(l.end - l.start).toBeCloseTo(CALM_LINE_S, 6));
  });
  it('the message end is the last line end; the sticker marks follow the same schedule', () => {
    const lines = splitDisplayLines(LONG, 14);
    const plan = revealPlan([lines]);
    expect(messageEnd(lines)).toBeCloseTo(plan[plan.length - 1].end, 6);
    const t = markTime(lines);
    expect(t(0)).toBe(0);
    expect(t([...lines[0]].length)).toBeCloseTo(plan[1].start, 6); // the first character of line 2 appears when line 2 starts
    const n0 = [...lines[0]].length;
    expect(t(n0 + 3)).toBeCloseTo(plan[1].start + revealTiming([...lines[1]].length).delays[3], 6);
  });
});

describe('the figure follows the reveal pace', () => {
  const lines = splitDisplayLines(LONG, 14);
  const base = { seconds: 9, span: 9, slotMarks: [{ at: 7.7, slot: 'happy', ch: 20 }, { at: 1, slot: 'x' }] };
  it('its talk / sticker loop ends when the text has finished appearing (not at the old voice pace)', () => {
    const r = retimeToReveal(base, lines);
    expect(r.seconds).toBeCloseTo(messageEnd(lines), 6);
    expect(r.span).toBe(r.seconds);
    expect(r.seconds).toBeLessThan(base.seconds / 2);
  });
  it('a mark lands on its character in the per-character schedule; a faster speed moves it earlier; marks without a position are kept', () => {
    const slow = retimeToReveal(base, lines, { speed: 1 });
    const fast = retimeToReveal(base, lines, { speed: 2.5 });
    expect(slow.slotMarks[0].at).toBeCloseTo(markTime(lines, { speed: 1 })(20), 6);
    expect(fast.slotMarks[0].at).toBeLessThan(slow.slotMarks[0].at);
    expect(slow.slotMarks[1]).toEqual({ at: 1, slot: 'x' });
    expect(fast.slotMarks[0].at).toBeGreaterThan(0);
  });
});
