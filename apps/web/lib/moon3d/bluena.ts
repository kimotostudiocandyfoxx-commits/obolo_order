/**
 * The NEW Bluena in the Moon plaza (owner: "Bluena icon A", a moonstone orb with a cream crescent in a cloud cradle; 3D model public/lab/moon/bluena.glb).
 * Pure helpers (tested): the ?bluena=old|new flag, the carry / presented poses. The Moon Bati carries it behind the hero; when the hero lies down
 * on the sofa the Bati presents it near the table and the flat projector rises from it.
 *
 * Units: scene units are avatar heights. The GLB is baked 0.13 wide (figure heights), origin at the base centre, y up, front +z.
 */
export const BLUENA_GLB = '/lab/moon/bluena.glb';
/** ?bluena=old keeps the old starry globe sprite on the side table (before / after); default new */
export type BluenaLook = 'old' | 'new';
export const bluenaLookFrom = (q: string | null | undefined): BluenaLook => (q === 'old' ? 'old' : 'new');

export type BluenaMode = 'carried' | 'presented';
/** carried: the GLB as baked x1.5 (about 0.2 of the hero height wide: the Bati is much bigger than a hand, so a true hand size would vanish); presented: bigger, so the projector reads as coming out of it */
export const BLUENA_SCALE: Record<BluenaMode, number> = { carried: 1.5, presented: 3.4 };
/** where the Bati holds it, in the Bati's own frame (+z = the way it faces), in avatar heights per unit of the hero scale. TEMPORARY hold: held out at its right side, toward the hero (x < 0 = the Bati's right), so it stays visible from behind; the Bati design refines it */
export const BLUENA_HOLD = { x: -0.5, y: 0.52, z: 0.2 } as const;
/** presented: how far above the table top the base floats (avatar heights) */
export const PRESENT_LIFT = 0.2;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** carried -> presented blend 0..1 stepped toward `want` at `dt` seconds (about 0.9 s) */
export const blendStep = (k: number, want: 0 | 1, dt: number, secs = 0.9) => clamp01(k + Math.sign(want - k) * Math.min(Math.abs(want - k), dt / secs));
export const smooth = (k: number) => { const c = clamp01(k); return c * c * (3 - 2 * c); };
/** blended scale factor between the two modes */
export const bluenaScale = (k: number) => BLUENA_SCALE.carried + (BLUENA_SCALE.presented - BLUENA_SCALE.carried) * smooth(k);
/** the idle bob (avatar heights, small) and the yaw spin (rad) at world time t; presented spins slower and bobs a bit more */
export const bluenaBob = (t: number, k: number) => Math.sin(t * 2.3) * (0.012 + 0.012 * smooth(k));
export const bluenaYaw = (t: number, k: number) => t * (0.9 - 0.55 * smooth(k));
/** Bati-frame hold point -> world offset for a Bati facing `yaw` (rotation.y), scaled by `s` */
export function holdWorld(yaw: number, s: number, h: { x: number; y: number; z: number } = BLUENA_HOLD) {
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  return { x: (h.x * c + h.z * sn) * s, y: h.y * s, z: (-h.x * sn + h.z * c) * s };
}
/** the blended base position: `hand` (carried) -> `spot` (presented); the bob is added by the model itself */
export function bluenaPos(hand: { x: number; y: number; z: number }, spot: { x: number; y: number; z: number }, k: number) {
  const e = smooth(k);
  return { x: hand.x + (spot.x - hand.x) * e, y: hand.y + (spot.y - hand.y) * e, z: hand.z + (spot.z - hand.z) * e };
}
