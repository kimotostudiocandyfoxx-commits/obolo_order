import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toon, toonRamp } from '@/components/meadow/look';
import { FLAGS, hullMaterial, INK_SHODO } from '@/components/meadow/extras';
import { INK_MERGE, inkTwin, withInk } from '@/components/meadow/inkMerge';
import { cockpitGeometry, paint, sofaGeometry } from './sofaModel';

/**
 * The Showtime sofa in the meadow's own look (client 2026-12-18: the lilac bean "looks foreign"): the same toon ramp, painted vertex colours
 * with a brushy cloth / wood grain in the shader, and the meadow's warm-brown ink outline (the inverted hull the trees and bushes wear, ?ink=shodo
 * included). Three designs behind ?sofa=a|b|c (?sofa=bean = the earlier placeholder), each one merged mesh + its hull (2 draws), < 3k triangles:
 *   a  cloud sofa      round puffy cloud lobes in a patchwork of soft pastel cloths (cream, peach, mint, butter, lilac), two round pillows
 *   b  garden bench    a warm wooden bench (rounded planks, rolled arms, stubby legs) with big plump cushions in meadow tones
 *   c  stump armchair  a wide tree stump hollowed into a cosy chair, bark back and arms, a big leaf cushion and a flower pillow
 * All share the seat contract: the seat top at ~y 1.0, the front +z, the seated eye at SOFA.eye.
 */
/**
 * Client pick (2026-12-18, after the a/b/c round): ONE design, the big low round floor pouf of the reference, made smooth, plump and fluffy
 * (no tufting dents), a thin piping round the top edge, one small round cushion of the same colour on top. `pouf` is the default; the earlier
 * candidates stay reachable for comparison only (?sofa=a|b|c|bean). Colourways ?sofacol=a..e (gentle pastels), default a (cream-beige).
 */
export type SofaVariant = 'pouf' | 'a' | 'b' | 'c' | 'bean';
export const SOFA_VARIANTS: readonly SofaVariant[] = ['pouf', 'a', 'b', 'c'];
export const SOFA_NAME: Record<SofaVariant, string> = { pouf: 'まるクッション', a: 'くもソファ', b: 'にわのベンチ', c: 'きりかぶチェア', bean: 'まめソファ' };
/** client 2026-12-18 (after the pouf): the patchwork cloud sofa (a) is the default again; ?sofa=pouf keeps the pouf for comparison */
export const DEFAULT_SOFA: SofaVariant = 'a';
export function sofaVariantOf(search: string): SofaVariant {
  const v = new URLSearchParams(search).get('sofa');
  return v === 'pouf' || v === 'a' || v === 'b' || v === 'c' || v === 'bean' ? v : DEFAULT_SOFA;
}
/** the pouf's colourways: body, piping, small cushion (gentle pastels) */
export type PoufCol = 'a' | 'b' | 'c' | 'd' | 'e';
export const POUF_COLS: Record<PoufCol, { name: string; body: string; piping: string; cushion: string }> = {
  a: { name: 'クリームベージュ', body: '#efe1c8', piping: '#fbf4e6', cushion: '#f2e5ce' },
  b: { name: 'さくらピンク', body: '#f3d2d4', piping: '#fdf0ee', cushion: '#f5d9da' },
  c: { name: 'バターイエロー', body: '#f3e2a8', piping: '#fdf6dc', cushion: '#f5e7b5' },
  d: { name: 'ミント', body: '#cfe5d4', piping: '#f0f8f0', cushion: '#d6eadb' },
  e: { name: 'ライラックグレー', body: '#dcd5e4', piping: '#f5f1f8', cushion: '#e1dbe8' },
};
export const poufColOf = (search: string): PoufCol => { const v = new URLSearchParams(search).get('sofacol'); return v === 'b' || v === 'c' || v === 'd' || v === 'e' ? v : 'a'; };

/** the pouf's profile (radius, height): a fat soft disc, flat-ish underside, a bulging side wall, a rounded top edge, a gently domed top */
const POUF_PROFILE: [number, number][] = [[0, 0.04], [1.55, 0.04], [1.95, 0.1], [2.22, 0.3], [2.34, 0.58], [2.32, 0.84], [2.2, 1.04], [1.98, 1.17], [1.6, 1.25], [0.9, 1.3], [0, 1.32]];
function poufGeometry(col: PoufCol, top = true) {
  const c = POUF_COLS[col];
  const parts: THREE.BufferGeometry[] = [];
  const P = (g: THREE.BufferGeometry, hex: string, o?: PaintOpts) => parts.push(paint(g, hex, o));
  P(new THREE.LatheGeometry(POUF_PROFILE.map(([x, y]) => new THREE.Vector2(x, y)), 36), c.body, { under: 0.8, mottle: 0.025, topLift: 0.03 });
  // the thin piping round the top edge
  P(new THREE.TorusGeometry(2.24, 0.04, 5, 48).rotateX(Math.PI / 2).translate(0, 1.0, 0), c.piping, { under: 0.86, mottle: 0 });
  // one small round cushion of the same colour, a little behind the middle
  if (top) P(puff(0.78, 0.36, 0.78, 16, 10).rotateX(-0.1).translate(0.55, 1.58, -0.7), c.cushion, { under: 0.78, mottle: 0.02, topLift: 0.04 });
  return mergeGeometries(parts)!;
}

type PaintOpts = Parameters<typeof paint>[2];
const puff = (rx: number, ry: number, rz: number, w = 12, h = 8) => new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz);
const rbox = (w: number, h: number, d: number, r: number, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, r) as THREE.BufferGeometry;

export const SOFA_PALETTE = {
  cream: '#fbf1dc', peach: '#f9c9a8', mint: '#c6e6c4', butter: '#f8e3a0', lilac: '#dccdf0', rose: '#f6c3cc', sky: '#c9e0f3',
  wood: '#d8a062', woodD: '#b9773f', woodL: '#e8bb7e', sage: '#bcd9a4', bark: '#b97a45', barkD: '#9a6234', ring: '#f0d3a0', ringD: '#d9b07a',
  leaf: '#7cc46a', leafL: '#a6dc86', leafD: '#5aa84e', petal: '#fff4f6', petalC: '#f6c84e',
};
const C = SOFA_PALETTE;

/** the cloud sofa: a base of cloud lobes, a back of 5 big lobes, round arm lobes, two seat cushions; each lobe its own pastel cloth */
function cloudSofa(P: (g: THREE.BufferGeometry, hex: string, o?: PaintOpts) => void) {
  // base lobes along the front and sides
  [[-1.5, C.cream], [-0.5, C.peach], [0.5, C.mint], [1.5, C.butter]].forEach(([x, c], i) => P(puff(0.78, 0.46, 1.0, 12, 8).translate(x as number, 0.5, 0.05 + (i % 2) * 0.04), c as string, { under: 0.72, seed: i }));
  // seat cushions
  [[-0.62, C.cream], [0.62, C.rose]].forEach(([x, c], i) => P(puff(0.92, 0.28, 0.8, 12, 7).translate(x as number, 0.98, 0.2), c as string, { under: 0.8, topLift: 0.05, seed: i + 4 }));
  // the back: 5 lobes in an arc (middle highest)
  [[-1.6, 1.38, C.lilac], [-0.82, 1.62, C.sky], [0, 1.74, C.cream], [0.82, 1.62, C.peach], [1.6, 1.38, C.mint]].forEach(([x, y, c], i) =>
    P(puff(0.62, 0.62, 0.48, 12, 8).translate(x as number, y as number, -0.62 + Math.abs(x as number) * 0.1), c as string, { under: 0.8, seed: i + 7 }));
  // arms
  [[-1.85, C.butter], [1.85, C.lilac]].forEach(([x, c], i) => P(puff(0.5, 0.56, 0.95, 12, 8).translate(x as number, 1.05, 0.05), c as string, { under: 0.76, seed: i + 12 }));
  // pillows
  P(puff(0.36, 0.36, 0.17, 10, 7).rotateX(-0.3).rotateZ(-0.2).translate(-0.95, 1.52, -0.1), C.peach, { under: 0.82, mottle: 0.02 });
  P(puff(0.33, 0.33, 0.17, 10, 7).rotateX(-0.25).rotateZ(0.25).translate(1.0, 1.5, -0.1), C.sky, { under: 0.82, mottle: 0.02 });
  // little round wooden feet
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P(new THREE.CylinderGeometry(0.14, 0.11, 0.16, 6).translate(sx * 1.4, 0.08, sz * 0.55), C.wood, { under: 0.75, mottle: 0 });
}

/** the garden bench: wooden frame + slatted back, rolled wooden arms, big plump cushions */
function benchSofa(P: (g: THREE.BufferGeometry, hex: string, o?: PaintOpts) => void) {
  // the seat box and its front rail
  P(rbox(3.9, 0.32, 1.7, 0.12, 1).translate(0, 0.62, 0), C.wood, { under: 0.74 });
  P(rbox(3.95, 0.14, 0.18, 0.06, 1).translate(0, 0.42, 0.78), C.woodD, { under: 0.74 });
  // legs
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P(new THREE.CylinderGeometry(0.13, 0.1, 0.5, 6).translate(sx * 1.75, 0.25, sz * 0.7), C.woodD, { under: 0.72, mottle: 0.02 });
  // the back: three rounded planks between two posts, a rounded top rail
  for (const sx of [-1, 1]) P(rbox(0.22, 1.55, 0.22, 0.08, 1).translate(sx * 1.85, 1.32, -0.75), C.woodD, { under: 0.74 });
  [1.12, 1.52].forEach((y, i) => P(rbox(3.6, 0.24, 0.12, 0.06, 1).translate(0, y, -0.78), i ? C.woodL : C.wood, { under: 0.78 }));
  P(new THREE.CapsuleGeometry(0.13, 3.6, 2, 8).rotateZ(Math.PI / 2).translate(0, 2.02, -0.76), C.woodL, { under: 0.78 });
  // rolled wooden arms
  for (const sx of [-1, 1]) {
    P(new THREE.CapsuleGeometry(0.16, 1.4, 2, 8).rotateX(Math.PI / 2).translate(sx * 1.85, 1.28, 0), C.woodL, { under: 0.76 });
    P(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6).translate(sx * 1.85, 1.0, 0.6), C.woodD, { under: 0.74, mottle: 0 });
  }
  // big plump cushions: two seat cushions, two leaning back cushions, a round bolster
  [[-0.86, C.cream], [0.86, C.peach]].forEach(([x, c], i) => P(rbox(1.66, 0.34, 1.45, 0.16).translate(x as number, 0.94, 0.08), c as string, { under: 0.8, topLift: 0.05, seed: i }));
  [[-0.86, C.sage], [0.86, C.butter]].forEach(([x, c], i) => P(rbox(1.5, 0.95, 0.36, 0.17).rotateX(-0.22).translate(x as number, 1.5, -0.5), c as string, { under: 0.8, seed: i + 3 }));
  P(new THREE.CapsuleGeometry(0.2, 0.5, 3, 10).rotateZ(Math.PI / 2).translate(1.35, 1.24, 0.05), C.rose, { under: 0.8, mottle: 0.02 });
}

/** the stump armchair: a wide stump with a hollowed seat, a bark back and arms, a leaf cushion and a flower pillow */
function stumpChair(P: (g: THREE.BufferGeometry, hex: string, o?: PaintOpts) => void) {
  // the stump body (flared roots) and its cut ring
  const body = new THREE.LatheGeometry([[0, 0], [1.95, 0], [1.75, 0.18], [1.6, 0.5], [1.58, 0.82], [1.5, 0.86], [0, 0.86]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
  P(body.scale(1.05, 1, 0.78), C.bark, { under: 0.72 });
  P(new THREE.CylinderGeometry(1.5, 1.5, 0.06, 18).scale(1.05, 1, 0.78).translate(0, 0.88, 0), C.ring, { under: 0.85, mottle: 0.05 });
  // roots
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    P(puff(0.42, 0.18, 0.22, 8, 5).rotateY(-a).translate(Math.cos(a) * 1.75, 0.08, Math.sin(a) * 1.35), C.barkD, { under: 0.7, mottle: 0.02 });
  }
  // the back and arms: a curved bark wall round the back half (taller in the middle)
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = Math.PI * (1.05 + (i / (N - 1)) * 0.9); // from the left side round the back to the right side
    const h = 0.9 + 1.1 * Math.sin(((i + 0.5) / N) * Math.PI) ** 0.7;
    const x = Math.cos(a) * 1.55 * 1.05, z = Math.sin(a) * 1.55 * 0.78;
    P(rbox(0.62, h, 0.32, 0.12, 1).rotateY(-a - Math.PI / 2).translate(x, 0.86 + h / 2 - 0.05, z), i % 2 ? C.bark : C.barkD, { under: 0.74, seed: i });
    P(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 8).rotateX(Math.PI / 2).scale(1, 0.55, 1).rotateY(-a - Math.PI / 2).translate(x, 0.86 + h - 0.04, z), C.ringD, { under: 0.85, mottle: 0.03 });
  }
  // the leaf cushion (a big flattened leaf, light midrib) and a round flower pillow
  const leaf = puff(1.25, 0.2, 0.95, 14, 8);
  const p = leaf.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.08 * Math.cos(p.getX(i) * 1.6));
  leaf.computeVertexNormals();
  P(leaf.translate(0, 1.02, 0.12), C.leaf, { under: 0.78, topLift: 0.06 });
  P(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5).rotateZ(Math.PI / 2).translate(0, 1.21, 0.12), C.leafL, { under: 0.9, mottle: 0 });
  P(puff(0.42, 0.42, 0.16, 12, 7).rotateX(-0.3).translate(0.25, 1.62, -0.55), C.petal, { under: 0.82, mottle: 0.02 });
  P(new THREE.SphereGeometry(0.12, 8, 5).scale(1, 1, 0.6).translate(0.25, 1.64, -0.4), C.petalC, { under: 0.85, mottle: 0 });
}

export function sofaVariantGeometry(v: Exclude<SofaVariant, 'bean'>): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const P = (g: THREE.BufferGeometry, hex: string, o?: PaintOpts) => parts.push(paint(g, hex, o));
  if (v === 'a') cloudSofa(P);
  else if (v === 'b') benchSofa(P);
  else stumpChair(P);
  const g = mergeGeometries(parts)!;
  g.computeBoundingSphere();
  return g;
}

/** the seated foreground of each design (camera space; see sofaModel.cockpitGeometry for the frame) */
export function cockpitVariantGeometry(v: Exclude<SofaVariant, 'bean'>, aspect: number, fovDeg = 62): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const P = (g: THREE.BufferGeometry, hex: string, o?: PaintOpts) => parts.push(paint(g, hex, o));
  const tanV = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
  const z = -2.2;
  const edgeX = tanV * aspect * -z, bottomY = -tanV * -z;
  const r = Math.max(0.2, Math.min(0.6, edgeX * 0.36));
  const ax = (s: number) => s * (edgeX - r * 0.45);
  if (v === 'a') {
    // the two cloud armrests only: one smooth round lobe each at the lower corners (the flat front cushion band read as a kinked strip; gone)
    [[-1, C.butter], [1, C.lilac]].forEach(([s, c]) => P(puff(r * 1.05, 0.46, 0.95, 24, 16).translate(ax(s as number), bottomY - 0.14, z + 0.1), c as string, { under: 0.76, mottle: 0.02, seed: s as number }));
  } else if (v === 'b') {
    for (const s of [-1, 1]) {
      // the armrest's rounded front end only (a short warm rail at each lower corner), with a side cushion
      P(new THREE.CapsuleGeometry(r * 0.38, 0.5, 3, 12).rotateX(Math.PI / 2).translate(ax(s), bottomY - 0.06, z + 0.35), C.woodL, { under: 0.74 });
      P(rbox(r * 1.1, 0.5, 1.0, 0.16).translate(ax(s) - s * r * 0.9, bottomY - 0.3, z + 0.1), s < 0 ? C.sage : C.butter, { under: 0.78 });
    }
    [[-1, C.cream], [1, C.peach]].forEach(([s, c]) => P(rbox(edgeX * 1.05, 0.34, 1.0, 0.16).translate((s as number) * edgeX * 0.5, bottomY - 0.22, z + 0.25), c as string, { under: 0.8, topLift: 0.05 }));
  } else {
    for (const s of [-1, 1]) P(rbox(r * 1.2, 0.7, 1.6, 0.14, 2).translate(ax(s), bottomY - 0.22, z - 0.1), s < 0 ? C.bark : C.barkD, { under: 0.72, seed: s });
    for (const s of [-1, 1]) P(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.06, 10).scale(1, 1, 1.4).translate(ax(s), bottomY + 0.14, z - 0.1), C.ringD, { under: 0.85, mottle: 0.03 });
    P(puff(edgeX * 1.05, 0.2, 0.7, 18, 8).translate(0, bottomY - 0.22, z + 0.3), C.leaf, { under: 0.8, topLift: 0.06 });
  }
  const g = mergeGeometries(parts)!;
  g.computeBoundingSphere();
  return g;
}

/** brushy cloth / wood grain in object space (a gentle light-dark streak pattern; no texture, same draw) */
export function brushy<M extends THREE.Material>(m: M, key: string): M {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    sh.vertexShader = 'varying vec3 vBrP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBrP = position;');
    sh.fragmentShader = 'varying vec3 vBrP;\n' + sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  { vec3 q = vBrP * 6.0;
    float s = sin(q.x * 1.3 + sin(q.y * 2.1 + q.z) * 1.6) * sin(q.y * 3.7 + q.z * 0.8 + sin(q.x * 0.9) * 2.0);
    diffuseColor.rgb *= mix(0.93, 1.05, smoothstep(-0.35, 0.55, s)); }`,
    );
    prev?.call(m, sh, r);
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'brushy' + key;
  return m;
}

/** the ink width (world units) of the sofa's outline: about the trees' on screen */
export const SOFA_INK = 0.045;

/** a sofa mesh + its ink hull, in the world (bent like the meadow) */
export function worldSofa(keep: <T extends { dispose(): void }>(x: T) => T, geo: THREE.BufferGeometry, key = 'sofa'): THREE.Group {
  const g = new THREE.Group();
  const body = keep(surface(toon({ vertexColors: true }, key), key));
  // the ink in the sofa's own draw (components/meadow/inkMerge.ts: one draw fewer, the same picture); ?inkmerge=0 the separate hull
  if (FLAGS.outline && INK_MERGE && !INK_SHODO && withInk(body, { push: SOFA_INK, wobble: true, color: '#5a3e2b' })) {
    g.add(new THREE.Mesh(keep(inkTwin(geo)), body));
    return g;
  }
  g.add(new THREE.Mesh(geo, body));
  if (FLAGS.outline) g.add(new THREE.Mesh(geo, keep(hullMaterial(SOFA_INK, key))));
  return g;
}

/** the seated foreground's material pair (camera space, no bend): toon + the same warm-brown ink hull */
export function foregroundMaterials(keep: <T extends { dispose(): void }>(x: T) => T) {
  const body = keep(surface(new THREE.MeshToonMaterial({ gradientMap: toonRamp(), vertexColors: true }), 'fg'));
  const hull = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color('#5a3e2b'), side: THREE.BackSide }));
  hull.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normalize(normal) * ${(SOFA_INK * 0.4).toFixed(4)} * (0.85 + 0.15 * sin(position.x * 11.0 + position.y * 5.0) * sin(position.z * 9.0 - position.y * 7.0));`);
  };
  hull.customProgramCacheKey = () => 'fghull';
  return { body, hull, ink: FLAGS.outline };
}

const qs = () => (typeof window !== 'undefined' ? window.location.search : '');
/** the chosen design's sofa (?sofa=a|b|c|bean) */
export function currentSofaGeometry(v: SofaVariant = sofaVariantOf(qs())): THREE.BufferGeometry {
  if (v === 'pouf') return poufGeometry(poufColOf(qs()));
  return v === 'bean' ? sofaGeometry() : sofaVariantGeometry(v);
}
export function currentCockpitGeometry(aspect: number, fovDeg = 62, v: SofaVariant = sofaVariantOf(qs())): THREE.BufferGeometry {
  if (v === 'pouf') return poufCockpit(poufColOf(qs()));
  return v === 'bean' ? cockpitGeometry(aspect, fovDeg) : cockpitVariantGeometry(v, aspect, fovDeg);
}
/** seated on the pouf: its soft top and rounded front rim with the piping arc across the bottom of the view (camera space; wide enough for any aspect) */
export function poufCockpit(col: PoufCol): THREE.BufferGeometry {
  const g = poufGeometry(col, false);
  // the camera sits ~0.9 above the top, a little behind the middle: the front rim lands ~85 % down the screen
  g.translate(0, -1.32 - 0.62, 0.4);
  g.computeBoundingSphere();
  return g;
}
/** a soft fur-like grain and a light fuzzy rim (the edge facing away from the eye is lifted a touch: velvety, not glowing) */
function fluffy<M extends THREE.Material>(m: M, key: string): M {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    sh.vertexShader = 'varying vec3 vFuP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFuP = position;');
    sh.fragmentShader = 'varying vec3 vFuP;\n' + sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  { vec3 q = floor(vFuP * 48.0);
    float n = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float w = sin(vFuP.x * 9.0 + sin(vFuP.z * 7.0) * 1.4) * sin(vFuP.z * 8.0 + vFuP.y * 5.0);
    diffuseColor.rgb *= (0.965 + 0.05 * n) * mix(0.97, 1.03, smoothstep(-0.4, 0.6, w));
    float rim = 1.0 - abs(normalize(vNormal).z);
    diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(1.0), diffuseColor.rgb * 1.07 + 0.025), pow(rim, 2.5) * 0.7); }`,
    );
    prev?.call(m, sh, r);
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + 'fluffy' + key;
  return m;
}
const surface = <M extends THREE.Material>(m: M, key: string) => (sofaVariantOf(qs()) === 'pouf' ? fluffy(m, key) : brushy(m, key));
