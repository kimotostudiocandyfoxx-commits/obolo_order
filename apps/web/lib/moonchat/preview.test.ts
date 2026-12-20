import { describe, expect, it, vi } from 'vitest';
import { PREVIEW, PreviewMachine, frameAt, planPreview, wipePolys } from './preview';

const base = { enabled: true, sticker: 'motion' as const, stickerMs: 2000, speakMs: 3000, calm: false };

describe('planPreview', () => {
  it('motion sticker: 1.0-1.8 s total, sticker length capped', () => {
    const a = planPreview(base)!;
    expect(a.kind).toBe('brush');
    expect(a.totalMs).toBeGreaterThanOrEqual(1000);
    expect(a.totalMs).toBeLessThanOrEqual(1800);
    expect(a.holdMs).toBe(PREVIEW.maxHoldMs);
    const short = planPreview({ ...base, stickerMs: 100, speakMs: 100 })!;
    expect(short.totalMs).toBeGreaterThanOrEqual(1000);
  });
  it('none / off = no preview; still = a 0.5 s echo; calm = a plain 0.8 s crossfade without push', () => {
    expect(planPreview({ ...base, sticker: 'none' })).toBeNull();
    expect(planPreview({ ...base, enabled: false })).toBeNull();
    const echo = planPreview({ ...base, sticker: 'still' })!;
    expect(echo.totalMs).toBe(500);
    expect(echo.push).toBe(false);
    const calm = planPreview({ ...base, calm: true })!;
    expect(calm.kind).toBe('fade');
    expect(calm.totalMs).toBe(800);
    expect(calm.push).toBe(false);
    expect(planPreview({ ...base, calm: true, sticker: 'none' })).toBeNull();
  });
});

describe('frameAt', () => {
  const p = planPreview(base)!;
  it('wipes in, holds on you, wipes out, ends idle', () => {
    expect(frameAt(p, 0)).toMatchObject({ phase: 'previewing', own: 0 });
    expect(frameAt(p, p.inMs).own).toBe(1);
    expect(frameAt(p, p.inMs + 10).phase).toBe('previewing');
    const out = frameAt(p, p.inMs + p.holdMs + p.outMs / 2);
    expect(out.phase).toBe('returning');
    expect(out.own).toBeGreaterThan(0);
    expect(out.own).toBeLessThan(1);
    expect(frameAt(p, p.totalMs).phase).toBe('idle');
  });
  it('push-in only rises 0 -> 1 and never exceeds the 6 % scale', () => {
    let last = 0;
    for (let t = 0; t <= p.totalMs; t += 20) { const f = frameAt(p, t); expect(f.push).toBeGreaterThanOrEqual(last - 1e-9); last = f.push; expect(1 + PREVIEW.push * f.push).toBeLessThanOrEqual(1.06 + 1e-9); }
    expect(frameAt(planPreview({ ...base, calm: true })!, 300).push).toBe(0);
  });
});

describe('wipePolys', () => {
  it('own and friend regions meet at the same teeth; fully on / off at the ends', () => {
    const a = wipePolys(0.5);
    expect(a.own.startsWith('polygon(')).toBe(true);
    const ptsOwn = a.own.slice(8, -1).split(',').slice(1, -1);
    const ptsFr = a.friend.slice(8, -1).split(',').slice(1, -1).reverse();
    expect(ptsOwn).toEqual(ptsFr);
    expect(wipePolys(0).own).toContain('-10');
    expect(wipePolys(1).friend).toContain('110');
  });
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
