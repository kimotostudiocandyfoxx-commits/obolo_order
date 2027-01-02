// The stone VIADUCT under a course (owner pick of the XC2 sheet): the ribbon road rests on a cream sandstone deck, and under its OUTER edge stands an arcade of round arches on piers that goes down into the cloud sea. Procedural, merged vertex-coloured geometry (no texture).
// `deckGeometries(course, { spacing, yBase })` returns the parts (deck band on both sides, the under slab, the arches and piers) to be merged into a mesh by the caller; the sky miniature passes its low-sample course and a shorter yBase.
import * as THREE from 'three';
import type { Course } from '@/lib/saturnplay/course/generate';
import { posAt } from '@/lib/saturnplay/course/frame';
import { archPlan, STONE } from '@/lib/saturnplay/course/style';
import { ROAD_Y, colorGeo, ribbon, type Prof } from './ribbonGeo';

export const DECK_T = 3.0; // thickness of the stone deck band under the road
export type DeckOpts = { spacing: number; yBase: number; /** a lower-sample copy of the course for the continuous strips (the sky) */ strip?: Course; arches?: boolean };
export const deckGeometries = (c: Course, o: DeckOpts): THREE.BufferGeometry[] => { const d = deckParts(c, o); return [...d.walls, ...d.rest]; };
/** the walls (stone, to be textured: see boxUV) and the rest (the dark arch openings) apart */
export function deckParts(c: Course, o: DeckOpts): { walls: THREE.BufferGeometry[]; rest: THREE.BufferGeometry[] } {
  const lo = o.strip ?? c, out: THREE.BufferGeometry[] = [];

  // the arcade: a solid stone wall down both edges to the cloud sea with round arch OPENINGS (half discs in the joint colour, set a hair proud of the wall) every `spacing` u: cheap and it reads at any scale (thin torus arches vanished at the sky scale)
  const wall = (sd: 1 | -1) => ribbon(lo, [{ d: sd * 4.5, y: 0, hex: STONE.top }, { d: sd * 4.5, y: -DECK_T * 0.4, hex: STONE.arch }, { d: sd * 4.5, y: -DECK_T, hex: STONE.side }, { d: sd * 4.5, y: o.yBase - ROAD_Y, hex: STONE.pier }], { flip: sd > 0 });
  const walls = [wall(-1), wall(1)];
  if (o.arches === false) return { walls, rest: out }; // the low tier keeps the stone wall but not the arch openings
  for (const sd of [-1, 1] as const) {
    const { arches } = archPlan(c, o.spacing, sd), sp = c.length / arches.length, R = Math.max(1.5, sp / 2 - 1.6), ySpring = ROAD_Y - DECK_T - 0.5 - R * 0.9, depth = Math.min(o.spacing * 1.2, (ySpring - (o.yBase + 2)));
    for (const a of arches) {
      const e = posAt(c, a.s, sd * 4.56), nx = e.x, nz = e.z;
      const disc = new THREE.CircleGeometry(R, 10, 0, Math.PI); disc.scale(1, 0.9, 1); disc.rotateY(e.h - Math.PI / 2); disc.translate(nx, e.y + ySpring, nz); out.push(colorGeo(disc, STONE.dark));
      // the opening's tall part: a rectangle from the spring line down (the arch stands on its piers)
      const rect = new THREE.PlaneGeometry(R * 2, Math.max(0.5, depth)); rect.rotateY(e.h - Math.PI / 2); rect.translate(nx, e.y + ySpring - Math.max(0.5, depth) / 2, nz); out.push(colorGeo(rect, STONE.dark));
    }
  }
  return { walls, rest: out };
}
/** box-projected uv from the world position (the dominant axis of each triangle's normal picks the horizontal coordinate), `tile` world units per texture repeat: a stone texture that follows any curve without stretching */
export function boxUV(g: THREE.BufferGeometry, tile: number): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g, P = n.attributes.position, uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i += 3) {
    const ax = P.getX(i), ay = P.getY(i), az = P.getZ(i), ux = P.getX(i + 1) - ax, uy = P.getY(i + 1) - ay, uz = P.getZ(i + 1) - az, vx = P.getX(i + 2) - ax, vy = P.getY(i + 2) - ay, vz = P.getZ(i + 2) - az;
    const nx = Math.abs(uy * vz - uz * vy), nz = Math.abs(ux * vy - uy * vx), alongZ = nx > nz; // facing +-x: the wall runs along z
    for (let k = 0; k < 3; k++) { const x = P.getX(i + k), y = P.getY(i + k), z = P.getZ(i + k); uv[(i + k) * 2] = (alongZ ? z : x) / tile; uv[(i + k) * 2 + 1] = y / tile; }
  }
  n.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return n;
}
