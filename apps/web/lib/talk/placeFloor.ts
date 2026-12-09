/**
 * Client 2026-12-09 ("KIMORIN floats in mid-air" on an iPad): the place picture of a talk is moved so its ground line
 * lies under the front row's feet. The picture is object-cover in a box 4% wider each side and 4% taller at the top; on
 * a tall screen it has spare height, which is spent to bring its floor to the stage's bottom. Pure (TalkScene uses it).
 */

/** the picture's object-position y (0..1) that puts its floor line `floor` (0..1 of its height) at `feetY` px */
export function floorPlaceY(o: { w: number; h: number; aspect: number; floor: number; feetY: number }): { py: number; oy: number; dh: number } {
  const cw = o.w * 1.08;
  const ch = o.h * 1.04;
  const dh = Math.max(cw / o.aspect, ch);
  if (ch >= dh) return { py: 0.3, oy: 0, dh };
  const py = Math.min(1, Math.max(0, (o.feetY + o.h * 0.04 - o.floor * dh) / (ch - dh)));
  return { py, oy: (ch - dh) * py, dh };
}

/** where a line of the picture (0..1 of its height) lands on the screen, px from the top */
export function placeLineY(oy: number, dh: number, h: number, v: number): number {
  return oy - h * 0.04 + v * dh;
}
