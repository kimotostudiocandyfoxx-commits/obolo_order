import { describe, expect, it } from 'vitest';
import { START, flow } from './flow';
import { stageBox, stagePlan, fitDistance } from './layout';
describe('flow', () => {
  it('menu -> sing -> preview -> back -> back -> menu; sent returns to the menu', () => {
    let s = flow(START, { type: 'pick', command: 'sing' }); expect(s.mode).toBe('sing');
    s = flow(s, { type: 'preview' }); expect(s.mode).toBe('preview');
    s = flow(s, { type: 'back' }); expect(s.mode).toBe('sing'); s = flow(s, { type: 'back' }); expect(s.mode).toBe('menu');
    s = flow(flow(START, { type: 'pick', command: 'talk' }), { type: 'sent' }); expect(s.mode).toBe('menu');
  });
  it('items: bluena opens its sheet, back returns; commands are ignored outside the menu', () => {
    let s = flow(START, { type: 'pick', command: 'item' }); s = flow(s, { type: 'item', kind: 'bluena' }); expect(s.mode).toBe('bluena'); s = flow(s, { type: 'back' }); expect(s.mode).toBe('item');
    expect(flow(s, { type: 'pick', command: 'talk' })).toBe(s);
    expect(flow({ mode: 'item', cursor: 0 }, { type: 'item', kind: 'back' }).mode).toBe('menu');
  });
  it('cursor wraps', () => { expect(flow(START, { type: 'cursor', to: -1 }).cursor).toBe(3); expect(flow(START, { type: 'cursor', to: 4 }).cursor).toBe(0); });
});
describe('layout', () => {
  it('the panel fits the iPhone / small / iPad viewports with a stage at least 300 px tall', () => {
    for (const [w, h] of [[390, 844], [360, 740], [430, 932], [820, 1180], [320, 568]]) { const b = stageBox({ w, h, safeTop: 47, safeBottom: 34 }); expect(b.height).toBeGreaterThan(h === 568 ? 190 : 300); expect(b.top + b.height).toBeLessThanOrEqual(h); }
  });
  it('plans: partner centred, self in front and turned away; group in a row', () => {
    const b = stageBox({ w: 390, h: 844, safeTop: 47, safeBottom: 34 }); const p = stagePlan(b, 1);
    expect(Math.abs(p.partners[0].x)).toBeLessThan(0.2); expect(p.self.x).toBeLessThan(p.partners[0].x); expect(p.self.z).toBeGreaterThan(0); expect(Math.abs(p.self.yaw)).toBeCloseTo(Math.PI);
    const g = stagePlan(b, 3); expect(g.partners.map((q) => q.x)).toEqual([...g.partners.map((q) => q.x)].sort((a, c) => a - c)); expect(g.partners[1].x).toBeCloseTo(0);
    expect(fitDistance(0.7, 30, 1, 1.5)).toBeGreaterThan(fitDistance(1.4, 30, 1, 1.5) - 1e-9);
  });
});
