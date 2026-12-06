import { PLANET_ROOM_TYPES, ROOM_TYPE_PLANETS, type HomeWork } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { areaOnScreen, personRoom, planetRoomBox } from './planetRooms';
import RIG from './planetRoomsRig.json';

const work = (id: string, colour: string | null): HomeWork => ({ id: `w-${id}`, author: { id, name: id, colour } }) as unknown as HomeWork;

describe('client 2026-12-06: each person’s room on the six room planets', () => {
  it('a painted picture of a type in their colour (or the type’s sky one), fixed per person', () => {
    for (const p of ROOM_TYPE_PLANETS) {
      const r = personRoom(p, 'u7', work('u7', 'pink'));
      expect(r).toEqual(personRoom(p, 'u7', work('u7', 'pink')));
      expect(PLANET_ROOM_TYPES[p]).toContain(r.room.split('-')[0]);
      expect(r.src).toBe(`/planets/rooms/${p}/${r.room}.webp`);
      expect((RIG as { have: string[] }).have).toContain(`${p}-${r.room}`);
      expect(r.name.length).toBeGreaterThan(0);
    }
  });

  it('a display on every room but Saturn’s (its record floor instead), inside the picture', () => {
    for (const p of ROOM_TYPE_PLANETS) {
      for (let i = 0; i < 12; i++) {
        const r = personRoom(p, `p${i}`, work(`p${i}`, 'blue'));
        if (p === 'saturn') {
          expect(r.area).toBeNull();
          expect(r.floor).toBeGreaterThan(0.3);
          continue;
        }
        const [cx, cy, w, h] = r.area!;
        expect(cx - w / 2).toBeGreaterThanOrEqual(0);
        expect(cx + w / 2).toBeLessThanOrEqual(1);
        expect(cy - h / 2).toBeGreaterThanOrEqual(0);
        expect(cy + h / 2).toBeLessThanOrEqual(0.85);
      }
    }
  });

  it('upright the room covers the screen; sideways it stands on the left; Saturn’s floor stays in view', () => {
    for (const [w, h] of [[375, 667], [393, 852], [430, 932], [360, 800], [412, 915], [360, 640], [673, 841], [820, 1180], [1024, 1366]]) {
      for (const [W, H] of [[w, h], [h, w]]) {
        const b = planetRoomBox('pluto', W, H);
        if (W <= H) {
          expect(b.left).toBeLessThanOrEqual(0);
          expect(b.left + b.width).toBeGreaterThanOrEqual(W - 1);
          expect(b.height).toBeGreaterThanOrEqual(H - 1);
        } else {
          expect(b.left).toBe(0);
          expect(b.width).toBeLessThanOrEqual(W * 0.6 + 0.5);
          // the display shows (not cut by the top)
          const a = areaOnScreen([0.5, 0.3, 0.46, 0.26], b);
          expect(a.top).toBeGreaterThanOrEqual(0);
        }
        const s = planetRoomBox('saturn', W, H, 0.55);
        expect(s.top).toBeLessThanOrEqual(0);
        expect(s.top + s.height).toBeGreaterThanOrEqual(H - 1);
        const floorY = s.top + 0.55 * s.height;
        expect(floorY).toBeLessThan(H * 0.8);
      }
    }
  });
});
