import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js';
import type { NeptuneGenreId } from '@/lib/neptune/config';

/**
 * The Tripo models of the chosen Neptune buildings (public/neptune/*.glb, made from neptZ1 / neptZ2a..h by neptT1 / neptT2a..h): each is ONE textured SOLID mesh (about 3k triangles) drawn WITHOUT the bubble glass (Tripo cannot do
 * see-through glass): base, door, stairs, rails, lamps, flag and the furnishings inside. The pearly bubble skins are translucent spheres added in code (world.ts, `SHELLS`). `loadNeptuneGlb` returns the geometry + texture normalised for the
 * world: origin at the ground centre of the footprint, +z = the front (the door), size in world units. Materials are unlit (the painted look, like the painted ground). Also resolves null when the file is missing (the procedural stand-in stays).
 */
export type GlbKind = 'bubble' | 'coral' | 'lamp' | `oshi-${'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h'}`;
/** the 8 oshi buildings in genre order: which sheet building stands for which game genre (owner 2027-01-02, design section 5b) */
export const OSHI_BUILDING: Record<NeptuneGenreId, { kind: GlbKind; name: string }> = {
  action: { kind: 'oshi-a', name: 'jellyfish house' }, puzzle: { kind: 'oshi-b', name: 'scallop shell' }, race: { kind: 'oshi-c', name: 'pearl clam' }, rhythm: { kind: 'oshi-d', name: 'carousel' },
  shooting: { kind: 'oshi-e', name: 'submarine' }, quiz: { kind: 'oshi-f', name: 'lighthouse' }, story: { kind: 'oshi-g', name: 'kelp treehouse' }, sim: { kind: 'oshi-h', name: 'snow-globe aquarium' },
};
/** target heights (world units) and the yaw that turns the model's front to +z; first guesses, measure on the stills (`?glbyaw=bubble:1.57,oshi-a:3.14` overrides for QA) */
const H = 5.2, Y = -Math.PI / 2; // measured on the turntable (scripts/neptuneplay/glbview.tsx): every model faces +x, so -90 degrees turns the door / face to +z
/** `height` = the target height of the model; `span` (oshi) = the target horizontal extent instead (the models are about as wide as tall, so the footprint in the 9 u hollow is what matters) */
export const GLB_SPEC: Record<GlbKind, { url: string; height: number; yaw: number; span?: number }> = {
  bubble: { url: '/neptune/bubble.glb', height: 12.8, yaw: Y },
  coral: { url: '/neptune/coral.glb', height: 2.8, yaw: Y }, lamp: { url: '/neptune/lamp.glb', height: 3.4, yaw: Y },
  'oshi-a': { url: '/neptune/oshi-a.glb', height: H, yaw: Y, span: 9.2 }, 'oshi-b': { url: '/neptune/oshi-b.glb', height: H, yaw: Y, span: 9.2 }, 'oshi-c': { url: '/neptune/oshi-c.glb', height: H, yaw: Y, span: 9.2 }, 'oshi-d': { url: '/neptune/oshi-d.glb', height: H, yaw: Y, span: 9.2 },
  'oshi-e': { url: '/neptune/oshi-e.glb', height: H, yaw: Y, span: 9.2 }, 'oshi-f': { url: '/neptune/oshi-f.glb', height: H, yaw: Y, span: 9.2 }, 'oshi-g': { url: '/neptune/oshi-g.glb', height: H, yaw: Y, span: 9.2 }, 'oshi-h': { url: '/neptune/oshi-h.glb', height: H, yaw: Y, span: 9.2 },
};
/** My Bubble shows the GLB (the whole tower: three bubble rooms, the spiral stair) from this growth stage up; below it the procedural bubble-by-bubble kit grows */
export const GLB_FROM = { bubble: 6 } as const;
export const glbOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('glb') !== '0';
export type NeptuneGlb = { geometry: THREE.BufferGeometry; map: THREE.Texture; size: THREE.Vector3; tris: number };
/** translucent pearly skins per building (fractions of the model's height, relative to its footprint centre): Tripo draws no glass, so the bubbles are spheres added in code. Guessed from the sheets, tuned on the stills; a building without an entry has no skin (the jellyfish bell and the submarine hull are solid already) */
export const SKINS: Partial<Record<GlbKind, readonly { y: number; r: number; x?: number; z?: number }[]>> = {}; // the loose bubble skins were removed (owner 2027-01-02: they floated off the models); the models carry their own glass rims
const cache = new Map<GlbKind, Promise<NeptuneGlb | null>>();
export function loadNeptuneGlb(kind: GlbKind): Promise<NeptuneGlb | null> {
  const hit = cache.get(kind); if (hit) return hit;
  const spec = { ...GLB_SPEC[kind] };
  if (typeof window !== 'undefined') { for (const part of (new URLSearchParams(window.location.search).get('glbyaw') ?? '').split(',')) { const [k, v] = part.split(':'); if (k === kind && Number.isFinite(Number(v))) spec.yaw = Number(v); } }
  const p = new Promise<NeptuneGlb | null>((resolve) => {
    new GLTFLoader().load(spec.url, (gltf) => {
      let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !mesh) mesh = m; });
      if (!mesh) { resolve(null); return; }
      const m = mesh as THREE.Mesh; const g = m.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(spec.yaw));
      g.computeBoundingBox(); const b = g.boundingBox!; const s = spec.span ? spec.span / Math.max(b.max.x - b.min.x, b.max.z - b.min.z) : spec.height / (b.max.y - b.min.y);
      g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(s, s, s); g.computeBoundingBox();
      const mat = m.material as THREE.MeshStandardMaterial; const map = mat.map ?? new THREE.Texture(); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
      const size = new THREE.Vector3(); g.boundingBox!.getSize(size);
      resolve({ geometry: g, map, size, tris: (g.index ? g.index.count : g.attributes.position.count) / 3 });
    }, undefined, () => resolve(null));
  });
  cache.set(kind, p); return p;
}
export const glbMaterial = (map: THREE.Texture): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ map });

/** ---- the 8 oshi models in FEW draws: one texture ATLAS (2048 x 1024, 4 x 2 cells of 512 px, drawn as each model loads) + geometry merged into a NEAR set (full detail, within LOD_NEAR of the camera focus) and a FAR set (each model simplified to about LOD_TRIS): 2 draws for all 8 ---- */
export const ATLAS = { cols: 4, rows: 2, cell: 512 } as const;
export const LOD_NEAR = 32, LOD_TRIS = 900;
export function createAtlas(): { tex: THREE.CanvasTexture; put(index: number, image: unknown): void; dispose(): void } {
  const c = document.createElement('canvas'); c.width = ATLAS.cols * ATLAS.cell; c.height = ATLAS.rows * ATLAS.cell; const ctx = c.getContext('2d')!; ctx.fillStyle = '#e8d8d0'; ctx.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.anisotropy = 4;
  return { tex, put(i, image) { ctx.drawImage(image as CanvasImageSource, (i % ATLAS.cols) * ATLAS.cell, Math.floor(i / ATLAS.cols) * ATLAS.cell, ATLAS.cell, ATLAS.cell); tex.needsUpdate = true; }, dispose() { tex.dispose(); } };
}
/** position + uv only (so the merge of different models works), uv moved into atlas cell `i`, placed at (x, y, z) turned by `yaw` */
export function placeInAtlas(src: THREE.BufferGeometry, i: number, x: number, y: number, z: number, yaw: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); const p = src.attributes.position, uv = src.attributes.uv; const n = p.count;
  const pos = new Float32Array(n * 3), uvs = new Float32Array(n * 2), c = Math.cos(yaw), s = Math.sin(yaw); const cx = i % ATLAS.cols, cy = Math.floor(i / ATLAS.cols);
  for (let k = 0; k < n; k++) { const px = p.getX(k), py = p.getY(k), pz = p.getZ(k); pos[k * 3] = x + px * c + pz * s; pos[k * 3 + 1] = y + py; pos[k * 3 + 2] = z - px * s + pz * c; uvs[k * 2] = (cx + uv.getX(k)) / ATLAS.cols; uvs[k * 2 + 1] = (cy + uv.getY(k)) / ATLAS.rows; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); if (src.index) g.setIndex(src.index.clone()); return g;
}
/** a LOD copy reduced to about `tris` triangles (SimplifyModifier, position + uv kept) */
export function simplifiedGeometry(src: THREE.BufferGeometry, tris = LOD_TRIS): THREE.BufferGeometry {
  const have = src.index ? src.index.count / 3 : src.attributes.position.count / 3; if (have <= tris) return src;
  const w = src.clone(); w.deleteAttribute('normal'); const welded = mergeVertices(w, 1e-4); const verts = welded.attributes.position.count; const keep = Math.max(24, Math.round(verts * (tris / have)));
  const g = new SimplifyModifier().modify(welded, Math.max(0, verts - keep)); return g;
}
