import { describe, expect, it } from 'vitest';
import { pickQuestions, QUESTIONS, QUIZ, SeaQuiz } from './quiz';
import { emptyCtl } from './types';

const run = (g: SeaQuiz, sec: number, c = emptyCtl()) => { for (let i = 0; i < Math.round(sec * 60); i++) g.update(1 / 60, c); };
describe('quiz questions', () => {
  it('every question has 2 or 3 different short answers and exactly one true one', () => {
    for (const q of QUESTIONS) { expect([2, 3]).toContain(q.a.length); expect(new Set(q.a).size).toBe(q.a.length); expect(q.right).toBeGreaterThanOrEqual(0); expect(q.right).toBeLessThan(q.a.length); expect(q.q.length).toBeLessThanOrEqual(24); for (const a of q.a) expect(a.length).toBeLessThanOrEqual(8); }
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(14); expect(new Set(QUESTIONS.map((q) => q.q)).size).toBe(QUESTIONS.length);
  });
  it('the true answer stays the true answer after mixing, for many seeds', () => {
    for (let s = 1; s < 40; s++) for (const it of pickQuestions(s)) { const src = QUESTIONS.find((q) => q.q === it.q)!; expect(it.a[it.right]).toBe(src.a[src.right]); expect(new Set(it.q).size).toBeGreaterThan(0); }
    expect(pickQuestions(3)).toEqual(pickQuestions(3)); expect(pickQuestions(3)).not.toEqual(pickQuestions(4)); expect(new Set(pickQuestions(5).map((q) => q.q)).size).toBe(QUIZ.count);
  });
  it('the text has no emoji and no letters that a child could not read as kana / katakana / digits', () => {
    for (const q of QUESTIONS) for (const s of [q.q, ...q.a]) expect(/[\u{1F300}-\u{1FAFF}]|[A-Za-z]/u.test(s)).toBe(false);
  });
});
describe('SeaQuiz', () => {
  it('a right answer scores 100 plus a speed bonus, a wrong one nothing, and the next question follows', () => {
    const g = new SeaQuiz(); g.init(1); g.answer(g.cur.right); expect(g.score()).toBeGreaterThanOrEqual(130); expect(g.score()).toBeLessThanOrEqual(140); run(g, QUIZ.feedback + 0.1); expect(g.n).toBe(1);
    const before = g.score(); g.answer((g.cur.right + 1) % g.cur.a.length); expect(g.score()).toBe(before);
  });
  it('time running out counts as wrong and moves on', () => { const g = new SeaQuiz(); g.init(1); run(g, QUIZ.seconds + 0.5); expect(g.picked).toBe(-1); run(g, QUIZ.feedback + 0.2); expect(g.n).toBe(1); expect(g.score()).toBe(0); });
  it('left / right and A choose; touching an answer answers at once', () => {
    const g = new SeaQuiz(); g.init(2); const r = emptyCtl(); r.hit.right = true; g.update(1 / 60, r); expect(g.sel).toBe(1); const a = emptyCtl(); a.hit.a = true; g.update(1 / 60, a); expect(g.picked).toBe(1);
    const h = new SeaQuiz(); h.init(2); const cnt = h.cur.a.length; const w = cnt === 2 ? 96 : 68, total = cnt * w + (cnt - 1) * 8, x0 = (240 - total) / 2; const c = emptyCtl(); c.pointer = { x: x0 + w / 2, y: 80, down: true, pressed: true, released: false }; h.update(1 / 60, c); expect(h.picked).toBe(0);
  });
  it('ten questions make a round of about a minute and then it is done', () => {
    const g = new SeaQuiz(); g.init(3); let guard = 0; while (!g.done() && guard++ < 60 * 200) { if (g.picked === null && g.left < QUIZ.seconds - 3) g.answer(g.cur.right); g.update(1 / 60, emptyCtl()); } expect(g.done()).toBe(true); expect(g.right).toBe(10); expect(g.score()).toBeGreaterThan(1000);
    expect(guard / 60).toBeGreaterThan(40); expect(guard / 60).toBeLessThan(110);
  });
});
