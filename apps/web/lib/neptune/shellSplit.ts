/**
 * Splitting the Tripo shell model (`neptT4`, ONE mesh of the OPEN clam) into LID and BASE so the lid can swing (the model is one piece, so the split is done in code): every triangle goes to the lid or the base by its centroid
 * against a plane through the hinge. Pure (typed arrays in, typed arrays out, tested); the plane is measured on the GLB stills when the model lands (`SHELL_SPLIT`). Input is NON-indexed (3 vertices per triangle, position 3 + uv 2 floats per vertex).
 */
export type Plane = { /** a point on the hinge line (model units, y up, +z = front) */ y: number; z: number; /** the lid is the side where (y - py) * ny + (z - pz) * nz > 0 */ ny: number; nz: number };
/** first guess for an open clam lying with its hinge at the back: the lid is everything above the line that rises from the hinge at 55 degrees (half of the 110 degree opening); measure and replace on the GLB */
export const SHELL_SPLIT: Plane = { y: 0.2, z: -0.4, ny: 0.82, nz: -0.57 };
export function splitTriangles(pos: Float32Array, uv: Float32Array, plane: Plane): { lid: { pos: Float32Array; uv: Float32Array }; base: { pos: Float32Array; uv: Float32Array } } {
  const tri = Math.floor(pos.length / 9); const lp: number[] = [], lu: number[] = [], bp: number[] = [], bu: number[] = [];
  for (let t = 0; t < tri; t++) {
    let cy = 0, cz = 0; for (let k = 0; k < 3; k++) { cy += pos[t * 9 + k * 3 + 1]; cz += pos[t * 9 + k * 3 + 2]; } cy /= 3; cz /= 3;
    const lid = (cy - plane.y) * plane.ny + (cz - plane.z) * plane.nz > 0; const P = lid ? lp : bp, U = lid ? lu : bu;
    for (let k = 0; k < 3; k++) { P.push(pos[t * 9 + k * 3], pos[t * 9 + k * 3 + 1], pos[t * 9 + k * 3 + 2]); U.push(uv[t * 6 + k * 2], uv[t * 6 + k * 2 + 1]); }
  }
  return { lid: { pos: new Float32Array(lp), uv: new Float32Array(lu) }, base: { pos: new Float32Array(bp), uv: new Float32Array(bu) } };
}
/** the lid's angle for the open / close animation: `open` 0..1 eased by the caller; the model rest pose is OPEN (`openDeg`), closed = 0 */
export const lidAngle = (open: number, openDeg = 110): number => (openDeg * Math.PI / 180) * Math.max(0, Math.min(1, open));
