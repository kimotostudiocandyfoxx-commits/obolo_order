import { describe, expect, it } from 'vitest';
import { diveModeOf, divePose, handoffPose, turn } from './dive';

describe('the cinematic Showtime entry (dive)', () => {
  const seat = { x: 5, z: 2, fwd: [1, 0] as [number, number] };
  const eye: [number, number, number] = [4.95, 2.0, 2];
  const hand = handoffPose(seat, 'sofa', 38);
  it('flags: dive by default, old on request or with reduced motion', () => {
    expect(diveModeOf('', false)).toBe('dive');
    expect(diveModeOf('?showenter=old', false)).toBe('old');
    expect(diveModeOf('?showenter=dive', true)).toBe('old');
  });
  it('starts exactly at the hand-off camera and ends exactly in the eye, looking ahead of the seat', () => {
    const a = divePose(0, hand, seat, eye, 62);
    expect(a.pos).toEqual(hand.pos);
    expect(a.look).toEqual(hand.look);
    expect(a.fov).toBe(38);
    const b = divePose(1, hand, seat, eye, 62);
    b.pos.forEach((v, i) => expect(v).toBeCloseTo(eye[i], 5));
    expect(b.look[0]).toBeGreaterThan(eye[0] + 9);
    expect(b.fov).toBe(62);
  });
  it('moves smoothly (no jump between close steps) and turns the short way', () => {
    let prev = divePose(0, hand, seat, eye, 62).pos;
    for (let i = 1; i <= 100; i++) {
      const p = divePose(i / 100, hand, seat, eye, 62).pos;
      expect(Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2])).toBeLessThan(0.45);
      prev = p;
    }
    expect(Math.abs(turn(3, -3))).toBeLessThan(Math.PI);
  });
});
