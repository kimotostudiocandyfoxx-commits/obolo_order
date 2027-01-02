// Round gold sunglasses for Bati (owner preview, NOT product): the same visual language as the animals' sunglasses look (thin gold rim, dark smoked lenses, a small glint, a bridge), built procedurally
// and parented to the mount's animated carrier group, so it follows the bob / squash. The Bati GLBs are not edited. Toggle: `?glasses=1` (createBati), `glasses: true` in the lab / harness.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** eye layout per form as fractions of the body box: ex = half the eye distance / width, ey = eye height from the body bottom / height, er = lens radius / width, off = stand-off from the skin / width */
export type GlassesTune = { ex: number; ey: number; er: number; off: number; tilt: number; /** the real asset is a flat frame: push it forward (lens radii) so the curved face does not cut into the lenses */ push?: number; /** sideways shift of the pair / width (a face that is not modelled dead centre) */ dx?: number; /** asset width multiplier (1 = the lens centres +- ex x width plus the lens radius) */ scale?: number };
export const GLASSES_TUNE: Record<string, GlassesTune> = {
  jupiter: { ex: 0.15, ey: 0.236, er: 0.088, off: 0.02, tilt: 0, push: 0.35 },
  mercury: { ex: 0.12, ey: 0.37, er: 0.09, off: 0.02, tilt: 0.4, push: 0.25, scale: 1.25 },
  moon: { ex: 0.17, ey: 0.45, er: 0.115, off: 0.02, tilt: 0, push: 0.8 },
  /** Saturn trike Bati (the Tripo scooter body, public/saturn/trike-body.glb; the box = the BODY only, see the `only` argument of attachGlasses) */
  /** Venus cloud Bati (venusCloudMount.ts): the sculpted eyes sit low on the cloud's front; tuned on the turntable stills */
  venuscloud: { ex: 0.145, ey: 0.57, er: 0.05, off: 0.01, tilt: 0, push: 0.3, scale: 1.05 },
  /** Pluto penguin Bati (plutoPenguinMount.ts): the eyes sit on the front of the round body; lenses er 0.13 x scale 1.1 cover the eye discs (r 0.05 of the width) with a rim of margin so the eyes are fully covered; tune on the turntable stills */
  penguin: { ex: 0.17, ey: 0.49, er: 0.11, off: 0.01, tilt: 0, push: 0.3, scale: 1.1 },
  /** Neptune whale Bati (neptuneWhaleMount.ts): eyes at the front of the round head, lenses cover the eye discs with a margin; measured on the GLB turntable (eyes +-0.165 u of a 0.94 u front width, at the middle of the 0.66 u height; lens 2.4x the eye disc): tune on the stills with ?view=front&zoom=0.4 */
  whale: { ex: 0.176, ey: 0.5, er: 0.09, off: 0.01, tilt: 0, push: 0.3, scale: 1 },
  /** Mars popcorn cart Bati (marsCartMount.ts): measured on the texture (eyes at -0.141 / +0.081 of the cart length, 0.349 high): the face looks a little to its right, so `dx` shifts the pair */
  popcart: { ex: 0.17, ey: 0.51, er: 0.108, dx: -0.045, off: 0.005, tilt: 0.75, push: 0.16, scale: 1.08 },
  /** Uranus Bati candidates (uranusBatiMount.ts); the box includes the little wings */
  uranustop: { ex: 0.16, ey: 0.56, er: 0.095, off: 0, tilt: 0.35, push: 0.32, scale: 1 },
  uranussaucer: { ex: 0.163, ey: 0.43, er: 0.082, off: 0, tilt: 0.3, push: 0.28, scale: 1 },
  trike: { ex: 0.21, ey: 0.5, er: 0.125, off: 0.02, tilt: 0.45, push: 0.22 },
};
/** `?glasses=1` = the real asset (Tripo model, public/lab/rider/bati-glasses.glb) with the procedural pair as the fallback while it loads / if it fails; `?glasses=proc` = procedural only */
export const glassesFromQuery = () => { const v = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('glasses') : null; return v === '1' || v === 'proc'; };
/** lab override: ?gt=ex,ey,er,push,scale,tilt (any empty field keeps the form's value) */
const queryTune = (): Partial<GlassesTune> => { const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('gt') : null; if (!q) return {}; const [ex, ey, er, push, scale, tilt] = q.split(',').map((x) => (x === '' ? undefined : Number(x))); const o: Partial<GlassesTune> = {}; if (ex !== undefined) o.ex = ex; if (ey !== undefined) o.ey = ey; if (er !== undefined) o.er = er; if (push !== undefined) o.push = push; if (scale !== undefined) o.scale = scale; if (tilt !== undefined) o.tilt = tilt; return o; };
const procOnly = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('glasses') === 'proc';
export const GLASSES_ASSET = '/lab/rider/bati-glasses.glb';
let assetP: Promise<THREE.Group> | null = null;
/** the cleaned asset (scripts/profileart/rider/glasses-clean.mjs): one mesh, 2.9 k triangles, 512 px texture, width 1.0, origin = the middle of the lens plane, +z = front, temple arms to -z */
export const loadGlassesAsset = (url = GLASSES_ASSET) => (assetP ??= new GLTFLoader().loadAsync(url).then((g) => g.scene));
/** parts that are not the mount's body: the glasses / arms / cap themselves and the RIDER (a rider added before the glasses made the fit box as tall as the rider, so the eye line fell: owner 2026-12-30) */
const underGlasses = (o: THREE.Object3D): boolean => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.name === 'batiGlasses' || p.name === 'batiArms' || p.name === 'batiCap' || p.name === 'rider') return true; return false; };
const isBody = (m: THREE.Mesh) => !underGlasses(m) && !(m.geometry as THREE.BufferGeometry).type.includes('Plane') && (m.material as THREE.Material).side !== THREE.BackSide && m.visible;
const GOLD = new THREE.Color('#d7a93c'), LENS = new THREE.Color('#17121a');

/** build + attach; `only` = restrict the face / box measurement to these meshes (the trike: the body, not the wheels / horn). Returns the group (null when the face could not be measured). `root` = the mount root (createBati().root). */
export function attachGlasses(root: THREE.Object3D, form: string, over: Partial<GlassesTune> = {}, only?: THREE.Mesh[]): THREE.Group | null {
  const t = { ...(GLASSES_TUNE[form] ?? GLASSES_TUNE.jupiter), ...queryTune(), ...over };
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = []; root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && isBody(m) && (!only || only.includes(m))) meshes.push(m); });
  if (!meshes.length) return null;
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(); const box = new THREE.Box3(); for (const m of meshes) box.union(new THREE.Box3().setFromObject(m)); box.applyMatrix4(inv); const jb = root.userData.jellyBox as THREE.Box3 | undefined; if (jb) box.copy(jb); // the jelly's ORIGINAL box (before its tentacles were cut): the eye layout is relative to it
  const width = box.max.x - box.min.x, height = box.max.y - box.min.y;
  let big: THREE.Mesh = meshes[0], bs = 0; for (const m of meshes) { const s = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()); const v = s.x * s.y * s.z; if (v > bs) { bs = v; big = m; } }
  const carrier = (big.parent ?? root) as THREE.Object3D; const toCarrier = new THREE.Matrix4().copy(carrier.matrixWorld).invert();
  const er = t.er * width, y = box.min.y + t.ey * height; const erG = er * (1 + ((t.scale ?? 1) - 1) * 0.55); /* the procedural lens radius follows the asset scale so the fallback covers the eyes alike */ const ray = new THREE.Raycaster(); const g = new THREE.Group(); g.name = 'batiGlasses';
  const rimGeo = new THREE.TorusGeometry(erG, erG * 0.11, 8, 36), lensGeo = new THREE.CircleGeometry(erG * 0.93, 32), glintGeo = new THREE.CircleGeometry(erG * 0.17, 12);
  const rimMat = new THREE.MeshLambertMaterial({ color: GOLD, emissive: new THREE.Color('#5a3d08') }), lensMat = new THREE.MeshBasicMaterial({ color: LENS }), glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const centres: THREE.Vector3[] = []; const nrm = new THREE.Vector3(0, 0, 1);
  for (const sd of [1, -1]) {
    const x = (sd * t.ex + (t.dx ?? 0)) * width; const o = new THREE.Vector3(x, y, box.max.z + 1).applyMatrix4(root.matrixWorld); ray.set(o, new THREE.Vector3(0, 0, -1).transformDirection(root.matrixWorld));
    const h = ray.intersectObjects(meshes, false)[0]; const p = h ? root.worldToLocal(h.point.clone()) : new THREE.Vector3(x, y, box.max.z);
    const n = h?.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld).transformDirection(inv) : nrm.clone(); n.z = Math.max(0.35, n.z); n.normalize(); if (t.tilt) n.lerp(new THREE.Vector3(0, 0, 1), t.tilt).normalize(); /* tilt: how much the lens plane is stood up towards vertical, 0 = parallel to the face */ if (sd === 1) nrm.copy(n);
    centres.push(p.clone().addScaledVector(n, t.off * width + er * 0.05));
  }
  // one common orientation for both lenses (the mean face normal, mirrored about x = 0 so the pair stays symmetric)
  const nL = nrm.clone(), nR = new THREE.Vector3(-nrm.x, nrm.y, nrm.z);
  [[centres[0], nL], [centres[1], nR]].forEach(([c, n]) => {
    const lens = new THREE.Group(); lens.position.copy(c as THREE.Vector3); lens.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n as THREE.Vector3);
    const rim = new THREE.Mesh(rimGeo, rimMat), disc = new THREE.Mesh(lensGeo, lensMat), gl = new THREE.Mesh(glintGeo, glintMat); disc.position.z = -erG * 0.02; gl.position.set(-erG * 0.38, erG * 0.4, erG * 0.01); lens.add(disc, rim, gl); g.add(lens);
  });
  // bridge: a short gold bar between the rims
  const a = centres[0], b = centres[1]; const mid = a.clone().lerp(b, 0.5); const len = Math.max(1e-4, a.distanceTo(b) - 2 * erG); const bridge = new THREE.Mesh(new THREE.CylinderGeometry(erG * 0.07, erG * 0.07, len, 6), rimMat); bridge.rotation.z = Math.PI / 2; bridge.position.copy(mid).add(new THREE.Vector3(0, erG * 0.25, erG * 0.02)); g.add(bridge);
  // the real asset replaces the procedural parts once it is loaded (the procedural pair stays when the load fails or ?glasses=proc)
  const nAvg = nL.clone().add(nR).normalize(); const procParts = [...g.children]; const mid0 = mid.clone();
  const useAsset = () => { if (procOnly()) return Promise.resolve(false); return loadGlassesAsset().then((src) => {
    const a = src.clone(true); const w = 2 * (t.ex * width + er) * (t.scale ?? 1); a.scale.set(w, w, w * 0.45); /* shorter temple arms: the faces are small round blobs, long arms would float beside the head */ const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nAvg); a.quaternion.copy(q); a.position.copy(mid0).addScaledVector(nAvg, er * (t.push ?? 0.4));
    a.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const old = m.material as THREE.MeshStandardMaterial; m.material = new THREE.MeshLambertMaterial({ map: old.map, side: THREE.DoubleSide }); m.frustumCulled = false; });
    for (const c of procParts) { g.remove(c); } g.add(a); g.userData.asset = true; return true; }).catch(() => { assetP = null; return false; /* a failed fetch must not stay cached: the next glasses retries */ }); };
  // the procedural pair is only the FALLBACK: while the real asset is loading it stays hidden (so the old procedural look never flashes on a slow network), it is shown only when the asset failed or ?glasses=proc
  if (!procOnly()) for (const c of procParts) c.visible = false;
  // convert the layout from the mount-root frame to the carrier frame
  const m = new THREE.Matrix4().multiplyMatrices(toCarrier, root.matrixWorld); g.applyMatrix4(m); carrier.add(g); g.userData.eyeCentre = mid.clone().applyMatrix4(m); g.userData.er = er; g.userData.ready = useAsset().then((ok) => { if (!ok) for (const c of procParts) c.visible = true; return ok; });
  return g;
}
