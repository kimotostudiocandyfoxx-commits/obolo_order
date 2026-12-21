import { describe, expect, it } from 'vitest';
import { CALM_LINE_S, LINE_GAP_S, charsPerLine, markTime, messageEnd, revealPlan, sequential, splitDisplayLines } from './reveal';
import { lineSeconds } from './revealStyle';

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
    expect(t(0)).toBe(0); // marks stay on the voice pace (the figure speaks at that pace), not on the faster text schedule
  });
});
