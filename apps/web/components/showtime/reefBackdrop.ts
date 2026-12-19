import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createReefIslands } from '@/components/planet/reef/reefWorld';
import { FLAGS, hullMaterial, hullOf, loadPaintTex, paintDetail } from '@/components/meadow/extras';
import { bend } from '@/components/meadow/look';
import { loadWordFont } from '@/components/frame/fonts';
import { currentPlanet } from '@/lib/planet/current';
import { edgeAt, islandD, rng, type TreeSpot } from '@/lib/meadow/world';
import { toon } from '@/components/meadow/look';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Showtime's background on a reef planet (PlanetConfig.showtime.background 'reef'; Mercury): the plaza's own shell islands (My Island
 * left out behind the sofa; a seat's own island left out behind it) with their sails and waterline foam, built by the same
 * createReefIslands the plaza uses, so the out-of-focus view is the place the player just sat down in. The ground (mint shallows) is
 * the stage's ground mesh recoloured by reefGround. Draws: as the plaza's islands (about 5 + foam); the GLB islets come in async.
 */
type Keep = <T extends { dispose(): void }>(x: T) => T;

/** meshopt-quantised attributes clamp once transformed: plain floats first (as MeadowCanvas.floatGeo) */
function floatGeo(src: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const at = src.attributes[k] as THREE.BufferAttribute | undefined;
    if (!at) continue;
    const f = new Float32Array(at.count * at.itemSize);
    for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) f[i * at.itemSize + c] = at.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(f, at.itemSize));
  }
  if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

export function createReefBackdrop(keep: Keep, trees: TreeSpot[], isGone: () => boolean) {
  const gl = new GLTFLoader();
  gl.setMeshoptDecoder(MeshoptDecoder);
  const loads: Promise<unknown>[] = [];
  const loadGlb = (url: string) => {
    const pr = loadGlb0(url);
    loads.push(pr);
    return pr;
  };
  const loadGlb0 = (url: string) =>
    new Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null } | null>((ok) =>
      gl.load(url, (gq) => {
        if (isGone()) return ok(null);
        let mesh: THREE.Mesh | null = null;
        gq.scene.updateMatrixWorld(true);
        gq.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
        if (!mesh) return ok(null);
        const m0 = mesh as THREE.Mesh;
        const geo = keep(floatGeo(m0.geometry));
        geo.applyMatrix4(m0.matrixWorld);
        geo.computeBoundingBox();
        const bb = geo.boundingBox!;
        const h = bb.max.y - bb.min.y;
        geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
        geo.scale(1 / h, 1 / h, 1 / h);
        const map = (m0.material as THREE.MeshStandardMaterial).map ?? null;
        if (map) (map.colorSpace = THREE.SRGBColorSpace), keep(map);
        ok({ geo, map });
      }, undefined, () => ok(null)),
    );
  const paint = loadPaintTex('c', 'bark');
  const reef = createReefIslands(keep, trees, loadGlb, {
    hull: FLAGS.outline ? { material: (w, k) => keep(hullMaterial(w, k)), of: (im, w, k) => hullOf(im, w, k, keep) } : undefined,
    paint: (m, scale, key, strength) => void paint.then((p) => { if (p && !isGone()) (keep(p.tex), paintDetail(m, p, scale, key, strength)); }),
    wordFont: loadWordFont(currentPlanet().theme),
    bend,
  });
  // every model it asked for (My Island, the islets) has come in or failed: the stage's first frame waits for it
  return Object.assign(reef, { ready: Promise.resolve().then(() => Promise.allSettled(loads)) });
}

/**
 * a few soft sandbars with coral and sea-glass tufts in the seated view (the reef's 'bushes and flowers': out of focus they read as
 * islets on the shallows); one draw, about 1.3k triangles, placed in the view cone inside the plaza's rim, clear of the islands
 */
export function createReefDressing(keep: Keep, trees: readonly TreeSpot[], eye: THREE.Vector3, fwd: THREE.Vector3): THREE.Mesh {
  const r = rng(23);
  const a0 = Math.atan2(fwd.x, fwd.z);
  const parts: THREE.BufferGeometry[] = [];
  const col = (g: THREE.BufferGeometry, hex: string) => {
    const ng = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal') ng.deleteAttribute(k);
    const c = new THREE.Color(hex), a = new Float32Array(ng.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    ng.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return ng;
  };
  const TUFT = ['#f6b9c4', '#c9e7f6', '#d9c9f0', '#fbd9b7', '#bfeadb'];
  for (let i = 0, n = 0; n < 7 && i < 120; i++) {
    const a = a0 + (r() - 0.5) * 1.7, d = 9 + Math.pow(r(), 1.2) * 26;
    const x = eye.x + Math.sin(a) * d, z = eye.z + Math.cos(a) * d;
    if (islandD(x, z) > edgeAt(x, z) - 3 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < (t.kind === 'home' ? 8 : 5))) continue;
    const s = 0.8 + r() * 0.9;
    parts.push(col(new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.9 * s, 0.35 * s, 1.4 * s).translate(x, -0.08, z), '#f3e2bd'));
    for (let k = 0; k < 2; k++) parts.push(col(new THREE.SphereGeometry(0.55 * s, 9, 6).scale(1, 0.85, 1).translate(x + (k ? 0.7 : -0.5) * s, 0.35 * s, z + (k ? -0.2 : 0.3) * s), TUFT[(n + k) % TUFT.length]));
    n++;
  }
  const g = keep(parts.length ? mergeGeometries(parts)! : new THREE.BufferGeometry());
  const m = new THREE.Mesh(g, keep(toon({ vertexColors: true }, 'reefdress')));
  m.frustumCulled = false;
  return m;
}
