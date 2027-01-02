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
/** My Library shows the GLB from this growth stage up (below it the procedural seed / stem kit grows; the GLB already carries the stair, annex and flag) */
export const GLB_FROM = { library: 4 } as const;
export const glbOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('glb') !== '0';
/** the library model's flag pole is a broken brown arrow with a flat slab: everything above this fraction of its height is cut away and world.ts stands a clean pole, ball and flag there */
export const LIBRARY_CUT = 0.886;
export type PlutoGlb = { geometry: THREE.BufferGeometry; map: THREE.Texture; size: THREE.Vector3; tris: number; /** y of the cut (library only) */ apex?: number };
const cache = new Map<GlbKind, Promise<PlutoGlb | null>>();
/** resolves null when the file is missing or broken (the procedural stand-in stays) */
export function loadPlutoGlb(kind: GlbKind): Promise<PlutoGlb | null> {
  const hit = cache.get(kind); if (hit) return hit;
  const spec = { ...GLB_SPEC[kind] };
  if (typeof window !== 'undefined') { for (const part of (new URLSearchParams(window.location.search).get('glbyaw') ?? '').split(',')) { const [k, v] = part.split(':'); if (k === kind && Number.isFinite(Number(v))) spec.yaw = Number(v); } }
  const p = new Promise<PlutoGlb | null>((resolve) => {
    new GLTFLoader().load(spec.url, (gltf) => {
      let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !mesh) mesh = m; });
      if (!mesh) { resolve(null); return; }
      const m = mesh as THREE.Mesh; const g = m.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(spec.yaw));
      g.computeBoundingBox(); const b = g.boundingBox!; const s = spec.height / (b.max.y - b.min.y);
      g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(s, s, s); g.computeBoundingBox();
      let apex: number | undefined; if (kind === 'library') { apex = g.boundingBox!.max.y * LIBRARY_CUT; const pos = g.attributes.position, idx = g.index ? Array.from(g.index.array) : Array.from({ length: pos.count }, (_, i) => i), keep: number[] = []; for (let i = 0; i + 2 < idx.length; i += 3) if (pos.getY(idx[i]) <= apex && pos.getY(idx[i + 1]) <= apex && pos.getY(idx[i + 2]) <= apex) keep.push(idx[i], idx[i + 1], idx[i + 2]); g.setIndex(keep); keepLargestPiece(g); }
      if (kind === 'library') { subdivideTop(g, 0.6); smoothTop(g, 0.58, 5, 0.5); }
      const mat = m.material as THREE.MeshStandardMaterial; const map = mat.map ?? new THREE.Texture(); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
      const size = new THREE.Vector3(); g.boundingBox!.getSize(size);
      resolve({ geometry: g, map, size, apex, tris: (g.index ? g.index.count : g.attributes.position.count) / 3 });
    }, undefined, () => resolve(null));
  });
  cache.set(kind, p); return p;
}
/** drop every triangle that is not part of the biggest connected piece (vertices at one position count as one): what the cut leaves of the old flag floats free as thin shards */
function keepLargestPiece(g: THREE.BufferGeometry): void {
  const pos = g.attributes.position, idx = Array.from(g.index!.array), key = (i: number) => Math.round(pos.getX(i) * 1e4) + ',' + Math.round(pos.getY(i) * 1e4) + ',' + Math.round(pos.getZ(i) * 1e4);
  const id = new Map<string, number>(), par: number[] = [], gv = (i: number): number => { const k = key(i); let v = id.get(k); if (v === undefined) { v = par.length; id.set(k, v); par.push(v); } return v; };
  const find = (a: number): number => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const tv: number[] = []; for (let t = 0; t + 2 < idx.length; t += 3) { const a = gv(idx[t]), b = gv(idx[t + 1]), c = gv(idx[t + 2]); tv.push(a); par[find(a)] = find(b); par[find(b)] = find(c); }
  const size = new Map<number, number>(); tv.forEach((a) => { const r = find(a); size.set(r, (size.get(r) ?? 0) + 1); }); let best = -1, bs = 0; size.forEach((v, k) => { if (v > bs) { bs = v; best = k; } });
  const keep: number[] = []; for (let t = 0; t < tv.length; t++) if (find(tv[t]) === best) keep.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]); g.setIndex(keep);
}
/** one midpoint subdivision (each triangle into four; position + uv) of the triangles whose three corners are above `from` of the model's height, so the smoothing below has vertices to round the cap with */
function subdivideTop(g: THREE.BufferGeometry, from: number): void {
  const pos = g.attributes.position, uv = g.attributes.uv, n = pos.count, idx = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
  g.computeBoundingBox(); const ys = g.boundingBox!.min.y + (g.boundingBox!.max.y - g.boundingBox!.min.y) * from;
  const P: number[] = Array.from(pos.array), U: number[] = uv ? Array.from(uv.array) : [], out: number[] = [], mid = new Map<number, number>(); let count = n;
  const mp = (a: number, b: number): number => { const k = Math.min(a, b) * 4194304 + Math.max(a, b); let v = mid.get(k); if (v === undefined) { v = count++; mid.set(k, v); P.push((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2); if (uv) U.push((U[a * 2] + U[b * 2]) / 2, (U[a * 2 + 1] + U[b * 2 + 1]) / 2); } return v; };
  for (let t = 0; t + 2 < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (pos.getY(a) >= ys && pos.getY(b) >= ys && pos.getY(c) >= ys) { const ab = mp(a, b), bc = mp(b, c), ca = mp(c, a); out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); } else out.push(a, b, c); }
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
export type TintedSet = { mesh: THREE.InstancedMesh; fill(items: readonly { x: number; y: number; z: number; yaw: number; tint: string | null; scale?: number }[]): void; dispose(): void };
export function tintedSet(glb: PlutoGlb, capacity: number, name: string): TintedSet {
  const mat = new THREE.MeshBasicMaterial({ map: glb.map });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = instanceColor;');
    // the Tripo texture is muted and one atlas (no cap mask): a SOFT pastel cast of the genre colour over everything except snow (bright) and brown wood (warm, very red); the more saturated a pixel, the more tint (roofs, leaves)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <map_fragment>', `#include <map_fragment>
      { float lu = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); float mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float sat = (mx - mn) / max(mx, 0.001); float warm = smoothstep(0.7, 0.8, (diffuseColor.r - diffuseColor.b) / max(diffuseColor.r, 0.001)); float cap = (0.25 + 0.55 * smoothstep(0.18, 0.42, sat)) * (1.0 - warm) * (1.0 - smoothstep(0.72, 0.92, lu));
        vec3 tn = vTint / max(dot(vTint, vec3(0.299, 0.587, 0.114)), 0.05); vec3 tinted = min(tn * lu * 1.05, vec3(1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, tinted, cap * 0.85); }`);
  };
  const im = new THREE.InstancedMesh(glb.geometry, mat, capacity); im.name = name; im.frustumCulled = false; im.count = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), p = new THREE.Vector3(), sc = new THREE.Vector3(); const white = new THREE.Color('#ffffff');
  for (let i = 0; i < capacity; i++) im.setColorAt(i, white);
  return {
    mesh: im,
    fill(items) {
      const n = Math.min(capacity, items.length);
      for (let i = 0; i < n; i++) { const a = items[i]; q.setFromEuler(e.set(0, a.yaw, 0)); const k = a.scale ?? 1; m.compose(p.set(a.x, a.y, a.z), q, sc.set(k, k, k)); im.setMatrixAt(i, m); im.setColorAt(i, a.tint ? c.set(a.tint).lerp(white, 0.72) : white); }
      im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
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
