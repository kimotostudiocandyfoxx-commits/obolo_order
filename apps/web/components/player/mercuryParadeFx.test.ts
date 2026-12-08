import { describe, expect, it } from 'vitest';
import { BeatFollow, PARADE_SCENE, coverPoint } from './mercuryParadeFx';
import { beatPulse } from './stage/Motes';

describe('the parade atmosphere', () => {
  it('maps a point of the harbour picture to the screen like object-fit: cover', () => {
    // a phone: the tall picture fills the height, its sides cut evenly
    const s = PARADE_SCENE.tall;
    const W = 390;
    const H = 844;
    const mid = coverPoint(s, W, H, 0.5, 0.5);
    expect(mid.x).toBeCloseTo(W / 2, 5);
    const top = coverPoint(s, W, H, 0.5, 0);
    const bottom = coverPoint(s, W, H, 0.5, 1);
    expect(bottom.y - top.y).toBeCloseTo(s.pic.h * mid.k, 5);
    expect(top.y).toBeLessThanOrEqual(0);
    expect(bottom.y).toBeGreaterThanOrEqual(H);
    // the horizon lands inside the screen on a phone and sideways
    for (const [sc, w, h] of [[PARADE_SCENE.tall, 390, 844], [PARADE_SCENE.wide, 1280, 720], [PARADE_SCENE.tall, 768, 1024]] as const) {
      const y = coverPoint(sc, w, h, 0.5, sc.pic.horizon).y;
      expect(y).toBeGreaterThan(h * 0.2);
      expect(y).toBeLessThan(h * 0.8);
    }
  });

  it('follows the beat from the low end, and keeps a calm pulse when nothing can be heard', () => {
    const b = new BeatFollow();
    let hits = 0;
    // 120 bpm: a kick every 0.5 s over a quiet bed
    for (let i = 0; i < 600; i++) {
      const t = i / 60;
      const e = (t % 0.5) < 0.06 ? 0.7 : 0.2;
      b.step(e, t, 1 / 60);
      if (b.hit) hits++;
    }
    expect(hits).toBeGreaterThan(14);
    expect(hits).toBeLessThan(24);
    // silence: ~100 bpm of its own
    const q = new BeatFollow();
    let quiet = 0;
    for (let i = 0; i < 600; i++) {
      q.step(0, i / 60, 1 / 60);
      if (q.hit) quiet++;
    }
    expect(quiet).toBeGreaterThan(12);
    expect(quiet).toBeLessThan(20);
  });

  it('gives a beat pulse from a clock: 1 on the beat, decaying before the next', () => {
    expect(beatPulse(10, 10, 120)).toBeCloseTo(1, 5);
    expect(beatPulse(10.25, 10, 120)).toBeLessThan(0.15);
    expect(beatPulse(10.5, 10, 120)).toBeCloseTo(1, 5);
    expect(beatPulse(9, 10, 120)).toBe(0);
    expect(beatPulse(10, 10, 0)).toBe(0);
  });
});
