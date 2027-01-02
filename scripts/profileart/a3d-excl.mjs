// Geometry exclusions for the recolour masks (A-pose bodies): no robe / trim class on the HANDS (beyond the wrist along the arm axis, from rig/bindfits.json) and no recolour class at all on the boot SOLES (y < SOLE_Y). Shared by a3d-albedo-clean.mjs (completion) and a3d-mask-clean.mjs.
import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { dirname, join } from 'node:path';
const fits = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'rig/bindfits.json'), 'utf8'));
export function makeExcl(nm) { const f = fits[nm]; const w = f?.wrist, t = f?.tip; const ax = w && t ? [t[0] - w[0], t[1] - w[1], t[2] - w[2]] : null; const al = ax ? Math.hypot(...ax) : 1; const dir = ax ? ax.map((v) => v / al) : [0, -1, 0];
  /** hand: beyond the wrist (0.10 of the wrist-tip length) along the arm axis and within 0.085 of the axis, either side (mirrored in x) */
  const hand = (x, y, z) => { if (!w) return false; const ax2 = Math.abs(x); const px = ax2 - Math.abs(w[0]), py = y - w[1], pz = z - w[2]; const s = (px * Math.abs(dir[0]) + py * dir[1] + pz * dir[2]) / al; if (s < 0.10) return false; const qx = px - s * al * Math.abs(dir[0]), qy = py - s * al * dir[1], qz = pz - s * al * dir[2]; return Math.hypot(qx, qy, qz) < 0.085; };
  /** tail: behind the robe (z < TAIL_Z, default -0.15) */
  const bigTail = /^(wolf|dog|cat|fox)/.test(nm); const tail = (x, y, z) => bigTail && z < +(process.env.TAIL_Z ?? -0.15) && y > 0.12 && y < 0.66 && Math.abs(x) < 0.2;
  /** white chest fur under the chin, between the hood edges (above the brooch): no robe / trim class */
  const chest = (x, y, z) => Math.abs(x) < 0.065 && y > 0.575 && y < 0.66 && z > 0.03;
  /** hamster: the tiny tail at the back hem (fur coloured, must not be recoloured): a sphere around the backmost point */
  const smallTail = (x, y, z) => /^hamster/.test(nm) && Math.hypot(x, y - 0.235, z + 0.20) < 0.06;
  /** the pom itself (hard): no class at all */
  const pom = (x, y, z) => /^hamster/.test(nm) && Math.hypot(x, y - 0.225, z + 0.205) < 0.034;
  const sole = (y) => y < +(process.env.SOLE_Y ?? 0.03);
  return { hand, sole, tail, chest, smallTail, pom }; }
