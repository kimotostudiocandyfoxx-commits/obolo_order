import { describe, expect, it } from 'vitest';
import { PLUTO_PAGES, URANUS_STANDS, rectOnScreen, roomType } from './roomDisplays';
import RIG from './planetRoomsRig.json';

const areas = (RIG as unknown as { areas: Record<string, readonly [number, number, number, number]> }).areas;

/** Client 2026-12-08 (R59): works are set into the painted rooms (book pages, stands), not pasted as rectangles */
describe('room displays', () => {
  it('every Pluto room has two pages, left before right, inside the picture', () => {
    for (const t of 'abcdef') {
      const [l, r] = PLUTO_PAGES[t];
      expect(l[2]).toBeLessThan(r[0]);
      for (const p of [l, r]) {
        expect(p[0]).toBeGreaterThan(0);
        expect(p[2]).toBeLessThan(1);
        expect(p[1]).toBeLessThan(p[3]);
      }
      // near the rig's measured book
      const [cx, cy] = areas[`pluto-${t}`];
      expect(Math.abs((l[0] + r[2]) / 2 - cx)).toBeLessThan(0.15);
      expect(Math.abs((l[1] + l[3]) / 2 - cy)).toBeLessThan(0.1);
    }
  });
  it('the Uranus stands are on their room pictures', () => {
    for (const r of Object.values(URANUS_STANDS)) {
      expect(r[0]).toBeLessThan(r[2]);
      expect(r[1]).toBeLessThan(r[3]);
    }
  });
  it('a rect lands on the screen box; a room id gives its type', () => {
    expect(rectOnScreen([0.5, 0.5, 1, 1], { left: 10, top: 20, width: 100, height: 200 })).toEqual({ left: 60, top: 120, width: 50, height: 100 });
    expect(roomType('c-sky')).toBe('c');
  });
});
