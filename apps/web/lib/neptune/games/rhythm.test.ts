import { describe, expect, it } from 'vitest';
import { BEAT, makeChart, SEC, ShellBeat } from './rhythm';
import { emptyCtl } from './types';

const press = (k: 'up' | 'a' | 'down') => { const c = emptyCtl(); c.hit[k] = true; return c; };
const goto = (g: ShellBeat, t: number) => { while (g.song < t - 1e-9) g.update(Math.min(0.016, t - g.song), emptyCtl()); };
describe('rhythm chart', () => {
  it('is repeatable from the seed, sorted, and a minute or so long', () => {
    const a = makeChart(3), b = makeChart(3); expect(a).toEqual(b); for (let i = 1; i < a.length; i++) expect(a[i].t).toBeGreaterThanOrEqual(a[i - 1].t);
    const end = a[a.length - 1].t; expect(end).toBeGreaterThan(55); expect(end).toBeLessThan(75); expect(a.length).toBeGreaterThan(70); expect(makeChart(4)).not.toEqual(a);
  });
  it('uses every row and never two shells on one row closer than an eighth', () => {
    const a = makeChart(5); expect(new Set(a.map((n) => n.lane)).size).toBe(BEAT.rows);
    for (const lane of [0, 1, 2]) { const ts = a.filter((n) => n.lane === lane).map((n) => n.t); for (let i = 1; i < ts.length; i++) expect(ts[i] - ts[i - 1]).toBeGreaterThan(SEC * 0.4); }
  });
});
describe('ShellBeat', () => {
  it('a tap right on the beat is perfect, a little off is good, far off does nothing', () => {
    const g = new ShellBeat(); g.init(1); const n = g.notes[0]; goto(g, n.t); expect(g.hitLane(n.lane)).toBe(2); expect(g.score()).toBeGreaterThanOrEqual(10);
    const h = new ShellBeat(); h.init(1); const m = h.notes[0]; goto(h, m.t - 0.12); expect(h.hitLane(m.lane)).toBe(1); const k = new ShellBeat(); k.init(1); goto(k, k.notes[0].t - 0.5); expect(k.hitLane(k.notes[0].lane)).toBe(0);
  });
  it('a tap on the wrong row does not hit', () => { const g = new ShellBeat(); g.init(1); const n = g.notes[0]; goto(g, n.t); expect(g.hitLane((n.lane + 1) % 3)).toBe(0); });
  it('a shell that is not tapped is missed and breaks the combo', () => {
    const g = new ShellBeat(); g.init(1); g.combo = 7; goto(g, g.notes[0].t + BEAT.good + 0.05); expect(g.miss).toBe(1); expect(g.combo).toBe(0); expect(g.notes[0].state).toBe(3);
  });
  it('up / A / down (and touch on the rows) tap rows 0 / 1 / 2', () => {
    const g = new ShellBeat(); g.init(1); g.notes = [{ t: 1, lane: 0, state: 0 }, { t: 1, lane: 1, state: 0 }, { t: 1, lane: 2, state: 0 }]; goto(g, 1);
    g.update(0, press('up')); g.update(0, press('a')); const c = emptyCtl(); c.pointer = { x: 40, y: BEAT.y0 + 2.5 * BEAT.rowH, down: true, pressed: true, released: false }; g.update(0, c);
    expect(g.notes.map((n) => n.state)).toEqual([2, 2, 2]);
  });
  it('keeps the beat with existing sounds: a thump on the bar, ticks between', () => {
    const g = new ShellBeat(); g.init(1); const all: string[] = []; for (let i = 0; i < 60 * 8; i++) { g.update(1 / 60, emptyCtl()); all.push(...g.sounds()); } expect(all.filter((s) => s === 'thump').length).toBeGreaterThanOrEqual(1); expect(all.filter((s) => s === 'tick').length).toBeGreaterThanOrEqual(3);
  });
  it('the round ends after the last shell and a full clean run scores well', () => {
    const g = new ShellBeat(); g.init(2); let guard = 0; while (!g.done() && guard++ < 60 * 200) { const n = g.notes.find((q) => q.state === 0 && q.t - g.song < 0.0085); if (n) { g.hitLane(n.lane); } g.update(1 / 120, emptyCtl()); } expect(g.done()).toBe(true); expect(g.miss).toBeLessThan(3); expect(g.score()).toBeGreaterThan(800);
  });
  it('a round lasts between 60 and 120 seconds', () => { const d = new ShellBeat().duration; expect(d).toBeGreaterThanOrEqual(60); expect(d).toBeLessThanOrEqual(120); });
});
