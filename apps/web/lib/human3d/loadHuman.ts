// Human 3D spike (PROFILE-HUMAN-3D.md): load the ONE human base (public/human3d/human.glb + masks + stats), the 20 ear parts, and compose a spec: skin 0..11, hair {id,c}, beard {id,c|same},
// covering {id,c|robe}, ears (8 animals), contour (one head: mochi; absent = mochi, the old round|wide|slim ids mean the same head), robe member colour. Parts are rebuilt on demand (procedural, tiny); the base only changes uniforms + the head warp.
// Model convention as the animals: ONE mesh, feet y = 0, 1.0 tall, facing +z. Draws: base 1 + ears 1 + hair/beard/cover 1 = 3 (+ look decals 1 later).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createHumanMaterial, type HumanMaterial, type HumanStats } from './humanMaterial';
import { buildHairBeardCover, cheekDelta, CHIN_Y, CONTOUR_SCALE, contourKey, headOf, type HeadMap, type BeardId, type CoverId, type HairId } from './parts';
import { MeshBuf } from './geom';
import { buildSheetExtras } from './hair3d';
import { buildEars, type EarsData } from './ears';
import { createEarMaterial, createShellMaterial } from './partMaterials';
import { createHullMaterial, hullGeometry, type HullAsset } from './hullHair';
import { softHair } from './styleMatch';
import { buildLookPatch, paintLook, LOOKS_BASE, lookTris } from './looks';
import { HAIR_HEX, hexToSrgb, SKIN, CONTOURS, type Look3d, type ContourId, type EarId, type Lch } from './palette';
import { basePalette } from '@/lib/profile/palettes';
import type { MemberColorId } from '@/lib/planet/memberColor';

export const HUMAN3D_BASE = '/human3d';
export type HumanSpec = { skin: number; hair: { id: HairId; c: number } | null; beard: { id: BeardId; c: number | 'same' } | null; cover: { id: CoverId; c: number | 'robe' } | null; ears: EarId | null; contour?: ContourId | 'raw'; color: MemberColorId; look?: Look3d | null; hairMode?: 'sheet' | 'shell' };
export type Human3d = { root: THREE.Group; material: HumanMaterial; setSpec(s: HumanSpec): Promise<void>; stats(): { triangles: number; base: number; parts: number; ears: number; look: number }; dispose(): void };
const loadTex = (u: string) => new Promise<THREE.Texture>((res, rej) => new THREE.TextureLoader().load(u, res, undefined, rej));

export async function loadHuman3d(base: string = HUMAN3D_BASE, looksBase: string = LOOKS_BASE): Promise<Human3d> {
  const sheetIndex: Record<string, string> = await fetch(`${base}/hair/index.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const [statsJ, earsData, headMap, gltf, maskA, maskB, maskC, atlas, emask] = await Promise.all([
    fetch(`${base}/human.stats.json`).then((r) => r.json()) as Promise<{ stats: HumanStats }>, fetch(`${base}/ears3d.json`).then((r) => r.json()) as Promise<EarsData>, fetch(`${base}/headmap.json`).then((r) => r.json()) as Promise<HeadMap>,
    new GLTFLoader().loadAsync(`${base}/human.glb`), loadTex(`${base}/human.maskA.png`), loadTex(`${base}/human.maskB.png`), loadTex(`${base}/human.maskC.png`), loadTex(`${base}/ears.atlas.png`), loadTex(`${base}/ears.mask.png`),
  ]);
  let mesh: THREE.Mesh | null = null; gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh; });
  const m = mesh as unknown as THREE.Mesh; const orig = m.material as THREE.MeshStandardMaterial;
  const material = createHumanMaterial({ map: orig.map!, maskA, maskB, maskC, stats: statsJ.stats }); orig.dispose(); m.material = material;
  // the processed glb may keep quantised (normalised int) positions: replace by a float attribute so the contour warp can write it
  const posQ = m.geometry.attributes.position; const f32 = new Float32Array(posQ.count * 3); for (let i = 0; i < posQ.count; i++) { f32[i * 3] = posQ.getX(i); f32[i * 3 + 1] = posQ.getY(i); f32[i * 3 + 2] = posQ.getZ(i); }
  const pos = new THREE.BufferAttribute(f32, 3); m.geometry.setAttribute('position', pos); const pos0 = Float32Array.from(f32);
  const shellMat = createShellMaterial(), earMat = createEarMaterial(atlas, emask);
  const root = new THREE.Group(); root.add(gltf.scene);
  let hullMesh: THREE.Mesh | null = null, nHull = 0, hullMat: THREE.Material | null = null; const hullCache = new Map<string, { asset: HullAsset; tex: THREE.Texture }>(); // one atlas per sheet hair, kept (<= 5.6 MB each)
   let partsMesh: THREE.Mesh | null = null, earsMesh: THREE.Mesh | null = null; let nParts = 0, nEars = 0; let contour: keyof typeof CONTOUR_SCALE | null = null;
  const warp = (c0: ContourId | 'raw' | undefined) => {
    const c = contourKey(c0); if (contour === c) return; contour = c; const k = CONTOUR_SCALE[c], arr = pos.array as Float32Array;
    for (let i = 0; i < pos.count; i++) {
      const x = pos0[i * 3], y = pos0[i * 3 + 1], z = pos0[i * 3 + 2], t = (y - 0.69) / 0.05, w = y < 0.69 ? 0 : y > 0.74 ? 1 : t * t * (3 - 2 * t);
      // the sunglasses keep their size (the 2D parts maker re-draws the glasses unwarped on top of the contour): weight g = 1 within ~0.06 of a lens centre (+ the bridge), 0 beyond 0.10, only on the front (z > 0.05)
      const adx = Math.max(0, Math.abs(x) - 0.0727), dl = Math.hypot(adx, y - 0.822), sm = (u: number) => { const q = Math.min(1, Math.max(0, u)); return q * q * (3 - 2 * q); }, gl = (1 - sm((dl - 0.06) / 0.04)) * sm((z - 0.05) / 0.05);
      const yw = CHIN_Y + (y - CHIN_Y) * (1 + (k[1] - 1) * w);
      const d = c === 'raw' ? [0, 0, 0] : cheekDelta([x, y, z]); arr[i * 3] = x * (1 + (k[0] - 1) * w * (1 - gl)) + d[0] * k[0]; arr[i * 3 + 1] = yw + (y - yw) * gl + d[1] * w; arr[i * 3 + 2] = z * (1 + (k[2] - 1) * w) + d[2];
    }
    pos.needsUpdate = true; m.geometry.computeBoundingSphere(); m.geometry.computeBoundingBox();
  };
  let lookMesh: THREE.Mesh | null = null, nLook = 0, stamp = 0;
  const setSpec = async (s: HumanSpec) => {
    const my = ++stamp; warp(s.contour); const pal = basePalette(s.color); const skin = SKIN[s.skin] ?? SKIN[3];
    material.setSkin(skin, s.look ?? null); material.setRobe({ robe: pal.robe, trim: pal.trim, boot: pal.boot });
    const head = headOf(s.contour, headMap);
    if (partsMesh) { root.remove(partsMesh); partsMesh.geometry.dispose(); partsMesh = null; } if (earsMesh) { root.remove(earsMesh); earsMesh.geometry.dispose(); earsMesh = null; }
    // round 7 method (b): a hull hair (id 'hull:<name>') = a 3-view sheet projected onto a carved hull, loaded from `${base}/hair/<name>.json` + `.png`
    const hid = (s.hair?.id ?? '') as string, hullId = hid.startsWith('hull:') ? hid.slice(5) : s.hairMode !== 'shell' && sheetIndex[hid] ? sheetIndex[hid] : null; // sheet hair when an asset exists for the style (default), else the procedural shell
    if (hullMesh) { root.remove(hullMesh); hullMesh.geometry.dispose(); hullMesh = null; nHull = 0; }
    let hullQ = 0;
    if (hullId) {
      let hc = hullCache.get(hullId); if (!hc) { hc = { asset: await (fetch(`${base}/hair/${hullId}.json`).then((r) => r.json()) as Promise<HullAsset>), tex: await loadTex(`${base}/hair/${hullId}.png`) }; hullCache.set(hullId, hc); } if (my !== stamp) return;
      const asset = hc.asset, tex = hc.tex; hullMat?.dispose(); const hm = (hullMat = createHullMaterial(tex)); hm.uniforms.uCut.value = +(new URLSearchParams(location.search).get('cut') ?? -1); hm.setColour(hexToSrgb(HAIR_HEX[s.hair!.c]), 0); hm.setSoft(softHair(s.hair!.c)); hullMesh = new THREE.Mesh((() => { const ex = new MeshBuf(); const nCap = buildSheetExtras(ex, headOf('raw', headMap), hid, [0.5, 0.4, 0.3]); return hullGeometry(asset, CONTOUR_SCALE[contourKey(s.contour)], headMap, { pos: ex.pos, idx: ex.idx, nCap }); })(), hm); hullMesh.frustumCulled = false; root.add(hullMesh); nHull = (hullMesh.geometry.index!.count) / 3; hullQ = asset.crownQ;
    }
    const p = buildHairBeardCover(head, { hair: hullId ? null : s.hair, beard: s.beard, cover: s.cover }, pal.robe as Lch, skin); nParts = p.tris + nHull; if (hullId) p.crownQ = hullQ || 1.13;
    if (p.geom) { partsMesh = new THREE.Mesh(p.geom, shellMat); partsMesh.frustumCulled = false; root.add(partsMesh); }
    nEars = 0;
    if (s.ears) { const e = buildEars(earsData, s.ears, head, p.crownQ); if (e) { earMat.setEar(earsData.stats[s.ears], pal.ear as Lch); earsMesh = new THREE.Mesh(e.geom, earMat); earsMesh.frustumCulled = false; root.add(earsMesh); nEars = e.tris; } }
    if (lookMesh) { root.remove(lookMesh); lookMesh.geometry.dispose(); (lookMesh.material as THREE.MeshBasicMaterial).map?.dispose(); (lookMesh.material as THREE.Material).dispose(); lookMesh = null; nLook = 0; }
    if (s.look) {
      const cv = await paintLook(s.look!, skin, pal.boot as Lch, s.hair ? s.hair.c : null, looksBase); if (my !== stamp) return;
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; tex.flipY = false; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.premultiplyAlpha = false;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      lookMesh = new THREE.Mesh(buildLookPatch(head, headMap), mat); lookMesh.frustumCulled = false; lookMesh.renderOrder = 2; root.add(lookMesh); nLook = lookTris;
    }
  };
  const baseTris = (m.geometry.index?.count ?? 0) / 3;
  return { root, material, setSpec, stats: () => ({ triangles: baseTris + nParts + nEars + nLook, base: baseTris, parts: nParts, ears: nEars, look: nLook }), dispose() { m.geometry.dispose(); material.dispose(); shellMat.dispose(); earMat.dispose(); [maskA, maskB, maskC, atlas, emask].forEach((t) => t.dispose()); partsMesh?.geometry.dispose(); earsMesh?.geometry.dispose(); hullMesh?.geometry.dispose(); hullMat?.dispose(); for (const h of hullCache.values()) h.tex.dispose(); } };
}
export { CONTOURS };
