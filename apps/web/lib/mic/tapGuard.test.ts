import { describe, expect, it, vi } from 'vitest';
import { createTapGuard, MIC_TAP_GUARD_MS } from './tapGuard';

describe('the mic tap guard (client playtest 2026-11-29: the mic pressed by accident after 〔けす〕 / a tap on the words)', () => {
  const clock = () => {
    let t = 1000;
    return { now: () => t, go: (ms: number) => (t += ms) };
  };

  it('lets a tap through when nothing changed', () => {
    const c = clock();
    const g = createTapGuard(c.now);
    const fn = vi.fn();
    g.guard(fn)();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('ignores a tap that starts the mic within ~400 ms of a layout change or a touch on the words', () => {
    expect(MIC_TAP_GUARD_MS).toBe(400);
    const c = clock();
    const g = createTapGuard(c.now);
    const fn = vi.fn();
    const tap = g.guard(fn);
    g.arm(); // 〔けす〕 pressed / the words tapped / the heard words grew to two lines
    tap();
    c.go(150);
    tap();
    c.go(249);
    tap();
    expect(fn).not.toHaveBeenCalled();
    c.go(1);
    tap();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('every new change starts the wait again', () => {
    const c = clock();
    const g = createTapGuard(c.now);
    const fn = vi.fn();
    const tap = g.guard(fn);
    g.arm();
    c.go(300);
    g.arm();
    c.go(300);
    tap();
    expect(fn).not.toHaveBeenCalled();
    c.go(100);
    tap();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('a tap that stops a recording always goes through', () => {
    const c = clock();
    const g = createTapGuard(c.now);
    const fn = vi.fn();
    let listening = true;
    const tap = g.guard(fn, () => listening);
    g.arm(); // the words being heard change the layout all the time
    tap();
    expect(fn).toHaveBeenCalledTimes(1);
    listening = false;
    tap();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('passes the arguments on', () => {
    const g = createTapGuard(() => 0);
    const fn = vi.fn();
    g.guard(fn)('a', 1);
    expect(fn).toHaveBeenCalledWith('a', 1);
  });
});
