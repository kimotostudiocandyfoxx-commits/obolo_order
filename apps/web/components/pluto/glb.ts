import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js';
import type { OshiBase } from '@/lib/pluto/config';

/**
 * The Tripo models of the chosen Pluto design (public/pluto/*.glb, made from plutoZ1 / Z2-Z5 by plutoT1 / T2-T5): each is ONE textured mesh (about 3k tris).
 * `loadPlutoGlb` returns the geometry + texture normalised for the world: origin at the ground centre of the footprint, +z = the front (the door), size in world units.
 * Materials are unlit (the painted look, like the painted ground). The 4 oshi bases are drawn as tinted InstancedMeshes (2 hosts each).
 */
export type GlbKind = 'library' | OshiBase;
/** target heights (world units) and the yaw that turns the model's front to +z; first guesses, measure on the stills (`?glbyaw=library:1.57,base1:3.14` overrides for QA) */
export const GLB_SPEC: Record<GlbKind, { url: string; height: number; yaw: number }> = {
  library: { url: '/pluto/library.glb', height: 15, yaw: -Math.PI / 2 },
  base1: { url: '/pluto/base1.glb', height: 5.2, yaw: -Math.PI / 2 },
  base2: { url: '/pluto/base2.glb', height: 5.2, yaw: -Math.PI / 2 },
  base3: { url: '/pluto/base3.glb', height: 5.2, yaw: -Math.PI / 2 },
  base4: { url: '/pluto/base4.glb', height: 5.2, yaw: -Math.PI / 2 },
};
/** the library model's flag pole is a broken brown arrow with a flat slab: everything above this fraction of its height is cut away and world.ts stands a clean pole, ball and flag there */
export const LIBRARY_CUT = 0.886;
export type PlutoGlb = { geometry: THREE.BufferGeometry; map: THREE.Texture; size: THREE.Vector3; tris: number; /** y of the cut (library only) */ apex?: number };
const cache = new Map<GlbKind, Promise<PlutoGlb | null>>();
/** resolves null when the file is missing or broken twice */
export function loadPlutoGlb(kind: GlbKind): Promise<PlutoGlb | null> {
  const hit = cache.get(kind); if (hit) return hit;
  const spec = { ...GLB_SPEC[kind] };
  if (typeof window !== 'undefined') { for (const part of (new URLSearchParams(window.location.search).get('glbyaw') ?? '').split(',')) { const [k, v] = part.split(':'); if (k === kind && Number.isFinite(Number(v))) spec.yaw = Number(v); } }
  const p = new Promise<PlutoGlb | null>((resolve) => {
    const get = (again: boolean) => new GLTFLoader().load(spec.url, (gltf) => {
      let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !mesh) mesh = m; });
      if (!mesh) { resolve(null); return; }
      const m = mesh as THREE.Mesh; const g = m.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(spec.yaw));
      g.computeBoundingBox(); const b = g.boundingBox!; const s = spec.height / (b.max.y - b.min.y);
      g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(s, s, s); g.computeBoundingBox();
      let apex: number | undefined; if (kind === 'library') { apex = g.boundingBox!.max.y * LIBRARY_CUT; const pos = g.attributes.position, idx = g.index ? Array.from(g.index.array) : Array.from({ length: pos.count }, (_, i) => i), keep: number[] = []; /* what is left of the model's own flag cloth: a thin fin over the right side of the snow */ const H = g.boundingBox!.max.y, fin = (k: number) => pos.getY(k) > 0.832 * H && pos.getX(k) > 0.155 * H && pos.getZ(k) < -0.05 * H; for (let i = 0; i + 2 < idx.length; i += 3) if (!fin(idx[i]) && !fin(idx[i + 1]) && !fin(idx[i + 2]) && pos.getY(idx[i]) <= apex && pos.getY(idx[i + 1]) <= apex && pos.getY(idx[i + 2]) <= apex) keep.push(idx[i], idx[i + 1], idx[i + 2]); g.setIndex(keep); keepLargestPiece(g); }
      if (kind === 'library') { subdivideTop(g, 0.6); smoothTop(g, 0.58, 5, 0.5); }
      const mat = m.material as THREE.MeshStandardMaterial; const map = mat.map ?? new THREE.Texture(); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
      const size = new THREE.Vector3(); g.boundingBox!.getSize(size);
      resolve({ geometry: g, map, size, apex, tris: (g.index ? g.index.count : g.attributes.position.count) / 3 });
    }, undefined, () => (again ? get(false) : resolve(null)));
    get(true);
  });
  cache.set(kind, p); return p;
}
/** drop every triangle that is not part of the biggest connected piece (vertices at one position count as one): what the cut leaves of the old flag floats free as thin shards */
function keepLargestPiece(g: THREE.BufferGeometry): void {
  const pos = g.attributes.position, idx = Array.from(g.index!.array), key = (i: number) => Math.round(pos.getX(i) * 1e4) + ',' + Math.round(pos.getY(i) * 1e4) + ',' + Math.round(pos.getZ(i) * 1e4);
  const id = new Map<string, number>(), gv = (i: number): number => { const k = key(i); let v = id.get(k); if (v === undefined) { v = id.size; id.set(k, v); } return v; };
  const tv: number[] = []; for (let t = 0; t + 2 < idx.length; t += 3) { const a = gv(idx[t]), b = gv(idx[t + 1]), c = gv(idx[t + 2]); tv.push(a, b, c); }
  // pieces that touch in a single point only are still separate pieces: join triangles by shared EDGES
  const nt = tv.length / 3, tp = Array.from({ length: nt }, (_, i) => i), tf = (a: number): number => { while (tp[a] !== a) { tp[a] = tp[tp[a]]; a = tp[a]; } return a; }, edge = new Map<number, number>();
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) { const a = tv[t * 3 + e], b = tv[t * 3 + ((e + 1) % 3)], k = Math.min(a, b) * 4194304 + Math.max(a, b), o = edge.get(k); if (o === undefined) edge.set(k, t); else tp[tf(t)] = tf(o); }
  const size = new Map<number, number>(); for (let t = 0; t < nt; t++) size.set(tf(t), (size.get(tf(t)) ?? 0) + 1); let best = -1, bs = 0; size.forEach((v, k) => { if (v > bs) { bs = v; best = k; } });
  // the big piece stays, and every other piece that does not reach up to the cap (stairs, balcony)
  const top = new Map<number, number>(); for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) top.set(tf(t), Math.max(top.get(tf(t)) ?? 0, pos.getY(idx[t * 3 + e])));
  g.computeBoundingBox(); const hi = g.boundingBox!.max.y * 0.72, keep: number[] = []; for (let t = 0; t < nt; t++) if (tf(t) === best || top.get(tf(t))! < hi) keep.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]); g.setIndex(keep);
}
/** one midpoint subdivision (each triangle into four; position + uv) of the triangles whose three corners are above `from` of the model's height, so the smoothing below has vertices to round the cap with */
function subdivideTop(g: THREE.BufferGeometry, from: number): void {
  const pos = g.attributes.position, uv = g.attributes.uv, n = pos.count, idx = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
  g.computeBoundingBox(); const ys = g.boundingBox!.min.y + (g.boundingBox!.max.y - g.boundingBox!.min.y) * from;
  const P: number[] = Array.from(pos.array), U: number[] = uv ? Array.from(uv.array) : [], out: number[] = [], mid = new Map<number, number>(); let count = n;
  const mp = (a: number, b: number): number => { const k = Math.min(a, b) * 4194304 + Math.max(a, b); let v = mid.get(k); if (v === undefined) { v = count++; mid.set(k, v); P.push((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2); if (uv) U.push((U[a * 2] + U[b * 2]) / 2, (U[a * 2 + 1] + U[b * 2 + 1]) / 2); } return v; };
  for (let t = 0; t + 2 < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    // an edge is split when BOTH its ends are above the line, so the two triangles that share it always agree (no cracks at the lower border)
    const up = [a, b, c].map((i) => pos.getY(i) >= ys);
    if (up[0] && up[1] && up[2]) { const ab = mp(a, b), bc = mp(b, c), ca = mp(c, a); out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
    else if (up[0] && up[1]) { const m = mp(a, b); out.push(a, m, c, m, b, c); } else if (up[1] && up[2]) { const m = mp(b, c); out.push(b, m, a, m, c, a); } else if (up[2] && up[0]) { const m = mp(c, a); out.push(c, m, b, m, a, b); } else out.push(a, b, c); }
  g.deleteAttribute('normal'); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(U), 2)); g.setIndex(out); g.computeBoundingBox();
}
/** Laplacian smoothing of the upper part of a model (above `from` of its height): the Tripo cap has a faceted silhouette against the sky; vertices at the same position (UV seams) move together so nothing cracks */
function smoothTop(g: THREE.BufferGeometry, from: number, iters = 4, lam = 0.5): void {
  const pos = g.attributes.position, n = pos.count, idx = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
  g.computeBoundingBox(); const y0 = g.boundingBox!.min.y, y1 = g.boundingBox!.max.y, ys = y0 + (y1 - y0) * from;
  const key = (i: number) => Math.round(pos.getX(i) * 1e4) + ',' + Math.round(pos.getY(i) * 1e4) + ',' + Math.round(pos.getZ(i) * 1e4);
  const group = new Map<string, number>(), gid = new Int32Array(n); let ng = 0; for (let i = 0; i < n; i++) { const k = key(i); let v = group.get(k); if (v === undefined) { v = ng++; group.set(k, v); } gid[i] = v; }
  const nb: Set<number>[] = Array.from({ length: ng }, () => new Set()); for (let t = 0; t + 2 < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = gid[idx[t + e]], b = gid[idx[t + (e + 1) % 3]]; nb[a].add(b); nb[b].add(a); }
  const px = new Float32Array(ng), py = new Float32Array(ng), pz = new Float32Array(ng); for (let i = 0; i < n; i++) { px[gid[i]] = pos.getX(i); py[gid[i]] = pos.getY(i); pz[gid[i]] = pos.getZ(i); }
  for (let it = 0; it < iters; it++) { const nx = px.slice(), ny = py.slice(), nz = pz.slice(); for (let v = 0; v < ng; v++) { if (py[v] < ys || !nb[v].size) continue; let sx = 0, sy = 0, sz = 0; nb[v].forEach((u) => { sx += px[u]; sy += py[u]; sz += pz[u]; }); const c = nb[v].size; nx[v] = px[v] + (sx / c - px[v]) * lam; ny[v] = py[v] + (sy / c - py[v]) * lam; nz[v] = pz[v] + (sz / c - pz[v]) * lam; } px.set(nx); py.set(ny); pz.set(nz); }
  for (let i = 0; i < n; i++) pos.setXYZ(i, px[gid[i]], py[gid[i]], pz[gid[i]]); pos.needsUpdate = true; g.computeBoundingBox();
}
export const glbMaterial = (map: THREE.Texture): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ map });

/** an InstancedMesh of one GLB whose pale pixels (low saturation, high luma: the cap's snow-free cream, plaster) take a per-instance tint */
export type TintedSet = { mesh: THREE.InstancedMesh; fill(items: readonly { x: number; y: number; z: number; yaw: number; tint: string | null; scale?: number; /** 1 = solid; less = one sees through it */ alpha?: number }[]): void; dispose(): void };
export function tintedSet(glb: PlutoGlb, capacity: number, name: string): TintedSet {
  const mat = new THREE.MeshBasicMaterial({ map: glb.map }), geo = new THREE.BufferGeometry(); geo.index = glb.geometry.index; for (const k of Object.keys(glb.geometry.attributes)) geo.setAttribute(k, glb.geometry.attributes[k]); const alpha = new THREE.InstancedBufferAttribute(new Float32Array(capacity).fill(1), 1); geo.setAttribute('aOn', alpha);
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOn;\nvarying float vOn;\nvarying vec3 vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = instanceColor; vOn = aOn;');
    // the Tripo texture is muted and one atlas (no cap mask): a SOFT pastel cast of the genre colour over everything except snow (bright) and brown wood (warm, very red); the more saturated a pixel, the more tint (roofs, leaves)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOn;\nvarying vec3 vTint;').replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.a *= vOn;
      { float lu = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); float mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float sat = (mx - mn) / max(mx, 0.001); float warm = smoothstep(0.7, 0.8, (diffuseColor.r - diffuseColor.b) / max(diffuseColor.r, 0.001)); float cap = (0.25 + 0.55 * smoothstep(0.18, 0.42, sat)) * (1.0 - warm) * (1.0 - smoothstep(0.72, 0.92, lu));
        vec3 tn = vTint / max(dot(vTint, vec3(0.299, 0.587, 0.114)), 0.05); vec3 tinted = min(tn * lu * 1.05, vec3(1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, tinted, cap * 0.85); }`);
  };
  const im = new THREE.InstancedMesh(geo, mat, capacity); im.name = name; im.frustumCulled = false; im.count = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), p = new THREE.Vector3(), sc = new THREE.Vector3(); const white = new THREE.Color('#ffffff');
  for (let i = 0; i < capacity; i++) im.setColorAt(i, white);
  return {
    mesh: im,
    fill(items) {
      const n = Math.min(capacity, items.length), clear = items.some((i) => (i.alpha ?? 1) < 1); if (mat.transparent !== clear) { mat.transparent = clear; mat.needsUpdate = true; }
      for (let i = 0; i < n; i++) { const a = items[i]; q.setFromEuler(e.set(0, a.yaw, 0)); const k = a.scale ?? 1; m.compose(p.set(a.x, a.y, a.z), q, sc.set(k, k, k)); im.setMatrixAt(i, m); im.setColorAt(i, a.tint ? c.set(a.tint).lerp(white, 0.72) : white); alpha.setX(i, a.alpha ?? 1); }
      alpha.needsUpdate = true; im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    },
    dispose() { mat.dispose(); },
  };
}

/** a LOD copy of a model (same texture) reduced to about `tris` triangles with the SimplifyModifier (position + uv kept): the far oshi bases use it (1k beyond LOD_NEAR units) */
export const LOD_NEAR = 30, LOD_TRIS = 1000;
export function simplifiedGlb(glb: PlutoGlb, tris = LOD_TRIS): PlutoGlb {
  const src = glb.geometry; const have = src.index ? src.index.count / 3 : src.attributes.position.count / 3; if (have <= tris) return glb;
  const welded = mergeVertices(src.clone().deleteAttribute('normal'), 1e-4); const verts = welded.attributes.position.count; const keep = Math.max(24, Math.round(verts * (tris / have)));
  const g = new SimplifyModifier().modify(welded, Math.max(0, verts - keep)); g.computeVertexNormals(); g.computeBoundingBox();
  const n = g.index ? g.index.count / 3 : g.attributes.position.count / 3; return { geometry: g, map: glb.map, size: glb.size, tris: n };
}
