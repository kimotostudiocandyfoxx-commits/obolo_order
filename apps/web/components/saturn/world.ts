// The My Saturn world (SATURN-DESIGN d2/d3, procedural placeholders, cost 0): painted-sky shader (the saturnM backdrop, world-fixed so it parallaxes with the camera), dunes ground, terracotta mesas + cypress (instanced),
// ONE big round My Record with the gramophone house and its scalloped brass flower horn, 8 pastel favourite records with mic cottages and word flags, brass posts + pennants, soft lane bands.
// The house / cottages are swapped for the GLBs of the asset lane (public/saturn/*.glb) when they exist (same anchors), see loadGlbSwap. Draws: sky 1, ground 1, mesas 1, trees 1, records 2, house 2, cottages 1, posts 1, pennants 1, flags 8, lane bands 3.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ALL_PLATES, ARM, ARM_LEN, BRIDGES, NEEDLE, SEAT, MY_PLATE, OSHI_PLATES, PLATE_TOP, SATURN_GENRES_LOCAL, type GenreId, deckYAt, halfWAt, type BridgeSpec, type Plate } from '@/lib/saturnplay/config';
import { laneRadius } from '@/lib/saturnplay/lanes';
import { blobTexture, paintGrooveOverlay, paintRecordFromImage, recordTexture, rng, sandTexture, wordTexture } from './paint';
import { loadProp } from '@/lib/saturn/props';
import { SATURN_BASE } from '@/lib/saturn/trike';
import { cottageGroups, cottagePropName } from '@/lib/saturnplay/cottageSet';
import { GARDEN_R, gardenAt } from '@/lib/saturnplay/houseGrowth';
import { SKY_SPAN, type SaturnTextures } from './saturnTextures';
import { BEND, bend, bendY } from '@/components/meadow/look';

export { PLATE_TOP };
const col = (g: THREE.BufferGeometry, c: THREE.ColorRepresentation) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const ni = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0) => { g.scale(sx, sy, sz); g.rotateY(ry); g.translate(x, y, z); return g; };
const merge = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => { const n = ni(g); if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); if (!n.attributes.normal) n.computeVertexNormals(); return n; }))!;
const lamb = (o: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });

/** the sky: the saturnM painting as a world-fixed backdrop (azimuth / elevation lookup), full-screen, 1 draw; `tint` mixes toward the evening mood */
export function createSky(tex: THREE.Texture | null, strip = false): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({ depthWrite: false, depthTest: false, uniforms: { map: { value: tex ?? new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1) }, has: { value: tex ? 1 : 0 }, camQ: { value: new THREE.Matrix3() }, tanV: { value: 0.4 }, aspect: { value: 0.46 }, tint: { value: new THREE.Color(1, 1, 1) }, strip: { value: strip ? 1 : 0 }, span: { value: SKY_SPAN } },
    vertexShader: 'varying vec2 vN; void main(){ vN = position.xy; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform float has; uniform mat3 camQ; uniform float tanV; uniform float aspect; uniform vec3 tint; uniform float strip; uniform float span; varying vec2 vN;
      void main(){ vec3 d = normalize(camQ * normalize(vec3(vN.x * tanV * aspect, vN.y * tanV, -1.0))); float el = asin(clamp(d.y, -1.0, 1.0)); float az = atan(d.x, -d.z);
        vec3 fall = mix(vec3(0.97, 0.84, 0.76), vec3(0.62, 0.55, 0.9), smoothstep(0.0, 1.0, el * 1.4));
        float v = strip > 0.5 ? 0.52 + max(el, 0.0) * 1.2 : 0.13 + max(el, 0.0) / 0.62 * 0.87; float u = strip > 0.5 ? 0.5 + az / span : 0.5 + az / 0.95; vec3 c = has > 0.5 ? texture2D(map, vec2(u, clamp(v, 0.001, 0.999))).rgb : fall;
        c = mix(c, mix(vec3(1.0, 0.88, 0.78), vec3(0.76, 0.68, 0.95), smoothstep(0.0, 0.75, el)), 0.2); /* richer storybook gradient: gold at the horizon, lilac overhead */ c = mix(c, vec3(0.98, 0.86, 0.76), smoothstep(0.09, -0.06, el) * 0.85); float gr = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); c += (gr - 0.5) * 0.022; /* paper grain: breaks banding and the 'screen print' look */
        gl_FragColor = vec4(c * tint, 1.0);
        #include <colorspace_fragment>
      }` });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; m.renderOrder = -10; m.name = 'sky'; return m;
}
export function updateSky(sky: THREE.Mesh, cam: THREE.PerspectiveCamera) { const u = (sky.material as THREE.ShaderMaterial).uniforms; u.camQ.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(cam.quaternion)); u.tanV.value = Math.tan((cam.fov * Math.PI) / 360); u.aspect.value = cam.aspect; }

/** dunes: soft swells, flat under every record, lilac dusk far away (vertex colours + the sand tile) */
const WHITE = new THREE.Color(1, 1, 1);
function dunes(tx?: SaturnTextures): THREE.Mesh {
  const N = 48, S = 440; const g = new THREE.PlaneGeometry(S, S, N, N); g.rotateX(-Math.PI / 2); const p = g.attributes.position; const cs = new Float32Array(p.count * 3); const c = new THREE.Color(), a = new THREE.Color('#fbe9bd'), b = new THREE.Color('#f0cf93'), d = new THREE.Color('#e3c9dd');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); let flat = 1; for (const pl of ALL_PLATES) { const r = Math.hypot(x - pl.cx, z - pl.cz); flat = Math.min(flat, Math.max(0, (r - pl.R - 1.5) / 7)); const bb = BRIDGES[pl.id], lx = x - pl.cx, lz = z - pl.cz; if (lz > 0) flat = Math.min(flat, Math.hypot(Math.max(0, Math.abs(lx) - 12), Math.max(0, lz - (bb.zFoot + 4))) / 5); /* the ground is dead flat along every bridge so the ramp's foot is never buried by a swell (the grid is coarse: a wide corridor) */ } if (z > 20 && z < 80) flat = Math.min(flat, Math.max(0, (Math.abs(x - 2.6 * Math.sin((z - (BRIDGES.my.zFoot + 1)) * 0.14)) - 3.6) / 4)); /* and along the start path */
    const far = Math.min(1, Math.max(0, (Math.hypot(x, z) - 70) / 140)); const sw = Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.037) * 1.5 + Math.sin(x * 0.09 + z * 0.07) * 0.6; p.setY(i, sw * flat * (0.4 + far * 1.4) - 0.02);
    c.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(x * 0.03 + z * 0.02) * flat).lerp(d, far * 0.5); if (tx) c.lerp(WHITE, 0.62); /* the painted sand carries the colour; the vertex colour only adds the lilac dusk far away */ cs[i * 3] = c.r; cs[i * 3 + 1] = c.g; cs[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cs, 3)); g.computeVertexNormals(); const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: tx ? tx.sandA : sandTexture() }); if (tx) { /* the painted sand tile (8 u per tile) + a second, low-frequency sand layer that breaks the repetition (macro variation) */ tx.sandA.repeat.set(55, 55); tx.sandB.repeat.set(1, 1); mat.onBeforeCompile = (sh) => { sh.uniforms.macro = { value: tx.sandB }; sh.fragmentShader = 'uniform sampler2D macro;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n vec3 mc = texture2D(macro, vMapUv * 0.127).rgb; diffuseColor.rgb *= mix(vec3(1.0), mc * 1.18, 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.99, 0.93, 0.82), 0.6);'); }; bend(mat, 'dunesA'); mat.userData.bent = true; } const m = new THREE.Mesh(g, mat); m.name = 'dunes'; return m;
}
/** a SOFT candy mesa (the owner's S2 bottom-left direction): a smooth rounded lathe (gentle belly, rounded shoulder, domed top) with pastel horizontal bands baked into vertex colours (hard band edges through doubled profile rows). Pure: tested. Exports its triangle cost. */
export const SOFT_MESA = { seg: 9, bands: ['#f6e7cf', '#f3b995', '#f7e7cf', '#cdb8e8', '#f7e7cf', '#bfe4cd', '#f7e7cf', '#f4c9c4'] as const, topColor: '#c9e6b4' };
export const SOFT_MESA_PROFILE: [number, number, number][] = (() => { /* [radius, y, band] ; a band edge is two rows 0.002 apart */
  const pts: [number, number, number][] = []; const edges = [0, 0.14, 0.30, 0.44, 0.58, 0.70, 0.80, 0.88];
  const R = (y: number) => y < 0.1 ? 1.0 - y * 0.2 : y < 0.8 ? 0.98 - (y - 0.1) * 0.26 : 0.8 - Math.pow((y - 0.8) / 0.2, 2) * 0.28;
  edges.forEach((e, bi) => { const next = edges[bi + 1] ?? 0.93; if (bi > 0) pts.push([R(e), e + 0.002, bi]); else pts.push([R(e), e, bi]); const mid = (e + next) / 2; pts.push([R(next - 0.002), next - 0.002, bi]); });
  for (const [y, rr] of [[0.952, 0.6], [0.975, 0.46], [0.992, 0.28], [1.0, 0.12], [1.004, 0]]) pts.push([rr === 0 ? 0 : rr * 1.0, y, 99]);
  return pts;
})();
export const softMesaTris = (): number => SOFT_MESA.seg * (SOFT_MESA_PROFILE.length - 1) * 2;
const rockGeo = (): THREE.BufferGeometry => { const P = SOFT_MESA_PROFILE, n = P.length; const g = new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), SOFT_MESA.seg); const cs = new Float32Array(g.attributes.position.count * 3); const tc = new THREE.Color(SOFT_MESA.topColor); for (let i = 0; i < g.attributes.position.count; i++) { const j = i % n, band = P[j][2]; const k = band === 99 ? tc : new THREE.Color(SOFT_MESA.bands[band % SOFT_MESA.bands.length]); cs[i * 3] = k.r; cs[i * 3 + 1] = k.g; cs[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(cs, 3)); return g; };
/** atlas cell sampling for instanced meshes: an `aCell` attribute per instance picks one of cols x rows cells. 'mirror' tiles the cell by mirroring (strata on a mesa), 'sprite' maps the whole cell onto the quad (alpha-cut trees). Patched once, with its own program key. */
function cellPatch(mat: THREE.Material & { map: THREE.Texture | null }, key: string, cols: number, rows: number, mode: 'mirror' | 'sprite', rep: [number, number] = [2.2, 1.4]) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.vertexShader = 'attribute float aCell; varying float vCell; varying vec2 vCellUv;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
 vCell = aCell; vCellUv = uv;
 ${mode === 'sprite' ? `vMapUv = vec2(mod(aCell, ${cols}.0) / ${cols}.0, 1.0 - (floor(aCell / ${cols}.0) + 1.0) / ${rows}.0) + uv * vec2(1.0 / ${cols}.0, 1.0 / ${rows}.0);` : ''}`);
    if (mode === 'mirror') {
      sh.fragmentShader = 'varying float vCell; varying vec2 vCellUv;\n' + sh.fragmentShader.replace('#include <map_fragment>', `vec2 mm = abs(fract(vCellUv * vec2(${rep[0].toFixed(2)}, ${rep[1].toFixed(2)}) * 0.5) * 2.0 - 1.0); mm = mm * 0.99 + 0.005;
 vec2 org = vec2(mod(vCell, ${cols}.0) / ${cols}.0, 1.0 - (floor(vCell / ${cols}.0) + 1.0) / ${rows}.0);
 vec4 texelColor = texture2D(map, org + mm * vec2(1.0 / ${cols}.0, 1.0 / ${rows}.0)); diffuseColor *= texelColor; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.84, 0.76), 0.3); /* haze: far mesas melt into the sky's horizon colour */`);
    } else sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (diffuseColor.a < 0.45) discard;');
  };
  bend(mat, key); mat.userData.bent = true;
}
/** WHERE the mesas, cypress and bushes stand (pure: tested): every mesa FOOT (its width is its foot radius) clear of every record, its ramp and the cottage, nothing big behind the house, nothing inside a bridge corridor. Seeded. */
export type ScatterSpot = { x: number; z: number; s: number };
export function scatterPlan(): { mesas: ScatterSpot[]; cypress: ScatterSpot[]; bushes: ScatterSpot[] } {
  const mesas: ScatterSpot[] = [], cypress: ScatterSpot[] = [], bushes: ScatterSpot[] = [];
  const r1 = rng(11); while (mesas.length < 46) { const a = r1() * Math.PI * 2, d = 62 + r1() * 110, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.6 + r1() * 1.2, base = (14 + s * 14) * 1.2; if (ALL_PLATES.some((p) => Math.hypot(x - p.cx, z - p.cz) < p.R + 12 + base) || nearBridge(x, z, 6 + base)) continue; if (z < 0 && Math.abs(x) < -z * 0.55 && d < 96) continue; if (Math.hypot(x, z - 45) < 70) continue; mesas.push({ x, z, s }); }
  const r2 = rng(12); while (cypress.length < 60) { const a = r2() * Math.PI * 2, d = 20 + r2() * 90, x = Math.cos(a) * d, z = Math.sin(a) * d; if (ALL_PLATES.some((p) => Math.hypot(x - p.cx, z - p.cz) < p.R + 6) || nearBridge(x, z, 2) || Math.hypot(x - SEAT.x, z - SEAT.z) < 22 || (z > 12 && Math.abs(x) < 10)) continue; cypress.push({ x, z, s: 0.7 + r2() * 0.9 }); }
  const r3 = rng(13); while (bushes.length < 56) { const a = r3() * Math.PI * 2, d = 24 + r3() * 80, x = Math.cos(a) * d, z = Math.sin(a) * d; if (ALL_PLATES.some((p) => Math.hypot(x - p.cx, z - p.cz) < p.R + 4) || nearBridge(x, z, 3) || Math.hypot(x - SEAT.x, z - SEAT.z) < 12) continue; bushes.push({ x, z, s: 0.8 + r3() * 0.8 }); }
  /* the start meadow: small painted bushes and gumdrop trees at the sides of the ride line, never on the path, a record or a bridge */ const r4 = rng(14); const okAt = (x: number, z: number, m: number, seat: number) => !(ALL_PLATES.some((p) => Math.hypot(x - p.cx, z - p.cz) < p.R + m) || nearBridge(x, z, m - 2) || Math.hypot(x - SEAT.x, z - SEAT.z) < seat);
  for (let k = 0, guard = 0; k < 18 && guard++ < 900;) { const side = r4() < 0.5 ? 1 : -1, x = side * (3.4 + r4() * 3.8), z = 33 + r4() * 17; if (!okAt(x, z, 4, 12)) continue; bushes.push({ x, z, s: 0.7 + r4() * 0.6 }); k++; }
  return { mesas, cypress, bushes };
}
/** mesas + cypress: instanced, scattered outside the records */
function scatter(tx?: SaturnTextures): THREE.Object3D {
  const grp = new THREE.Group(); const r = rng(11); const plan = scatterPlan(); const spots: { x: number; z: number; s: number }[] = [];
  for (const sp of plan.mesas) spots.push(sp);
  const rockMat = new THREE.MeshLambertMaterial({ vertexColors: true }); const rocks = new THREE.InstancedMesh(rockGeo(), rockMat, spots.length); /* candy stripes are baked into the vertex colours (no texture); bendAll curves it with the planet */ const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  spots.forEach((s, i) => { const h = 11 + s.s * 16, w = 16 + s.s * 14; m.compose(new THREE.Vector3(s.x, -1, s.z), q.setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(w, h, w)); rocks.setMatrixAt(i, m); c.set(['#ffffff', '#fff1ea', '#f4efff', '#effff4'][Math.floor(r() * 4)]); rocks.setColorAt(i, c); });
  rocks.name = 'mesas'; rocks.frustumCulled = false; grp.add(rocks);
  const tree = merge([col(new THREE.ConeGeometry(1.1, 3.4, 7).translate(0, 2.1, 0), '#4c7a52'), col(new THREE.ConeGeometry(0.8, 2.4, 7).translate(0, 3.6, 0), '#5a8c5e'), col(new THREE.CylinderGeometry(0.15, 0.2, 0.6, 5).translate(0, 0.3, 0), '#7a5a3c')]);
  const ts: { x: number; z: number; s: number }[] = [...plan.cypress];
  if (tx) { /* painted cypress (3 variants) and flowering bushes (3 variants) as crossed alpha-cut planes, instanced: 2 draws, ~1k triangles */
    const cross = () => merge([col(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), '#fff'), col(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateY(Math.PI / 2), '#fff')]);
    const mkSprites = (name: string, pts: { x: number; z: number; w: number; h: number; cell: number }[]) => { const mat = new THREE.MeshBasicMaterial({ map: tx.trees, side: THREE.DoubleSide, alphaTest: 0.45, transparent: false }); const g = cross(); const mesh = new THREE.InstancedMesh(g, mat, pts.length); const cs = new Float32Array(pts.length); pts.forEach((s, i) => { m.compose(new THREE.Vector3(s.x, -0.05, s.z), q.setFromEuler(new THREE.Euler(0, (i * 1.7) % 6.28, 0)), new THREE.Vector3(s.w, s.h, s.w)); mesh.setMatrixAt(i, m); cs[i] = s.cell; }); g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cs, 1)); cellPatch(mat as never, 'sprites' + name, 3, 2, 'sprite'); mesh.name = name; mesh.frustumCulled = false; return mesh; };
    grp.add(mkSprites('cypress', ts.map((s, i) => ({ x: s.x, z: s.z, w: 5.6 * s.s, h: 7.4 * s.s, cell: i % 3 }))));
    const bs = plan.bushes.map((b, i) => ({ x: b.x, z: b.z, w: 3.4 * b.s, h: 2.9 * b.s, cell: 3 + (i % 3) }));
    grp.add(mkSprites('bushes', bs)); return grp;
  }
  const trees = new THREE.InstancedMesh(tree, lamb(), ts.length); ts.forEach((s, i) => { m.compose(new THREE.Vector3(s.x, 0, s.z), q.identity(), new THREE.Vector3(s.s, s.s, s.s)); trees.setMatrixAt(i, m); }); trees.name = 'cypress'; trees.frustumCulled = false; grp.add(trees); return grp;
}

/** a soft WHITE round puff (blobTexture is a black shadow blob): petals and clouds tint it by colour */
let puffTex: THREE.CanvasTexture | null = null;
function puffTexture(): THREE.CanvasTexture { if (puffTex) return puffTex; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); puffTex = new THREE.CanvasTexture(c); return puffTex; }
/** the baked candy textures (Tripo) are pale and the hemisphere + sun light blows them out to near white: darken the base colour and lift the saturation so the pastel stripes read (display-referred app: plain multiply + a luminance mix) */
function candyBoost(m: THREE.MeshLambertMaterial, k = 0.8, sat = 1.7) {
  m.color.setScalar(k); const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n float cl = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = mix(vec3(cl), diffuseColor.rgb, ${sat.toFixed(2)});`); };
  if (!m.userData.bent) { bend(m, 'candy'); m.userData.bent = true; } /* its own program key (bendAll would give it the shared 'sat' key and reuse a program without the boost) */
}
/** the gramophone house (image C): honey-wood cabinet cottage, round arched door, round windows, turntable on top, scalloped brass flower horn on a neck. Merged vertex-coloured: 2 draws (body, brass). */
export function gramophoneHouse(): THREE.Group {
  const grp = new THREE.Group(); grp.name = 'house'; const wood = '#e9c88f', stone = '#f2e6d0', brass = '#d6a94a', door = '#9a6a3c';
  const body: THREE.BufferGeometry[] = [col(new THREE.CylinderGeometry(7.6, 8.1, 0.7, 28).translate(0, 0.35, 0), '#f6efdc'), col(new THREE.CylinderGeometry(5.6, 6.2, 5.2, 24).translate(0, 3.3, 0), stone), col(new THREE.CylinderGeometry(6.0, 5.7, 0.7, 24).translate(0, 6.2, 0), wood),
    col(new THREE.CylinderGeometry(4.7, 4.7, 0.5, 24).translate(0, 6.8, 0), '#3b2c4d'), col(new THREE.CylinderGeometry(1.6, 1.6, 0.1, 18).translate(0, 7.1, 0), '#f1dfae')];
  const rim: THREE.BufferGeometry[] = [];
  // door + windows on the front (+z)
  body.push(col(new THREE.CylinderGeometry(1.3, 1.3, 0.5, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(0).translate(0, 3.1, 5.85), door)); body.push(col(new THREE.BoxGeometry(2.6, 2.4, 0.5).translate(0, 1.9, 5.86), door));
  for (const sx of [-1, 1]) body.push(col(new THREE.CylinderGeometry(0.75, 0.75, 0.3, 14).rotateX(Math.PI / 2).translate(sx * 3.1, 4.1, 5.3), '#8fb2c8'));
  for (const a of [0.9, 2.3, 3.9, 5.3]) { const w = new THREE.CylinderGeometry(0.7, 0.7, 0.3, 12).rotateX(Math.PI / 2).translate(0, 4.2, 5.45); w.rotateY(a); body.push(col(w, '#8fb2c8')); }
  // shrubs round the base
  const r = rng(9); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, d = 7.1 + r() * 0.5; if (Math.abs(a - Math.PI / 2) < 0.35) continue; body.push(col(new THREE.ConeGeometry(0.7, 2.2 + r(), 6).translate(Math.cos(a) * d, 1.5, Math.sin(a) * d), i % 3 ? '#5c8a58' : '#4d7a52')); body.push(col(new THREE.SphereGeometry(0.45, 6, 4).translate(Math.cos(a + 0.12) * (d + 0.5), 0.6, Math.sin(a + 0.12) * (d + 0.5)), i % 2 ? '#e8a4c4' : '#f3d27a')); }
  // brass: spindle, neck, scalloped flower horn (8 lobes)
  rim.push(col(new THREE.CylinderGeometry(0.28, 0.28, 2.0, 8).translate(0, 8.1, 0), brass)); rim.push(col(new THREE.CylinderGeometry(0.9, 1.1, 0.4, 14).translate(0, 7.3, 0), brass));
  const neck = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 7.4, 0), new THREE.Vector3(0, 10.6, 0.4), new THREE.Vector3(0.1, 12.4, 1.8), new THREE.Vector3(0.3, 13.2, 3.2)]); rim.push(col(new THREE.TubeGeometry(neck, 22, 0.38, 8), brass));
  const prof: THREE.Vector2[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14; prof.push(new THREE.Vector2(0.4 + 6.2 * Math.pow(t, 2.2), t * 7.0)); } const lg = new THREE.LatheGeometry(prof, 64); const lp = lg.attributes.position; for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), z = lp.getZ(i), y = lp.getY(i), rr = Math.hypot(x, z), a = Math.atan2(z, x); const lobe = 1 + 0.12 * (y / 7) * Math.cos(a * 8); lp.setX(i, x * lobe); lp.setZ(i, z * lobe); void rr; } lg.computeVertexNormals();
  const horn = col(lg, '#e3b552'); horn.rotateX(Math.PI / 2 - 0.55); horn.translate(0.3, 13.2, 3.2); rim.push(horn);
  const mb = new THREE.Mesh(merge(body), lamb({ side: THREE.DoubleSide })); const mr = new THREE.Mesh(merge(rim), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x665533, side: THREE.DoubleSide })); mb.name = 'houseBody'; mr.name = 'houseHorn'; grp.add(mb, mr); grp.userData.horn = mr; return grp;
}
/** a mic cottage for a favourite record: round cream cottage, round door, a mic grille on top, a flag pole; all 8 + their records are merged into one mesh by the caller */
function micCottage(i: number): THREE.BufferGeometry[] {
  const gs: THREE.BufferGeometry[] = []; const k = 0.6;
  gs.push(col(new THREE.CylinderGeometry(1.5 * k, 1.7 * k, 2.4, 14).translate(0, 1.2, 0), '#f3e8d2')); gs.push(col(new THREE.SphereGeometry(1.35 * k, 14, 10).translate(0, 3.2, 0), '#c9a85a')); gs.push(col(new THREE.TorusGeometry(1.2 * k, 0.09, 5, 16).rotateX(Math.PI / 2).translate(0, 3.2, 0), '#8f6b2a'));
  gs.push(col(new THREE.TorusGeometry(1.2 * k, 0.09, 5, 16).translate(0, 3.2, 0), '#8f6b2a')); gs.push(col(new THREE.BoxGeometry(0.9, 1.5, 0.3).translate(0, 0.85, 1.65 * k), '#9a6a3c')); gs.push(col(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 10).rotateX(Math.PI / 2).translate(0, 1.6, 1.65 * k), '#9a6a3c'));
  gs.push(col(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 5).translate(2.4, 2.2, 0), '#d6a94a')); void i; return gs;
}
/** bunting: flags hung between neighbouring points; each flag's top edge SAGS (2 triangles: left half, right half) and the flag hangs from the lowest point */
const pennantGeo = (cx: number, cz: number, R: number, n: number, y: number, hues: string[]): THREE.BufferGeometry => { const gs: THREE.BufferGeometry[] = []; const r = rng(R); const P = (t: number, dy = 0) => new THREE.Vector3(cx + Math.cos(t * Math.PI * 2) * R, y + dy, cz + Math.sin(t * Math.PI * 2) * R); for (let i = 0; i < n; i++) { const t0 = (i + 0.1) / n, t1 = (i + 0.9) / n, tm = (i + 0.5) / n; const a0 = P(t0), a1 = P(t1), am = P(tm, -0.14), ap = P(tm, -0.46); const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([a0.x, a0.y, a0.z, am.x, am.y, am.z, ap.x, ap.y, ap.z, am.x, am.y, am.z, a1.x, a1.y, a1.z, ap.x, ap.y, ap.z]), 3)); tri.setIndex([0, 1, 2, 3, 4, 5]); tri.computeVertexNormals(); gs.push(col(tri, hues[Math.floor(r() * hues.length)])); } return merge(gs); };


/** the entrance BRIDGES (owner 2026-12-29, rounds 4-5): ONE parametrised piece (`BridgeSpec`, lib/saturnplay/config.ts) built for My Record and for each of the 8 favourite records: a fan-shaped planked deck with low handrails and brass posts, a thick honey underside, two piers, a ramp that starts just outside the rim, a flat span over the lanes (the race runs UNDER it) and a short descent onto a cream PLINTH that carries the house / cottage (a brass trim ring + a darker contact disc ground it). A TONEARM with a needle stands beside My Record's ramp. 3 draws for all nine. */
function bridgeParts(p: Plate, b: BridgeSpec, main: THREE.BufferGeometry[], ramp: THREE.BufferGeometry[]) {
  const T = (g: THREE.BufferGeometry) => { g.translate(p.cx, 0, p.cz); return g; }; const my = p.kind === 'my';
  const quad = (a: number[], bq: number[], c: number[], d: number[], hex: string) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...bq, ...c, ...d], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return T(col(g, hex)); };
  const c1 = '#f3e1b4', c2 = '#e9cd96', under = '#f6e4bd', side = '#e2b968'; const z0 = b.zDoor, z1 = b.zFoot, STEP = my ? 0.9 : 0.8, n = Math.ceil((z1 - z0) / STEP), zSplit = b.zRampTop; const th = b.thick;
  for (let i = 0; i < n; i++) {
    const za = z0 + i * STEP, zb = Math.min(z1, za + STEP), ya = deckYAt(b, za), yb = deckYAt(b, zb), wa = halfWAt(b, za), wb = halfWAt(b, zb); const parts = za >= zSplit ? ramp : main;
    parts.push(quad([-wa, ya, za], [-wb, yb, zb], [wb, yb, zb], [wa, ya, za], i % 2 ? c1 : c2), quad([-wa, ya - th, za], [wa, ya - th, za], [wb, yb - th, zb], [-wb, yb - th, zb], under), quad([-wa, ya, za], [-wa, ya - th, za], [-wb, yb - th, zb], [-wb, yb, zb], side), quad([wb, yb, zb], [wb, yb - th, zb], [wa, ya - th, za], [wa, ya, za], side));
    for (const sx of [-1, 1]) {
      const xm = sx * (wa + wb) / 2, ym = (ya + yb) / 2, len = Math.hypot(zb - za, yb - ya, wb - wa), ang = Math.atan2(sx * (wb - wa), zb - za);
      const rail = new THREE.BoxGeometry(0.16, 0.14, len); rail.rotateX(-Math.atan2(yb - ya, zb - za)); rail.rotateY(ang); rail.translate(xm + sx * 0.1, ym + b.rail, (za + zb) / 2); parts.push(T(col(rail, '#f1d28c')));
      if (i % 2 === 0) { const post = new THREE.BoxGeometry(0.2, b.rail, 0.2); post.translate(sx * (wa + 0.1), ya + b.rail / 2, za); parts.push(T(col(post, '#d9ad4b'))); }
    }
  }
  for (const sx of [-1, 1]) { const zp = b.zRampTop + 2.2, hp = deckYAt(b, zp) - th; const pier = new THREE.CylinderGeometry(my ? 0.55 : 0.4, my ? 0.7 : 0.5, hp, 8); pier.translate(sx * (halfWAt(b, zp) - 0.6), hp / 2, zp); ramp.push(T(col(pier, '#e2b968'))); }
  // the foot: the slab is buried below the sand (its underside is thick below 0), the end is closed, and a soft sand-coloured apron with a darker contact edge lies over the ground around it, so the ramp visibly starts ON the ground
  { const wf = halfWAt(b, b.zFoot) + 0.5, zf = b.zFoot; ramp.push(quad([-wf, 0.03, zf - 0.9], [-wf - 0.2, 0.03, zf + 1.5], [wf + 0.2, 0.03, zf + 1.5], [wf, 0.03, zf - 0.9], '#d9c08a'), quad([-wf + 0.35, 0.045, zf - 0.8], [-wf, 0.045, zf + 1.0], [wf, 0.045, zf + 1.0], [wf - 0.35, 0.045, zf - 0.8], '#e6d3a1'), quad([-halfWAt(b, zf), -th, zf], [-halfWAt(b, zf), 0.04, zf], [halfWAt(b, zf), 0.04, zf], [halfWAt(b, zf), -th, zf], under)); }
  // the plinth: a cream drum from the record up to the door level; its brass band, the contact disc and the trim ring that grounds the house / cottage
  const ph = b.plinthH; const drum = new THREE.CylinderGeometry(b.zPlinth, b.zPlinth + 0.12, ph, my ? 40 : 20); drum.translate(0, PLATE_TOP + ph / 2, 0); main.push(T(col(drum, '#f1e2bb')));
  const band = new THREE.TorusGeometry(b.zPlinth, 0.12, 5, my ? 40 : 20); band.rotateX(Math.PI / 2); band.translate(0, b.plinthTop, 0); main.push(T(col(band, '#d9ad4b')));
  const foot = my ? 5.9 : 2.3; const disc = new THREE.CircleGeometry(foot, my ? 40 : 20); disc.rotateX(-Math.PI / 2); disc.translate(0, b.plinthTop + 0.02, 0); main.push(T(col(disc, '#dcc98f')));
  const trim = new THREE.TorusGeometry(foot - 0.5, 0.1, 5, my ? 40 : 20); trim.rotateX(Math.PI / 2); trim.translate(0, b.plinthTop + 0.04, 0); main.push(T(col(trim, '#c9a24a')));
}
export type BridgePieces = { plateId: string; cx: number; cz: number; deck: THREE.Mesh; ramp: THREE.Mesh };
export function buildBridges(tx?: SaturnTextures): { pieces: BridgePieces[]; rampMat: THREE.MeshLambertMaterial; arm: THREE.Group; armPivot: THREE.Group } {
  const deckMat = lamb({ side: THREE.DoubleSide }), rampMat = lamb({ side: THREE.DoubleSide, transparent: true }); const pieces: BridgePieces[] = [];
  /* the painted honey planks (wood atlas cell 0, mirror-tiled every ~4 u) on every UP-facing face of the deck / ramp (aWood); rails, posts, plinth sides keep their colours */
  const woodUV = (g: THREE.BufferGeometry) => { const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), w = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 12; uv[i * 2 + 1] = p.getZ(i) / 12; const ny = n ? n.getY(i) : 1; w[i] = ny > 0.7 ? 1 : ny < -0.7 ? 0.8 : 0.5; /* up faces 1 (honey atlas), soffit 0.8 and sides / rails 0.5 (candy planks) */ if (Math.abs(ny) < 0.7) { uv[i * 2] = (p.getX(i) + p.getZ(i)) / 12; uv[i * 2 + 1] = p.getY(i) / 12; } } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aWood', new THREE.BufferAttribute(w, 1)); return g; };
  const plank = new THREE.TextureLoader().load('/saturn/plank-candy.webp'); plank.colorSpace = THREE.SRGBColorSpace; plank.wrapS = plank.wrapT = THREE.RepeatWrapping; plank.anisotropy = 4;
  if (tx) for (const m of [deckMat, rampMat]) { m.map = tx.wood; m.onBeforeCompile = (sh) => { sh.uniforms.plankMap = { value: plank }; sh.vertexShader = 'attribute float aWood; varying float vWood; varying vec2 vWUv;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vWood = aWood; vWUv = uv;'); sh.fragmentShader = 'uniform sampler2D plankMap; varying float vWood; varying vec2 vWUv;\n' + sh.fragmentShader.replace('#include <map_fragment>', `vec2 mm = abs(fract(vWUv * 3.0 * 0.5) * 2.0 - 1.0); mm = mm * 0.98 + 0.01; vec4 wt = texture2D(map, vec2(mm.x / 3.0, 0.5 + mm.y * 0.5)); float wk = vWood * (gl_FrontFacing ? 1.0 : 0.7); /* a deck top seen from BELOW (the race runs under the bridge) is no wood */ diffuseColor.rgb *= mix(vec3(1.0), mix(wt.rgb, vec3(1.0), 0.25) * 1.2, wk * 0.6); float pk = step(0.1, vWood) * (1.0 - step(0.95, vWood)); diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(plankMap, fract(vWUv * 4.0)).rgb * 1.08, pk * 0.9);`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += (1.0 - step(0.95, vWood) * (gl_FrontFacing ? 1.0 : 0.0)) * vec3(0.40, 0.32, 0.20); /* undersides, sides and rails: only the hemisphere ground light reaches them, so they read dark brown (race view) */'); }; }
  for (const p of ALL_PLATES) { const main: THREE.BufferGeometry[] = [], ramp: THREE.BufferGeometry[] = []; bridgeParts(p, BRIDGES[p.id], main, ramp); const deck = new THREE.Mesh(tx ? woodUV(bakeAO(merge(main), 0, 0.1, 0.5)) : bakeAO(merge(main), 0, 0.1, 0.5), deckMat); deck.name = 'bridge-' + p.id; deck.frustumCulled = false; const rm = new THREE.Mesh(tx ? woodUV(merge(ramp)) : merge(ramp), rampMat); rm.name = 'ramp-' + p.id; rm.frustumCulled = false; pieces.push({ plateId: p.id, cx: p.cx, cz: p.cz, deck, ramp: rm }); }
  // My Record's tonearm + needle: a brass pivot post on the sand right of the ramp, an arm curving over the ramp's side, a headshell with a needle pointing at the record's rim
  // My Record's TONEARM (Showtime = a record player, owner 2026-12-30): a brass pivot post on the sand beside the sofa (static) and the ARM in a pivot group that swings and lowers: RAISED normally, the needle drops onto the outer lane
  // ring when the member sits (lib/saturnplay/showplayer.ts armPose). The arm is modelled along +z from the pivot, its head ARM_LEN away, the needle tip touching the plate top when lowered.
  const brass = '#d9ad4b', brass2 = '#f0cf7a'; const base: THREE.BufferGeometry[] = [], arm: THREE.BufferGeometry[] = []; const L = ARM_LEN, hy = NEEDLE.y - ARM.py;
  base.push(col(new THREE.CylinderGeometry(0.7, 0.85, 0.5, 14).translate(ARM.px, 0.25, ARM.pz), brass)); base.push(col(new THREE.CylinderGeometry(0.34, 0.4, ARM.py - 0.5, 12).translate(ARM.px, 0.5 + (ARM.py - 0.5) / 2, ARM.pz), brass2)); base.push(col(new THREE.SphereGeometry(0.5, 12, 8).translate(ARM.px, ARM.py, ARM.pz), brass));
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.1, 0.2), new THREE.Vector3(0, 0.5, L * 0.28), new THREE.Vector3(0, 0.4, L * 0.7), new THREE.Vector3(0, hy + 1.35, L - 0.2)]); arm.push(col(new THREE.TubeGeometry(curve, 40, 0.15, 14), brass2));
  arm.push(col(new THREE.SphereGeometry(0.36, 10, 8).translate(0, 0.2, -1.4), brass)); arm.push(col(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6).rotateX(Math.PI / 2).translate(0, 0.15, -0.7), brass));
  arm.push(col(new THREE.CapsuleGeometry(0.2, 0.55, 6, 14).rotateX(Math.PI / 2).scale(1.15, 0.55, 1).translate(0, hy + 1.2, L), '#fff1d6')); arm.push(col(new THREE.SphereGeometry(0.16, 12, 8).scale(1.2, 0.7, 1).translate(0, hy + 1.33, L - 0.1), '#f4b3c8')); arm.push(col(new THREE.ConeGeometry(0.09, 0.9, 8).rotateX(Math.PI).translate(0, hy + 0.5, L + 0.05), '#9a7a3a'));
  const phong = () => new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0xaa9966, emissive: 0x2b2314 });
  const baseMesh = new THREE.Mesh(bakeAO(merge(base), 0, 0.2, 0.5), phong()); baseMesh.name = 'tonearm-base'; const armMesh = new THREE.Mesh(merge(arm), phong()); armMesh.name = 'tonearm';
  const pivot = new THREE.Group(); pivot.name = 'tonearm-pivot'; pivot.rotation.order = 'YXZ'; pivot.position.set(ARM.px, ARM.py, ARM.pz); pivot.add(armMesh); const armGroup = new THREE.Group(); armGroup.name = 'tonearm-group'; armGroup.add(baseMesh, pivot);
  return { pieces, rampMat, arm: armGroup, armPivot: pivot };
}
/** is a scatter point (mesa / cypress) on or near a bridge corridor? */
const nearBridge = (x: number, z: number, pad = 0): boolean => ALL_PLATES.some((p) => { const b = BRIDGES[p.id], lx = x - p.cx, lz = z - p.cz; return lz > -2 && lz < b.zFoot + 10 + pad && Math.abs(lx) < 8 + pad * 0.5; });

/** baked ambient occlusion on vertex colours: darkens vertices near the ground / the floor they stand on (k = strength at y0, h = falloff height). Used on the bridges, the cottages and the tonearm base. */
export function bakeAO(g: THREE.BufferGeometry, y0 = 0, k = 0.14, h = 0.6): THREE.BufferGeometry { const p = g.attributes.position, c = g.attributes.color; if (!c) return g; for (let i = 0; i < p.count; i++) { const f = 1 - k * Math.exp(-Math.max(0, p.getY(i) - y0) / h); c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f); } c.needsUpdate = true; return g; }
/** soft contact shadows: ONE instanced pass of blob planes under the house, the cottages, the tonearm post and the sofa (no shadow maps) */
function contactShadows(): THREE.Mesh {
  const spots: { x: number; y: number; z: number; s: number; a: number }[] = [{ x: MY_PLATE.cx, y: PLATE_TOP + 0.04, z: MY_PLATE.cz, s: 17.5, a: 0.5 }, ...OSHI_PLATES.map((p) => ({ x: p.cx, y: PLATE_TOP + 0.04, z: p.cz, s: 8.4, a: 0.45 })), { x: ARM.px, y: 0.06, z: ARM.pz, s: 3.6, a: 0.5 }, { x: SEAT.x, y: 0.06, z: SEAT.z, s: 5.4, a: 0.5 }, ...scatterPlan().mesas.map((m) => ({ x: m.x, y: 0.04, z: m.z, s: (16 + m.s * 14) * 2.3, a: 0.35 })), ...scatterPlan().cypress.map((t) => ({ x: t.x, y: 0.04, z: t.z, s: 7 * t.s * 0.9, a: 0.35 }))];
  const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); const mat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); bend(mat, 'blobs'); mat.userData.bent = true;
  const m = new THREE.InstancedMesh(g, mat, spots.length); const M = new THREE.Matrix4(); spots.forEach((s, i) => { M.compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion(), new THREE.Vector3(s.s, 1, s.s)); m.setMatrixAt(i, M); }); m.name = 'contact-shadows'; m.frustumCulled = false; m.renderOrder = 1; return m;
}
/** genre SIGN PLATES at the favourite cottages (Tier A labels atlas on a post of the wood atlas): 8 posts + 8 discs, 2 instanced draws, beside each bridge foot, facing the viewer's side */
/** plinth skins (saturnVQgrow1 swatches, polish batch 6): pastel ceramic tiles round every plinth drum, and a flower-bed ring on My Record's plinth top (the garden pieces stand on it, the bridge mouth is left free). One merged mesh, 1 draw. */
function plinthSkins(): THREE.Object3D {
  const tex = new THREE.TextureLoader().load(`${SATURN_BASE}/grow-atlas.webp`); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
  const parts: THREE.BufferGeometry[] = []; const addCell = (g: THREE.BufferGeometry, cell: number) => { g.setAttribute('aCell', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(cell), 1)); return g; };
  for (const p of ALL_PLATES) {
    const b = BRIDGES[p.id], ph = b.plinthH, r = b.zPlinth, my = p.id === 'my';
    const drum = new THREE.CylinderGeometry(r + 0.05, r + 0.17, ph * 0.98, my ? 64 : 32, 1, true); { const pos = drum.attributes.position, uv = drum.attributes.uv; for (let i = 0; i < pos.count; i++) { const ang = Math.atan2(pos.getX(i), pos.getZ(i)); uv.setXY(i, ((ang + Math.PI) * r) / 1.7, (pos.getY(i) + ph / 2) / 1.7); } } drum.translate(p.cx, PLATE_TOP + ph / 2, p.cz); parts.push(addCell(drum, 1));
    if (my) { const ring = new THREE.RingGeometry(4.5, 6.4, 64, 1, (3 * Math.PI) / 2 + 0.5, Math.PI * 2 - 1.0); ring.rotateX(-Math.PI / 2); { const pos = ring.attributes.position, uv = ring.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 2.4, pos.getZ(i) / 2.4); } ring.translate(p.cx, b.plinthTop + 0.05, p.cz); parts.push(addCell(ring, 2)); }
  }
  const mat = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }); const mesh = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)), false)!, mat); mesh.name = 'plinth-skins'; mesh.frustumCulled = false;
  cellPatch(mat as never, 'plinthskin', 3, 2, 'mirror', [1, 1]); return mesh;
}
/** genre -> sign frame cell (sign-frames.webp 3 x 2): peach, butter, lilac, mint, pink, blue by the genre colour */
const SIGN_FRAME: Record<GenreId, number> = { food: 5, pet: 0, vent: 2, retire: 3, fan: 1, game: 4, murmur: 0, voiceplay: 3 };
function genreSigns(tx: SaturnTextures): THREE.Object3D {
  const grp = new THREE.Group(); grp.name = 'genre-signs'; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.13, 2.0, 7).translate(0, 1.0, 0), new THREE.MeshLambertMaterial({ map: tx.wood }), OSHI_PLATES.length);
  /* ONE textured draw for the 8 sign frames (saturnVQsign1: 6 hanging frames, 3 x 2) AND the 8 genre medallions (saturnVQmarks1, 4 x 2): a single 1024 atlas (frames on top, medallions below), per-instance rect (aRect), alpha-cut */
  const atlas = new THREE.TextureLoader().load(`${SATURN_BASE}/sign-atlas.webp`); atlas.colorSpace = THREE.NoColorSpace; atlas.anisotropy = 4;
  const N = OSHI_PLATES.length; const pc = new Float32Array(N); const rects = new Float32Array(N * 2 * 4); const quad = new THREE.PlaneGeometry(1, 1);
  const sg = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { map: { value: atlas }, uBend: BEND.uBend, uFocus: BEND.uFocus }, vertexShader: `uniform float uBend; uniform vec2 uFocus; attribute vec4 aRect; varying vec2 vUv;
    void main(){ vUv = aRect.xy + uv * aRect.zw; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vec2 bd = w.xz - uFocus; w.y -= uBend * dot(bd, bd); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); if (t.a < 0.4) discard; gl_FragColor = vec4(t.rgb, 1.0);\n#include <colorspace_fragment>\n}` }), N * 2);
  const rect = (col: number, row: number, yOff: number) => [col * 0.25 + 0.002, 1 - (yOff + (row + 1) * 256) / 1024 + 0.002, 0.25 - 0.004, 0.25 - 0.004];
  OSHI_PLATES.forEach((p, i) => { const x = p.cx - 3.9, z = p.cz + p.R + 2.6; M.compose(V.set(x, 0, z), Q.identity(), S); posts.setMatrixAt(i, M); Q.setFromEuler(new THREE.Euler(-0.12, 0.25, 0));
    const fi = SIGN_FRAME[p.genre as GenreId] ?? 0; M.compose(V.set(x, 2.5, z + 0.1), Q, new THREE.Vector3(2.7, 2.7, 1)); sg.setMatrixAt(i, M); rects.set(rect(fi % 3, Math.floor(fi / 3), 0), i * 4);
    M.compose(V.set(x, 2.38, z + 0.26), Q, new THREE.Vector3(1.12, 1.12, 1)); sg.setMatrixAt(N + i, M); rects.set(rect(i % 4, Math.floor(i / 4), 512), (N + i) * 4); pc[i] = 0; });
  quad.setAttribute('aRect', new THREE.InstancedBufferAttribute(rects, 4));
  posts.geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(pc, 1)); cellPatch(posts.material as never, 'signpost', 3, 2, 'mirror', [1.4, 3.0]);
  for (const m of [posts, sg]) { m.frustumCulled = false; grp.add(m); } posts.name = 'sign-posts'; sg.name = 'sign-frames'; return grp;
}
export type World = {
  /** set the garden stage (0..8): the house-kit pieces round My Record's plinth; a no-op until house-kit.glb is loaded */ setHouseStage(stage: number): void;
  scene: THREE.Scene; sky: THREE.Mesh; fog: THREE.Fog; plates: Map<string, THREE.Mesh>; /** the tonearm's pivot group: rotation.y / .x are set by armPose */ armPivot: THREE.Group; laneBands: THREE.Mesh[]; flags: THREE.Sprite[]; house: THREE.Group; locator: THREE.Mesh; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  update(time: number, cam: THREE.PerspectiveCamera, o: { laneCur: number; onPlate: boolean; plate: Plate | null; t: number; focus?: { x: number; z: number } }): void; /** swap the procedural house / cottages for the asset lane's GLBs (public/saturn); keeps the placeholders when they do not load */ useGlb(): Promise<void>; glb(): 'glb' | 'placeholder'; setMood(m: 'day' | 'evening'): void; dispose(): void;
};
export function createWorld(skyTex: THREE.Texture | null, tx?: SaturnTextures): World {
  const scene = new THREE.Scene(); const fog = new THREE.Fog(0xf9dfc4, 150, 720); scene.fog = fog; scene.background = new THREE.Color(0xfae0b8);
  const hemi = new THREE.HemisphereLight(0xfff3e6, 0xeed3c4, 1.9); const sun = new THREE.DirectionalLight(0xffe7c8, 2.0); sun.position.set(-60, 120, 80); scene.add(hemi, sun);
  const sky = createSky(tx ? tx.sky : skyTex, !!tx); scene.add(sky);
  scene.add(dunes(tx), scatter(tx));
  // records: ONE shared disc geometry per size class; each plate has its own painted texture (the big one 1536 px, the small ones 384 px with the genre pastel)
  const plates = new Map<string, THREE.Mesh>();
  { // My Record: 2 draws (side + painted top)
    const p = MY_PLATE; const myTop = recordTexture(p, tx ? 1024 : 1536); if (tx) void tx.loaded.then(() => { if (tx.recordMy.image && (tx.recordMy.image as { width?: number }).width! > 2) { paintRecordFromImage(myTop, p, tx.recordMy.image as CanvasImageSource); const rib = new Image(); rib.onload = () => paintRecordFromImage(myTop, p, tx.recordMy.image as CanvasImageSource, rib); rib.src = `${SATURN_BASE}/ribbon-strip.webp`; } }); const geo = new THREE.CylinderGeometry(p.R, p.R, PLATE_TOP, 128, 1); geo.groups = geo.groups.slice(0, 2);
    const mesh = new THREE.Mesh(geo, [new THREE.MeshLambertMaterial({ color: 0x4a3a62 }), new THREE.MeshLambertMaterial({ map: myTop })]); mesh.position.set(p.cx, PLATE_TOP / 2, p.cz); mesh.name = 'plate-my'; scene.add(mesh); plates.set(p.id, mesh);
  }
  { // the 8 favourite records: ONE merged mesh, pastel by vertex colour over a shared groove tile (1 draw)
    const favTop = recordTexture(OSHI_PLATES[0], 384, { vinyl: '#ffffff', lanes: false }); if (tx) void tx.loaded.then(() => { if ((tx.vinylGroove.image as { width?: number }).width! > 2) paintGrooveOverlay(favTop, tx.vinylGroove.image as CanvasImageSource); });
    const gs = OSHI_PLATES.map((p) => { const g = new THREE.CylinderGeometry(p.R, p.R, PLATE_TOP, 48, 1); const hex = new THREE.Color(SATURN_GENRES_LOCAL.find((x) => x.id === p.genre)!.hex).multiplyScalar(0.94); const side = new THREE.Color(0x4a3a62); const n = g.attributes.normal, cs = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < n.count; i++) { const c = n.getY(i) > 0.5 ? hex : side; cs[i * 3] = c.r; cs[i * 3 + 1] = c.g; cs[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(cs, 3)); g.clearGroups(); g.translate(p.cx, PLATE_TOP / 2, p.cz); return g; });
    const mesh = new THREE.Mesh(mergeGeometries(gs.map((g) => g.toNonIndexed()))!, new THREE.MeshLambertMaterial({ map: favTop, vertexColors: true })); mesh.name = 'plates-oshi'; scene.add(mesh); for (const p of OSHI_PLATES) plates.set(p.id, mesh);
  }
  // house on My Record
  const house = gramophoneHouse(); house.position.set(MY_PLATE.cx, BRIDGES.my.plinthTop - 0.14, MY_PLATE.cz); house.scale.setScalar(0.8); scene.add(house);
  // cottages + flag poles (merged)
  const cg: THREE.BufferGeometry[] = []; OSHI_PLATES.forEach((p, i) => { const g = micCottage(i); const hexC = SATURN_GENRES_LOCAL[i].hex; g.push(col(new THREE.CylinderGeometry(p.R * 0.42, p.R * 0.46, 0.25, 20).translate(0, 0.12, 0), '#f4ecd8')); g.push(col(new THREE.TorusGeometry(p.R * 0.44, 0.12, 4, 24).rotateX(Math.PI / 2).translate(0, 0.25, 0), hexC)); const ry = Math.atan2(-p.cz, -p.cx) * -1 + Math.PI / 2; for (const x of g) cg.push(place(x, p.cx, BRIDGES[p.id].plinthTop - 0.1, p.cz, 0.7, 0.7, 0.7, 0)); void ry; });
  const cot = new THREE.Mesh(bakeAO(merge(cg), BRIDGES[OSHI_PLATES[0].id].plinthTop - 0.1, 0.12, 0.7), lamb({ side: THREE.DoubleSide })); cot.name = 'cottages'; scene.add(cot);
  scene.add(contactShadows()); scene.add(plinthSkins()); if (tx) scene.add(genreSigns(tx));
  // brass posts + pennants round My Record's rim, and small bunting on the favourite records
  /* candy rim posts (polish batch 4): a barber-pole of cream / blush / cream / lilac bands, a brass collar and a round pearl cap */
  const bandCols = ['#f7e7cf', '#f4b3c8', '#f7e7cf', '#cdb8e8']; const post = merge([...bandCols.map((c, i) => col(new THREE.CylinderGeometry(0.28 + (3 - i) * 0.0133, 0.28 + (4 - i) * 0.0133, 0.55, 7, 1, i > 0).translate(0, 0.275 + i * 0.55, 0), c)), col(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 7).translate(0, 2.22, 0), '#d6a94a'), col(new THREE.SphereGeometry(0.42, 7, 5).translate(0, 2.44, 0), '#fff4e0')]);
  const NP = 22; const posts = new THREE.InstancedMesh(post, lamb(), NP + OSHI_PLATES.length * 8); const m4 = new THREE.Matrix4(); let pi = 0; for (let i = 0; i < NP; i++) { const a = (i / NP) * Math.PI * 2; m4.makeTranslation(Math.cos(a) * (MY_PLATE.R - 0.7), PLATE_TOP, Math.sin(a) * (MY_PLATE.R - 0.7)); m4.scale(new THREE.Vector3(0.55, 0.55, 0.55)); posts.setMatrixAt(pi++, m4); }
  for (const p of OSHI_PLATES) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; m4.makeTranslation(p.cx + Math.cos(a) * (p.R - 0.5), PLATE_TOP, p.cz + Math.sin(a) * (p.R - 0.5)); m4.scale(new THREE.Vector3(0.4, 0.4, 0.4)); posts.setMatrixAt(pi++, m4); }
  posts.count = pi; posts.frustumCulled = false; scene.add(posts);
  const hues = ['#f4b3c8', '#fbd77f', '#b9a4e8', '#a9d9c4', '#9cc7ee']; const pg = [pennantGeo(MY_PLATE.cx, MY_PLATE.cz, MY_PLATE.R - 0.7, NP, PLATE_TOP + 1.2, hues), ...OSHI_PLATES.map((p) => pennantGeo(p.cx, p.cz, p.R - 0.5, 8, PLATE_TOP + 0.8, hues))];
  const pen = new THREE.Mesh(merge(pg), lamb({ side: THREE.DoubleSide })); pen.name = 'pennants'; scene.add(pen);
  // word flags (genre) over each favourite record (sprites)
  const flags: THREE.Sprite[] = []; /* (kept for the World type; the 8 genre word flags are now ONE instanced billboard mesh on a word atlas: 1 draw instead of 8) */
  const flagAtlasCv = document.createElement('canvas'); flagAtlasCv.width = 512; flagAtlasCv.height = 384; const fag = flagAtlasCv.getContext('2d')!; let flagCs: THREE.ColorSpace = THREE.SRGBColorSpace;
  OSHI_PLATES.forEach((p, i) => { const g = SATURN_GENRES_LOCAL[i]; const wt = wordTexture(g.label, g.hex); flagCs = wt.colorSpace; fag.drawImage(wt.image as CanvasImageSource, (i % 2) * 256, Math.floor(i / 2) * 96); wt.dispose(); });
  const flagTex = new THREE.CanvasTexture(flagAtlasCv); flagTex.colorSpace = flagCs; flagTex.anisotropy = 2;
  const flagQ = new THREE.PlaneGeometry(1, 1); flagQ.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(OSHI_PLATES.map((_, i) => i)), 1));
  const flagMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: flagTex }, uBend: BEND.uBend, uFocus: BEND.uFocus }, vertexShader: `uniform float uBend; uniform vec2 uFocus; attribute float aCell; varying vec2 vUv;
    void main(){ float col = mod(aCell, 2.0); float row = floor(aCell / 2.0); vUv = (vec2(col, 3.0 - row) + uv) / vec2(2.0, 4.0);
      vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); vec2 bd = c.xz - uFocus; c.y -= uBend * dot(bd, bd); vec2 sc = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); vec4 mv = viewMatrix * c; mv.xy += position.xy * sc; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = t;\n#include <colorspace_fragment>\n}` });
  const flagMesh = new THREE.InstancedMesh(flagQ, flagMat, OSHI_PLATES.length); flagMesh.name = 'flag-words'; flagMesh.frustumCulled = false; scene.add(flagMesh);
  const flagY0 = OSHI_PLATES.map((p) => BRIDGES[p.id].plinthTop + 3.6);
  const updateFlags = (cam: THREE.Vector3, visible: boolean) => { const m = new THREE.Matrix4(); OSHI_PLATES.forEach((p, i) => { const d = Math.hypot(p.cx - cam.x, flagY0[i] - cam.y, p.cz - cam.z); const k = Math.min(1.3, Math.max(0.8, d / 60)); m.compose(new THREE.Vector3(p.cx, flagY0[i], p.cz), new THREE.Quaternion(), new THREE.Vector3(visible ? 6 * k : 0, 2.25 * k, 1)); flagMesh.setMatrixAt(i, m); }); flagMesh.instanceMatrix.needsUpdate = true; };
  // lane bands (3 soft rings on My Record; the trike's lane glows)
  const laneBands: THREE.Mesh[] = [-1, 0, 1].map((u) => { const r = laneRadius(MY_PLATE, u); const g = new THREE.RingGeometry(r - MY_PLATE.laneW * 0.48, r + MY_PLATE.laneW * 0.48, 128, 1); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff1cc, transparent: true, opacity: 0, depthWrite: false, fog: false })); m.position.y = PLATE_TOP + 0.03; m.renderOrder = 1; scene.add(m); return m; });
  // a pin over the trike in the sky view
  const locator = new THREE.Mesh(merge([col(new THREE.ConeGeometry(1.4, 2.6, 10).rotateX(Math.PI).translate(0, 0, 0), '#ff8fb4'), col(new THREE.SphereGeometry(0.9, 10, 8).translate(0, 2.0, 0), '#ffd0e0')]), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthTest: false, transparent: true })); locator.renderOrder = 10; locator.name = 'locator'; scene.add(locator);
  const rd = buildBridges(tx); for (const pc of rd.pieces) scene.add(pc.deck, pc.ramp); scene.add(rd.arm);
  const bendAll = (root: THREE.Object3D) => root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(o as THREE.Sprite).isSprite) for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (!(x as THREE.ShaderMaterial).isShaderMaterial && !x.userData.bent) { x.userData.bent = true; /* a material shared by several meshes (the 9 bridges' deck / ramp) is patched ONCE: patching twice redefines uBend and the program is invalid, nothing draws (found 2026-12-30: the ramps never rendered) */ bend(x as THREE.Material, 'sat'); } });
  bendAll(scene); sky.traverse(() => undefined);
  const base = { hemi: hemi.color.clone(), sun: sun.color.clone() }; let glbState: 'glb' | 'placeholder' = 'placeholder'; let gone = false; let cottageGroupsLive: { inst: THREE.InstancedMesh; ids: number[] }[] = []; let cottageMats: THREE.Matrix4[] = [];
  /** triangle budget: the 8 cottages (3.1k tris each) are drawn only for the records near the look-at (sorted instances, `count`) */
  const cullBridges = (fx: number, fz: number, race: boolean) => { for (const pc of rd.pieces) { const near = Math.hypot(pc.cx - fx, pc.cz + BRIDGES[pc.plateId].zFoot * 0.5 - fz) < (race ? 20 : 30); pc.deck.visible = pc.ramp.visible = near; } };
  const cullCottages = (fx: number, fz: number, race: boolean) => { if (!cottageGroupsLive.length) return; const lim = race ? 22 : 30; for (const gr of cottageGroupsLive) { const order = gr.ids.map((i) => ({ i, d: Math.hypot(OSHI_PLATES[i].cx - fx, OSHI_PLATES[i].cz - fz) })).sort((p, q) => p.d - q.d); let n = 0; for (const o of order) if (o.d < lim) gr.inst.setMatrixAt(n++, cottageMats[o.i]); gr.inst.count = n; gr.inst.instanceMatrix.needsUpdate = true; } };
  /** world units per prop unit (1 unit = one rider figure height there): the house is a doll house, the cottage a small mic house */
  const HOUSE_S = 3.7, COTTAGE_S = 1.55;
  const useGlb = async () => {
    try {
      const [h, c] = await Promise.all([loadProp('my-record-house'), loadProp('fav-cottage')]); if (gone) { h.dispose(); c.dispose(); return; }
      candyBoost(h.mesh.material as THREE.MeshLambertMaterial, 0.86, 1.3);
      h.root.position.set(MY_PLATE.cx, BRIDGES.my.plinthTop - 0.14, MY_PLATE.cz); h.root.scale.setScalar(HOUSE_S); bendAll(h.root); scene.remove(house); scene.add(h.root); house.visible = false; house.userData.horn = new THREE.Object3D(); world.house = h.root;
      /* the 8 cottages: one instanced mesh per LOADED per-genre variant (COTTAGE_AVAILABLE) + one for everything that falls back to the shared fav-cottage */
      const q = new THREE.Quaternion(); cottageMats = OSHI_PLATES.map((p) => { const mm = new THREE.Matrix4(); q.identity(); mm.compose(new THREE.Vector3(p.cx, BRIDGES[p.id].plinthTop - 0.1, p.cz), q, new THREE.Vector3(COTTAGE_S, COTTAGE_S, COTTAGE_S)); return mm; });
      const groups = cottageGroups(OSHI_PLATES.map((p) => p.genre)); const made: { inst: THREE.InstancedMesh; ids: number[] }[] = [];
      for (const [k, ids] of groups) {
        let prop = c; if (k !== 'fallback') { try { prop = await loadProp(cottagePropName(k)); } catch { prop = c; } } if (gone) return;
        if (k !== 'fallback') candyBoost(prop.mesh.material as THREE.MeshLambertMaterial);
        const inst = new THREE.InstancedMesh(prop.mesh.geometry, prop.mesh.material as THREE.Material, ids.length); ids.forEach((id, n) => inst.setMatrixAt(n, cottageMats[id])); inst.count = 0; /* culled per frame by cullCottages (only the near ones draw) */ bendAll(inst); inst.frustumCulled = false; inst.name = 'cottages-glb'; scene.add(inst); made.push({ inst, ids }); scene.remove(cot); cottageGroupsLive = made;
      }
      cottageGroupsLive = made; scene.remove(cot); glbState = 'glb'; void swapScatter(); void loadGarden(); void (async () => { /* two candy cottages peek in beside the house from the start camera (scenery; the real oshi cottages stand on their own records) */ for (const [k, x, z, yaw] of [['a', -13, -19, 0.5], ['e', 14, -17, -0.5]] as const) { try { const pr = await loadProp(cottagePropName(k)); if (gone) { pr.dispose(); return; } candyBoost(pr.mesh.material as THREE.MeshLambertMaterial); const o = pr.root; o.position.set(x, -0.1, z); o.rotation.y = yaw; o.scale.setScalar(COTTAGE_S * 1.15); o.name = 'scenery-cottage'; bendAll(o); scene.add(o); } catch { /* optional scenery */ } } })();
    } catch (e) { console.warn('saturn: the house / cottage GLBs could not be loaded, keeping the placeholders', e); }
  };
  /* My Record's garden: one house-kit GLB (lantern post + bunting + pots) per stage, instanced, filled round the plinth (lib/saturnplay/houseGrowth.ts) */
  let gardenStage = 0; let gardenInst: THREE.InstancedMesh | null = null; const gardenBase: THREE.Matrix4[] = [];
  const applyGarden = () => { if (!gardenInst) return; const slots = gardenAt(gardenStage); const mm = new THREE.Matrix4(), qq = new THREE.Quaternion(); slots.forEach((a, i) => { const x = Math.sin(a) * GARDEN_R, z = Math.cos(a) * GARDEN_R; qq.setFromEuler(new THREE.Euler(0, a, 0)); mm.compose(new THREE.Vector3(x, BRIDGES.my.plinthTop - 0.05, z), qq, new THREE.Vector3(2.2, 2.2, 2.2)); gardenInst!.setMatrixAt(i, mm); gardenBase[i] = mm.clone(); }); gardenInst.count = slots.length; gardenInst.instanceMatrix.needsUpdate = true; };
  const loadGarden = async () => { try { const kit = await loadProp('house-kit'); if (gone) { kit.dispose(); return; } candyBoost(kit.mesh.material as THREE.MeshLambertMaterial, 0.86, 1.3); const inst = new THREE.InstancedMesh(kit.mesh.geometry, kit.mesh.material as THREE.Material, 8); inst.count = 0; inst.frustumCulled = false; inst.name = 'garden-kit'; bendAll(inst); scene.add(inst); gardenInst = inst; applyGarden(); } catch (e) { console.warn('saturn: house-kit.glb could not be loaded, no garden', e); } };
  /** idle sway (instance matrices only, no GLB change): near trees and the garden lanterns lean a hair and back, each on its own phase */
  const swayM = new THREE.Matrix4(), swayOut = new THREE.Matrix4();
  const updateSway = (time: number) => { const T = treeNear; if (T) { for (let n = 0; n < T.pick.length; n++) { swayM.makeRotationZ(Math.sin(time * 0.9 + n * 1.7) * 0.07).multiply(swayOut.makeRotationX(Math.cos(time * 0.7 + n) * 0.05)); T.near.setMatrixAt(n, swayOut.copy(T.glb[T.pick[n]]).multiply(swayM)); } T.near.instanceMatrix.needsUpdate = true; } if (gardenInst && gardenInst.count > 0) { for (let i = 0; i < gardenInst.count; i++) { swayM.makeRotationZ(Math.sin(time * 1.1 + i * 2.1) * 0.1); gardenInst.setMatrixAt(i, swayOut.copy(gardenBase[i]).multiply(swayM)); } gardenInst.instanceMatrix.needsUpdate = true; } };
  const TREE_NEAR_N = 4, TREE_NEAR_D = 45;
  let treeNear: { far: THREE.InstancedMesh; near: THREE.InstancedMesh; pick: number[]; base: THREE.Matrix4[]; glb: THREE.Matrix4[]; spots: { x: number; z: number }[]; last: THREE.Vector3 } | null = null;
  const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  /** sprite far / GLB near: re-pick the nearest trees when the camera moved 3 u (the explore cliff hides everything past its rim: same rule) */
  const updateTrees = (cx: number, cz: number) => {
    const T = treeNear; if (!T || Math.hypot(cx - T.last.x, cz - T.last.z) < 3) return; T.last.set(cx, 0, cz);
    const cliff = !!scene.getObjectByName('cliff'); const cand: { i: number; d: number }[] = []; T.pick.length = 0;
    T.spots.forEach((p, i) => { const hid = cliff && Math.hypot(p.x, p.z) > 90; if (hid) { T.far.setMatrixAt(i, T.base[i].clone().multiply(zeroM)); return; } const d = Math.hypot(p.x - cx, p.z - cz); if (d < TREE_NEAR_D && Math.hypot(p.x, p.z - 40) > 44) cand.push({ i, d }); else T.far.setMatrixAt(i, T.base[i]); });
    cand.sort((a, b) => a.d - b.d); let n = 0; cand.forEach((c, k) => { if (k < TREE_NEAR_N) { T.pick[n] = c.i; T.near.setMatrixAt(n++, T.glb[c.i]); T.far.setMatrixAt(c.i, T.base[c.i].clone().multiply(zeroM)); } else T.far.setMatrixAt(c.i, T.base[c.i]); });
    T.near.count = n; T.near.instanceMatrix.needsUpdate = true; T.far.instanceMatrix.needsUpdate = true;
  };
  /** the candy hill (saturnT4) and the gumdrop tree (saturnT5) replace the procedural mesas / cypress sprites, instanced at the same spots (scatterPlan); on any failure the procedural ones stay */
  const swapScatter = async () => {
    try {
      const [hill, tree, tall] = await Promise.all([loadProp('candy-hill'), loadProp('candy-tree'), loadProp('candy-hill-tall').catch(() => null)]); if (gone) { hill.dispose(); tree.dispose(); return; }
      hill.mesh.geometry.computeVertexNormals(); tree.mesh.geometry.computeVertexNormals(); /* soften the Tripo facets */
      candyBoost(hill.mesh.material as THREE.MeshLambertMaterial); candyBoost(tree.mesh.material as THREE.MeshLambertMaterial);
      const plan = scatterPlan(); const mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), r = rng(29);
      /* instances the procedural scatter (or the explore cliff) already hid (zero scale) stay hidden */
      const hiddenIn = (name: string) => { const o = scene.getObjectByName(name) as THREE.InstancedMesh | undefined; const out = new Set<number>(); if (o?.isInstancedMesh) { const t = new THREE.Matrix4(), p = new THREE.Vector3(), qx = new THREE.Quaternion(), sc = new THREE.Vector3(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, t); t.decompose(p, qx, sc); if (sc.lengthSq() < 1e-9) out.add(i); } } return out; };
      const mk = (prop: typeof hill, name: string, spots: { x: number; z: number }[], size: (i: number) => [number, number], y: number, src = name, ids?: number[]) => { const hid = hiddenIn(src); const inst = new THREE.InstancedMesh(prop.mesh.geometry, prop.mesh.material as THREE.Material, spots.length); spots.forEach((p, i) => { const [sxz, sy] = hid.has(ids ? ids[i] : i) ? [0, 0] : size(i); mm.compose(new THREE.Vector3(p.x, y, p.z), qq.setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new THREE.Vector3(sxz, sy, sxz)); inst.setMatrixAt(i, mm); }); bendAll(inst); inst.frustumCulled = false; inst.name = name; return inst; };
      /* a hill is ~1.2 wide x 1.4 long per unit of height: its footprint radius (0.71 x scale) stays inside the scatter footprint w; squashed a little so it stays a low hill */
      /* every 10th hill is the TALL candy hill (saturnT12, ~970 tris: only ~5 of them); the rest are the plump ones */
      const isTall = (i: number) => !!tall && i % 10 === 2; const plumpIds = plan.mesas.map((_, i) => i).filter((i) => !isTall(i)), tallIds = plan.mesas.map((_, i) => i).filter((i) => isTall(i)); const plump = plumpIds.map((i) => plan.mesas[i]), tallSpots = tallIds.map((i) => plan.mesas[i]);
      const hills = mk(hill, 'mesas', plump, (i) => { const S = (16 + plump[i].s * 14) * 1.15; return [S, S * 0.85]; }, -0.3, 'mesas', plumpIds);
      if (tall && tallSpots.length) { candyBoost(tall.mesh.material as THREE.MeshLambertMaterial); tall.mesh.geometry.computeVertexNormals(); scene.add(mk(tall, 'mesas-tall', tallSpots, (i) => { const S = (16 + tallSpots[i].s * 14) * 1.7; return [S, S]; }, -0.3, 'mesas', tallIds)); }
      /* trees: the painted sprites / cones stay as the FAR layer; only the nearest TREE_NEAR_N within TREE_NEAR_D get the GLB (cheap: 24 x ~400 tris), swapped in `updateTrees` as the camera moves */
      const farTrees = scene.getObjectByName('cypress') as THREE.InstancedMesh | undefined;
      if (farTrees?.isInstancedMesh) {
        const base: THREE.Matrix4[] = [], glb: THREE.Matrix4[] = []; const near = new THREE.InstancedMesh(tree.mesh.geometry, tree.mesh.material as THREE.Material, TREE_NEAR_N);
        plan.cypress.forEach((p, i) => { const b = new THREE.Matrix4(); farTrees.getMatrixAt(i, b); base.push(b); const S = 7.0 * p.s; glb.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, -0.05, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new THREE.Vector3(S, S, S))); });
        near.count = 0; near.frustumCulled = false; near.name = 'cypressNear'; bendAll(near); scene.add(near); treeNear = { far: farTrees, near, pick: [], base, glb, spots: plan.cypress, last: new THREE.Vector3(1e9, 0, 1e9) };
      }
      for (const n of ['mesas']) { const o = scene.getObjectByName(n); if (o) { o.parent?.remove(o); (o as THREE.Mesh).geometry?.dispose(); } }
      scene.add(hills);
    } catch (e) { console.warn('saturn: the candy hill / tree GLBs could not be loaded, keeping the procedural ones', e); }
  };
  /** gentle drifting petals (a soft storybook detail, 1 draw): pastel dots that fall slowly round the camera */
  const PET_N = 70; const petalPos = new Float32Array(PET_N * 3), petalCol = new Float32Array(PET_N * 3), petalSeed: number[] = []; { const pr = rng(41); const pal = ['#f9c6d6', '#cfc8e8', '#ffe9a6', '#c4ebdd', '#ffffff']; for (let i = 0; i < PET_N; i++) { petalSeed.push(pr(), pr(), pr()); const c = new THREE.Color(pal[i % pal.length]); petalCol.set([c.r, c.g, c.b], i * 3); } }
  const petalGeo = new THREE.BufferGeometry(); petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3)); petalGeo.setAttribute('color', new THREE.BufferAttribute(petalCol, 3));
  const petals = new THREE.Points(petalGeo, new THREE.PointsMaterial({ size: 0.55, vertexColors: true, map: puffTexture(), transparent: true, opacity: 0.85, depthWrite: false, sizeAttenuation: true, fog: false })); petals.name = 'petals'; petals.frustumCulled = false; scene.add(petals);
  const updatePetals = (time: number, cx: number, cy: number, cz: number) => { for (let i = 0; i < PET_N; i++) { const [a, b, c] = [petalSeed[i * 3], petalSeed[i * 3 + 1], petalSeed[i * 3 + 2]]; const fall = (time * (0.35 + c * 0.3) + b * 20) % 20; petalPos[i * 3] = cx + (a - 0.5) * 70 + Math.sin(time * 0.4 + b * 20) * 1.6; petalPos[i * 3 + 1] = cy + 14 - fall; petalPos[i * 3 + 2] = cz + (b - 0.5) * 70 + Math.cos(time * 0.3 + a * 20) * 1.6; } petalGeo.attributes.position.needsUpdate = true; };
  /** the START MEADOW (saturnG1 goal painting): a winding record-groove path from the ramp foot to the camera, pastel record discs on it, and painted cut-out cards (saturnN1: bushes, flower clumps, gumdrop trees, lantern posts, signpost, dune tufts, pebbles, shells) along it. 1 path draw + 1 disc draw + 1 card draw, ~2k tris */
  { const z0 = BRIDGES.my.zFoot + 1, z1 = 70, xc = (z: number) => 2.6 * Math.sin((z - z0) * 0.14); const seg = 64, pos: number[] = [], colv: number[] = [], idx: number[] = []; const put = (x: number, z: number, hex: string) => { const c = new THREE.Color(hex); pos.push(x, 0.05, z); colv.push(c.r, c.g, c.b); };
    for (let k = 0; k <= seg; k++) { const z = z0 + ((z1 - z0) * k) / seg, cx = xc(z), w = 2.1; put(cx - w - 0.6, z, '#f3e2bd'); put(cx - w, z, '#a593b8'); put(cx, z, '#8f7fa6'); put(cx + w, z, '#a593b8'); put(cx + w + 0.6, z, '#f3e2bd'); if (k) for (let m = 0; m < 4; m++) { const a = (k - 1) * 5 + m, b = k * 5 + m; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(colv, 3)); pg.setIndex(idx); pg.computeVertexNormals(); const pm = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); pm.name = 'start-path'; pm.frustumCulled = false; bendAll(pm); scene.add(pm);
    const nd = 16, dg = new THREE.SphereGeometry(1, 18, 6).scale(1, 0.06, 1), dm = new THREE.InstancedMesh(dg, new THREE.MeshLambertMaterial({ color: 0xffffff }), nd), M = new THREE.Matrix4(), C = new THREE.Color(), pal = ['#f4b3c8', '#fbd77f', '#b9a4e8', '#a9d9c4', '#fff1ea']; for (let n = 0; n < nd; n++) { const z = z0 + 3 + n * 2.3, x = xc(z) + (n % 2 ? 0.7 : -0.7); M.compose(new THREE.Vector3(x, 0.09, z), new THREE.Quaternion(), new THREE.Vector3(0.7, 1, 0.7)); dm.setMatrixAt(n, M); dm.setColorAt(n, C.set(pal[n % pal.length])); } dm.frustumCulled = false; dm.name = 'steps'; bendAll(dm); scene.add(dm);
    { const n2 = 24, g2 = new THREE.PlaneGeometry(0.2, 1).rotateX(-Math.PI / 2), m2 = new THREE.InstancedMesh(g2, new THREE.MeshBasicMaterial({ color: 0xf3e2bd, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), n2); for (let n = 0; n < n2; n++) { const z = z0 + 1 + n * 1.6, dx = xc(z + 0.5) - xc(z - 0.5); M.compose(new THREE.Vector3(xc(z), 0.07, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.atan2(dx, 1), 0)), new THREE.Vector3(1, 1, 0.8)); m2.setMatrixAt(n, M); } m2.frustumCulled = false; m2.name = 'path-dashes'; bendAll(m2); scene.add(m2); }
    /* cut-out cards: rect = [x, y, w, h] in the atlas (fractions, y from the top); wh = world height */
    const R: [number, number, number, number][] = [[0.0625, 0.0381, 0.252, 0.2943], [0.3643, 0.0395, 0.2715, 0.2928], [0.6904, 0.0146, 0.2227, 0.3177], [0.1123, 0.3997, 0.167, 0.265], [0.4297, 0.3587, 0.1494, 0.306], [0.7432, 0.3734, 0.1729, 0.2914], [0.0645, 0.7072, 0.248, 0.2387], [0.3799, 0.7145, 0.2539, 0.2255], [0.7178, 0.694, 0.1875, 0.2474]];
    const WH = [1.7, 1.4, 5.6, 3.3, 2.7, 2.0, 1.3, 1.3, 0.9]; const cr = rng(33); const cards: { t: number; x: number; z: number; k: number }[] = [];
    const ok = (x: number, z: number) => !ALL_PLATES.some((p) => Math.hypot(x - p.cx, z - p.cz) < p.R + 0.4) && !(Math.abs(x) < 6 && z < BRIDGES.my.zFoot + 1) && Math.hypot(x - SEAT.x, z - SEAT.z) > 5;
    for (let z = z0 + 2.5, n = 0; z < 39; z += 9, n++) { const c = xc(z); for (const sd of [-1, 1]) { if (ok(c + sd * 3.9, z)) cards.push({ t: 4, x: c + sd * 3.9, z: z + sd * 0.6, k: 1 }); } }
    for (let z = z0 + 1; z < 39; z += 2.4) { const c = xc(z), sd = cr() < 0.5 ? -1 : 1, off = 3.6 + cr() * 2.6, t = [0, 1, 1, 0, 6, 7, 8, 5][Math.floor(cr() * 8)]; if (ok(c + sd * off, z)) cards.push({ t, x: c + sd * off, z, k: 0.8 + cr() * 0.5 }); }
    for (let z = z0 + 2; z < 39; z += 5) for (const sd of [-1, 1]) { const c = xc(z), off = 8 + cr() * 5, t = cr() < 0.6 ? 2 : 3; if (ok(c + sd * off, z)) cards.push({ t, x: c + sd * off, z: z + cr() * 2, k: 0.7 + cr() * 0.35 }); }
    for (let z = 13; z < 31; z += 1.8) for (const sd of [-1, 1]) { const off = 5.2 + cr() * 7, t = [0, 1, 1, 0, 2, 3, 0, 1][Math.floor(cr() * 8)], k = t === 2 || t === 3 ? 0.8 : 0.9 + cr() * 0.5; if (cr() < 0.7 && ok(sd * off, z)) cards.push({ t, x: sd * off, z, k }); }
    for (let z = 30; z < 41; z += 3.3) for (const sd of [-1, 1]) { const off = 6.5 + cr() * 3; if (ok(sd * off, z)) cards.push({ t: 7, x: sd * off, z, k: 1.9 + cr() * 0.8 }); }
    const tex = new THREE.TextureLoader().load(`${SATURN_BASE}/cards.webp`); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const qg = new THREE.PlaneGeometry(1, 1); const rect = new Float32Array(cards.length * 4); const cm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: tex }, uBend: BEND.uBend, uFocus: BEND.uFocus }, vertexShader: `uniform float uBend; uniform vec2 uFocus; attribute vec4 aRect; varying vec2 vUv; void main(){ vUv = aRect.xy + uv * aRect.zw; vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); vec2 bd = c.xz - uFocus; c.y -= uBend * dot(bd, bd); vec2 sc = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); vec3 r = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); vec3 w = c.xyz + r * position.x * sc.x + vec3(0.0, position.y + 0.5, 0.0) * sc.y; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`, fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); if (t.a < 0.45) discard; gl_FragColor = vec4(t.rgb * vec3(1.0, 0.975, 0.93), 1.0);
      #include <colorspace_fragment>
    }` }); const ci = new THREE.InstancedMesh(qg, cm, cards.length); cards.forEach((cd, n) => { const [rx, ry, rw, rh] = R[cd.t]; const h = WH[cd.t] * cd.k, wd = h * (rw * 1024) / (rh * 683); M.compose(new THREE.Vector3(cd.x, 0.12, cd.z), new THREE.Quaternion(), new THREE.Vector3(wd, h, 1)); ci.setMatrixAt(n, M); rect.set([rx, 1 - ry - rh, rw, rh], n * 4); }); qg.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4)); ci.frustumCulled = false; ci.name = 'start-cards'; scene.add(ci); }
  /** sand sprinkles (polish batch 6): ~260 tiny pastel capsules lying on the sand, 1 draw: the ground reads as sugared, not bare */
  { const sr = rng(57); const sg = new THREE.PlaneGeometry(0.44, 0.13); sg.rotateX(-Math.PI / 2); /* a flat rounded-rectangle sprinkle: 2 triangles */ const cols = ['#f4b3c8', '#fbd77f', '#b9a4e8', '#a9d9c4', '#9cc7ee', '#ffffff']; const N = 560; const sp = new THREE.InstancedMesh(sg, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), N); let n = 0; const mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), cc = new THREE.Color();
    while (n < N) { const a = sr() * Math.PI * 2, d = 10 + sr() * 62, cx0 = Math.cos(a) * d, cz0 = Math.sin(a) * d; if (ALL_PLATES.some((p) => Math.hypot(cx0 - p.cx, cz0 - p.cz) < p.R + 3) || nearBridge(cx0, cz0, 4)) continue; /* a clump of 7 in one pastel pair of colours */ const c1 = cols[Math.floor(sr() * cols.length)], c2 = cols[Math.floor(sr() * cols.length)]; for (let k = 0; k < 7 && n < N; k++) { const ox = (sr() - 0.5) * 3.2, oz = (sr() - 0.5) * 3.2; qq.setFromEuler(new THREE.Euler(0, sr() * 6.28, 0)); mm.compose(new THREE.Vector3(cx0 + ox, 0.02, cz0 + oz), qq, new THREE.Vector3(3.2, 3.2, 3.2)); sp.setMatrixAt(n, mm); cc.set(k % 2 ? c1 : c2); sp.setColorAt(n, cc); n++; } }
    sp.frustumCulled = false; sp.name = 'sprinkles'; bendAll(sp); scene.add(sp); }
  /** painted cloud puffs (saturnVQcloud1, white keyed to alpha, 3 x 2 atlas): 14 billboards drifting slowly round the sky, 1 draw */
  const CL_N = 14; const cloudSeed: number[] = []; { const cr = rng(83); for (let i = 0; i < CL_N; i++) cloudSeed.push(cr(), cr(), cr()); }
  const cloudTex = new THREE.TextureLoader().load(`${SATURN_BASE}/cloud-puffs.webp`); cloudTex.colorSpace = THREE.NoColorSpace;
  const cloudQ = new THREE.PlaneGeometry(1, 1); cloudQ.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: CL_N }, (_, i) => i % 6)), 1));
  const cloudMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: cloudTex }, uBend: BEND.uBend, uFocus: BEND.uFocus }, vertexShader: `uniform float uBend; uniform vec2 uFocus; attribute float aCell; varying vec2 vUv;
    void main(){ float col = mod(aCell, 3.0); float row = floor(aCell / 3.0); vUv = (vec2(col, 1.0 - row) + uv) / vec2(3.0, 2.0);
      vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); float s = length(instanceMatrix[0].xyz); vec4 mv = viewMatrix * c; mv.xy += position.xy * s; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb, t.a * 0.7);\n#include <colorspace_fragment>\n}` });
  const clouds = new THREE.InstancedMesh(cloudQ, cloudMat, CL_N); clouds.name = 'cloud-puffs'; clouds.frustumCulled = false; clouds.renderOrder = -1; scene.add(clouds);
  const cM = new THREE.Matrix4(), cQ = new THREE.Quaternion();
  /** the painted hill ring (saturnR9hills1): ONE alpha strip wrapped round a big open cylinder that follows the camera; when it loads the faceted 3D mountains are hidden (1 draw, 0 extra tris to speak of) */
  let hillRing: THREE.Mesh | null = null;
  new THREE.TextureLoader().load(`${SATURN_BASE}/hill-ring.webp`, (t) => { if (gone) { t.dispose(); return; } t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(8, 1); t.anisotropy = 4; const H = 190, R = 300; const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 64, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, depthWrite: false, fog: false })); m.name = 'hill-ring'; m.position.y = H / 2 - 116; m.userData.h = H; m.renderOrder = -5; m.frustumCulled = false; scene.add(m); hillRing = m; });
  const updateClouds = (time: number) => { for (let i = 0; i < CL_N; i++) { const a = cloudSeed[i * 3] * Math.PI * 2 + time * (0.004 + cloudSeed[i * 3 + 2] * 0.004), d = 150 + cloudSeed[i * 3 + 1] * 190, sc = 50 + cloudSeed[i * 3 + 2] * 50; cM.compose(new THREE.Vector3(Math.cos(a) * d, 38 + cloudSeed[i * 3 + 2] * 46, Math.sin(a) * d), cQ, new THREE.Vector3(sc, sc, 1)); clouds.setMatrixAt(i, cM); } clouds.instanceMatrix.needsUpdate = true; };
  const world: World = {
    setHouseStage(st) { gardenStage = Math.max(0, Math.min(8, Math.floor(st))); applyGarden(); },
    scene, sky, fog, plates, armPivot: rd.armPivot, laneBands, flags, house, locator, sun, hemi, useGlb, glb: () => glbState,
    update(time, cam, o) {
      { const atSeat = Math.hypot(cam.position.x - SEAT.x, cam.position.z - SEAT.z) < 16; /* showtime budget: the far hills / near tree GLBs are not needed from the sofa */ for (const n of ['mesas-tall', 'cypressNear', 'garden-kit']) { const o = scene.getObjectByName(n); if (o) o.visible = !atSeat; } } updateTrees(cam.position.x, cam.position.z); updatePetals(time, cam.position.x, cam.position.y, cam.position.z); updateClouds(time); updateSway(time); if (hillRing) { hillRing.position.x = cam.position.x; hillRing.position.z = cam.position.z; hillRing.position.y = (hillRing.userData.h as number) / 2 - 116 - 6.5 * Math.max(0, cam.position.y - 3); /* the high sky camera sees the fogged horizon ~12 deg below eye level: the ring base follows it */ for (const n of ['mesas', 'mesas-tall']) { const o = scene.getObjectByName(n); if (o) o.visible = false; } }
      { const sm = o.t * o.t * (3 - 2 * o.t); const m = rd.rampMat; m.opacity = 1 - 0.82 * sm; m.depthWrite = m.opacity > 0.99; }
      if (o.focus) { cullCottages(o.focus.x, o.focus.z, o.t > 0.5); cullBridges(o.focus.x, o.focus.z, o.t > 0.5); } updateSky(sky, cam); (house.userData.horn as THREE.Mesh).rotation.y = Math.sin(time * 0.5) * 0.04;
      laneBands.forEach((b, i) => { const u = i - 1; const k = o.onPlate ? Math.max(0, 1 - Math.abs(o.laneCur - u)) : 0; const mm = b.material as THREE.MeshBasicMaterial; mm.opacity += (0.2 * k - mm.opacity) * 0.2; b.visible = mm.opacity > 0.01; });
      updateFlags(cam.position, o.t <= 0.6);
    },
    setMood(m) { if (m === 'evening') { hemi.color.set(0xf3d2ff); sun.color.set(0xffb892); sun.intensity = 1.5; fog.color.set(0xe6b9b8); (sky.material as THREE.ShaderMaterial).uniforms.tint.value.set(1.0, 0.82, 0.86); (scene.background as THREE.Color).set(0xe6b9b8); } else { hemi.color.copy(base.hemi); sun.color.copy(base.sun); sun.intensity = 2.0; fog.color.set(0xf9dfc4); (sky.material as THREE.ShaderMaterial).uniforms.tint.value.set(1, 1, 1); (scene.background as THREE.Color).set(0xfae0b8); } },
    dispose() { gone = true; scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh || (o as THREE.Sprite).isSprite) { m.geometry?.dispose(); const mt = m.material as THREE.Material | THREE.Material[]; for (const x of Array.isArray(mt) ? mt : [mt]) { (x as THREE.MeshBasicMaterial).map?.dispose(); x.dispose(); } } }); },
  };
  return world;
}

/** which budget group a mesh belongs to (sky / ground / records / scatter / props / bridges / showtime / other), by name: used by the lab's per-group stats */
export const groupOf = (name: string): string => /^sky$/.test(name) ? 'sky' : /^dunes$/.test(name) ? 'ground' : /^plate/.test(name) ? 'records' : /^(mesas|cypress|bushes)$/.test(name) ? 'scatter' : /^(bridge|ramp)-/.test(name) ? 'bridges' : /^(tonearm|listening-seat|seat-|show-|ring-)/.test(name) ? 'showtime' : /^(pennants|posts|flag)/.test(name) ? 'rim' : /house|cottage|prop|glb/i.test(name) ? 'props' : 'other';
