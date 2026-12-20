/**
 * Moon home: the planets' My~ places and the walk toward them (MOON-UI.md §2). Each released planet has one fixed compass direction;
 * walking that way raises its My~ from below, one at a time. Unreleased planets never appear. Pure maths.
 * Angles are screen angles in degrees (0 = right, 90 = down, 180 = left, 270 = up).
 */
export type MyPlanet = 'jupiter' | 'mercury';
/** the first release (client config): only these two appear */
export const RELEASED: readonly string[] = ['jupiter', 'mercury'];
/** first release: Jupiter (マイツリー) lower-left, Mercury (マイアイランド) left. Other directions are decided when each planet resumes (DECISIONS #18). */
export const COMPASS: Record<string, number> = { jupiter: 135, mercury: 180 };
export const MY_NAME: Record<string, string> = { jupiter: 'マイツリー', mercury: 'マイアイランド' };
/** the cone (half width, deg) in which a planet answers to the walk direction */
export const CONE = 22;
/** walk length (0..1 of the full drag) where the My~ starts to rise, and where it is fully up and can be walked into */
export const RISE_FROM = 0.18;
export const ENTER_AT = 0.9;

export type Walk = { planet: string | null; progress: number; entered: boolean };

export const angleOf = (dx: number, dy: number) => (((Math.atan2(dy, dx) * 180) / Math.PI) % 360 + 360) % 360;
const diff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** the My~ that answers to a walk vector (length 0..1), or none; progress 0..1 is how far up it is */
export function walkTarget(dx: number, dy: number, released: readonly string[] = RELEASED): Walk {
  const r = Math.min(1, Math.hypot(dx, dy));
  if (r < RISE_FROM) return { planet: null, progress: 0, entered: false };
  const a = angleOf(dx, dy);
  let best: string | null = null;
  let bd = CONE + 1;
  for (const id of released) {
    const c = COMPASS[id];
    if (c == null) continue; // direction not decided yet: does not appear
    const d = diff(a, c);
    if (d <= CONE && d < bd) { best = id; bd = d; }
  }
  if (!best) return { planet: null, progress: 0, entered: false };
  const p = Math.min(1, (r - RISE_FROM) / (ENTER_AT - RISE_FROM));
  const eased = p * p * (3 - 2 * p);
  return { planet: best, progress: eased, entered: r >= ENTER_AT };
}

/** a vector of length r toward a planet's compass direction (tests, the ?walk= preset) */
export const vectorToward = (planet: string, r: number) => {
  const a = ((COMPASS[planet] ?? 0) * Math.PI) / 180;
  return { dx: Math.cos(a) * r, dy: Math.sin(a) * r };
};
