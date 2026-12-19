import { describe, expect, it } from 'vitest';
import { FACE_AHEAD, NECK_REACH, NECK_SHOWN, SEAT_LIMITS, seatHead, seatQa } from './head3dSeat';

// design/spec/user-head-pipeline.md §3a (owner 2026-12-19: the head must sit naturally on every body, for anyone).
// A synthetic chibi head in the head frame (height 1, front +z): a neck cylinder (skin), a face sphere ahead of it
// (skin), a skull / hair mass behind and above (not skin), optional big hair behind (an afro / braids / hijab drape).
function head(o: { hairBack?: number; neckZ?: number; faceZ?: number; jaw?: number; sideHair?: number } = {}) {
  const pos: number[] = [];
  const skin: number[] = [];
  const add = (x: number, y: number, z: number, s: boolean) => (pos.push(x, y, z), skin.push(s ? 1 : 0));
  const neckZ = o.neckZ ?? 0, faceZ = o.faceZ ?? 0.12, jaw = o.jaw ?? 0.22;
  for (let y = 0; y <= jaw; y += 0.01) for (let a = 0; a < 24; a++) add(0.09 * Math.cos((a / 24) * 2 * Math.PI), y, neckZ + 0.09 * Math.sin((a / 24) * 2 * Math.PI), true);
  // the face: a half sphere in front, from the jaw up
  for (let y = jaw; y <= jaw + 0.35; y += 0.01) for (let a = -12; a <= 12; a++) { const t = (a / 12) * (Math.PI / 2); const r = 0.3 * Math.sqrt(Math.max(0, 1 - ((y - jaw - 0.17) / 0.2) ** 2)); add(r * Math.sin(t), y, faceZ + r * 0.6 * Math.cos(t), true); }
  // the skull / hair: a sphere of points, centre behind the face
  for (let k = 0; k < 2000; k++) { const u = Math.acos(1 - 2 * ((k + 0.5) / 2000)), v = k * 2.39996; add(0.38 * Math.sin(u) * Math.cos(v), 0.62 + 0.36 * Math.cos(u), -0.05 + 0.38 * Math.sin(u) * Math.sin(v), false); }
  for (let k = 0; k < (o.hairBack ? 800 : 0); k++) add(((k % 40) / 40 - 0.5) * 0.7, 0.2 + ((k / 40) | 0) * 0.025, -0.3 - (o.hairBack ?? 0) * ((k % 7) / 7), false);
  for (let k = 0; k < (o.sideHair ? 600 : 0); k++) add(0.4 + (o.sideHair ?? 0) * ((k % 5) / 5), 0.3 + (k / 600) * 0.5, -0.05, false);
  return { pos: new Float32Array(pos), skin: Uint8Array.from(skin), neckY: 0.06 };
}

describe('head3dSeat: the head seated on the body', () => {
  it('a plain head: face FACE_AHEAD in front of the axis, centred, short neck shown, QA ok', () => {
    const s = seatHead(head());
    expect(s.jawFound).toBe(true);
    expect(s.faceAhead).toBeCloseTo(FACE_AHEAD, 2);
    expect(Math.abs(s.tilt)).toBeLessThan(0.02);
    expect(s.neckShown).toBeLessThanOrEqual(NECK_SHOWN + 1e-6);
    expect(s.y).toBeGreaterThan(0.06); // lowered: the stump goes into the collar
    expect(seatQa(s).ok).toBe(true);
  });

  it('big hair behind (afro / braids / drape) does not push the face forward (the box-centre bug)', () => {
    const a = seatHead(head());
    const b = seatHead(head({ hairBack: 0.5 }));
    expect(b.faceAhead).toBeCloseTo(a.faceAhead, 2);
    expect(b.z).toBeCloseTo(a.z, 2);
    expect(seatQa(b).ok).toBe(true);
  });

  it('a ponytail to one side does not move the seat sideways', () => {
    const s = seatHead(head({ sideHair: 0.3 }));
    expect(Math.abs(s.x)).toBeLessThan(0.02);
    expect(seatQa(s).ok).toBe(true);
  });

  it('a face far ahead of its neck is pulled back only as far as the neck allows, then flagged', () => {
    const s = seatHead(head({ faceZ: 0.6 }));
    expect(s.neckOff).toBeCloseTo(NECK_REACH, 3);
    const q = seatQa(s);
    expect(q.ok).toBe(false);
    expect(q.fails.join()).toMatch(/faceAhead/);
  });

  it('the limits are the documented ones', () => {
    expect(SEAT_LIMITS).toEqual({ faceAhead: [0.4, 0.6], neckShown: [0, 0.1], tilt: [-0.06, 0.06], neckOff: [0, 0.3] });
  });
});
