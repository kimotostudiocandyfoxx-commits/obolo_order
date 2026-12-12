/**
 * Client 2026-12-12 (各星の背景の色や光によって調整をきれいに変えて): every home lights its figures with its own stage's
 * light — one generic blend made the minis on the Moon and Saturn look pasted on. Per planet: where the light comes
 * from and its colour (a soft wash on the lit side and a thin rim there), the shadow colour on the far side, an overall
 * tint toward the painting's palette, colour/contrast toward the painting, the colour the far rows fade into, and the
 * contact shadow's colour. All static: one CSS filter on the picture plus three overlays masked by the picture itself
 * (composited by the browser once; no per-frame work).
 *
 * `from`: the direction the light comes FROM, in CSS gradient degrees (the gradient runs from the light: 135 = from the
 * upper left toward the lower right, 180 = from above).
 */
export type AcGrade = {
  from: number;
  /** the key light's colour (washed onto the lit side — screen) and the rim on that edge */
  light: string;
  lightK: number;
  /** the far side's shadow colour (multiply) */
  shade: string;
  shadeK: number;
  /** an overall tint toward the painting's palette (soft-light) */
  tint: string;
  tintK: number;
  sat: number;
  con: number;
  bri: number;
  /** the air the far rows fade into (its strength per depth tier: near, middle, far) */
  haze: string;
  hazeK: readonly [number, number, number];
  /** the contact shadow under the feet */
  contact: string;
};

/**
 * Client 2026-12-12 (月は神秘的なので、背景にあった魔法の光が各キャラから出てる): the Moon's full-size members carry the
 * temple's magic — a soft aura behind them, a pool of light at their feet with a faint rune ring, and motes rising.
 */
export type AcAura = { glow: string; pool: string; ring: string; mote: string };

export const AC_GRADES = {
  // the crystal temple: cool silver-violet, the light pouring from the upper left and the far doorway
  moon: { from: 140, light: '#e4eaff', lightK: 0.26, shade: '#2c2f78', shadeK: 0.3, tint: '#9aa6ff', tintK: 0.16, sat: 0.9, con: 0.95, bri: 0.98, haze: '#c9d2ff', hazeK: [0, 0.1, 0.2], contact: 'rgba(18,22,70,.55)' },
  // warm sun from above-left over pastel clouds; the floor is a dark glossy record
  saturn: { from: 160, light: '#ffe4b4', lightK: 0.34, shade: '#4b2f63', shadeK: 0.28, tint: '#ffc9e4', tintK: 0.24, sat: 0.86, con: 0.9, bri: 1, haze: '#f6dcef', hazeK: [0, 0.16, 0.32], contact: 'rgba(28,10,34,.55)' },
  // amber lantern-gold from the upper left in the great tree
  jupiter: { from: 135, light: '#ffd98f', lightK: 0.3, shade: '#3a2614', shadeK: 0.28, tint: '#ffcf7a', tintK: 0.18, sat: 0.84, con: 0.92, bri: 0.98, haze: '#ecd3a2', hazeK: [0, 0.14, 0.28], contact: 'rgba(30,18,6,.5)' },
  // night: aurora teal from above, lanterns warm near the pier
  mercury: { from: 180, light: '#a6f5e8', lightK: 0.28, shade: '#0b2546', shadeK: 0.32, tint: '#6fd6d0', tintK: 0.18, sat: 0.86, con: 0.92, bri: 0.93, haze: '#7cc6d6', hazeK: [0, 0.16, 0.32], contact: 'rgba(4,14,34,.55)' },
  // magenta neon night, the light from the screen and the beams above
  mars: { from: 180, light: '#ff8fcc', lightK: 0.3, shade: '#33082a', shadeK: 0.32, tint: '#ff6fb0', tintK: 0.2, sat: 0.88, con: 0.92, bri: 0.93, haze: '#d06aa6', hazeK: [0, 0.16, 0.32], contact: 'rgba(30,4,24,.55)' },
  // sunset gold glowing from the horizon behind the palace
  venus: { from: 170, light: '#ffd69c', lightK: 0.32, shade: '#5f3434', shadeK: 0.26, tint: '#ffc58a', tintK: 0.2, sat: 0.86, con: 0.9, bri: 1, haze: '#f6d5aa', hazeK: [0, 0.16, 0.32], contact: 'rgba(50,20,12,.45)' },
  // bright soft day, mint sky, light from the upper left
  uranus: { from: 135, light: '#fff3da', lightK: 0.26, shade: '#3f5464', shadeK: 0.22, tint: '#d6f2ea', tintK: 0.14, sat: 0.9, con: 0.92, bri: 1, haze: '#e4f2ef', hazeK: [0, 0.14, 0.28], contact: 'rgba(30,40,50,.4)' },
  // snowy night: cool blue moonlight from above, warm windows behind
  pluto: { from: 180, light: '#d3e2ff', lightK: 0.28, shade: '#17204c', shadeK: 0.3, tint: '#9fb4ff', tintK: 0.2, sat: 0.86, con: 0.92, bri: 0.94, haze: '#aab8e6', hazeK: [0, 0.16, 0.32], contact: 'rgba(10,14,40,.55)' },
  // stormy night sea: electric cyan and violet from above
  neptune: { from: 180, light: '#9ee9ff', lightK: 0.28, shade: '#170f4a', shadeK: 0.3, tint: '#8a7cff', tintK: 0.18, sat: 0.86, con: 0.92, bri: 0.94, haze: '#8fb0e6', hazeK: [0, 0.16, 0.32], contact: 'rgba(8,8,40,.55)' },
} as const satisfies Record<string, AcGrade>;

export const AC_AURAS: Partial<Record<keyof typeof AC_GRADES, AcAura>> = {
  moon: { glow: 'rgba(188,198,255,.6)', pool: 'rgba(206,216,255,.8)', ring: 'rgba(236,240,255,.8)', mote: '#f2f4ff' },
};

/** the gradient's angle on a picture drawn mirrored (the light must not turn with the figure) */
export const mirrorAngle = (deg: number, mirror: boolean) => (mirror ? (360 - deg) % 360 : deg);

/** the rim's offset (px, x and y) toward the light, for a drop-shadow on the lit edge (mirrored: drawn flipped, so flipped back) */
export function rimOffset(deg: number, px: number, mirror = false): [number, number] {
  const a = (deg * Math.PI) / 180;
  // the gradient runs toward (sin a, -cos a) on screen; the light is the other way
  const x = -Math.sin(a) * px;
  const y = Math.cos(a) * px;
  const r = (v: number) => Math.round(v * 100) / 100 + 0;
  return [r(mirror ? -x : x), r(y)];
}

/** the picture's own filter: colour toward the painting, the rim on the lit edge, a soft glow of the light */
export function gradeFilter(g: AcGrade, depth: number, mirror = false, rimPx = 1.6): string {
  const [dx, dy] = rimOffset(g.from, rimPx, mirror);
  const bri = g.bri * [1, 0.97, 0.92][Math.max(0, Math.min(2, depth))];
  return [
    `saturate(${g.sat})`,
    `contrast(${g.con})`,
    `brightness(${bri.toFixed(3)})`,
    `drop-shadow(${dx}px ${dy}px 0.6px ${g.light}cc)`,
    `drop-shadow(0 0 6px ${g.light}40)`,
  ].join(' ');
}
