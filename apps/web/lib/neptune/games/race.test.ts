import { describe, expect, it } from 'vitest';
import { COURSE, TurtleRace } from './race';
import { emptyCtl } from './types';

const run = (g: TurtleRace, sec: number, c = emptyCtl()) => { for (let i = 0; i < Math.round(sec * 60); i++) g.update(1 / 60, c); };
const hit = (k: 'up' | 'down' | 'a') => { const c = emptyCtl(); c.hit[k] = true; return c; };
describe('TurtleRace', () => {
  it('swims forward by itself and changes lane within the four lanes', () => {
    const g = new TurtleRace(); g.init(1); run(g, 1); expect(g.x).toBeGreaterThan(30); g.update(1 / 60, hit('up')); g.update(1 / 60, hit('up')); g.update(1 / 60, hit('up')); expect(g.lane).toBe(0);
    for (let i = 0; i < 6; i++) g.update(1 / 60, hit('down')); expect(g.lane).toBe(COURSE.lanes - 1);
  });
  it('a rock slows the turtle once, then it has a short grace', () => {
    const g = new TurtleRace(); g.init(1); g.rocks = [{ x: 20, lane: g.lane, got: false }]; g.gems = []; run(g, 1); expect(g.slowT).toBeGreaterThan(0); expect(g.sounds()).toContain('thump'); const x1 = g.x; run(g, 0.5); expect(g.x - x1).toBeLessThan(0.5 * COURSE.base * 0.9);
  });
  it('pearls fill the dash meter (three at most) and A spends one for a faster swim', () => {
    const g = new TurtleRace(); g.init(1); g.rocks = []; g.gems = [30, 60, 90, 120].map((x) => ({ x, lane: g.lane, got: false })); run(g, 4); expect(g.energy).toBe(3); expect(g.pearls).toBe(4);
    const x0 = g.x; g.update(1 / 60, hit('a')); expect(g.energy).toBe(2); run(g, 1); expect(g.x - x0).toBeGreaterThan(COURSE.base * 1.3);
  });
  it('tapping another lane moves there, tapping your own lane dashes', () => {
    const g = new TurtleRace(); g.init(1); g.energy = 1; const c = emptyCtl(); c.pointer = { x: 50, y: COURSE.y0 + 3.5 * COURSE.laneH, down: true, pressed: true, released: false }; g.update(1 / 60, c); expect(g.lane).toBe(3);
    const d = emptyCtl(); d.pointer = { x: 50, y: COURSE.y0 + 3.5 * COURSE.laneH, down: true, pressed: true, released: false }; g.update(1 / 60, d); expect(g.energy).toBe(0);
  });
  it('finishing gives a place and a score; the round ends a moment later', () => {
    const g = new TurtleRace(); g.init(2); g.rocks = []; g.gems = []; g.x = COURSE.length - 2; g.cpus.forEach((q) => { q.x = 100; }); run(g, 0.2); expect(g.finished).toBe(true); expect(g.place).toBe(1); expect(g.score()).toBeGreaterThanOrEqual(400); expect(g.done()).toBe(false); run(g, 1.5); expect(g.done()).toBe(true);
  });
  it('arriving after the others gives a lower place', () => {
    const g = new TurtleRace(); g.init(2); g.rocks = []; g.gems = []; g.x = COURSE.length - 2; g.cpus.forEach((q) => { q.x = COURSE.length + 5; }); run(g, 0.1); expect(g.place).toBe(4);
  });
  it('a clean run with no mistakes wins or nearly wins, a run never finishes under 50 seconds', () => {
    const g = new TurtleRace(); g.init(3); g.rocks = []; run(g, 120); expect(g.finished).toBe(true); expect(g.finishTime).toBeGreaterThan(50); expect(g.place).toBeLessThanOrEqual(2);
  });
  it('a round lasts between 60 and 120 seconds', () => { const d = new TurtleRace().duration; expect(d).toBeGreaterThanOrEqual(60); expect(d).toBeLessThanOrEqual(120); });
});
