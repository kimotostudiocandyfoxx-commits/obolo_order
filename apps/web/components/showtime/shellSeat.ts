import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './sofaModel';

/**
 * Mercury's Showtime furniture (PlanetConfig.showtime.seat 'shell'; owner 2026-12-19: no Jupiter art on Mercury): the reef's shell
 * language (components/planet/reef/reefWorld.ts: the scallop's fan of ribs, the clam's nacre bands, the pearl) as a soft seat.
 *   sofa (next to My Island)   a wide scallop fan as the backrest, an open clam valve as the base, a plump mint-pearl cushion, two
 *                              rolled-shell arms with soft spiral bands, one small round cushion of the cushion's colour
 *   seat (at an oshi island)   the same, smaller (the cloud seat's footprint)
 * Local frame as the cloud sofa / seat (front +z, centred on the spot, ground y 0); the same footprint so the solids, the seated eye and the
 * camera moves are unchanged. Gouache vertex colour + the sofa's shading (paint); the ink is the sofa's hull (worldSofa / the seat hull).
 * Budget: sofa <= 3000 triangles, seat <= 1500 (sofaModel.test.ts).
 */
export const SHELL_PAL = {
  nacre: '#f8f0f4', lilac: '#e4d6f1', lilacD: '#cdb9e4', peach: '#f9d6c4', coral: '#f2b9ae', rim: '#fff6ee',
  pearl: '#cfeee4', pearlL: '#e2f6ef', sky: '#d2e7f6', sand: '#f3e2bd',
};
const P = SHELL_PAL;
type G = THREE.BufferGeometry;
const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(t, 0, 1));
const sstep = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

/** a parametric sheet (nu x nv quads), per-vertex colour, smooth normals */
function sheet(nu: number, nv: number, pos: (u: number, v: number) => [number, number, number], col: (u: number, v: number) => THREE.Color): G {
  const Pp: number[] = [], K: number[] = [], I: number[] = [];
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv;
      Pp.push(...pos(u, v));
      const c = col(u, v);
      K.push(c.r, c.g, c.b);
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1;
      I.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
/** colour a geometry by position (fn), then the sofa's soft shading on top (paint keeps the vertex colours) */
function tone(g: G, fn: (x: number, y: number, z: number) => THREE.Color, o: Parameters<typeof paint>[2] = {}): G {
  const p = g.attributes.position;
  const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const c = fn(p.getX(i), p.getY(i), p.getZ(i));
    a.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return paint(g, '#ffffff', o);
}
const puff = (rx: number, ry: number, rz: number, w = 14, h = 9) => new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz);

/**
 * the shell seat at a scale: k = 1 the sofa (x +-2.35, z +-1.1, top ~2.45), the seat k ~0.58 wide (x +-1.36, z +-1, top ~2.1).
 * w / d / h: half width, half depth, the fan's top.
 */
function shellSeat(o: { w: number; d: number; top: number; seatY: number; nu: number; nv: number; seg: number }): G {
  const parts: G[] = [];
  const { w, d, top, seatY } = o;
  // the base: an open clam valve (a shallow ribbed bowl), nacre inside, lilac outside, a pale wavy rim
  const base = new THREE.SphereGeometry(1, o.seg + 4, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(w * 0.96, seatY * 0.9, d * 0.95).translate(0, seatY * 0.88, 0.02);
  parts.push(tone(base, (x, y, z) => {
    const a = Math.atan2(x, z);
    const c = mix(P.lilac, P.nacre, 0.45 + 0.45 * Math.cos(a * 11));
    return c.lerp(new THREE.Color(P.rim), sstep(seatY * 0.72, seatY * 0.88, y) * 0.7);
  }, { under: 0.8, mottle: 0.02 }));
  // the cushion: a plump mint-pearl pillow on the valve
  parts.push(tone(puff(w * 0.84, seatY * 0.3, d * 0.8, o.seg + 2, 8).translate(0, seatY * 0.98, d * 0.1), (x, y, z) => mix(P.pearl, P.pearlL, 0.5 + 0.5 * Math.sin(x * 2.1 + z * 1.7)), { under: 0.8, topLift: 0.05, mottle: 0.02, seed: 2 }));
  // the backrest: a scallop fan standing behind, cupped toward the sitter, ribs in soft peach / coral rays with pale growth lines
  const fan = (back: boolean) => (u: number, v: number): [number, number, number] => {
    const a = (u - 0.5) * 2.5;
    const R = 1 + 0.035 * Math.cos(a * 18) * v;
    const rr = v * R;
    const rib = back ? 0 : 0.05 * Math.pow(Math.abs(Math.cos(a * 9)), 0.6) * v;
    const cup = (back ? 0.02 : 0.12) + (back ? 0.16 : 0.24) * Math.sin(Math.PI * Math.min(1, v * 1.05) * 0.92) * Math.cos(a * 0.75);
    return [Math.sin(a) * rr * w * 0.98, seatY * 0.75 + Math.cos(a) * rr * (top - seatY * 0.75), -d * 0.62 + cup * (d / 1.1) + rib - (back ? 0.06 : 0)];
  };
  parts.push(paint(sheet(o.nu, o.nv, fan(false), (u, v) => {
    const a = (u - 0.5) * 2.5;
    const c = mix(P.rim, Math.cos(a * 9) > 0 ? P.peach : P.coral, sstep(0.05, 0.6, v));
    if (Math.abs(((v * 6) % 1) - 0.5) < 0.05) c.lerp(new THREE.Color(P.rim), 0.5);
    return c.lerp(new THREE.Color(P.rim), sstep(0.93, 1, v) * 0.6);
  }), '#ffffff', { under: 0.86, mottle: 0.02, seed: 4 }));
  // its back sheet (wound the other way: seen while walking round the sofa)
  const back = sheet(Math.max(8, o.nu >> 1), Math.max(4, o.nv >> 1), fan(true), () => new THREE.Color(P.coral).lerp(new THREE.Color(P.lilacD), 0.35));
  back.setIndex(Array.from(back.index!.array).map((_, i, arr) => arr[i - (i % 3) + [0, 2, 1][i % 3]]));
  back.computeVertexNormals();
  parts.push(paint(back, '#ffffff', { under: 0.8, mottle: 0.02 }));
  // the hinge: two small ears at the fan's foot and a pearl
  for (const s of [-1, 1]) parts.push(tone(puff(0.2 * (w / 2.35) + 0.08, 0.13, 0.12, 8, 6).translate(s * w * 0.2, seatY * 0.82, -d * 0.55), () => new THREE.Color(P.peach), { under: 0.82 }));
  // the arms: two rolled shells (soft spiral bands)
  for (const s of [-1, 1])
    parts.push(tone(puff(w * 0.17, seatY * 0.46, d * 0.86, 12, 8).translate(s * w * 0.83, seatY * 1.0, 0.02), (x, y, z) => mix(P.sky, P.nacre, 0.5 + 0.5 * Math.sin(z * 7 + y * 4 + s)), { under: 0.78, seed: s + 6 }));
  // the small round cushion (the cushion's colour)
  parts.push(tone(puff(0.3 * Math.min(1, w / 2.35 + 0.25), 0.3 * Math.min(1, w / 2.35 + 0.25), 0.18, 12, 8).rotateX(-0.25).translate(w * 0.34, seatY * 1.32, -d * 0.18), () => new THREE.Color(P.pearl), { under: 0.82, topLift: 0.05, mottle: 0.02 }));
  const g = mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)))!;
  g.computeBoundingSphere();
  return g;
}

/** the shell sofa next to My Island (the cloud sofa's footprint) */
export function shellSofaGeometry(): G {
  return shellSeat({ w: 2.35, d: 1.1, top: 2.45, seatY: 1.05, nu: 30, nv: 10, seg: 14 });
}
/** the small shell seat at an oshi island (the cloud seat's footprint) */
export function shellSeatGeometry(): G {
  return shellSeat({ w: 1.36, d: 0.96, top: 2.08, seatY: 0.98, nu: 20, nv: 7, seg: 10 });
}
