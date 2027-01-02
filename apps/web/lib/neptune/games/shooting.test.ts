import { describe, expect, it } from 'vitest';
import { BubbleShoot, SHOOT } from './shooting';
import { emptyCtl, LH } from './types';

const run = (g: BubbleShoot, sec: number, c = emptyCtl()) => { for (let i = 0; i < Math.round(sec * 60); i++) g.update(1 / 60, c); };
const A = () => { const c = emptyCtl(); c.hit.a = true; return c; };
describe('BubbleShoot', () => {
  it('up / down moves the shooter within the screen; a finger drags it', () => {
    const g = new BubbleShoot(); g.init(1); const c = emptyCtl(); c.up = true; run(g, 3, c); expect(g.y).toBe(16); c.up = false; c.down = true; run(g, 3, c); expect(g.y).toBe(LH - 16);
    const h = new BubbleShoot(); h.init(1); const d = emptyCtl(); d.pointer = { x: 50, y: 30, down: true, pressed: false, released: false }; run(h, 2, d); expect(h.y).toBeCloseTo(30, 0);
  });
  it('A blows a bubble with a short cooldown and at most five in the water', () => {
    const g = new BubbleShoot(); g.init(1); expect(g.fire()).toBe(true); expect(g.fire()).toBe(false); run(g, SHOOT.cooldown + 0.05); expect(g.fire()).toBe(true);
    const h = new BubbleShoot(); h.init(1); for (let i = 0; i < 12; i++) { h.update(1 / 60, A()); run(h, SHOOT.cooldown + 0.02); if (h.shots.length > SHOOT.maxBubbles) throw new Error('too many'); }
  });
  it('a bubble that reaches a jelly pops it for 10 (30 if golden) and the chain adds a little', () => {
    const g = new BubbleShoot(); g.init(1); g.jellies = [{ x: 120, y: g.y, vx: 0, color: 0, gold: false, bob: 0, hp: 1 }, { x: 170, y: g.y, vx: 0, color: 1, gold: true, bob: 0, hp: 1 }]; g.fire(); run(g, 1.2);
    expect(g.hits).toBe(1); expect(g.score()).toBe(10); run(g, 0.3); g.fire(); run(g, 1.2); expect(g.hits).toBe(2); expect(g.score()).toBe(10 + 30 + 2);
  });
  it('a friendly fish bounces the bubble and only breaks the chain, no points lost', () => {
    const g = new BubbleShoot(); g.init(1); g.chain = 3; g.pts = 50; g.fish = [{ x: 100, y: g.y, vx: 0, kind: 0 }]; g.fire(); run(g, 1); expect(g.chain).toBe(0); expect(g.score()).toBe(50); expect(g.sounds()).toContain('poyo');
  });
  it('jellies keep coming, nothing is ever lost, the round is 75 seconds', () => {
    const g = new BubbleShoot(); g.init(2); run(g, 20); expect(g.jellies.length + g.fish.length).toBeGreaterThan(2); expect(g.done()).toBe(false); expect(g.duration).toBe(75);
  });
  it('the same seed gives the same course', () => { const a = new BubbleShoot(), b = new BubbleShoot(); a.init(5); b.init(5); run(a, 10); run(b, 10); expect(a.jellies.map((j) => Math.round(j.y))).toEqual(b.jellies.map((j) => Math.round(j.y))); });
});
