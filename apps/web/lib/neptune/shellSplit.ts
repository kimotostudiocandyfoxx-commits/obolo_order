/**
 * Splitting the Tripo shell model (`neptT4`, ONE mesh of the OPEN clam) into LID and BASE so the lid can swing (the model is one piece, so the split is done in code): every triangle goes to the lid or the base by its centroid
 * against a plane through the hinge. Pure (typed arrays in, typed arrays out, tested); the plane is measured on the GLB stills when the model lands (`SHELL_SPLIT`). Input is NON-indexed (3 vertices per triangle, position 3 + uv 2 floats per vertex).
 */
export type Plane = { /** a point on the hinge line (model units, y up, +z = front) */ y: number; z: number; /** the lid is the side where (y - py) * ny + (z - pz) * nz > 0 */ ny: number; nz: number };
/** first guess for an open clam lying with its hinge at the back: the lid is everything above the line that rises from the hinge at 55 degrees (half of the 110 degree opening); measure and replace on the GLB */
export const SHELL_SPLIT: Plane = { y: 0.2, z: -0.4, ny: 0.82, nz: -0.57 };
export function splitTriangles(pos: Float32Array, uv: Float32Array, plane: Plane | ((cy: number, cz: number) => boolean)): { lid: { pos: Float32Array; uv: Float32Array }; base: { pos: Float32Array; uv: Float32Array } } {
  const tri = Math.floor(pos.length / 9); const lp: number[] = [], lu: number[] = [], bp: number[] = [], bu: number[] = [];
  for (let t = 0; t < tri; t++) {
    let cy = 0, cz = 0; for (let k = 0; k < 3; k++) { cy += pos[t * 9 + k * 3 + 1]; cz += pos[t * 9 + k * 3 + 2]; } cy /= 3; cz /= 3;
    const lid = typeof plane === 'function' ? plane(cy, cz) : (cy - plane.y) * plane.ny + (cz - plane.z) * plane.nz > 0; const P = lid ? lp : bp, U = lid ? lu : bu;
    for (let k = 0; k < 3; k++) { P.push(pos[t * 9 + k * 3], pos[t * 9 + k * 3 + 1], pos[t * 9 + k * 3 + 2]); U.push(uv[t * 6 + k * 2], uv[t * 6 + k * 2 + 1]); }
  }
  return { lid: { pos: new Float32Array(lp), uv: new Float32Array(lu) }, base: { pos: new Float32Array(bp), uv: new Float32Array(bu) } };
}
/** the lid's angle for the open / close animation: `open` 0..1 eased by the caller; the model rest pose is OPEN (`openDeg`), closed = 0 */
export const lidAngle = (open: number, openDeg = 110): number => (openDeg * Math.PI / 180) * Math.max(0, Math.min(1, open));

/**
 * MEASURED on the Tripo clam (neptT4, stills of scripts/neptuneplay/shellview.tsx), in the model's own unit frame AFTER turning it so the screen faces +z (console frame: x right, y up, z toward the player; the model is 0.99 wide, 1.0 high, 0.88 deep).
 * The hinge barrels sit at y -0.216, z -0.216; the lid stands about 95 degrees open leaning back; the base rim is at y -0.24..-0.22. The lid is every triangle above a line that is flat at y -0.2 behind z -0.15 and rises 0.6 per unit in front of it (the pearls stand on the base up to y -0.14).
 * Screen: the painted glass is 0.6 wide and 0.315 tall (y -0.147..0.168), on the inner face of the lid (z about -0.22 at the bottom, leaning back 5 degrees); fitted on the stills, the bezel around it is art.
 */
export const SHELL_MODEL = {
  hinge: { y: -0.216, z: -0.216 }, openDeg: 95, closedDeg: 95,
  isLid: (cy: number, cz: number): boolean => cy > -0.2 + Math.max(0, cz + 0.15) * 0.6,
  screen: { x: 0.31, cx: 0.025, y0: -0.147, y1: 0.19, z0: -0.222, lean: 0.09 }, // the painted GLASS (inside the bezel), fitted on the iPhone stills: 0.6 wide, 0.315 tall
  keys: [
    { id: 'left', x: -0.275, z: 0.018, r: 0.065 }, { id: 'right', x: -0.135, z: 0.018, r: 0.065 }, { id: 'up', x: -0.205, z: -0.052, r: 0.065 }, { id: 'down', x: -0.205, z: 0.088, r: 0.065 },
    { id: 'a', x: 0.33, z: -0.046, r: 0.075 }, { id: 'b', x: 0.21, z: 0.046, r: 0.075 },
    { id: 'pad0', x: 0.064, z: -0.051, r: 0.045 }, { id: 'pad1', x: 0.064, z: 0.064, r: 0.045 }, { id: 'pad2', x: 0.064, z: 0.161, r: 0.045 }, { id: 'pad3', x: -0.04, z: -0.051, r: 0.045 }, { id: 'pad4', x: -0.04, z: 0.161, r: 0.045 },
  ],
} as const;

/**
 * The CLEAN split (replaces the plane guess, which left a sliver of the base rim on the lid: the torn edge seen while closing): the Tripo clam is TWO separate bodies (lid 2,728 triangles, base 2,258, found by welding vertices and labelling connected pieces).
 * Triangles that share a vertex (quantised to 1/2000) are one piece; the piece with the highest top is the lid, everything else the base. Input NON-indexed like `splitTriangles`.
 */
export function splitByPieces(pos: Float32Array, uv: Float32Array): { lid: { pos: Float32Array; uv: Float32Array }; base: { pos: Float32Array; uv: Float32Array } } {
  const tri = Math.floor(pos.length / 9); const ids = new Map<string, number>(); const par: number[] = []; const find = (x: number): number => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const vid = new Int32Array(tri * 3); for (let i = 0; i < tri * 3; i++) { const k = `${Math.round(pos[i * 3] * 2000)},${Math.round(pos[i * 3 + 1] * 2000)},${Math.round(pos[i * 3 + 2] * 2000)}`; let v = ids.get(k); if (v === undefined) { v = par.length; par.push(v); ids.set(k, v); } vid[i] = v; }
  for (let t = 0; t < tri; t++) { const a = find(vid[t * 3]), b = find(vid[t * 3 + 1]), c = find(vid[t * 3 + 2]); par[b] = a; par[find(c)] = a; }
  const top = new Map<number, number>(); for (let t = 0; t < tri; t++) { const r = find(vid[t * 3]); let m = top.get(r) ?? -Infinity; for (let k = 0; k < 3; k++) m = Math.max(m, pos[t * 9 + k * 3 + 1]); top.set(r, m); }
  let lidRoot = -1, best = -Infinity; for (const [r, m] of top) if (m > best) { best = m; lidRoot = r; }
  const lp: number[] = [], lu: number[] = [], bp: number[] = [], bu: number[] = [];
  for (let t = 0; t < tri; t++) { const lid = find(vid[t * 3]) === lidRoot; const P = lid ? lp : bp, U = lid ? lu : bu; for (let k = 0; k < 3; k++) { P.push(pos[t * 9 + k * 3], pos[t * 9 + k * 3 + 1], pos[t * 9 + k * 3 + 2]); U.push(uv[t * 6 + k * 2], uv[t * 6 + k * 2 + 1]); } }
  return { lid: { pos: new Float32Array(lp), uv: new Float32Array(lu) }, base: { pos: new Float32Array(bp), uv: new Float32Array(bu) } };
}
