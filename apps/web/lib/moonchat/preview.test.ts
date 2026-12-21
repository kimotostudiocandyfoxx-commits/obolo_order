import { describe, expect, it, vi } from 'vitest';
import { PREVIEW, PreviewMachine, bubbleGeom, bubblePath, frameAt, planPreview } from './preview';

const base = { enabled: true, sticker: 'motion' as const, stickerMs: 2000, speakMs: 3000, calm: false };

describe('planPreview', () => {
  it('motion sticker: 1.0-1.8 s total, sticker length capped, the bubble slides', () => {
    const a = planPreview(base)!;
    expect(a.kind).toBe('bubble');
    expect(a.slide).toBe(true); expect(a.sticker).toBe(true);
    expect(a.totalMs).toBeGreaterThanOrEqual(1000);
    expect(a.totalMs).toBeLessThanOrEqual(1800);
    expect(a.holdMs).toBe(PREVIEW.maxHoldMs);
    const short = planPreview({ ...base, stickerMs: 100, speakMs: 100 })!;
    expect(short.totalMs).toBeGreaterThanOrEqual(1000);
    expect(short.holdMs).toBe(PREVIEW.minHoldMs);
  });
  it('none / off = no preview; still = a 0.5 s echo that still slides; calm = a plain 0.8 s fade in place, no slide', () => {
    expect(planPreview({ ...base, sticker: 'none' })).toBeNull();
    expect(planPreview({ ...base, enabled: false })).toBeNull();
    const echo = planPreview({ ...base, sticker: 'still' })!;
    expect(echo.totalMs).toBe(500);
    expect(echo.slide).toBe(true); expect(echo.sticker).toBe(false);
    const calm = planPreview({ ...base, calm: true })!;
    expect(calm.kind).toBe('fade');
    expect(calm.totalMs).toBe(800);
    expect(calm.slide).toBe(false);
    expect(planPreview({ ...base, calm: true, sticker: 'none' })).toBeNull();
  });
});

describe('frameAt', () => {
  const p = planPreview(base)!;
  it('slides in, holds, slides out, ends idle', () => {
    expect(frameAt(p, 0)).toMatchObject({ phase: 'previewing', own: 0 });
    expect(frameAt(p, p.inMs).own).toBe(1);
    expect(frameAt(p, p.inMs + 10).phase).toBe('previewing');
    const out = frameAt(p, p.inMs + p.holdMs + p.outMs / 2);
    expect(out.phase).toBe('returning');
    expect(out.own).toBeGreaterThan(0);
    expect(out.own).toBeLessThan(1);
    expect(frameAt(p, p.totalMs).phase).toBe('idle');
  });
  it('own rises 0 -> 1 monotonically on the way in and falls 1 -> 0 on the way out', () => {
    let last = -1;
    for (let t = 0; t <= p.inMs; t += 10) { const f = frameAt(p, t); expect(f.own).toBeGreaterThanOrEqual(last - 1e-9); last = f.own; }
    last = 2;
    for (let t = p.inMs + p.holdMs; t < p.totalMs; t += 10) { const f = frameAt(p, t); expect(f.own).toBeLessThanOrEqual(last + 1e-9); last = f.own; }
  });
});

describe('bubbleGeom: where the bubble is (owner 12/21)', () => {
  const ipad = bubbleGeom({ w: 1180, h: 820, bottomUi: 150 });
  const phone = bubbleGeom({ w: 390, h: 844, bottomUi: 170 });
  it('about 36 % of the viewport on an iPad landscape (min 220 px), about 62 % on a phone', () => {
    expect(ipad.width / 1180).toBeCloseTo(0.36, 2); expect(ipad.compact).toBe(false);
    expect(phone.width / 390).toBeCloseTo(0.62, 2); expect(phone.compact).toBe(true);
    expect(bubbleGeom({ w: 700, h: 700, bottomUi: 100 }).width).toBeGreaterThanOrEqual(220); // a narrow tablet window: the 220 px floor (62 % applies below 760 px)
    expect(bubbleGeom({ w: 800, h: 600, bottomUi: 100 }).width).toBe(288); // 36 % of 800 = 288
    expect(bubbleGeom({ w: 560, h: 800, bottomUi: 100 }).width).toBeGreaterThanOrEqual(200);
  });
  it('tall (portrait), at the right edge, clear of the composer and inside the view', () => {
    for (const g of [ipad, phone]) {
      expect(g.height).toBeGreaterThan(g.width * 0.9);
      expect(g.left + g.width).toBe((g === ipad ? 1180 : 390) - 32); // the gap holds the tail on the right
      expect(g.text.top + g.text.height).toBeLessThanOrEqual(g.fig.top); // the TEXT is above the figure
      expect(g.height - (g.fig.top + g.fig.height)).toBeLessThanOrEqual(10); // the figure stands low: its box ends close to the bubble's bottom edge
      expect(g.top).toBeGreaterThanOrEqual(10);
      expect(g.top + g.height).toBeLessThanOrEqual((g === ipad ? 820 - 150 : 844 - 170) + 1);
      expect(g.hiddenX).toBeGreaterThan(g.width); // fully off the right edge while hidden
      expect(g.fig.top + g.fig.height).toBeLessThanOrEqual(g.height);
      expect(g.fig.left + g.fig.width).toBeLessThanOrEqual(g.width);
    }
  });
  it('the friend (left of the right 36 %) is not covered on a wide screen: the iPad bubble starts right of the figure column (26 %)', () => {
    expect(ipad.left).toBeGreaterThan(0.5 * 1180);
  });
});

describe('bubblePath', () => {
  const d = bubblePath(420, 600, 300, 22);
  it('is one closed path with the tail tip on the right edge', () => {
    expect(d.startsWith('M ')).toBe(true); expect(d.endsWith('Z')).toBe(true);
    expect((d.match(/M /g) ?? []).length).toBe(1);
    expect(d).toContain('L 442.0 303.0'); // the tip at (w + tailLen, tailY + 3): the tail is on the RIGHT
    const nums = (d.match(/-?\d+\.\d/g) ?? []).map(Number);
    expect(Math.min(...nums)).toBeGreaterThanOrEqual(-3); expect(Math.max(...nums)).toBeGreaterThanOrEqual(442) // the tail reaches past the right edge
    expect(Math.max(...nums)).toBeLessThanOrEqual(604);
  });
  it('is deterministic (the hand-painted wobble is fixed)', () => { expect(bubblePath(420, 600, 300, 22)).toBe(d); });
});

describe('PreviewMachine', () => {
  const mk = () => { let t = 1000; const m = new PreviewMachine(() => t); return { m, at: (x: number) => { t = x; }, plan: planPreview(base)! }; };
  it('idle -> previewing -> returning -> idle with an injected clock', () => {
    const { m, at, plan } = mk();
    expect(m.phase).toBe('idle');
    expect(m.start(plan)).toBe(true);
    expect(m.busy).toBe(true);
    expect(m.start(plan)).toBe(false);
    at(1000 + 100);
    expect(m.tick().phase).toBe('previewing');
    at(1000 + plan.inMs + plan.holdMs + 50);
    expect(m.tick().phase).toBe('returning');
    at(1000 + plan.totalMs + 1);
    expect(m.tick().phase).toBe('idle');
    expect(m.busy).toBe(false);
  });
  it('the friend reply queues behind a running preview and runs once after it', () => {
    const { m, at, plan } = mk();
    const reply = vi.fn();
    m.start(plan);
    m.whenIdle(reply);
    m.whenIdle(reply);
    at(1000 + 500);
    m.tick();
    expect(reply).not.toHaveBeenCalled();
    at(1000 + plan.totalMs + 5);
    m.tick();
    expect(reply).toHaveBeenCalledTimes(1);
    m.whenIdle(reply);
    expect(reply).toHaveBeenCalledTimes(2);
  });
  it('a tap skips: returns from where it is within the skip time, then idle', () => {
    const { m, at, plan } = mk();
    const reply = vi.fn();
    m.start(plan);
    m.whenIdle(reply);
    at(1000 + plan.inMs + 100);
    m.skip();
    at(1000 + plan.inMs + 100 + PREVIEW.skipMs / 2);
    const f = m.tick();
    expect(f.phase).toBe('returning');
    expect(f.own).toBeLessThan(1);
    at(1000 + plan.inMs + 100 + PREVIEW.skipMs + 1);
    expect(m.tick().phase).toBe('idle');
    expect(reply).toHaveBeenCalledTimes(1);
    expect(m.start(plan)).toBe(true);
  });
});
