import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Building blocks of My Uranus: the Tripo models normalised for the world (front = +z, feet on y = 0, centred on the balloon), and small code meshes (rope, post, brass ball, ring) that take their look from the PAINTED bands of uranusR1
 * (public/uranus-balloon/bands.webp, 6 rows: 4 ring cloths, wood, rope). Every geometry has position, uv (top-left origin, flipY = false), `aTint` (a baked soft shade / brass colour) and `aKind` (0 plain, 1 patchwork cloth, 2 ring cloth).
 */
export type Model = { geo: THREE.BufferGeometry; map: THREE.Texture | null; size: THREE.Vector3; tris: number };
const loader = new GLTFLoader(); const cache = new Map<string, Promise<THREE.Mesh | null>>();
const meshOf = (url: string): Promise<THREE.Mesh | null> => { let p = cache.get(url); if (!p) { p = loader.loadAsync(url).then((g) => { let m: THREE.Mesh | null = null; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { const x = o as THREE.Mesh; if (x.isMesh && !m) m = x; }); return m; }).catch(() => { cache.delete(url); return null; }); cache.set(url, p); } return p; };
const count = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const fill = (n: number, v: number, k: number) => new THREE.BufferAttribute(new Float32Array(n * k).fill(v), k);
/** `height` = world height; centred on the vertices above `mid` (fraction of the height), so steps, vines and pots do not move the middle. `like` = take the placement of another model (the far copy of the same one) */
export async function loadModel(url: string, height: number, mid = 0.5, like?: string): Promise<Model | null> {
  const [m, ref] = await Promise.all([meshOf(url), like ? meshOf(like) : null]); if (!m) return null; const turn = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  const src = (x: THREE.Mesh) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', x.geometry.attributes.position.clone()); g.setAttribute('uv', x.geometry.attributes.uv.clone()); if (x.geometry.index) g.setIndex(x.geometry.index.clone()); g.applyMatrix4(x.matrixWorld); g.applyMatrix4(turn); return g; };
  const geo = src(m), r = ref ? src(ref) : geo; r.computeBoundingBox(); const b = r.boundingBox!, h = b.max.y - b.min.y, p = r.attributes.position; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > b.min.y + h * mid) { x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i)); z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); }
  const s = height / h; geo.translate(-(x0 + x1) / 2, -b.min.y, -(z0 + z1) / 2); geo.scale(s, s, s); geo.computeBoundingBox(); const size = geo.boundingBox!.getSize(new THREE.Vector3()); const n = geo.attributes.position.count;
  geo.setAttribute('aTint', fill(n, 1, 3)); geo.setAttribute('aKind', fill(n, 0, 1)); const map = (m.material as THREE.MeshStandardMaterial).map ?? null; if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; } return { geo, map, size, tris: count(geo) };
}

export const ROW = { wood: 4, rope: 5 } as const;
/** v of a band: t = 0 top edge .. 1 bottom edge of the row */
export const bandV = (row: number, t: number): number => (row + 0.03 + Math.max(0, Math.min(1, t)) * 0.94) / 6;
const PLAIN: readonly [number, number] = [0.5, bandV(0, 0.5)]; // a cream texel: tinted to brass, flag cloth ...
const SUN = new THREE.Vector3(-0.4, 0.8, 0.45).normalize();
/** finish a code mesh: normals -> a soft baked shade times `tint` */
export function finish(g: THREE.BufferGeometry, tint = '#ffffff', kind = 0, gain = 1): THREE.BufferGeometry {
  if (!g.attributes.normal) g.computeVertexNormals(); const n = g.attributes.position.count, c = new THREE.Color(tint), a = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const s = gain * (0.84 + 0.3 * Math.max(0, v.fromBufferAttribute(g.attributes.normal as THREE.BufferAttribute, i).dot(SUN))); a[i * 3] = c.r * s; a[i * 3 + 1] = c.g * s; a[i * 3 + 2] = c.b * s; }
  g.setAttribute('aTint', new THREE.BufferAttribute(a, 3)); g.setAttribute('aKind', fill(n, kind, 1)); g.deleteAttribute('normal'); return g;
}
export const BRASS = '#e6c084';
export const ball = (r: number, x: number, y: number, z: number, tint = BRASS, seg = 8): THREE.BufferGeometry => { const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)); g.translate(x, y, z); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, PLAIN[0], PLAIN[1]); const o = finish(g, tint), t = o.attributes.aTint, p = o.attributes.position; for (let i = 0; i < t.count; i++) { const hx = (p.getX(i) - x) / r + 0.35, hy = (p.getY(i) - y) / r - 0.55, hz = (p.getZ(i) - z) / r - 0.7, k = Math.max(0, 1 - Math.hypot(hx, hy, hz) * 1.5) * 0.5 - Math.max(0, -(p.getY(i) - y) / r) * 0.16; t.setXYZ(i, t.getX(i) * (1 + k), t.getY(i) * (1 + k), t.getZ(i) * (1 + k * 1.3)); } return o; }; // brass: a painted highlight and a darker belly
/** a round wooden post, its foot at y */
export const post = (r: number, h: number, x: number, y: number, z: number, seg = 8): THREE.BufferGeometry => { const g = new THREE.CylinderGeometry(r * 0.94, r, h, seg, 1); g.translate(x, y + h / 2, z); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.24 + 0.1, bandV(ROW.wood, 0.05 + uv.getX(i) * 0.9)); return finish(g, '#e6cdb4'); };
/** a twisted tan rope along points: each piece shows one painted strand (the middle of a rope row, no dark gaps), the twist is as long as the rope is thick. Every piece starts at u = 0, so it also works inside an atlas */
export function rope(pts: readonly THREE.Vector3[], r: number, sides = 5): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = []; const t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(); const ring = (i: number, u: number) => { t.copy(pts[Math.min(i + 1, pts.length - 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); a.set(0, 0, 1); if (Math.abs(t.z) > 0.9) a.set(1, 0, 0); b.crossVectors(t, a).normalize(); a.crossVectors(b, t).normalize(); const p = pts[i]; for (let k = 0; k <= sides; k++) { const q = (k / sides) * Math.PI * 2; d.copy(a).multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q)); pos.push(p.x + d.x * r, p.y + d.y * r, p.z + d.z * r); nor.push(d.x, d.y, d.z); uv.push(u, bandV(ROW.rope, 0.5 + 0.1 * Math.sin(q))); } };
  const n = sides + 1; for (let i = 0; i + 1 < pts.length; i++) { const o = pos.length / 3, L = pts[i].distanceTo(pts[i + 1]); ring(i, 0.01); ring(i + 1, Math.min(0.98, 0.01 + (L / (r * 2.6)) / 24)); for (let k = 0; k < sides; k++) { const j = o + k; idx.push(j, j + 1, j + n, j + 1, j + n + 1, j + n); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return finish(g, '#fbeee0', 0, 1.18);
}
/** points of a rope hanging between two points */
export const sag = (a: THREE.Vector3, b: THREE.Vector3, drop: number, n = 6): THREE.Vector3[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return a.clone().lerp(b, t).add(new THREE.Vector3(0, -drop * 4 * t * (1 - t), 0)); });
/** the planet ring of an oshi balloon: a flat cloth ring (inner edge = top of band row 0; the shader moves it to the instance's ring row) with a rim; the strip repeats 4 times round */
export function ring(rIn: number, rOut: number, h: number, seg: number): THREE.BufferGeometry {
  const P: [number, number, number][] = [[rIn, 0.3 * h, 0.02], [rIn + (rOut - rIn) * 0.3, 0.5 * h, 0.3], [rOut - h * 0.3, 0.5 * h, 0.96], [rOut - h * 0.25, 0.48 * h, 0.64], [rOut, 0, 0.6], [rOut - h * 0.25, -0.48 * h, 0.64], [rOut - h * 0.3, -0.5 * h, 0.96], [rIn + (rOut - rIn) * 0.3, -0.5 * h, 0.3], [rIn, -0.3 * h, 0.02]]; const pos: number[] = [], uv: number[] = [], idx: number[] = []; const per = seg / 4, n = P.length; let o = 0;
  for (let i = 0; i < seg; i++) for (let k = 0; k + 1 < n; k++) { for (const [ii, kk] of [[i, k], [i, k + 1], [i + 1, k], [i + 1, k + 1]]) { const a = (ii / seg) * Math.PI * 2, [r, y, v] = P[kk]; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); uv.push((((i % per) + ii - i) / per) * 0.98 + 0.01, bandV(0, v)); } idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); o += 4; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); if (g.attributes.normal.getY(1) < 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } g.computeVertexNormals(); } return finish(g, '#ffffff', 2);
}
export const merge = (p: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(p.map((g) => { if (g.index) return g; const q = g.clone(); q.setIndex([...Array(g.attributes.position.count).keys()]); return q; }), false)!;
/** map a uv of the whole picture into a cell of an atlas */
export const intoCell = (g: THREE.BufferGeometry, x: number, y: number, w: number, h: number): THREE.BufferGeometry => { const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, x + uv.getX(i) * w, y + uv.getY(i) * h); return g; };
/** image-to-3D washes the painting out a little: bring back its depth (darker wood and seams, sage leaves instead of bright green) */
const GRADE = 'vec3 gc = pow(diffuseColor.rgb, vec3(1.13)) * 1.03; float gl = dot(gc, vec3(0.3, 0.59, 0.11)); gc = mix(vec3(gl), gc, 1.05); float warm = clamp((gc.g - gc.b) * 5.0 - 0.25, 0.0, 1.0) * (1.0 - smoothstep(0.3, 0.55, gl)); gc = mix(gc, vec3(gl) * vec3(1.28, 0.95, 0.68), warm * 0.55); float leaf = clamp((gc.g - max(gc.r, gc.b)) * 9.0, 0.0, 1.0); gc = mix(gc, vec3(gl) * vec3(0.95, 1.08, 0.72), leaf * 0.6); diffuseColor.rgb = clamp(gc, 0.0, 1.0);';
/** unlit painted material with the baked tint (the painted look needs no lamp) */
export function paintMat(map: THREE.Texture | null, extra: { frag?: string; vert?: string; head?: string; uniforms?: Record<string, { value: unknown }>; side?: THREE.Side; grade?: boolean } = {}): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ map, side: extra.side ?? THREE.FrontSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, extra.uniforms ?? {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aTint;\nattribute float aKind;\nvarying vec3 vTint;\nvarying float vKind;\n${extra.head ?? ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvTint = aTint; vKind = aKind;\n${extra.vert ?? ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTint;\nvarying float vKind;\n${(extra.head ?? '').replace(/attribute[^;]*;/g, '')}`).replace('#include <map_fragment>', `#include <map_fragment>\n${extra.frag ?? ''}\n${extra.grade ? GRADE : ''}\ndiffuseColor.rgb *= vTint;`);
  }; return m;
}
/**
 * The round planet: y drops by K * (SIDE * dx^2 + dz^2) from the focus. SIDE > 1 rounds the ground more to the left and right, so that on a narrow phone picture the planet's edge falls away on both sides of My Balloon as in the goal painting (the camera never
 * turns, so the planet simply looks like a ball). Same uniforms idea as components/meadow/look.ts `bend`, but this world's own (isotropic K cannot show an edge in a picture that is 15 units wide).
 */
export const PLANET = { k: { value: 0.0103 }, focus: { value: new THREE.Vector2() } }; export const SIDE = 2.3;
export const planetDrop = (dx: number, dz: number): number => -PLANET.k.value * (SIDE * dx * dx + dz * dz);
/** where a ray meets the round ground (a few fixed-point steps), null above the edge */
export function rayOnPlanet(o: THREE.Vector3, d: THREE.Vector3): { x: number; z: number } | null { if (d.y > -1e-5) return null; const f = PLANET.focus.value; let y = 0, x = 0, z = 0, t = 0; for (let i = 0; i < 14; i++) { const n = (y - o.y) / d.y; t = i ? t + (n - t) * 0.6 : n; if (t <= 0 || t > 200) return null; x = o.x + d.x * t; z = o.z + d.z * t; y = planetDrop(x - f.x, z - f.y); } return Math.abs(o.y + d.y * t - y) < 1.5 ? { x, z } : null; }
const HEAD = 'uniform float uBend;\nuniform vec2 uFocus;\n', DROP = (v: string) => `uBend * dot(${v} * vec2(${SIDE.toFixed(2)}, 1.0), ${v})`;
export function curve<M extends THREE.Material>(m: M, key: string): M {
  const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); sh.uniforms.uBend = PLANET.k; sh.uniforms.uFocus = PLANET.focus; sh.vertexShader = HEAD + sh.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 bw = modelMatrix * mvPosition; vec2 bd = bw.xz - uFocus; bw.y -= ${DROP('bd')}; mvPosition = viewMatrix * bw; gl_Position = projectionMatrix * mvPosition;`); };
  m.customProgramCacheKey = () => 'planet' + key; return m;
}
/**
 * The sphere bend for a BUILDING: its foot follows the ground vertex by vertex, from `h` world units up it moves as one piece (the drop of its own origin, `dz` in front of it). Per-vertex bending would sink the far half of a tall wide building behind its near half.
 */
export function bendRigid<M extends THREE.Material>(m: M, key: string, h: number, dz = 0): M {
  const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); sh.uniforms.uBend = PLANET.k; sh.uniforms.uFocus = PLANET.focus;
    sh.vertexShader = HEAD + sh.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = vec4(transformed, 1.0); vec4 o0 = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition; o0 = instanceMatrix * o0;
#endif
vec4 bw = modelMatrix * mvPosition; o0 = modelMatrix * o0; vec2 bd = bw.xz - uFocus, od = o0.xz + vec2(0.0, ${dz.toFixed(2)}) - uFocus; float up = ${h > 0 ? `smoothstep(0.0, ${h.toFixed(1)} * length(modelMatrix[1].xyz), bw.y - o0.y)` : '1.0'};
bw.y -= mix(${DROP('bd')}, ${DROP('od')}, up); mvPosition = viewMatrix * bw; gl_Position = projectionMatrix * mvPosition;`); };
  m.customProgramCacheKey = () => 'rigid' + key; return m;
}
export const texture = (url: string, o: { repeat?: THREE.Wrapping; flipY?: boolean; aniso?: number } = {}): THREE.Texture => { const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; t.flipY = o.flipY ?? false; if (o.repeat) t.wrapS = t.wrapT = o.repeat; t.anisotropy = o.aniso ?? 4; return t; };
