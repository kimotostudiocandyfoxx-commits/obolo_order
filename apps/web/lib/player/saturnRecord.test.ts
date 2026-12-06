import { describe, expect, it } from 'vitest';
import { roomFloorOf } from '../planetTemplate/saturn';
import { personRoom, planetRoomBox } from './planetRooms';

/** the phone shapes of the step-1 matrix, upright and sideways */
const SHAPES: [number, number][] = [
  [375, 667],
  [393, 852],
  [430, 932],
  [360, 800],
  [412, 915],
  [360, 640],
  [673, 841],
  [820, 1180],
  [1024, 1366],
];

describe('client 2026-12-06: Saturn マイレコード — the record floor the kororins hop on', () => {
  it('the room has no display (no screen, no frame): only the record floor', () => {
    const r = personRoom('saturn', 'someone', null);
    expect(r.area).toBeNull();
    expect(r.floor).not.toBeNull();
  });
  it('on every phone shape, upright and sideways, the floor is on the screen and in its lower part', () => {
    const floors = [0.5, 0.58, 0.66];
    for (const [w0, h0] of SHAPES)
      for (const [W, H] of [
        [w0, h0],
        [h0, w0],
      ])
        for (const top of floors) {
          const box = planetRoomBox('saturn', W, H, top);
          const f = roomFloorOf(box, top, W, H);
          expect(f.cx - f.rx, `${W}x${H}`).toBeGreaterThanOrEqual(0);
          expect(f.cx + f.rx, `${W}x${H}`).toBeLessThanOrEqual(W);
          expect(f.cy - f.ry, `${W}x${H}`).toBeGreaterThan(H * 0.2);
          expect(f.cy + f.ry * 0.86, `${W}x${H}`).toBeLessThan(H);
          expect(f.ry).toBeGreaterThan(0);
        }
  });
});
