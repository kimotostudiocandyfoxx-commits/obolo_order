import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Area, StationId } from '@/lib/temple/hall';
import { HALL_COLUMNS, HALL_DAIS } from '@/lib/temple/hall';
import { ROCKET_YAW } from '@/lib/temple/boarding';
import { CUT_R, PIT_DEPTH, SWAP_AT, type SwapLevels } from '@/lib/temple/swap';
import { loadGateGlb } from './gateAssets';
import { paintedTex, FLOOR_WASH, washAt, PAL, backWallTex, bannerTex, columnTex, daySkyTex, domeSkyTex, floorTex, hallWallTex, medallionTex, roofSkyTex, wallTex, type FloorId } from './templeArt';
import { buildRocket, type RocketBuild, type RocketData } from '@/components/moon3d/rocketModel';
import { HALL_CEIL, LAUNCH_AT } from '@/lib/temple/launch';

/**
 * The hall's geometry, built once. Everything static is merged by material and its colours are baked into the vertices (a soft three-step shade from the normal, no lights, no shadow maps):
 *   stone (1 draw: columns, beams, dais, desks, lanterns, planters, the halo ring) / floor / medallion / walls / back wall / glass dome + shafts (2) / banners (1, sways in the vertex shader)
 *   / rocket (1) / 3 station icons / 3 pulse markers / sky. About 20 draws; ~25k triangles. `decorate` is the Moon plaza's globe bend (components/meadow/look.ts bend), so the floor
 * and walls roll away exactly like the Moon's ground (the world sets how strongly).
 */
export type Decorate = <M extends THREE.Material>(m: M, key?: string) => M;
export type HallBuild = {
  group: THREE.Group;
  sky: THREE.Object3D;
  rocket: THREE.Group;
  /** the shared vertex-coloured material (other props reuse it: no new program) */
  stoneMat: THREE.Material;
  icons: Record<StationId, THREE.Object3D>;
  pulses: Record<StationId, THREE.Mesh>;
  /** swap the procedural rocket for the Moon's own model (components/moon3d/rocketModel.ts, shared loader/cache) once it has loaded */
  setRocket: (data: RocketData | null) => void;
  /** the generated pieces (dais, pedestals, lamps; HALL-ASSETS-PLAN.md) replace the procedural stand-ins once loaded; resolves true when they are in */
  loadGen: () => Promise<boolean>;
  /** the shared brown brush-outline material (inverted hull); null when ?outline=0 */
  outlineMat: THREE.Material | null;
  /** the roof's hole for the launch (x, z of its centre, radius; radius 0 = the glass is whole): the roof, its frame and grid, and the crack picture discard inside it (lib/temple/launch.ts) */
  hole: THREE.Uniform<THREE.Vector4>;
  /** the world height of the rocket's tip at rest (null until the Moon rocket model is in) */
  rocketTip: () => number | null;
  /** the Moon rocket's model once it is in (its flight / door API, components/moon3d/rocketModel.ts) and the height the dais holds it at */
  rocketBuild: () => RocketBuild | null;
  rocketBaseY: () => number;
  /** the dais swap (lib/temple/swap.ts): the floor's cut + pit and the rocket + dais offset / visibility */
  setSwap: (l: SwapLevels) => void;
  /** the rocket stands on its dais (not sunk, not moving): the launch may play, its contact shadow is drawn */
  rocketUp: () => boolean;
  /** the booth stands on its deck (nearly or fully risen): its contact shadow is drawn */
  boothUp: () => boolean;
  update: (t: number) => void;
  tris: () => number;
  dispose: () => void;
};

const LIGHT = new THREE.Vector3(-0.42, 0.8, 0.44).normalize();
const col = (c: THREE.ColorRepresentation) => new THREE.Color(c);
export type Part = THREE.BufferGeometry;

/**
 * The roof's HOLE for the launch cinematic (lib/temple/launch.ts): a jagged, star-shaped hole discarded in the fragment shader (no geometry change, no extra draw), centre and radius in `uHole` (x, z, radius).
 * The edge is an 11-point star of random radii (a glass break, not a circle) with a pale rim. `roofOnly` keeps it to fragments near the ceiling (the stone draw holds the whole hall: only the roof frame and
 * its grid may open). Chains after the globe bend (it adds its own vertex code to the same material); the program key says so.
 */
export function holeify<M extends THREE.Material>(m: M, uHole: THREE.Uniform<THREE.Vector4>, o: { roofOnly?: boolean; rim?: boolean } = {}): M {
  const prev = m.onBeforeCompile, k0 = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uHole = uHole;
    sh.vertexShader = 'varying vec3 vHolePos;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHolePos = position;');
    const ceil = HALL_CEIL.toFixed(2);
    sh.fragmentShader = `uniform vec4 uHole;\nvarying vec3 vHolePos;\nfloat hHash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }\n` + sh.fragmentShader
      .replace('void main() {', `void main() {
  vec2 hd = vHolePos.xz - uHole.xy; float hl = length(hd), he = 0.0;
  if (uHole.z > 0.0${o.roofOnly ? ` && vHolePos.y > ${ceil} - 0.3` : ''}) {
    float s = (atan(hd.y, hd.x) / 6.2831853 + 0.5) * 11.0, i = floor(s), f = fract(s);
    he = uHole.z * (0.6 + 0.4 * mix(hHash(mod(i, 11.0)), hHash(mod(i + 1.0, 11.0)), f));
    if (hl < he) discard;
  }`);
    if (o.rim) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (he > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), (1.0 - smoothstep(he, he + 0.22, hl)) * 0.9);');
  };
  m.customProgramCacheKey = () => k0() + 'hole' + (o.roofOnly ? 'r' : '') + (o.rim ? 'm' : '');
  return m;
}

/**
 * The swap pit's cut (TEMPLE-START.md section 18): a round hole in the FLOOR (and in the soft reflection strips) discarded in the fragment shader, centre and radius in `uCut` (x, z, r; r = 0 = whole). No geometry change, no extra draw.
 * Chains after the globe bend like `holeify`; the program key says so.
 */
export function cutify<M extends THREE.Material>(m: M, uCut: THREE.Uniform<THREE.Vector4>): M {
  const prev = m.onBeforeCompile, k0 = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uCut = uCut;
    sh.vertexShader = 'varying vec2 vCutPos;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCutPos = position.xz;');
    sh.fragmentShader = 'uniform vec4 uCut;\nvarying vec2 vCutPos;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n  if (uCut.z > 0.0 && length(vCutPos - uCut.xy) < uCut.z) discard;');
  };
  m.customProgramCacheKey = () => k0() + 'cut';
  return m;
}

/** a geometry moved by `m`, its colours baked: `c` (a colour, or a function of the vertex position in the part's own space) shaded by the normal */
export function paint(geo: Part, c: THREE.ColorRepresentation | ((p: THREE.Vector3) => THREE.ColorRepresentation), m?: THREE.Matrix4, k = 1, alpha?: (p: THREE.Vector3) => number): Part {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  const pos = g.attributes.position as THREE.BufferAttribute;
  const hasN = !!g.attributes.normal;
  if (!hasN) g.computeVertexNormals();
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const n = pos.count, out = new Float32Array(n * (alpha ? 4 : 3));
  const p = new THREE.Vector3(), nn = new THREE.Vector3(), tmp = new THREE.Color();
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i); nn.fromBufferAttribute(nor, i);
    tmp.set(typeof c === 'function' ? c(p) : c);
    const sh = (0.72 + 0.28 * (0.5 + 0.5 * nn.dot(LIGHT))) * k;
    if (alpha) { out[i * 4] = tmp.r * sh; out[i * 4 + 1] = tmp.g * sh; out[i * 4 + 2] = tmp.b * sh; out[i * 4 + 3] = alpha(p); }
    else { out[i * 3] = tmp.r * sh; out[i * 3 + 1] = tmp.g * sh; out[i * 3 + 2] = tmp.b * sh; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, alpha ? 4 : 3));
  if (m) g.applyMatrix4(m);
  return g;
}
export const T = (x = 0, y = 0, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z);
export const R = (rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
export const TR = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => T(x, y, z).multiply(R(rx, ry, rz));
export const merge = (parts: Part[]) => mergeGeometries(parts, false)!;

/** the brown brush outline: flat brown back faces pushed out along the normals by `th` (object units), wobbling with position like a hand-held brush; one program shared by every outline mesh */
export function makeOutlineMat(decorate: Decorate, th: number): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: '#7d5535', side: THREE.BackSide });
  const uTh = { value: th };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTh = uTh;
    sh.vertexShader = 'uniform float uTh;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * uTh * (0.65 + 0.55 * sin(dot(position, vec3(9.0, 13.0, 7.0))) + 0.25 * sin(dot(position, vec3(31.0, 5.0, 23.0))));');
  };
  decorate(m, 'toutline');
  return m;
}

export type LampId = 'a' | 'b' | 'c' | 'd';
export const lampFrom = (q: string | null | undefined): LampId => (q === 'a' || q === 'b' || q === 'c' || q === 'd' ? q : DEFAULT_LAMP);
/** the owner's lights: A ringed-planet orbs (recommended: it echoes the society's ringed-planet emblem) */
export const DEFAULT_LAMP: LampId = 'a';
export function buildHall(o: { area: Area; light: boolean; decorate: Decorate; lamp?: LampId; floor?: FloorId; outline?: boolean; reduced?: boolean; gen?: boolean }): HallBuild {
  const A = o.area, B = A.hall;
  const disposables: { dispose(): void }[] = [];
  const keep = <T2 extends { dispose(): void }>(x: T2) => (disposables.push(x), x);
  const group = new THREE.Group();
  group.name = 'hall';
  const uHole = new THREE.Uniform(new THREE.Vector4(LAUNCH_AT.x, LAUNCH_AT.z, 0, 0));
  const seg = o.light ? 0.7 : 1;
  const radial = (n: number) => Math.max(8, Math.round(n * seg));
  const CEIL = HALL_CEIL, W = B.x1 - B.x0, LEN = B.z1 - B.z0, CX = (B.x0 + B.x1) / 2;
  const DOME = { x: 0, y: CEIL, z: -2.5, r: 4.4 };
  const stone: Part[] = [];
  // ---- brown brush outline: inverted hulls of the BIG shapes only (column shafts / bases / capitals, dais steps, desks, lanterns), ONE merged draw with one shared material. The hull is pushed out along the
  // normals by a thickness that wobbles with position (a hand-held brush); back faces only, flat brown. Small props are skipped. ?outline=0 builds none of it.
  const wantOutline = o.outline !== false;
  const hulls: Part[] = [];
  let hullT = hulls;
  const hull = (geo: Part, m?: THREE.Matrix4) => { if (!wantOutline) return; const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.deleteAttribute('uv'); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); if (m) g.applyMatrix4(m); hullT.push(g); };
  const outlineMat = wantOutline ? makeOutlineMat(o.decorate, 0.03) : null;
  // generated hall: the dais, desks and lamps are separate parts (a stand-in draw, hidden when their models arrive); procedural hall: everything in the one stone draw
  const GEN = !!o.gen;
  const floorId: FloorId | undefined = GEN && (!o.floor || o.floor === 'i') ? 'p' : o.floor;
  const fb: Part[] = [], fbHulls: Part[] = [];
  const toFb = () => (GEN ? fb : stone);

  // ---- columns ----
  const shafts: Part[] = [];
  const colTex = GEN ? new THREE.TextureLoader().load('/temple/hall/column.webp') : null;
  if (colTex) { colTex.colorSpace = THREE.SRGBColorSpace; colTex.anisotropy = 4; disposables.push(colTex); }
  if (GEN) {
    // generated hall: one painted column (lavender veined marble, gold bands, flared capital: scripts/profileart sheet `hcol`, the silhouette is its measured outline) lathed round, merged x12 in ONE draw
    const COLH = 8.9, PROF: [number, number][] = [[0.0845, 0], [0.0845, 0.0208], [0.0766, 0.0417], [0.0719, 0.0625], [0.0719, 0.125], [0.0798, 0.1458], [0.0679, 0.1667], [0.0656, 0.1875], [0.0569, 0.2083], [0.0458, 0.2292], [0.0458, 0.8542], [0.049, 0.875], [0.049, 0.9167], [0.0561, 0.9375], [0.075, 0.9583], [0.0908, 0.9792], [0.0908, 1]];
    const lg = new THREE.LatheGeometry(PROF.map(([r, k]) => new THREE.Vector2(r * COLH, k * COLH)), radial(18));
    const lp = lg.attributes.position as THREE.BufferAttribute, lu = lg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < lp.count; i++) lu.setY(i, lp.getY(i) / COLH);
    for (const c of HALL_COLUMNS) { const g = lg.clone(); g.applyMatrix4(T(c.x, 0, c.z)); shafts.push(g); } // (no brush-outline hull: the painted texture carries its own ink line and the hull leaked brown at the capitals)
  } else
  for (const c of HALL_COLUMNS) {
    const base = new THREE.CylinderGeometry(0.8, 0.86, 0.34, radial(16)), plinth = new THREE.CylinderGeometry(0.62, 0.7, 0.3, radial(16));
    const cap = new THREE.CylinderGeometry(0.78, 0.58, 0.5, radial(16)), abacus = new THREE.CylinderGeometry(0.85, 0.85, 0.2, radial(16));
    stone.push(paint(base, '#f6eddd', T(c.x, 0.17, c.z)));
    stone.push(paint(plinth, '#ece0ef', T(c.x, 0.49, c.z)));
    // the shaft is its own textured mesh (below): a warm cream-to-lavender painted gradient with brush streaks, ivy and worn gold bands
    const shaft = new THREE.CylinderGeometry(0.52, 0.58, 7.5, radial(16), 1);
    shaft.applyMatrix4(T(c.x, 4.38, c.z));
    shafts.push(shaft);
    for (const y of [0.9, 7.0]) stone.push(paint(new THREE.CylinderGeometry(0.62, 0.62, 0.13, radial(16)), (p) => (Math.sin(Math.atan2(p.z, p.x) * 5 + y * 3) > 0.3 ? '#d9b868' : PAL.gold), T(c.x, y, c.z)));
    stone.push(paint(cap, '#f6eddd', T(c.x, 8.4, c.z)));
    stone.push(paint(abacus, '#f6eddd', T(c.x, 8.78, c.z)));
    hull(base, T(c.x, 0.17, c.z)); hull(shaft); hull(cap, T(c.x, 8.4, c.z)); hull(abacus, T(c.x, 8.78, c.z));
  }
  // ---- architraves along the two colonnades, a gold line on each ----
  const colX = Math.abs(HALL_COLUMNS[0].x);
  for (const sx of [-1, 1]) {
    toFb().push(paint(new THREE.BoxGeometry(0.95, 0.55, LEN - 0.4), PAL.cream, T(sx * colX, 9.15, (B.z0 + B.z1) / 2)));
    if (!GEN) stone.push(paint(new THREE.BoxGeometry(0.98, 0.1, LEN - 0.4), PAL.gold, T(sx * colX, 8.84, (B.z0 + B.z1) / 2))); // (generated hall: the arcade arches carry their own gold; this strip showed as a tan slab from below)
  }
  // ---- dais: three round steps (cream, lavender front step, cream) ----
  hullT = GEN ? fbHulls : hulls;
  const D = HALL_DAIS;
  [[D.r, 0.25, PAL.cream], [D.r - 0.5, 0.5, PAL.lav], [D.r - 1.0, 0.75, PAL.cream]].forEach(([r, h, c], i) => {
    const stepG = new THREE.CylinderGeometry(r as number, r as number, 0.25, radial(48));
    toFb().push(paint(stepG, c as string, T(D.x, (h as number) - 0.125, D.z)));
    hull(stepG, T(D.x, (h as number) - 0.125, D.z));
    toFb().push(paint(new THREE.TorusGeometry(r as number, 0.04, 6, radial(48)), PAL.gold, TR(D.x, (h as number) - 0.01, D.z, Math.PI / 2)));
    void i;
  });
  // ---- station desks (the icons and the pulse markers are separate) ----
  for (const s of A.stations) {
    const dk = new THREE.CylinderGeometry(0.46, 0.58, 0.72, radial(20)), dt = new THREE.CylinderGeometry(0.66, 0.66, 0.1, radial(20));
    toFb().push(paint(dk, PAL.lav, T(s.x, 0.36, s.z)));
    toFb().push(paint(dt, PAL.cream, T(s.x, 0.77, s.z)));
    hull(dk, T(s.x, 0.36, s.z)); hull(dt, T(s.x, 0.77, s.z));
    toFb().push(paint(new THREE.TorusGeometry(0.66, 0.035, 6, radial(24)), PAL.gold, TR(s.x, 0.82, s.z, Math.PI / 2)));
  }
  // ---- the hall's lights (?lamp=a..d), none of them evoking any real country: a ringed-planet orb on a cream stand (the society's emblem), hanging moon-phase lamps, faceted star-crystal pendants, plain floating orbs.
  // All pale, flat-coloured, no glow, no tassels, no paper. a-c are merged into the stone draw; d is one small extra draw with a vertex bob. ----
  const LAMP = o.lamp ?? 'a';
  const floaters: { geo: Part; ph: number[] }[] = [];
  HALL_COLUMNS.forEach((c, ci) => {
    const dir = c.x < 0 ? 1 : -1, lx = c.x + dir * 0.95, ARM = '#e9dff2';
    if (LAMP === 'a') {
      // a slim lavender-gold arm, a short cream stand, a pale glass sphere with a thin tilted ring
      toFb().push(paint(new THREE.BoxGeometry(0.55, 0.06, 0.06), '#d6cbe8', T(c.x + dir * 0.8, 3.95, c.z)));
      toFb().push(paint(new THREE.CylinderGeometry(0.035, 0.05, 0.34, 8), '#f4ecde', T(lx, 4.12, c.z)));
      toFb().push(paint(new THREE.CylinderGeometry(0.12, 0.14, 0.05, 10), '#f4ecde', T(lx, 3.95, c.z)));
      const orb = new THREE.SphereGeometry(0.27, radial(16), 10), om = T(lx, 4.5, c.z);
      toFb().push(paint(orb, (p) => (p.y > 0 ? '#f1f7fd' : '#dbe8f6'), om)); hull(orb, om);
      toFb().push(paint(new THREE.TorusGeometry(0.42, 0.022, 5, radial(28)), '#d3c3a6', T(lx, 4.5, c.z).multiply(R(1.15, 0, 0.5 + (ci % 3) * 0.25))));
    } else if (LAMP === 'b') {
      // a slim arm, a short chain, a pale disc / crescent / half-moon lamp (the phase changes along the row)
      stone.push(paint(new THREE.BoxGeometry(0.55, 0.06, 0.06), '#d6cbe8', T(c.x + dir * 0.8, 4.5, c.z)));
      stone.push(paint(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 4), '#cfc3e0', T(lx, 4.28, c.z)));
      const ph = ci % 4, sh = new THREE.Shape(), Rm = 0.42;
      if (ph === 0) sh.absarc(0, 0, Rm, 0, Math.PI * 2, false);
      else if (ph === 2) sh.absarc(0, 0, Rm, -Math.PI / 2, Math.PI / 2, false);
      else { sh.absarc(0, 0, Rm, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(ph === 1 ? 0.16 : -0.16, 0, Rm * 0.82, 0, Math.PI * 2, true); sh.holes.length = 0; sh.holes.push(hole); }
      const moon = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 14 });
      moon.translate(0, 0, -0.035);
      const mm = T(lx, 3.85, c.z).multiply(R(0, Math.PI / 2, 0));
      stone.push(paint(moon, '#ece2f7', mm));
    } else if (LAMP === 'c') {
      // a thin chain from the ceiling and a faceted crystal drop (pastel tints, hung at different heights)
      const h = 3.2 + ((ci * 5) % 7) * 0.32, tints = ['#d9cdf0', '#cdeadd', '#f6d3df'];
      stone.push(paint(new THREE.CylinderGeometry(0.01, 0.01, CEIL - h - 0.5, 4), '#cfc3e0', T(lx, (CEIL + h + 0.5) / 2, c.z)));
      const og = new THREE.OctahedronGeometry(0.26); og.computeVertexNormals();
      const fac = og.toNonIndexed(); fac.deleteAttribute('uv'); fac.applyMatrix4(new THREE.Matrix4().makeScale(0.8, 1.7, 0.8));
      const pp = fac.attributes.position as THREE.BufferAttribute, cc = new Float32Array(pp.count * 3);
      for (let t = 0; t < pp.count; t += 3) { const col0 = col(tints[(ci + (t / 3)) % 3]).lerp(col('#ffffff'), (t / 3) % 2 ? 0.45 : 0.15); for (let k = 0; k < 3; k++) { cc[(t + k) * 3] = col0.r; cc[(t + k) * 3 + 1] = col0.g; cc[(t + k) * 3 + 2] = col0.b; } }
      fac.setAttribute('color', new THREE.BufferAttribute(cc, 3)); fac.computeVertexNormals();
      fac.applyMatrix4(T(lx, h, c.z));
      stone.push(fac);
      stone.push(paint(new THREE.SphereGeometry(0.045, 6, 4), PAL.gold, T(lx, h + 0.5, c.z)));
    } else {
      // plain soft spheres floating at different heights (bob in the vertex shader), no stand
      const g = new THREE.SphereGeometry(0.24 + (ci % 3) * 0.04, radial(16), 10);
      const cs = ['#eef3fb', '#efe6f8', '#e4f3ec'][ci % 3];
      floaters.push({ geo: paint(g, (p) => (p.y > 0 ? cs : '#dcd6ec'), T(lx, 3.6 + ((ci * 3) % 5) * 0.28, c.z)), ph: [ci * 1.3] });
    }
    void ARM;
  });
  let floatT = { value: 0 };
  if (floaters.length) {
    const fg = merge(floaters.map((f) => f.geo));
    const ph: number[] = []; floaters.forEach((f) => { for (let i = 0; i < f.geo.attributes.position.count; i++) ph.push(f.ph[0]); });
    fg.setAttribute('aPh', new THREE.BufferAttribute(new Float32Array(ph), 1));
    const fm = keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92 }));
    fm.onBeforeCompile = (sh) => { sh.uniforms.uFt = floatT; sh.vertexShader = 'attribute float aPh;\nuniform float uFt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += sin(uFt * 0.9 + aPh) * 0.14;\ntransformed.x += sin(uFt * 0.5 + aPh * 1.7) * 0.04;'); };
    o.decorate(fm, 'tfloat'); fm.customProgramCacheKey = () => 'tfloatbend';
    const fmesh = new THREE.Mesh(keep(fg), fm); fmesh.frustumCulled = false; group.add(fmesh);
  }
  hullT = hulls;
  // generated hall: a short gold bracket from each column to its banner rod (the cloth hung in the air beside the shaft)
  if (GEN) for (const c of HALL_COLUMNS) { const dir = c.x < 0 ? 1 : -1; stone.push(paint(new THREE.BoxGeometry(0.62, 0.07, 0.07), PAL.gold, T(c.x + dir * 0.74, 8.12, c.z))); stone.push(paint(new THREE.SphereGeometry(0.06, 6, 4), PAL.goldD, T(c.x + dir * 0.45, 8.12, c.z))); }
  // ---- plain cream stone plinths between the columns and the walls (no plants) ----
  for (const sx of [-1, 1]) for (const z of [11.0, 7.2, 3.4, -0.4, -3.8, -7.4]) {
    const x = sx * (B.x1 - 0.85);
    stone.push(paint(new THREE.BoxGeometry(1.0, 0.62, 1.4), GEN ? (p) => col('#d6c9ea').lerp(col(PAL.cream), THREE.MathUtils.smoothstep(p.y, -0.31, 0.31)) : PAL.cream, T(x, 0.31, z)));
    stone.push(paint(new THREE.BoxGeometry(1.06, 0.08, 1.46), PAL.gold, T(x, 0.64, z)));
  }
  // ---- the halo ring on the far wall: an outer ring, an inner ring, an eight-point star, eight spokes (pale gold, matte) ----
  {
    const hx = 0, hy = 6.4, hz = B.z0 + 0.25, ro = 3.1, ri = 2.2;
    stone.push(paint(new THREE.TorusGeometry(ro, 0.13, 8, radial(56)), PAL.gold, T(hx, hy, hz)));
    stone.push(paint(new THREE.TorusGeometry(ri, 0.06, 6, radial(48)), PAL.gold, T(hx, hy, hz + 0.02)));
    stone.push(paint(new THREE.TorusGeometry(ro + 0.38, 0.04, 6, radial(56)), PAL.goldD, T(hx, hy, hz - 0.02)));
    const star = new THREE.Shape();
    for (let k = 0; k < 16; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 8, rr = k % 2 ? 0.34 : k % 4 === 0 ? 1.7 : 1.05; if (k === 0) star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    star.closePath();
    stone.push(paint(new THREE.ExtrudeGeometry(star, { depth: 0.06, bevelEnabled: false }), PAL.gold, T(hx, hy, hz)));
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; stone.push(paint(new THREE.BoxGeometry(0.06, ro - ri, 0.05), PAL.gold, T(hx + Math.cos(a) * ((ro + ri) / 2), hy + Math.sin(a) * ((ro + ri) / 2), hz).multiply(R(0, 0, a - Math.PI / 2)))); }
  }
  // ---- the glass dome's gold ribs + a gold ring at its foot (the glass itself is its own translucent draw) ----
  const meridians = o.light ? 8 : 12;
  for (let m = 0; m < meridians; m++) {
    const a = (m / meridians) * Math.PI * 2;
    const pts = Array.from({ length: 6 }, (_, i) => { const e = (i / 5) * (Math.PI / 2); return new THREE.Vector3(Math.cos(a) * Math.cos(e) * DOME.r, Math.sin(e) * DOME.r, Math.sin(a) * Math.cos(e) * DOME.r); });
    stone.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.055, 4, false), PAL.gold, T(DOME.x, DOME.y, DOME.z)));
  }
  for (const e of [0, 0.55, 1.0]) { const rr = Math.cos(e) * DOME.r; stone.push(paint(new THREE.TorusGeometry(rr, e === 0 ? 0.12 : 0.05, 5, radial(40)), PAL.gold, TR(DOME.x, DOME.y + Math.sin(e) * DOME.r, DOME.z, Math.PI / 2))); }
  // ---- ceiling: a cream frame along the walls round a flat glass roof (its facets and gold grid are in the glass draw / this one), with the round dome opening kept clear ----
  const ROOF = 1.1; // frame width
  {
    const sh = new THREE.Shape();
    sh.moveTo(B.x0, B.z0); sh.lineTo(B.x1, B.z0); sh.lineTo(B.x1, B.z1); sh.lineTo(B.x0, B.z1); sh.closePath();
    const hole = new THREE.Path(); hole.moveTo(B.x0 + ROOF, B.z0 + ROOF); hole.lineTo(B.x0 + ROOF, B.z1 - ROOF); hole.lineTo(B.x1 - ROOF, B.z1 - ROOF); hole.lineTo(B.x1 - ROOF, B.z0 + ROOF); hole.closePath(); sh.holes.push(hole);
    stone.push(paint(new THREE.ShapeGeometry(sh, 4), '#f4eef6', new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(T(0, CEIL - 0.02, 0)), 1.12));
    // gold grid of the roof
    const gx = Math.round((B.x1 - B.x0 - 2 * ROOF) / 4.5), gz = Math.round((B.z1 - B.z0 - 2 * ROOF) / 4.5);
    for (let i = 0; i <= gx; i++) { const x = B.x0 + ROOF + ((B.x1 - B.x0 - 2 * ROOF) * i) / gx; stone.push(paint(new THREE.BoxGeometry(0.045, 0.045, B.z1 - B.z0 - 2 * ROOF), '#ecdcae', T(x, CEIL - 0.04, (B.z0 + B.z1) / 2))); }
    for (let j = 0; j <= gz; j++) { const z = B.z0 + ROOF + ((B.z1 - B.z0 - 2 * ROOF) * j) / gz; stone.push(paint(new THREE.BoxGeometry(B.x1 - B.x0 - 2 * ROOF, 0.045, 0.045), '#ecdcae', T((B.x0 + B.x1) / 2, CEIL - 0.04, z))); }
  }
  const stoneGeo = keep(merge(stone));
  const stoneMat = keep(holeify(o.decorate(new THREE.MeshBasicMaterial({ vertexColors: true }), 'tstone'), uHole, { roofOnly: true }));
  const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat);
  stoneMesh.frustumCulled = false;
  group.add(stoneMesh);
  {
    const sg = keep(merge(shafts.map((g) => { const x = g.clone(); return x; })));
    const sm = keep(o.decorate(new THREE.MeshBasicMaterial({ map: colTex ?? keep(columnTex()) }), 'tshaft2'));
    const shaftMesh = new THREE.Mesh(sg, sm); shaftMesh.frustumCulled = false; group.add(shaftMesh);
  }
  let fbMesh: THREE.Mesh | null = null, fbHullMesh: THREE.Mesh | null = null;
  if (fb.length) { fbMesh = new THREE.Mesh(keep(merge(fb)), stoneMat); fbMesh.frustumCulled = false; group.add(fbMesh); }
  if (fbHulls.length && outlineMat) { fbHullMesh = new THREE.Mesh(keep(merge(fbHulls)), outlineMat); fbHullMesh.frustumCulled = false; group.add(fbHullMesh); }
  let rocketY = 0.75;
  // the swap's cut in the floor (x, z, r) and the dais mesh (the generated one; the swap moves it with the rocket)
  const uCut = new THREE.Uniform(new THREE.Vector4(SWAP_AT.x, SWAP_AT.z, 0, 0));
  let daisMesh: THREE.Mesh | null = null, swapY = 0, swapShow = true, boothShown = false;
  let outlineMesh: THREE.Mesh | null = null;
  if (wantOutline && outlineMat && hulls.length) { outlineMesh = new THREE.Mesh(keep(merge(hulls)), outlineMat); outlineMesh.frustumCulled = false; group.add(outlineMesh); }

  // ---- floor: one rectangle, subdivided so the bend can curve it, the tile texture + a soft vertex-colour sheen down the middle and a lavender cast toward the walls ----
  {
    const sx = Math.round(W * 3), sz = Math.round(LEN * 3);
    const fg = new THREE.PlaneGeometry(W, LEN, sx, sz);
    fg.rotateX(-Math.PI / 2);
    fg.translate(CX, 0, (B.z0 + B.z1) / 2);
    const pos = fg.attributes.position as THREE.BufferAttribute, uv = fg.attributes.uv as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3), c0 = col('#ffffff'), c1 = col('#ece3f3');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      uv.setXY(i, x / 6.4, z / 6.4);
      const k = Math.min(1, Math.abs(x - CX) / (W / 2)) ** 1.6;
      const c = c0.clone().lerp(c1, k * 0.7);
      const zf = THREE.MathUtils.smoothstep(z, B.z0, B.z0 + 3); // the far end (the dais side) is a touch lighter
      const wash = floorId ? FLOOR_WASH[floorId] : undefined;
      if (wash) { const w = washAt(x, z), t0 = col(wash[0]).lerp(col(wash[1]), w); c.lerp(t0, 0.32); c.multiplyScalar(1.06); }
      cols[i * 3] = c.r * (0.98 + 0.02 * zf); cols[i * 3 + 1] = c.g * (0.98 + 0.02 * zf); cols[i * 3 + 2] = c.b;
    }
    fg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const tex = keep(floorTex(floorId));
    const fm = keep(cutify(o.decorate(new THREE.MeshBasicMaterial({ map: tex, vertexColors: true }), 'tfloor'), uCut));
    const floor = new THREE.Mesh(keep(fg), fm);
    floor.frustumCulled = false;
    group.add(floor);
    // the round inlay (transparent, laid just above the floor: a polygon offset, no depth fight)
    const mg = new THREE.CircleGeometry(3.1, radial(48), 0, Math.PI * 2);
    mg.rotateX(-Math.PI / 2);
    const cc = A.stations.reduce((a, s) => ({ x: a.x + s.x / A.stations.length, z: a.z + s.z / A.stations.length }), { x: 0, z: 0 });
    mg.translate(0, 0.012, cc.z + 0.3);
    // ring geometry for the bend: a circle with only a centre + rim is too coarse; use rings
    const ring = new THREE.RingGeometry(0.001, floorId === 'b' ? 3.5 : 3.1, radial(48), 8);
    ring.rotateX(-Math.PI / 2); ring.translate(0, 0.012, cc.z + 0.3);
    mg.dispose();
    const mmat = keep(o.decorate(new THREE.MeshBasicMaterial({ map: GEN ? keep(paintedTex('/temple/hall/medallion.webp')) : keep(medallionTex(floorId === 'p' ? 'i' : floorId)), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'tmed'));
    const med = new THREE.Mesh(keep(ring), mmat);
    med.renderOrder = 1; med.frustumCulled = false;
    group.add(med);
  }

  // ---- soft reflections, faked: a lavender / cream streak on the floor in front of each column and under the dais (alpha fades out toward the viewer; no mirror, no glare) ----
  {
    const parts: Part[] = [];
    const strip = (x: number, z: number, w: number, len: number, c: THREE.ColorRepresentation, a0: number) => {
      const g = new THREE.PlaneGeometry(w, len, 2, 5);
      g.rotateX(-Math.PI / 2); g.translate(x, 0.014, z + len / 2);
      const pp = g.attributes.position as THREE.BufferAttribute, cc = col(c), rc = new Float32Array(pp.count * 4);
      for (let i = 0; i < pp.count; i++) { const t = (pp.getZ(i) - z) / len, e = 1 - Math.abs(pp.getX(i) - x) / (w / 2) * 0.55; rc[i * 4] = cc.r; rc[i * 4 + 1] = cc.g; rc[i * 4 + 2] = cc.b; rc[i * 4 + 3] = a0 * (1 - t) * (1 - t) * Math.max(0, e); }
      g.setAttribute('color', new THREE.BufferAttribute(rc, 4)); g.deleteAttribute('uv'); return g;
    };
    for (const c of HALL_COLUMNS) parts.push(strip(c.x, c.z + 0.4, 1.05, 4.2, '#c4b4e0', 0.3));
    parts.push(strip(D.x, D.z + D.r - 0.4, 3.4, 5.5, '#f1c9d2', 0.2));
    const rm = keep(cutify(o.decorate(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'trefl'), uCut));
    const refl = new THREE.Mesh(keep(merge(parts)), rm); refl.renderOrder = 1; refl.frustumCulled = false; group.add(refl);
  }

  // ---- walls (left, right, entrance) with the window-bay texture; the far wall with the great arch. Single sided: seen from inside only, so the camera may stand outside the entrance wall ----
  {
    const wt = keep(wallTex());
    const H = CEIL + 3;
    const plane = (w: number, sw: number, rep: number) => { const g = new THREE.PlaneGeometry(w, H, sw, 4); const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * rep); g.translate(0, H / 2 - 3, 0); return g; };
    const left = plane(LEN, Math.round(LEN * 1.5), LEN / 3.6).applyMatrix4(TR(B.x0, 0, (B.z0 + B.z1) / 2, 0, Math.PI / 2, 0));
    const right = plane(LEN, Math.round(LEN * 1.5), LEN / 3.6).applyMatrix4(TR(B.x1, 0, (B.z0 + B.z1) / 2, 0, -Math.PI / 2, 0));
    const south = plane(W, Math.round(W * 1.5), W / 3.6).applyMatrix4(TR(CX, 0, B.z1, 0, Math.PI, 0));
    if (GEN) {
      // generated hall: one painted bay per 3.6 units, its window centred BETWEEN two columns (the columns stand on the bay edges: z = 12.4 - 3.6 k); u from the world position so the bays line up exactly
      for (const g of [left, right]) { const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) uv.setX(i, (10.6 - p.getZ(i)) / 3.6 + 0.5); }
      { const p = south.attributes.position as THREE.BufferAttribute, uv = south.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) uv.setX(i, p.getX(i) / 3.6 + 0.5); }
    }
    const wg = keep(mergeGeometries([left, right, south], false)!);
    const wm = keep(o.decorate(new THREE.MeshBasicMaterial({ map: GEN ? keep(hallWallTex()) : wt }), GEN ? 'twall2' : 'twall'));
    const walls = new THREE.Mesh(wg, wm); walls.frustumCulled = false; group.add(walls);
    const bg = new THREE.PlaneGeometry(W, H, Math.round(W * 1.5), 4); bg.translate(0, H / 2 - 3, 0); bg.translate(CX, 0, B.z0);
    const bm = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(backWallTex()) }), 'tback'));
    const back = new THREE.Mesh(keep(bg), bm); back.frustumCulled = false; group.add(back);
  }

  // ---- glass dome (translucent pastel facets) and the daylight shafts (plain soft cones, alpha fades to nothing at the floor; no glow, no bloom) ----
  {
    const sg = new THREE.SphereGeometry(DOME.r, o.light ? 12 : 18, o.light ? 5 : 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const flat = sg.toNonIndexed(); flat.computeVertexNormals(); flat.deleteAttribute('uv');
    const pos = flat.attributes.position as THREE.BufferAttribute;
    const cs = ['#bfe0f6', '#f4d3e0', '#d9cdf0', '#f6f1e2', '#c9e8e6'];
    const cols = new Float32Array(pos.count * 4);
    for (let t = 0; t < pos.count; t += 3) { const c = col(cs[((t / 3) * 7 + Math.floor(t / 48)) % cs.length]); for (let k = 0; k < 3; k++) { cols[(t + k) * 4] = c.r; cols[(t + k) * 4 + 1] = c.g; cols[(t + k) * 4 + 2] = c.b; cols[(t + k) * 4 + 3] = 0.3; } }
    flat.setAttribute('color', new THREE.BufferAttribute(cols, 4));
    flat.translate(DOME.x, DOME.y, DOME.z);
    // the flat glass roof: a coarse grid of pastel triangles (alpha) under the gold grid
    const rg = new THREE.PlaneGeometry(B.x1 - B.x0 - 2 * ROOF, B.z1 - B.z0 - 2 * ROOF, 6, 14).toNonIndexed();
    rg.rotateX(Math.PI / 2); rg.translate((B.x0 + B.x1) / 2, CEIL - 0.05, (B.z0 + B.z1) / 2); rg.deleteAttribute('uv'); rg.computeVertexNormals();
    { const pp = rg.attributes.position as THREE.BufferAttribute; const rc = new Float32Array(pp.count * 4); for (let t = 0; t < pp.count; t += 3) { const c = col(cs[((t / 3) * 3 + Math.floor(t / 36)) % cs.length]); const cx = (pp.getX(t) + pp.getX(t + 1) + pp.getX(t + 2)) / 3, cz = (pp.getZ(t) + pp.getZ(t + 1) + pp.getZ(t + 2)) / 3; const inDome = Math.hypot(cx - DOME.x, cz - DOME.z) < DOME.r - 0.2; for (let k = 0; k < 3; k++) { rc[(t + k) * 4] = c.r; rc[(t + k) * 4 + 1] = c.g; rc[(t + k) * 4 + 2] = c.b; rc[(t + k) * 4 + 3] = inDome ? 0 : 0.26; } } rg.setAttribute('color', new THREE.BufferAttribute(rc, 4)); }
    const flatAll = mergeGeometries([flat, rg], false)!;
    const shafts: Part[] = [];
    const sp: [number, number, number, number][] = [[-1.6, 3.2, 1.1, 0.9], [1.9, -3.2, 1.3, 1.1], [0.2, -8, 1.2, 1.0]];
    for (const [x, z, r0, a] of sp) {
      const cg = new THREE.CylinderGeometry(r0 * 0.7, r0 * 1.9, CEIL, 14, 6, true);
      const sh = paint(cg, '#fff9ea', new THREE.Matrix4().makeTranslation(x, CEIL / 2, z), 1.28, (p) => Math.max(0, (p.y + CEIL / 2) / CEIL) ** 2.2 * 0.16 * a);
      // slant: the top leans toward the sun side
      const pp = sh.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pp.count; i++) pp.setX(i, pp.getX(i) + (pp.getY(i) / CEIL) * 1.6);
      shafts.push(sh);
    }
    if (GEN) {
      // generated hall: the underside of the dome and of the flat roof is PAINTED sky and clouds (no translucent facets): the dome by an equidistant top-down map (no stretching toward its foot), the roof by plain x / z
      const dg = sg.toNonIndexed(); dg.deleteAttribute('uv'); dg.computeVertexNormals();
      { const p = dg.attributes.position as THREE.BufferAttribute, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), th = Math.acos(Math.min(1, Math.max(-1, y / DOME.r))), rho = (th / (Math.PI / 2)) * DOME.r, ph = Math.atan2(z, x); uv[i * 2] = 0.5 + (rho * Math.cos(ph)) / (2 * DOME.r); uv[i * 2 + 1] = 0.5 - (rho * Math.sin(ph)) / (2 * DOME.r); } dg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
      dg.translate(DOME.x, DOME.y, DOME.z);
      const rs = new THREE.Shape(); rs.moveTo(B.x0 + ROOF, B.z0 + ROOF); rs.lineTo(B.x1 - ROOF, B.z0 + ROOF); rs.lineTo(B.x1 - ROOF, B.z1 - ROOF); rs.lineTo(B.x0 + ROOF, B.z1 - ROOF); rs.closePath();
      const hole = new THREE.Path(); hole.absarc(DOME.x, DOME.z, DOME.r - 0.01, 0, Math.PI * 2, true); rs.holes.push(hole);
      const rg2 = new THREE.ShapeGeometry(rs, radial(40)); rg2.rotateX(Math.PI / 2); rg2.translate(0, CEIL - 0.004, 0); // above the gold grid (CEIL - 0.04) as seen from below
      { const p = rg2.attributes.position as THREE.BufferAttribute, uv = rg2.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - B.x0) / W, 1 - (p.getZ(i) - B.z0) / LEN); }
      dg.translate(-DOME.x, -DOME.y, -DOME.z); dg.scale(1.02, 1.02, 1.02); dg.translate(DOME.x, DOME.y, DOME.z); // a hair outside the gold ribs (r 4.4) so they never z-fight with the painted sky
      const dmesh = new THREE.Mesh(keep(dg), keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(domeSkyTex()), side: THREE.DoubleSide }), 'tdome')));
      const rmesh = new THREE.Mesh(keep(rg2), keep(holeify(o.decorate(new THREE.MeshBasicMaterial({ map: keep(roofSkyTex()), side: THREE.DoubleSide }), 'troof'), uHole, { rim: true })));
      for (const m of [dmesh, rmesh]) { m.frustumCulled = false; group.add(m); }
    } else {
      const gm = keep(holeify(o.decorate(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 'tglass'), uHole, { roofOnly: true, rim: true }));
      const glass = new THREE.Mesh(keep(flatAll), gm); glass.renderOrder = 3; glass.frustumCulled = false; group.add(glass);
    }
    const hm = keep(o.decorate(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 'tshaft'));
    const rays = new THREE.Mesh(keep(merge(shafts)), hm); rays.renderOrder = 2; rays.frustumCulled = false; group.add(rays);
  }

  // ---- banners: a lavender cloth per column, one draw, swaying in the vertex shader (cheap: a sine on x by height, per-banner phase) ----
  let bannerT = { value: 0 };
  {
    const parts: Part[] = [];
    const sway: number[] = [];
    HALL_COLUMNS.forEach((c, i) => {
      const dir = c.x < 0 ? 1 : -1;
      // generated hall: bigger (1.1 x 3.2) and turned 40 degrees toward the entrance, so the walking camera (looking down the hall) sees the cloth, not its edge
      const g = GEN ? new THREE.PlaneGeometry(1.1, 3.2, 1, 8) : new THREE.PlaneGeometry(0.95, 3.0, 1, 8);
      g.rotateY(GEN ? dir * 0.7 : dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      g.translate(c.x + dir * (GEN ? 1.05 : 0.6), GEN ? 6.6 : 6.1, c.z);
      const pos = g.attributes.position as THREE.BufferAttribute, by = GEN ? 5.0 : 4.6, bh = GEN ? 3.2 : 3.0;
      for (let v = 0; v < pos.count; v++) { const k = 1 - (pos.getY(v) - by) / bh; sway.push(Math.max(0, Math.min(1, k)), i * 1.7); }
      parts.push(g);
    });
    const bg = merge(parts);
    bg.setAttribute('aSw', new THREE.BufferAttribute(new Float32Array(sway), 2));
    const bm = keep(new THREE.MeshBasicMaterial({ map: GEN ? keep(paintedTex('/temple/hall/banner.webp')) : keep(bannerTex()), side: THREE.DoubleSide, transparent: true, alphaTest: 0.4 }));
    bm.onBeforeCompile = (sh) => {
      sh.uniforms.uBt = bannerT;
      sh.vertexShader = 'attribute vec2 aSw;\nuniform float uBt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat sw = aSw.x * aSw.x;\ntransformed.x += sin(uBt * 1.3 + aSw.y + position.y * 1.1) * 0.05 * sw;\ntransformed.z += sin(uBt * 1.1 + aSw.y * 1.3 + position.y * 0.8) * 0.07 * sw;');
    };
    o.decorate(bm, 'tbanner');
    bm.customProgramCacheKey = () => 'tbannerbend';
    const banners = new THREE.Mesh(keep(bg), bm); banners.frustumCulled = false; group.add(banners);
  }

  // ---- the rocket: a lathe egg, pink nose, three pink fins, a gold-rimmed porthole (procedural; the launch wiring plugs in at group `rocket`) ----
  const rocket = new THREE.Group();
  rocket.name = 'rocket';
  {
    const prof = [[0, 0], [0.55, 0], [0.95, 0.22], [1.14, 0.85], [1.2, 1.7], [1.12, 2.4], [0.86, 3.2], [0.46, 3.9], [0.0, 4.35]];
    const lathe = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), radial(28));
    const body = (p: THREE.Vector3) => (p.y < 0.3 ? PAL.teal : p.y > 2.85 ? PAL.rocketPink : '#faf2e4');
    const parts: Part[] = [paint(lathe, body)];
    parts.push(paint(new THREE.TorusGeometry(1.0, 0.055, 6, radial(32)), PAL.gold, TR(0, 2.85, 0, Math.PI / 2)));
    parts.push(paint(new THREE.TorusGeometry(0.44, 0.08, 8, radial(24)), PAL.gold, T(0, 1.75, 1.17)));
    parts.push(paint(new THREE.SphereGeometry(0.4, radial(18), 10), PAL.teal, T(0, 1.75, 1.14).multiply(new THREE.Matrix4().makeScale(1, 1, 0.45))));
    parts.push(paint(new THREE.SphereGeometry(0.09, 8, 6), '#eefaf6', T(-0.14, 1.9, 1.31).multiply(new THREE.Matrix4().makeScale(1, 0.7, 0.3))));
    const fin = new THREE.Shape(); fin.moveTo(0.9, 0.15); fin.lineTo(1.75, -0.12); fin.lineTo(1.92, 0.42); fin.lineTo(1.25, 1.75); fin.lineTo(0.9, 1.75); fin.closePath();
    for (let k = 0; k < 3; k++) { const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }); fg.translate(0, 0, -0.08); parts.push(paint(fg, PAL.rocketPink, R(0, (k * Math.PI * 2) / 3 + Math.PI / 3, 0))); }
    parts.push(paint(new THREE.CylinderGeometry(0.45, 0.62, 0.3, radial(16)), PAL.teal, T(0, -0.1, 0)));
    const rg = keep(merge(parts));
    const rm = new THREE.Mesh(rg, stoneMat); rm.frustumCulled = false;
    rocket.add(rm);
    rocket.position.set(D.x, rocketY, D.z);
    rocket.rotation.y = 0;
    group.add(rocket);
  }

  // ---- station icons (small, float and turn on their desk) and the pulse markers (a flat pale-gold ring that breathes in size and opacity: a marker, not a glow) ----
  const icons = {} as Record<StationId, THREE.Object3D>, pulses = {} as Record<StationId, THREE.Mesh>;
  {
    const heart = new THREE.Shape(); heart.moveTo(0, -0.28); heart.bezierCurveTo(-0.5, 0.05, -0.34, 0.42, 0, 0.2); heart.bezierCurveTo(0.34, 0.42, 0.5, 0.05, 0, -0.28);
    const iconGeo: Record<StationId, Part> = {
      invite: paint(new THREE.ExtrudeGeometry(heart, { depth: 0.14, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), '#f4aebf', T(0, 0, -0.07)),
      mana: (() => { const og = new THREE.OctahedronGeometry(0.3); og.computeVertexNormals(); og.deleteAttribute('uv'); const cs = ['#cfe8f8', '#e6d6f6', '#f7dbe5', '#d6f0ea']; const pos = og.attributes.position as THREE.BufferAttribute; const cols = new Float32Array(pos.count * 3); for (let t = 0; t < pos.count; t += 3) { const c = col(cs[(t / 3) % 4]); for (let k = 0; k < 3; k++) { cols[(t + k) * 3] = c.r; cols[(t + k) * 3 + 1] = c.g; cols[(t + k) * 3 + 2] = c.b; } } og.setAttribute('color', new THREE.BufferAttribute(cols, 3)); og.applyMatrix4(new THREE.Matrix4().makeScale(0.9, 1.35, 0.9)); return og; })(),
      rules: merge([paint(new THREE.BoxGeometry(0.4, 0.05, 0.5), '#faf3e4', TR(-0.2, 0.0, 0, 0, 0, 0.22)), paint(new THREE.BoxGeometry(0.4, 0.05, 0.5), '#faf3e4', TR(0.2, 0.0, 0, 0, 0, -0.22)), paint(new THREE.BoxGeometry(0.46, 0.04, 0.56), PAL.lavD, TR(-0.2, -0.04, 0, 0, 0, 0.22)), paint(new THREE.BoxGeometry(0.46, 0.04, 0.56), PAL.lavD, TR(0.2, -0.04, 0, 0, 0, -0.22))]),
    };
    const ringGeo = new THREE.RingGeometry(0.9, 1.08, radial(40), 1); ringGeo.rotateX(-Math.PI / 2);
    for (const s of A.stations) {
      const g = keep(iconGeo[s.id]);
      const m = new THREE.Mesh(g, stoneMat); m.frustumCulled = false; m.position.set(s.x, 1.2, s.z); group.add(m); icons[s.id] = m;
      const pm = keep(o.decorate(new THREE.MeshBasicMaterial({ color: PAL.gold, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 'tpulse'));
      const ring = new THREE.Mesh(ringGeo, pm); ring.position.set(s.x, 0.02, s.z); ring.renderOrder = 2; ring.frustumCulled = false; group.add(ring); pulses[s.id] = ring;
    }
    keep(ringGeo);
  }

  // ---- the sky behind the glass (a dome that follows the camera) ----
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 20, 10), keep(new THREE.MeshBasicMaterial({ map: keep(daySkyTex()), side: THREE.BackSide, fog: false, depthWrite: false })));
  sky.renderOrder = -10; sky.frustumCulled = false;
  disposables.push(sky.geometry);

  // ---- the Moon's own rocket (shared loader and cache with the plaza: components/moon3d/rocketModel.ts), scaled to stand on the dais; replaces the procedural one when it has loaded ----
  let moonRocket: RocketBuild | null = null;
  const ROCKET_H = 4.7;
  const setRocket = (data: RocketData | null) => {
    if (!data || moonRocket) return;
    moonRocket = buildRocket(data, { x: 0, z: 0, h: ROCKET_H }, (m, k) => o.decorate(m, k), { reduced: !!o.reduced });
    moonRocket.group.rotation.y = ROCKET_YAW; // (the dais boarding, TEMPLE-START.md section 19) the porthole looks 36 deg left of the entrance, the back door faces north-east; was -ROCKET.portholeRad (porthole straight at the entrance)
    for (const ch of [...rocket.children]) { rocket.remove(ch); }
    rocket.add(moonRocket.group);
    if (wantOutline) {
      const hullMesh = moonRocket.group.getObjectByName('rocket') as THREE.Mesh | undefined;
      if (hullMesh?.parent) { const om = new THREE.Mesh(hullMesh.geometry, makeOutlineMat(o.decorate, 0.02 / ROCKET_H * 1.6)); om.position.copy(hullMesh.position); om.quaternion.copy(hullMesh.quaternion); om.scale.copy(hullMesh.scale); om.frustumCulled = false; hullMesh.parent.add(om); disposables.push(om.material as THREE.Material); }
    }
  };

  let tipCache: { y: number; m: unknown; v: number } | null = null;
  /** the height of the rocket's tip at rest in the hall (null while the procedural stand-in is up) */
  const rocketTip = (): number | null => {
    const hull = moonRocket?.group.getObjectByName('rocket') as THREE.Mesh | undefined;
    if (!moonRocket || !hull) return null;
    // (cached: `update(0)` resets the model's clock, so calling this every frame (the 「のる」 check does) froze the door's tween; the tip only changes with the dais' height)
    if (tipCache && tipCache.y === rocketY && tipCache.m === moonRocket) return tipCache.v;
    const saved = rocket.position.y; rocket.position.y = rocketY; group.updateMatrixWorld(true);
    moonRocket.update(0); const b = new THREE.Box3().setFromObject(hull); rocket.position.y = saved; group.updateMatrixWorld(true);
    tipCache = { y: rocketY, m: moonRocket, v: b.max.y };
    return b.max.y;
  };

  // ---- the generated pieces: the rocket dais with its stairs, the three station pedestals, the twelve ringed-planet wall lamps (public/temple/hall/*.glb, processed by gate-process.mjs: front on +z, base on y=0) ----
  let genLoaded = false;
  const loadGen = async (): Promise<boolean> => {
    if (!GEN || genLoaded) return genLoaded;
    try {
      const [dais, ped, lamp, arch] = await Promise.all(['dais', 'ped', 'lamp', 'arch'].map((n) => loadGateGlb(n, 'hall')));
      if (genLoaded) return true;
      const mat = (g: { map: THREE.Texture }, key: string) => keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(g.map) }), key));
      dais.geo.computeBoundingBox(); const db = dais.geo.boundingBox!;
      const dm = new THREE.Mesh(keep(dais.geo), mat(dais, 'hdais')); dm.position.set(D.x, 0, D.z); dm.scale.set(1.25, 0.72, 1); dm.frustumCulled = false; group.add(dm); daisMesh = dm; dm.position.y = swapY; dm.visible = swapShow;
      rocketY = db.max.y * 0.72 - 0.02;
      const pm = new THREE.InstancedMesh(keep(ped.geo), mat(ped, 'hped'), A.stations.length), m4 = new THREE.Matrix4();
      A.stations.forEach((s, k) => pm.setMatrixAt(k, m4.makeScale(1.5, 1, 1.5).setPosition(s.x, 0, s.z)));
      pm.instanceMatrix.needsUpdate = true; pm.frustumCulled = false; group.add(pm);
      lamp.geo.computeBoundingBox(); const lb = lamp.geo.boundingBox!;
      const lm = new THREE.InstancedMesh(keep(lamp.geo), mat(lamp, 'hlamp'), HALL_COLUMNS.length), q = new THREE.Quaternion(), e = new THREE.Euler();
      HALL_COLUMNS.forEach((c, k) => {
        const dir = c.x < 0 ? 1 : -1; // the lamp hangs on the column's inner face, its back plate on the shaft, its front toward the aisle
        q.setFromEuler(e.set(0, dir * Math.PI / 2, 0));
        const back = new THREE.Vector3(0, 0, lb.min.z).applyQuaternion(q);
        lm.setMatrixAt(k, m4.compose(new THREE.Vector3(c.x + dir * 0.5 - back.x, 4.3 - (lb.min.y + lb.max.y) / 2, c.z - back.z), q, new THREE.Vector3(1, 1, 1)));
      });
      lm.instanceMatrix.needsUpdate = true; lm.frustumCulled = false; group.add(lm);
      // the arcade: a painted arch spring from capital to capital along both colonnades (replaces the plain beam)
      const zs = [...new Set(HALL_COLUMNS.map((c) => c.z))].sort((a, b) => a - b), spans: { x: number; z: number }[] = [];
      for (const sx of [-1, 1]) for (let i = 0; i + 1 < zs.length; i++) spans.push({ x: sx * Math.abs(HALL_COLUMNS[0].x), z: (zs[i] + zs[i + 1]) / 2 });
      const archMat = mat(arch, 'harch');
      // the baked underside of the arch came out brown-mauve in places: pull every dark / brown texel toward the cream-lavender of the stone
      const prevOBC = archMat.onBeforeCompile, k0 = archMat.customProgramCacheKey.bind(archMat);
      archMat.onBeforeCompile = (sh, rr) => { prevOBC.call(archMat, sh, rr); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat aL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.89, 0.95), smoothstep(0.84, 0.6, aL) * 0.9);'); };
      archMat.customProgramCacheKey = () => k0() + 'harchfix';
      const am = new THREE.InstancedMesh(keep(arch.geo), archMat, spans.length), aq = new THREE.Quaternion(), ae = new THREE.Euler();
      spans.forEach((sp, k) => { aq.setFromEuler(ae.set(0, sp.x < 0 ? Math.PI / 2 : -Math.PI / 2, 0)); am.setMatrixAt(k, m4.compose(new THREE.Vector3(sp.x, 8.86, sp.z), aq, new THREE.Vector3(1, 0.55, 1))); });
      am.instanceMatrix.needsUpdate = true; am.frustumCulled = false; group.add(am);
      for (const m of [fbMesh, fbHullMesh]) if (m) m.visible = false;
      genLoaded = true;
      // the station icons (a painted heart, a mana crystal, the rules book): each swaps in when ready, the procedural one stays until then (and for ever if a file is missing)
      for (const [id, name, k] of [['invite', 'heart', 1.5], ['mana', 'crystal', 1.7]] as const) {
        void loadGateGlb(name, 'hall').then((g) => {
          g.geo.computeBoundingBox(); const bb = g.geo.boundingBox!; g.geo.translate(0, -(bb.min.y + bb.max.y) / 2, 0);
          const im = icons[id as StationId] as THREE.Mesh; im.geometry = keep(g.geo); im.material = mat(g, 'hicon' + name); im.scale.setScalar(k);
        }).catch(() => undefined);
      }
      // the rules book: a thick closed book, the painted cover (hbook sheet) on top and bottom, cream lined pages on the sides (one texture, uv by face)
      {
        const bg = new THREE.BoxGeometry(0.62, 0.16, 0.8), uv = bg.attributes.uv as THREE.BufferAttribute;
        for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v, u = uv.getX(i); uv.setX(i, f === 2 || f === 3 ? u * 0.5 : 0.5 + u * 0.5); }
        const im = icons.rules as THREE.Mesh; im.geometry = keep(bg); im.material = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(paintedTex('/temple/hall/book.webp')) }), 'hbook')); im.scale.setScalar(1.15); im.rotation.x = 0.55;
      }
      return true;
    } catch { return false; }
  };

  // ---- the swap pit (TEMPLE-START.md section 18): a round shaft under the floor cut at the dais' place (the dais with the rocket, and the fitting-room booth, sink into it and rise out of it), a gold lip ring at the floor.
  // ONE draw (vertex colours, shaft + bottom + lip merged), drawn only while the cut is open. The shaft is lavender-cream at the top and deepens to a dusky violet at the bottom (flat colours, no glow). ----
  const pit = (() => {
    const sides = radial(48), parts: Part[] = [];
    const shaft = new THREE.CylinderGeometry(CUT_R, CUT_R, PIT_DEPTH, sides, 6, true); shaft.translate(0, -PIT_DEPTH / 2, 0);
    // the pit's circle reaches past the back wall (z -13): the part behind it is flattened onto the wall plane, so the pit is a circle cut by the wall and the painted back wall is never seen under the floor
    const zWall = B.z0 + 0.03 - SWAP_AT.z, flat = (g: THREE.BufferGeometry) => { const pp = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < pp.count; i++) if (pp.getZ(i) < zWall) pp.setZ(i, zWall); return g; };
    flat(shaft);
    parts.push(paint(shaft, (p) => { const k = Math.min(1, Math.max(0, -p.y / PIT_DEPTH)); return col('#d9cdea').lerp(col('#5d4a82'), Math.min(1, k * 1.25)); }, T(SWAP_AT.x, 0, SWAP_AT.z), 1));
    const bottom = new THREE.CircleGeometry(CUT_R, sides); bottom.rotateX(-Math.PI / 2); flat(bottom); parts.push(paint(bottom, '#4b3a6c', T(SWAP_AT.x, -PIT_DEPTH, SWAP_AT.z), 1));
    // the lip: a thin gold ring just above the floor and a cream band on the floor round it (it covers the seam between the cut and the deck / dais, so there is no z-fight)
    parts.push(paint(new THREE.TorusGeometry(CUT_R + 0.02, 0.07, 6, sides), PAL.gold, TR(SWAP_AT.x, 0.03, SWAP_AT.z, Math.PI / 2), 1));
    const band = new THREE.RingGeometry(CUT_R + 0.06, CUT_R + 0.3, sides, 1); band.rotateX(-Math.PI / 2); parts.push(paint(band, PAL.cream, T(SWAP_AT.x, 0.02, SWAP_AT.z), 1));
    const g = keep(merge(parts));
    const m = keep(o.decorate(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'tpit'));
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.name = 'swap-pit'; group.add(mesh);
    return mesh;
  })();
  /** the swap's levels (lib/temple/swap.ts): the cut in the floor, the pit, and the rocket + dais (offset, drawn or not) */
  const setSwap = (l: SwapLevels) => {
    uCut.value.z = l.cut > 0.001 ? CUT_R * l.cut : 0;
    pit.visible = l.cut > 0.001;
    pit.scale.set(1, 1, 1);
    swapY = l.rocketY; swapShow = l.showRocket; boothShown = l.showBooth && l.boothY > -0.4;
    if (daisMesh) { daisMesh.position.y = swapY; daisMesh.visible = swapShow; }
    rocket.visible = swapShow;
    rocket.position.y = rocketY + swapY;
  };

  // ---- drifting petals / dust: one Points draw, 40 points, a slow fall and sway (CPU, tiny) ----
  const MOTES = o.light ? 24 : 40;
  const motePos = new Float32Array(MOTES * 3), moteSeed: number[] = [];
  for (let i = 0; i < MOTES; i++) { moteSeed.push(i * 12.9898 % 6.283); motePos.set([(Math.random() - 0.5) * 8, Math.random() * 8, B.z0 + 2 + Math.random() * (B.z1 - B.z0 - 4)], i * 3); }
  const moteGeo = keep(new THREE.BufferGeometry()); moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = keep(o.decorate(new THREE.PointsMaterial({ color: '#fbdde6', size: 0.11, sizeAttenuation: true, transparent: true, opacity: 0.75, depthWrite: false }), 'tmote'));
  const motes = new THREE.Points(moteGeo, moteMat); motes.frustumCulled = false; group.add(motes);
  const update = (t: number) => {
    for (let i = 0; i < MOTES; i++) { const s = moteSeed[i]; motePos[i * 3 + 1] -= 0.004 + (i % 5) * 0.0008; if (motePos[i * 3 + 1] < 0.3) motePos[i * 3 + 1] = 8; motePos[i * 3] += Math.sin(t * 0.6 + s) * 0.003; }
    moteGeo.attributes.position.needsUpdate = true;
    bannerT.value = t; floatT.value = t;
    if (moonRocket) { rocket.position.y = rocketY + swapY; if (swapShow) moonRocket.update(t); } else rocket.position.y = rocketY + swapY + Math.sin(t * 1.3) * 0.04;
    for (const s of A.stations) {
      const ic = icons[s.id], pr = pulses[s.id];
      ic.position.y = 1.25 + Math.sin(t * 1.7 + s.x) * 0.06; ic.rotation.y = t * 0.8 + s.x;
      const k = 0.5 + 0.5 * Math.sin(t * 2.0 + s.z);
      pr.scale.setScalar(0.9 + 0.12 * k); (pr.material as THREE.MeshBasicMaterial).opacity = 0.32 + 0.3 * k;
    }
  };
  const tris = () => { let n = 0; group.traverse((ob) => { const m = ob as THREE.Mesh; if (m.isMesh) { const g = m.geometry; n += g.index ? g.index.count / 3 : g.attributes.position.count / 3; } }); return Math.round(n); };
  return { group, sky, rocket, stoneMat, setRocket, loadGen, outlineMat, icons, pulses, hole: uHole, rocketTip, rocketBuild: () => moonRocket, rocketBaseY: () => rocketY, setSwap, rocketUp: () => swapShow && swapY === 0, boothUp: () => boothShown, update, tris, dispose: () => { group.removeFromParent(); for (const d of disposables) d.dispose(); } };
}
