import { describe, expect, it } from 'vitest';
import { CosyTank, TANK } from './cosy';
import { emptyCtl, LW } from './types';

const run = (g: CosyTank, sec: number, c = emptyCtl()) => { for (let i = 0; i < Math.round(sec * 60); i++) g.update(1 / 60, c); };
describe('CosyTank', () => {
  it('food drops only while there is some left, refills over time, and the fish eat it for 10 each', () => {
    const g = new CosyTank(); g.init(1); for (let i = 0; i < TANK.foodMax; i++) expect(g.use(120)).toBe(true); expect(g.use(120)).toBe(false); expect(g.supply).toBe(0); run(g, TANK.foodEvery + 0.2); expect(g.supply).toBe(1);
    const h = new CosyTank(); h.init(1); h.use(h.fish[0].x); run(h, 12); expect(h.eaten).toBe(1); expect(h.score()).toBeGreaterThanOrEqual(10);
  });
  it('up / down change the tool, A uses it at the hand, left / right move the hand', () => {
    const g = new CosyTank(); g.init(1); const d = emptyCtl(); d.hit.down = true; g.update(1 / 60, d); expect(g.toolName).toBe('coral'); const r = emptyCtl(); r.right = true; run(g, 0.5, r); expect(g.hand).toBeGreaterThan(LW / 2 + 30);
    const a = emptyCtl(); a.hit.a = true; g.update(1 / 60, a); expect(g.deco).toHaveLength(1); expect(g.deco[0].kind).toBe('coral');
    const u = emptyCtl(); u.hit.up = true; g.update(1 / 60, u); g.update(1 / 60, u); expect(g.toolName).toBe('chest');
  });
  it('at most six decorations: the oldest makes room for a new one', () => { const g = new CosyTank(); g.init(1); g.tool = 1; for (let i = 0; i < 9; i++) g.use(20 + i * 20); expect(g.deco).toHaveLength(TANK.maxDeco); expect(g.deco[g.deco.length - 1].x).toBe(180); });
  it('touching a tool button picks it, touching the water uses the tool there', () => {
    const g = new CosyTank(); g.init(1); const x = LW - 16 - TANK.tools.length * 20 + 3 * 20 + 10; const c = emptyCtl(); c.pointer = { x, y: 27, down: true, pressed: true, released: false }; g.update(1 / 60, c); expect(g.toolName).toBe('house');
    const w = emptyCtl(); w.pointer = { x: 100, y: 60, down: true, pressed: true, released: false }; g.update(1 / 60, w); expect(g.deco).toHaveLength(1); expect(g.hand).toBe(100);
  });
  it('fish that linger near a decoration add cosy points, and nothing can go wrong (never done by itself)', () => {
    const g = new CosyTank(); g.init(2); g.tool = 2; for (const f of g.fish) g.use(f.x); run(g, 30); expect(g.cosy).toBeGreaterThan(0); expect(g.done()).toBe(false); expect(g.duration).toBe(90);
  });
});
