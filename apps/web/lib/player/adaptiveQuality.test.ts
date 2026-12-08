import { describe, expect, it } from 'vitest';
import { DOWN_FPS, PANIC_FPS, TIERS, UP_FPS, UP_WINDOWS, adaptiveQuality, fxForTier, nextTier } from './adaptiveQuality';
import { bucket } from './spriteCache';

const s0 = { tier: 0, easy: 0, ceiling: 0 };

describe('adaptive quality: the tier state machine', () => {
  it('holds the full picture while frames are smooth', () => {
    expect(nextTier(s0, 60)).toEqual(s0);
  });
  it('steps down one tier below the down line, two below the panic line', () => {
    expect(nextTier(s0, DOWN_FPS - 1).tier).toBe(1);
    expect(nextTier(s0, PANIC_FPS - 1).tier).toBe(2);
  });
  it('never goes past the last tier', () => {
    const last = TIERS.length - 1;
    expect(nextTier({ tier: last, easy: 0, ceiling: 0 }, 5).tier).toBe(last);
    expect(nextTier({ tier: last - 1, easy: 0, ceiling: 0 }, 5).tier).toBe(last);
  });
  it('steps back up only after several easy windows', () => {
    let s = { tier: 3, easy: 0, ceiling: 0 };
    for (let i = 0; i < UP_WINDOWS - 1; i++) {
      s = nextTier(s, UP_FPS + 1);
      expect(s.tier).toBe(3);
    }
    s = nextTier(s, UP_FPS + 1);
    expect(s.tier).toBe(2);
  });
  it('does not climb in the middle band (hysteresis)', () => {
    const s = { tier: 2, easy: 0, ceiling: 0 };
    expect(nextTier(s, (DOWN_FPS + UP_FPS) / 2)).toEqual(s);
  });
  it('a drop right after stepping up keeps it below that tier from then on', () => {
    // at tier 2, three easy windows → tier 1 (easy = -1 marks "just stepped up")
    let s = { tier: 2, easy: 0, ceiling: 0 };
    for (let i = 0; i < UP_WINDOWS; i++) s = nextTier(s, 60);
    expect(s.tier).toBe(1);
    s = nextTier(s, DOWN_FPS - 5);
    expect(s.tier).toBe(2);
    expect(s.ceiling).toBe(2);
    for (let i = 0; i < UP_WINDOWS * 3; i++) s = nextTier(s, 60);
    expect(s.tier).toBe(2);
  });
  it('thins effects only from tier 3', () => {
    expect(fxForTier(0)).toBe(1);
    expect(fxForTier(2)).toBe(1);
    expect(fxForTier(3)).toBeLessThan(1);
    expect(fxForTier(5)).toBeLessThan(fxForTier(4));
  });
});

describe('adaptive quality: the live object', () => {
  it('lowers the canvas dpr as the tier rises, never under the floor', () => {
    const q = adaptiveQuality('test-a', { maxPx: 2.4e6, maxDpr: 2, startTier: 0 });
    const full = q.dpr(390, 844);
    q.setTier(3);
    const lower = q.dpr(390, 844);
    q.setTier(TIERS.length - 1);
    const lowest = q.dpr(390, 844);
    expect(lower).toBeLessThan(full);
    expect(lowest).toBeLessThanOrEqual(lower);
    expect(lowest).toBeGreaterThan(0.3);
    q.dispose();
  });
  it('steps down after a slow window of frames', () => {
    const q = adaptiveQuality('test-b', { startTier: 0 });
    let t = 1000;
    q.tick(t);
    let changed = false;
    // 25 fps for 1.2 s
    for (let i = 0; i < 30; i++) changed = q.tick((t += 40)) || changed;
    expect(changed).toBe(true);
    expect(q.tier).toBeGreaterThan(0);
    q.dispose();
  });
  it('a long gap (a hidden tab) starts a fresh window instead of counting as slow', () => {
    const q = adaptiveQuality('test-c', { startTier: 0 });
    let t = 0;
    q.tick(t);
    for (let i = 0; i < 20; i++) q.tick((t += 16.7));
    q.tick((t += 5000));
    for (let i = 0; i < 70; i++) q.tick((t += 16.7));
    expect(q.tier).toBe(0);
    q.dispose();
  });
});

describe('sprite cache sizes', () => {
  it('snaps sizes up in ~20 % steps', () => {
    expect(bucket(100)).toBeGreaterThanOrEqual(100);
    expect(bucket(100)).toBeLessThan(121);
    expect(bucket(101)).toBe(bucket(100));
    expect(bucket(4)).toBe(8);
  });
});
