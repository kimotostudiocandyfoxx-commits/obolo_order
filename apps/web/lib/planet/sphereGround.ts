/**
 * THE SPHERE GROUND helper (owner 2027-01-01: "like the other planets the ground is a sphere"). Every planet world is built on a flat plane and bent away by ONE vertex-shader patch (components/meadow/look.ts `bend()` / `BEND`):
 *     y -= k * |xz - focus|^2        (focus = the player; a paraboloid that is a sphere of radius R = 1 / (2 k) near the player)
 * so the ground rolls away like a small planet, the horizon dips, and everything the shader touches (ground, buildings, posts, instanced things, snow) sits on the sphere. The CPU places objects on the FLAT plane and adds `bendDrop` only for things
 * NOT drawn by a bent material (anything at the focus needs none: the drop is 0 there). Pure, no three.js: the numbers are tested here and shared by Jupiter / Mercury / Saturn / Venus / Pluto / Neptune.
 * k is per world unit: a world whose hero is drawn smaller needs a bigger k for the same look (`kFor`).
 */
/** the reference: Jupiter's plaza (hero 2.9 units tall, k 0.006) */
export const JUPITER_K = 0.006, JUPITER_HERO_H = 2.9;
/** the same small-planet LOOK for a world whose hero is `heroH` units tall: k scales with 1 / heroH, times `rel` (1 = Jupiter's curvature, 0.5 = half as curved) */
export const kFor = (heroH: number, rel = 1): number => (JUPITER_K * JUPITER_HERO_H / heroH) * rel;
/** Pluto (owner 2027-01-01: must read UNMISTAKABLY as a small planet): Jupiter's hero-relative curve for Pluto's 2.2 hero, about 0.0079 (sphere radius about 63 units). The oshi ring is at 34 (drop about 9) and the camera is low and close so the limb shows */
export const PLUTO_K = JUPITER_K * (9 / 18.3);
/** how far the ground falls (y, negative) at squared distance d2 = dx^2 + dz^2 from the focus */
export const bendDrop = (d2: number, k: number): number => -k * d2;
export const bendDropAt = (dx: number, dz: number, k: number): number => bendDrop(dx * dx + dz * dz, k);
/** the radius of the sphere the paraboloid stands for */
export const sphereRadius = (k: number): number => 1 / (2 * k);
/**
 * The horizon seen from an eye `h` above the focus: the ground's silhouette is where the line of sight just grazes the curve. Returns the distance (`d`) and the angle below the level (`dip`, radians) of that silhouette:
 * depression(d) = atan((h + k d^2) / d) is smallest at d = sqrt(h / k), where it equals atan(2 sqrt(h k)). Everything above that line is sky (the lab's sky dome + fog colour must blend there).
 */
export function horizonOf(h: number, k: number): { d: number; dip: number } { return { d: Math.sqrt(h / k), dip: Math.atan(2 * Math.sqrt(h * k)) }; }
/** where a ray (origin o, unit direction v) meets the bent ground y = -k |xz - focus|^2 (flat plane first, then a few fixed-point steps); null when it points up / never meets it within `far` */
export function rayOnSphere(o: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }, focus: { x: number; z: number }, k: number, far = 600): { x: number; z: number } | null {
  if (v.y >= -1e-6) return null;
  let y = 0, x = 0, z = 0;
  for (let i = 0; i < 6; i++) { const t = (y - o.y) / v.y; if (t <= 0 || t > far) return null; x = o.x + v.x * t; z = o.z + v.z * t; y = bendDropAt(x - focus.x, z - focus.z, k); }
  return { x, z };
}
