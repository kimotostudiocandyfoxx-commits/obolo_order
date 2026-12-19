import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './sofaModel';

/**
 * Mercury's Showtime furniture (PlanetConfig.showtime.seat 'shell'; owner 2026-12-19: "Mercury floats on the sea: a cute, rounded sofa
 * like a shell opened up"): an OPEN CLAM. The lower valve is a round bowl you sit in, the upper valve stands open behind as the
 * backrest, and a plump pearl cushion and one small round pearl cushion sit inside. Every edge is a soft rolled lip with gentle
 * scallops (no sharp rims), the outside in soft pink-lilac rays, the inside pearly nacre; the bowl touches the water lightly.
 *   sofa (next to My Island)   x +-2.3, z about +-1.1, top about 2.35 (the cloud sofa's footprint: solids, seated eye and camera unchanged)
 *   seat (at an oshi island)   the same clam, smaller (the cloud seat's footprint)
 * Gouache vertex colour + the sofa's soft shading (paint); the ink is the sofa's hull (worldSofa / the seat hull). No glow.
 * Budget: sofa about 2k triangles, seat about 1.3k (sofaModel.test.ts).
 */
export const SHELL_PAL = {
  nacre: '#fbf3f4', nacreP: '#f7e1ea', nacreB: '#e3eef8', lip: '#fff7ef',
  ray: '#f6c6cf', rayD: '#e9adbf', lilac: '#e2d2f0', pearl: '#fbf1f2', pearlP: '#f3dde6', pearlB: '#e6eef7',
};
const P = SHELL_PAL;
type G = THREE.BufferGeometry;
const C = (h: string) => new THREE.Color(h);
const mix = (a: string | THREE.Color, b: string | THREE.Color, t: number) => (typeof a === 'string' ? C(a) : a.clone()).lerp(typeof b === 'string' ? C(b) : b, THREE.MathUtils.clamp(t, 0, 1));
const sstep = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

/** a parametric sheet (nu x nv quads; u wraps round), per-vertex colour, smooth normals */
function sheet(nu: number, nv: number, pos: (u: number, v: number) => [number, number, number], col: (u: number, v: number) => THREE.Color, flipW = false): G {
  const Pp: number[] = [], K: number[] = [], I: number[] = [];
  for (let i = 0; i < nu; i++)
    for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv;
      Pp.push(...pos(u, v));
      const c = col(u, v);
      K.push(c.r, c.g, c.b);
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j, b = a + 1, c = ((i + 1) % nu) * (nv + 1) + j, d = c + 1;
      if (flipW) I.push(a, c, b, b, c, d);
      else I.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

/**
 * one clam valve in its own frame: a rounded dish over the unit circle (scalloped rim), with a ROLLED lip of radius `lip` joining the
 * outside (y down to -1) and the inside (a little shallower). For (u round, v across):
 *   v 0 .. 0.45   the outside, from the centre underneath out to the rim
 *   v 0.45 .. 0.6 the rolled lip (a half round over the rim)
 *   v 0.6 .. 1    the inside, from the lip down to the centre
 */
export function valvePoint(u: number, v: number, lip = 0.07, scal = 0.045): [number, number, number] {
  const th = u * Math.PI * 2;
  const R = 1 + scal * (0.5 + 0.5 * Math.cos(th * 14)); // soft round scallops
  let r: number, y: number;
  if (v <= 0.45) {
    const s = v / 0.45;
    r = R * Math.sin((s * Math.PI) / 2);
    y = -Math.cos((s * Math.PI) / 2);
  } else if (v <= 0.6) {
    const f = ((v - 0.45) / 0.15) * Math.PI;
    r = R - lip + lip * Math.cos(f);
    y = lip * Math.sin(f) * 0.9;
  } else {
    const s = 1 - (v - 0.6) / 0.4;
    r = (R - 2 * lip) * Math.sin((s * Math.PI) / 2);
    y = -(1 - lip * 1.4) * Math.cos((s * Math.PI) / 2);
  }
  return [Math.cos(th) * r, y, Math.sin(th) * r];
}
const valveColour = (u: number, v: number, inside: string, insideB: string) => {
  const th = u * Math.PI * 2;
  if (v <= 0.45) {
    // outside: soft pink rays fading to lilac underneath, pale growth bands
    const c = mix(P.lilac, Math.cos(th * 9) > 0 ? P.ray : P.rayD, sstep(0.0, 0.4, v));
    if (Math.abs(((v * 18) % 1) - 0.5) < 0.08) c.lerp(C(P.lip), 0.35);
    return c;
  }
  if (v <= 0.6) return mix(P.lip, P.nacreP, Math.abs(v - 0.525) * 6);
  // inside: pearly nacre, a soft pink-to-blue shimmer
  const s = (v - 0.6) / 0.4;
  return mix(mix(inside, insideB, 0.5 + 0.5 * Math.sin(th * 3 + s * 4)), P.nacre, 0.2 + 0.3 * s);
};

/** colour a geometry by position, then the sofa's soft shading on top */
function tone(g: G, fn: (x: number, y: number, z: number) => THREE.Color, o: Parameters<typeof paint>[2] = {}): G {
  const p = g.attributes.position;
  const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) a.set(fn(p.getX(i), p.getY(i), p.getZ(i)).toArray(), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return paint(g, '#ffffff', o);
}

/** the winding that makes the outside face out (set from the unit test's check) */
export const CLAM_FLIP = false;
type ClamSpec = { A: number; B: number; rimY: number; depth: number; topB: number; topDepth: number; hingeZ: number; tilt: number; nu: number; nv: number; cushion: number };
function clam(o: ClamSpec): G {
  const parts: G[] = [];
  // the lower valve: the bowl you sit in (its outside reaches down to just above the water)
  parts.push(paint(sheet(o.nu, o.nv, (u, v) => {
    const [x, y, z] = valvePoint(u, v);
    return [x * o.A, o.rimY + y * o.depth, z * o.B];
  }, (u, v) => valveColour(u, v, P.nacreP, P.nacreB), CLAM_FLIP), '#ffffff', { under: 0.84, mottle: 0.02, seed: 1 }));
  // the upper valve, standing open behind as the backrest: hinged at the bowl's back, its dome bulging backward, the nacre facing you
  const up = new THREE.Vector3(0, Math.cos(o.tilt), -Math.sin(o.tilt)), back = new THREE.Vector3(0, Math.sin(o.tilt), -Math.cos(o.tilt));
  parts.push(paint(sheet(o.nu, o.nv, (u, v) => {
    const [x, y, z] = valvePoint(u, v);
    const along = (z + 1) * o.topB; // 0 at the hinge .. 2 topB at the far rim
    const out = -y * o.topDepth; // the dome bulges outward (backward)
    return [x * o.A * 0.98, o.rimY * 0.86 + up.y * along + back.y * out, o.hingeZ + up.z * along + back.z * out];
  }, (u, v) => valveColour(u, v, P.nacreB, P.nacreP), !CLAM_FLIP), '#ffffff', { under: 0.9, mottle: 0.02, seed: 2 }));
  // the plump pearl cushion inside the bowl
  parts.push(tone(new THREE.SphereGeometry(1, 16, 9).scale(o.A * 0.78, 0.3 * o.cushion, o.B * 0.74).translate(0, o.rimY + 0.04, 0.06), (x, y, z) => mix(mix(P.pearl, P.pearlP, 0.5 + 0.5 * Math.sin(x * 1.7 + z * 2.3)), P.pearlB, sstep(o.rimY + 0.1, o.rimY - 0.2, y) * 0.3), { under: 0.82, topLift: 0.06, mottle: 0.015 }));
  // one small round pearl cushion of the same colour
  const r = 0.32 * o.cushion;
  parts.push(tone(new THREE.SphereGeometry(r, 12, 8).translate(o.A * 0.36, o.rimY + 0.26 * o.cushion + r * 0.8, -o.B * 0.2), (x, y) => mix(P.pearl, P.pearlB, sstep(o.rimY + 0.6, o.rimY + 0.2, y) * 0.35), { under: 0.84, topLift: 0.06, mottle: 0.01 }));
  const g = mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)))!;
  g.computeBoundingSphere();
  return g;
}

/** the open-clam sofa next to My Island (the cloud sofa's footprint) */
export function shellSofaGeometry(): G {
  return clam({ A: 2.18, B: 0.98, rimY: 0.8, depth: 0.7, topB: 0.82, topDepth: 0.18, hingeZ: -0.8, tilt: 0.1, nu: 32, nv: 13, cushion: 1 });
}
/** the small open-clam seat at an oshi island (the cloud seat's footprint) */
export function shellSeatGeometry(): G {
  return clam({ A: 1.26, B: 0.86, rimY: 0.76, depth: 0.66, topB: 0.66, topDepth: 0.16, hingeZ: -0.7, tilt: 0.1, nu: 24, nv: 11, cushion: 0.8 });
}
