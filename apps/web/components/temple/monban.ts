import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { PAL, eyeTex, tabardTex } from './templeArt';
import { T, TR, merge, paint, makeOutlineMat, type Decorate, type Part } from './hallBuild';

/**
 * MONBAN (門番, the gatekeeper): a short round hooded figure, built from primitives (the concept art monban.webp has no clean cut-out: it is painted on its own background): a lavender bell cloak
 * with a cream hem, a big hood with a dark face opening and the one pale-gold eye emblem, two dark mitten hands, a tabard with three stars, a little ringed-planet pendant. About 1.05 avatar
 * heights tall (the hero is 1.26: shorter and rounder). Idle: a slow breath (squash) and a small bob; it turns toward the hero when the hero is near.
 *
 * MODEL: the primitive build above is the placeholder / fallback. `public/temple/monban.glb` (Tripo multiview of the owner's P2 concept, front + thicker side + back; scripts/monban/derive-monban.mjs:
 * ~9.8k triangles, ONE 1024 webp painted texture, meshopt, feet on y=0, facing +z, 1.3 units tall) is loaded lazily; when it arrives the primitive meshes are swapped for it (unlit painted texture + the same
 * brown inverted-hull outline = 2 draws), the breath/bob/turn keep driving the same root node. If it never arrives (offline, decode error) the primitive stays. `?monban=prim` forces the primitive, `?monban=p2old|v25` pick the earlier P2-thick-side models (derive-monban.mjs BACK_C=0 / 0.25).
 */
export const MONBAN_GLB = '/temple/monban-lod.glb'; // monban.glb decimated to 68% (9630 + 3658 outline -> 6542 + 2486 triangles, same look; owner 2026-12-28: <= 80k triangles)
/** ?monban=s3 (the standing S3 model), ?monban=p2old (the first Tripo model built from the thick P2 side) and ?monban=v25 (that model with the back depth compressed 25%) stay reachable; the default is the FL1 floating model */
export const monbanUrl = (variant?: string) => (variant && /^(s3|p2old|v25)$/.test(variant) ? `/temple/monban-${variant}.glb` : MONBAN_GLB);
export const MONBAN_H = 1.3;
/** the default (floating FL1) model: 1.1 units of body, hovering HOVER_GAP above the floor (about 0.44 body widths), bobbing ~±2.7% of its height at 0.4 Hz */
const FLOAT_H = 1.1, HOVER_GAP = 0.32, BOB_AMP = 0.03, BOB_HZ = 0.4;
const isFloat = (variant?: string) => !(variant && /^(s3|p2old|v25)$/.test(variant));
const FALLBACK_S = 9;
/** the glb bytes, fetched ONCE and as early as possible (this module is evaluated with the temple chunk, long before the world is built); each world parses its own copy */
const bytes = new Map<string, Promise<ArrayBuffer>>();
export function preloadMonban(variant?: string): Promise<ArrayBuffer> {
  const url = monbanUrl(variant);
  let p = bytes.get(url);
  if (!p) { p = fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); }); p.catch(() => bytes.delete(url)); bytes.set(url, p); }
  return p;
}
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('monban') !== 'prim') void preloadMonban(new URLSearchParams(window.location.search).get('monban') ?? undefined).catch(() => undefined);
export type Monban = { group: THREE.Group; /** true when MONBAN draws his own floor shadow (the hall's shared blob is skipped) */ ownShadow: boolean; /** screen-pick centre height */ pickY: number; update: (t: number, hero: { x: number; z: number }, dt: number) => void; headTopY: number; dispose: () => void };

export function buildMonban(o: { decorate: Decorate; stoneMat: THREE.Material; at: { x: number; z: number }; outlineMat?: THREE.Material | null; /** false = keep the primitive (no glb request) */ model?: boolean; /** glb variant: p2old | v25 (default: the S3 model) */ variant?: string; /** model height in world units (default MONBAN_H; ?monbanh= for look-development) */ height?: number; /** called after the glb replaced the primitive (the world recompiles its programs) */ onModel?: () => void }): Monban {
  const disposables: { dispose(): void }[] = [];
  const keep = <T2 extends { dispose(): void }>(x: T2) => (disposables.push(x), x);
  const parts: Part[] = [];
  const prof = [[0, 0], [0.5, 0], [0.64, 0.05], [0.63, 0.2], [0.56, 0.45], [0.44, 0.68], [0.3, 0.84], [0.0, 0.9]];
  parts.push(paint(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 24), (p) => (p.y < 0.13 ? '#f6eddc' : '#b9a9de')));
  // hood: a big soft sphere, a tail at the back
  parts.push(paint(new THREE.SphereGeometry(0.4, 20, 14), '#c8bbea', T(0, 1.0, 0).multiply(new THREE.Matrix4().makeScale(1, 1.02, 0.96))));
  parts.push(paint(new THREE.ConeGeometry(0.2, 0.34, 12), '#c8bbea', TR(0, 1.28, -0.12, -0.5)));
  parts.push(paint(new THREE.TorusGeometry(0.265, 0.05, 8, 24), '#f6eddc', T(0, 0.99, 0.355)));
  // mitten hands
  for (const sx of [-1, 1]) {
    parts.push(paint(new THREE.SphereGeometry(0.115, 10, 8), '#4a3f66', T(sx * 0.36, 0.42, 0.44)));
    parts.push(paint(new THREE.CylinderGeometry(0.17, 0.2, 0.2, 10), '#f6eddc', TR(sx * 0.4, 0.5, 0.34, 0.5, 0, sx * -0.35)));
  }
  parts.push(paint(new THREE.TorusGeometry(0.1, 0.018, 5, 16), PAL.gold, TR(0, 0.7, 0.45, 0.35, 0, 0.35)));
  parts.push(paint(new THREE.SphereGeometry(0.045, 8, 6), '#9cc9ee', T(0, 0.7, 0.45)));
  const body = keep(merge(parts));
  const bodyMesh = new THREE.Mesh(body, o.stoneMat);
  bodyMesh.frustumCulled = false;
  // the dark face opening + the eye emblem (small flat discs on the hood front) and the tabard on the cloak front
  const faceMat = keep(o.decorate(new THREE.MeshBasicMaterial({ color: '#3d3456' }), 'mface'));
  const face = new THREE.Mesh(keep(new THREE.CircleGeometry(0.215, 20)), faceMat); face.position.set(0, 0.99, 0.372); face.scale.set(1, 1.06, 1);
  const eyeMat = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(eyeTex()), transparent: true, depthWrite: false }), 'meye'));
  const eye = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.34, 0.34)), eyeMat); eye.position.set(0, 1.0, 0.376);
  const tabMat = keep(o.decorate(new THREE.MeshBasicMaterial({ map: keep(tabardTex()) }), 'mtab'));
  const tab = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.3, 0.6)), tabMat); tab.position.set(0, 0.36, 0.585); tab.rotation.x = -0.12;
  const inner = new THREE.Group();
  inner.add(bodyMesh, face, eye, tab);
  let omPrim: THREE.Mesh | null = null;
  if (o.outlineMat) { omPrim = new THREE.Mesh(body, o.outlineMat); omPrim.frustumCulled = false; inner.add(omPrim); } // the brown brush outline (shared material)
  const group = new THREE.Group();
  group.name = 'monban';
  group.add(inner);
  inner.scale.setScalar(0.8);
  let baseScale = 0.8;
  group.position.set(o.at.x, 0, o.at.z);
  // ---- the painted model: swapped in when it has loaded; the primitive meshes are removed and freed
  let modelH = 1.35 * 0.8; // headTopY of the primitive until the model is in
  let gone = false;
  // the primitive is the FAILURE fallback only: hidden while the glb loads (nothing is shown, then a short fade-in), shown if the glb fails or has not arrived after FALLBACK_S
  if (o.model !== false) inner.visible = false;
  let fade = 1; // 0..1 fade-in of the model
  const fadeMats: THREE.Material[] = [];
  let fallbackT: ReturnType<typeof setTimeout> | null = null;
  const modelOwn: { dispose(): void }[] = [];
  const hover = o.model !== false && isFloat(o.variant);
  const native = hover ? FLOAT_H : MONBAN_H;
  let lift = 0; // current rise of the body above the floor (0 for the primitive and the standing models)
  // the floor shadow of the hovering model: ONE flat radial-gradient disc (no shadow map), smaller and lighter as he rises
  let shadow: THREE.Mesh | null = null;
  if (hover) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g2 = c.getContext('2d')!; const gr = g2.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(106,90,130,0.62)'); gr.addColorStop(0.55, 'rgba(106,90,130,0.3)'); gr.addColorStop(1, 'rgba(106,90,130,0)');
    g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sm = o.decorate(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), 'mshadow');
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sm); shadow.position.y = 0.035; shadow.renderOrder = 1; shadow.visible = false; shadow.frustumCulled = false;
    modelOwn.push(tex, sm, shadow.geometry);
    group.add(shadow);
  }
  const swapped = new THREE.Group(); swapped.name = 'monban-model'; swapped.visible = false;
  if (o.model !== false) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    fallbackT = setTimeout(() => { if (!swapped.visible) inner.visible = true; }, FALLBACK_S * 1000);
    preloadMonban(o.variant).then((buf) => loader.parseAsync(buf.slice(0), '')).then((g) => {
      if (gone) return;
      const meshes: THREE.Mesh[] = [];
      let hull: THREE.Mesh | null = null; // "outline": a welded, simplified position-only copy made by derive-monban.mjs
      g.scene.traverse((c) => { const m = c as THREE.Mesh; if (!m.isMesh) return; if (m.name === 'outline') hull = m; else meshes.push(m); });
      if (!meshes.length) throw new Error('no mesh');
      g.scene.updateMatrixWorld(true);
      const v3 = new THREE.Vector3();
      for (const m of meshes) {
        const old = m.material as THREE.MeshStandardMaterial;
        if (!old.map) throw new Error('no texture');
        old.map.colorSpace = THREE.SRGBColorSpace;
        // unlit: the painted texture already carries its soft shading (like the hall); bent with the world like everything else
        const mat = o.decorate(new THREE.MeshBasicMaterial({ map: old.map, transparent: true, opacity: 0 }), 'mmodel'); fadeMats.push(mat);
        modelOwn.push(mat, old.map, m.geometry);
        m.material = mat; m.frustumCulled = false;
      }
      if (hull) { const h = hull as THREE.Mesh; h.removeFromParent(); modelOwn.push(h.geometry); (h.material as THREE.Material).dispose(); }
      const hm = (hull as THREE.Mesh | null) ?? meshes[0];
      if (o.outlineMat) { // the brown brush outline: a float, world-space, smooth-normal copy of the hull, pushed out along the normals by the shared outline program
        const pos = hm.geometry.attributes.position, arr = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) { v3.fromBufferAttribute(pos, i).applyMatrix4(hm.matrixWorld); arr.set([v3.x, v3.y, v3.z], i * 3); }
        const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(arr, 3)); if (hm.geometry.index) hg.setIndex(hm.geometry.index.clone());
        const mg = mergeVertices(hg, 1e-4); mg.computeVertexNormals();
        const om = new THREE.Mesh(mg, makeOutlineMat(o.decorate, 0.009)); om.frustumCulled = false;
        modelOwn.push(hg, mg, om.material as THREE.Material); swapped.add(om); (om.material as THREE.Material).transparent = true; (om.material as THREE.Material).opacity = 0; fadeMats.push(om.material as THREE.Material);
      }
      swapped.add(g.scene);
      inner.remove(bodyMesh, face, eye, tab); if (inner.children.includes(omPrim!)) inner.remove(omPrim!);
      for (const d of disposables.splice(0)) d.dispose();
      inner.scale.setScalar(1);
      swapped.scale.setScalar(o.height ? o.height / native : 1);
      swapped.visible = true; inner.add(swapped);
      modelH = o.height ?? native; baseScale = 1; swapScale = modelH / native; if (hover) { lift = HOVER_GAP * swapScale; if (shadow) shadow.visible = true; } fade = 0; inner.visible = true;
      o.onModel?.();
    }).catch((e) => { console.warn('temple: monban.glb failed, keeping the primitive', e); if (!gone) inner.visible = true; });
  }
  let yaw = 0, swapScale = 1;
  const update = (t: number, hero: { x: number; z: number }, dt: number) => {
    // he looks at the hero while the hero is on his entrance side and close; otherwise he looks out toward the entrance (the camera): never his back to the player
    const near = hero.z > o.at.z - 0.4 && Math.hypot(hero.x - o.at.x, hero.z - o.at.z) < 4.5;
    const want = near ? Math.atan2(hero.x - o.at.x, hero.z - o.at.z) : 0.25;
    let d = want - yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    yaw += d * Math.min(1, dt * 3);
    group.rotation.y = yaw;
    if (fade < 1) { // short fade-in once the model is in; opaque again (no sorting cost) when done
      fade = Math.min(1, fade + dt / 0.5);
      for (const m of fadeMats) { (m as THREE.MeshBasicMaterial).opacity = fade; if (fade >= 1) { m.transparent = false; } }
    }
    const b = Math.sin(t * 1.9);
    if (hover && swapped.visible) { // hovering: a slow bob, a faint sway and roll, the floor shadow follows (no squash)
      const bob = Math.sin(t * Math.PI * 2 * BOB_HZ), up = lift + bob * BOB_AMP * modelH;
      inner.position.y = 0; inner.scale.setScalar(1);
      swapped.position.y = up; swapped.rotation.z = Math.sin(t * 0.9) * 0.018; swapped.rotation.x = Math.sin(t * 0.7 + 1) * 0.012;
      group.rotation.y = yaw + Math.sin(t * 0.55) * 0.045;
      if (shadow) { const k = 1 - 0.1 * (bob * 0.5 + 0.5); shadow.scale.set(0.95 * k * swapScale, 1, 0.8 * k * swapScale); (shadow.material as THREE.MeshBasicMaterial).opacity = 0.9 - 0.25 * (bob * 0.5 + 0.5); }
      return;
    }
    inner.position.y = 0.02 + Math.max(0, b) * 0.025;
    inner.scale.set(baseScale * (1 + b * 0.012), baseScale * (1 - b * 0.02), baseScale * (1 + b * 0.012));
  };
  return { group, update, get ownShadow() { return hover && swapped.visible; }, get pickY() { return hover && swapped.visible ? lift + modelH * 0.5 : 0.55; }, get headTopY() { return modelH + lift; }, dispose: () => { gone = true; if (fallbackT) clearTimeout(fallbackT); group.removeFromParent(); for (const d of disposables) d.dispose(); for (const d of modelOwn) d.dispose(); } };
}
