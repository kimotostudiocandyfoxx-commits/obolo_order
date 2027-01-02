import { describe, expect, it } from 'vitest';
import { OSHI_ROOM } from './VenusOshiRoom';

describe('the favourite hall room (venusOR1)', () => {
  it('has 2 rows x 8 = 16 niches per page and 6 pages cover the 88 cap', () => {
    expect(OSHI_ROOM.cols * OSHI_ROOM.rows).toBe(16);
    expect(Math.ceil(OSHI_ROOM.cap / (OSHI_ROOM.cols * OSHI_ROOM.rows))).toBe(6);
  });
  it('keeps every niche, the door and the dial inside the picture', () => {
    const n = OSHI_ROOM.niches; const last = n.x0 + (OSHI_ROOM.cols - 1) * n.dx + n.d / 2;
    expect(n.x0 - n.d / 2).toBeGreaterThan(0); expect(last).toBeLessThan(100); expect(n.y0 + n.dy + n.d).toBeLessThan(100);
    expect(OSHI_ROOM.door.l + OSHI_ROOM.door.w).toBeLessThan(n.x0 - n.d); expect(OSHI_ROOM.dial.l + OSHI_ROOM.dial.w).toBeLessThan(100);
  });
});
