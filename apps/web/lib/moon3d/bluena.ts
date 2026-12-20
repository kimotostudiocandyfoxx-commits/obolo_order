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
/** carried: the GLB as baked x2.4 (about 0.3 of the hero height wide: it is Bati's cloud, not a hand-held thing); presented: bigger, so the projector reads as coming out of it */
export const BLUENA_SCALE: Record<BluenaMode, number> = { carried: 2.4, presented: 3.6 };
/**
 * Owner decision (12/20): Bati and Bluena are a SET. The Bluena stays on its cloud and the cloud FOLLOWS Bati, floating beside her (on the side toward the hero) and a little behind with a smooth lag and a gentle bob
 * (no carrying / hug pose). Offset in Bati's travel frame (+z = the way she is going, x < 0 = her right, toward the hero), in hero-scale units; the same pair on every planet.
 */
export const FOLLOW = { x: -0.85, y: 0.4, z: -0.2, rate: 3.2, snap: 8 } as const;
/** the world position the Bluena drifts toward: Bati at `anchor`, last travelled toward `yaw` (rotation.y), scale `s` */
export function followTarget(anchor: { x: number; y: number; z: number }, yaw: number, s: number, f: { x: number; y: number; z: number } = FOLLOW) {
  const h = holdWorld(yaw, s, f);
  return { x: anchor.x + h.x, y: anchor.y + h.y, z: anchor.z + h.z };
}
/** one smoothing step toward the target (exponential lag, frame-rate independent); a jump farther than FOLLOW.snap * s (teleport) snaps */
export function followStep(cur: { x: number; y: number; z: number }, tgt: { x: number; y: number; z: number }, dt: number, s = 1, rate = FOLLOW.rate) {
  const d = Math.hypot(tgt.x - cur.x, tgt.y - cur.y, tgt.z - cur.z);
  const k = d > FOLLOW.snap * s ? 1 : 1 - Math.exp(-rate * Math.max(0, dt));
  return { x: cur.x + (tgt.x - cur.x) * k, y: cur.y + (tgt.y - cur.y) * k, z: cur.z + (tgt.z - cur.z) * k };
}
/** screen pick radius (px) of the Bluena: smaller than Bati's so a tap on Bati is never taken by the cloud */
export const BLUENA_PICK_PX = 34;
/** Bati keeps the tap when both are hit: the Bluena wins only when its score (distance / radius) is clearly lower */
export const bluenaWins = (bluenaScore: number, batiScore: number) => bluenaScore < 1 && bluenaScore < batiScore * 0.6;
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
export function holdWorld(yaw: number, s: number, h: { x: number; y: number; z: number } = FOLLOW) {
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  return { x: (h.x * c + h.z * sn) * s, y: h.y * s, z: (-h.x * sn + h.z * c) * s };
}
/** the blended base position: `hand` (carried) -> `spot` (presented); the bob is added by the model itself */
export function bluenaPos(hand: { x: number; y: number; z: number }, spot: { x: number; y: number; z: number }, k: number) {
  const e = smooth(k);
  return { x: hand.x + (spot.x - hand.x) * e, y: hand.y + (spot.y - hand.y) * e, z: hand.z + (spot.z - hand.z) * e };
}
