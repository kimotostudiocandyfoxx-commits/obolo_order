import { describe, expect, it } from 'vitest';
import { BubbleJump, JUMP } from './action';
import { emptyCtl, LW } from './types';

const step = (g: BubbleJump, sec: number, c = emptyCtl()) => { for (let i = 0; i < Math.round(sec * 60); i++) g.update(1 / 60, c); };
describe('BubbleJump', () => {
  it('the jelly hops by itself off the first bubble and climbs', () => {
    const g = new BubbleJump(); g.init(5); step(g, 0.6); expect(g.top).toBeGreaterThan(20); expect(g.done()).toBe(false);
  });
  it('steering moves it sideways and wraps at the edges', () => {
    const g = new BubbleJump(); g.init(5); const c = emptyCtl(); c.right = true; step(g, 0.3, c); expect(g.x).toBeGreaterThan(LW / 2 + 20);
    g.x = LW + 2; step(g, 0.1, c); expect(g.x).toBeLessThan(40);
  });
  it('dragging on the screen steers towards the finger', () => {
    const g = new BubbleJump(); g.init(5); const c = emptyCtl(); c.pointer.down = true; c.pointer.x = 40; step(g, 0.4, c); expect(g.x).toBeLessThan(LW / 2 - 20);
  });
  it('falling below the screen ends the round', () => {
    const g = new BubbleJump(); g.init(5); g.bubbles = []; g.next = 1e9; step(g, 3); expect(g.done()).toBe(true);
  });
  it('a spring bubble hops higher than a plain one, a pink one pops', () => {
    const a = new BubbleJump(); a.init(1); a.bubbles = [{ x: a.x, y: -8, w: 44, kind: 'spring', gone: false, gem: false }]; a.next = 1e9; a.y = 0; a.vy = -10; a.update(1 / 60, emptyCtl()); expect(a.vy).toBeGreaterThan(JUMP.hop);
    const b = new BubbleJump(); b.init(1); b.bubbles = [{ x: b.x, y: -8, w: 44, kind: 'pink', gone: false, gem: false }]; b.next = 1e9; b.y = 0; b.vy = -10; b.update(1 / 60, emptyCtl()); expect(b.bubbles[0].gone).toBe(true); expect(b.sounds()).toContain('pop');
  });
  it('pearls add 5 each and height adds 1 per 5 units; the same seed gives the same course', () => {
    const g = new BubbleJump(); g.init(9); g.gems = 2; g.top = 100; expect(g.score()).toBe(30);
    const a = new BubbleJump(), b = new BubbleJump(); a.init(4); b.init(4); expect(a.bubbles.map((q) => q.x)).toEqual(b.bubbles.map((q) => q.x));
  });
  it('every gap is within reach of one hop (the course can always be climbed)', () => {
    const g = new BubbleJump(); g.init(3); g.cam = 5000; (g as unknown as { fill(): void }).fill(); const ys = g.bubbles.map((q) => q.y).sort((p, q) => p - q); const hopH = (JUMP.hop * JUMP.hop) / (2 * JUMP.g); for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeLessThan(hopH);
  });
  it('a round lasts between 60 and 120 seconds', () => { const d = new BubbleJump().duration; expect(d).toBeGreaterThanOrEqual(60); expect(d).toBeLessThanOrEqual(120); });
});
