// QA harness for the riding pose (lib/rider): window.__r = { load, cam, step, draw, ... }. Bundled by build.sh, driven by qa/*.mjs. See design/spec/moon-core/RIDER.md.
import * as THREE from 'three';
import { createMount, createRider, MOUNT_TUNE, type Mount, type Rider, type RideForm } from '@/lib/rider/rider';
import { RIDE_DEFAULT } from '@/lib/rider/ridePose';
import { clipReport, flipReport, bowlEscape, armsClearance } from '@/lib/rider/clipCheck';
import { createBati, type BatiCompanion } from '@/components/moon3d/avatar';
import { loadAnimal3d } from '@/lib/animal3d/loadAnimal';
import { bakeRiderSprite, createBakeEnv, riderSnapKey } from '@/lib/rider/bakeRider';
import { flightAt } from '@/lib/rider/rider';

const q = new URLSearchParams(location.search); const W = +(q.get('w') ?? 390), H = +(q.get('h') ?? 844), DSF = +(q.get('dsf') ?? 1);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false }); renderer.outputColorSpace = q.get('srgb') === '1' ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace; /* ?srgb=1 = the real app's pipeline (the planet-mini scenes are lit for sRGB output): the wing outline colours are judged with it */ renderer.setPixelRatio(DSF); renderer.setSize(W, H);
document.body.style.margin = '0'; document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(q.get('bg') ?? '#dfe9f5');
scene.add(new THREE.AmbientLight(0xffffff, 2.2)); const dl = new THREE.DirectionalLight(0xffffff, 2); dl.position.set(2, 4, 3); scene.add(dl);
const camera = new THREE.PerspectiveCamera(28, W / H, 0.02, 60);
let benv: ReturnType<typeof createBakeEnv> | null = null;
let mount: Mount | null = null, rider: Rider | null = null, mountForm: string | null = null;
const CAMS: Record<string, { yaw: number; pitch: number; dist: number; fov: number; dy?: number }> = {
  side: { yaw: 90, pitch: 4, dist: 3.3, fov: 28 }, q34: { yaw: 40, pitch: 12, dist: 3.3, fov: 28 }, front: { yaw: 0, pitch: 6, dist: 3.3, fov: 28 }, back: { yaw: 180, pitch: 8, dist: 3.3, fov: 28 }, top: { yaw: 25, pitch: 55, dist: 3.3, fov: 28 }, icon: { yaw: 30, pitch: 10, dist: 3, fov: 28 }, below: { yaw: 30, pitch: -40, dist: 3.3, fov: 28 }, below2: { yaw: 150, pitch: -25, dist: 3.3, fov: 28 }, lowside: { yaw: 90, pitch: -8, dist: 3.3, fov: 28 },
};
let focus = new THREE.Vector3(), radius = 1;
let bare: BatiCompanion | null = null; let focusSeat = false; let fixedFocus: THREE.Vector3 | null = null;
function frame() { if (!mount) return; mount.root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(mount.root); focus = bb.getCenter(new THREE.Vector3()); const s = bb.getSize(new THREE.Vector3()); radius = Math.max(s.x, s.y, s.z); }
function place(name: string | object, zoom = 1) {
  const c = typeof name === 'string' ? CAMS[name] : { ...CAMS.q34, ...(name as object) }; const p = (c.pitch * Math.PI) / 180, y = (c.yaw * Math.PI) / 180;
  camera.fov = c.fov; camera.aspect = W / H; camera.updateProjectionMatrix();
  const d = (radius * 0.5) / Math.tan((c.fov * Math.PI) / 360) / (W / H > 0.7 ? 1 : (W / H) / 0.7) * 1.18 / zoom;
  camera.position.set(focus.x + Math.sin(y) * Math.cos(p) * d, focus.y + Math.sin(p) * d, focus.z + Math.cos(y) * Math.cos(p) * d); camera.lookAt(focus.x, focus.y + (c.dy ?? 0) * radius, focus.z);
}
const api = {
  ready: true, forms: Object.keys(MOUNT_TUNE), defaults: RIDE_DEFAULT,
  async load(o: { mount?: object; form: RideForm; animal: string; colour: string; look?: string | null; robe?: string; over?: object; noRider?: boolean }) {
    if (rider) { rider.dispose(); rider = null; }
    const mk = o.form + JSON.stringify(o.mount ?? {}); if (!mount || mountForm !== mk) { if (mount) { mount.bati.dispose(); } mount = await createMount(o.form, { ...MOUNT_TUNE[o.form], ...(o.mount ?? {}) } as never); mountForm = mk as never; scene.add(mount.root); { const gg = mount.root.getObjectByName('batiGlasses'); if (gg) await gg.userData.ready; } }
    if (!o.noRider) rider = await createRider(o.animal as never, o.colour as never, (o.look ?? 'normal') as never, mount, { ...(o.over ?? {}), robe: (o.robe ?? 'classic') as never } as never);
    frame(); const bb = new THREE.Box3().setFromObject(mount.root);
    return { box: [mount.box.min.toArray(), mount.box.max.toArray()], width: mount.width, length: mount.length, seat: mount.seatNode.position.toArray(), all: [bb.min.toArray(), bb.max.toArray()], tris: rider?.animal.triangles, carrierScale: mount.bowl?.userData.carrierScale, bowl: mount.bowl ? { pos: mount.bowl.position.toArray(), box: mount.bowl.geometry.boundingBox } : null };
  },
  step(dt: number, n = 1) { for (let i = 0; i < n; i++) { if (rider) rider.update(dt); else mount?.bati.tick(dt); } },
  draw(cam: string | object = 'q34', zoom = 1, seat = false, fixed = false) { focusSeat = seat; if (fixed) { /* keep the focus */ } else if (seat && rider) { const p = rider.group.getWorldPosition(new THREE.Vector3()); focus.copy(p).add(new THREE.Vector3(0, radius * 0.1, 0)); } else frame(); place(cam, zoom); renderer.render(scene, camera); return renderer.info.render; },
  setTune(t: object) { if (rider) Object.assign(rider.tune, t); },
  rider: () => rider, mount: () => mount,
  /** per-vertex clip report of the CPU-skinned rider against the mount body (see lib/rider/clipCheck.ts) */
  clip() { return rider && mount ? clipReport(rider, mount) : null; },
  /** flight: place the mount for time t and advance by dt (the mount ticks its own wings) */
  flyStep(t: number, dt: number, k = 1) { if (bare) { flightAt(t, bare.root, k); bare.tick(dt); return; } if (mount) flightAt(t, mount.root, k); if (rider) rider.update(dt); else mount?.bati.tick(dt); },
  /** on-device style bake of the current rider into a px x px transparent canvas; returns a PNG data URL + the timing + the cache key */
  bake(px: number, view: 'q3' | 'front' = 'q3', key = ['', '', '', ''], fit: 'all' | 'rider' = 'all') { if (!rider) return null; benv ??= createBakeEnv(renderer, 256); const t0 = performance.now(); const cv = bakeRiderSprite(renderer, benv, rider, px, view, fit); const ms = performance.now() - t0; return { url: cv.toDataURL('image/png'), ms, key: riderSnapKey(key[0], key[1], key[2], key[3], px) }; },
  budget() { if (!mount || !rider) return null; place('q34', 1); renderer.info.autoReset = false; const one = () => { renderer.info.reset(); renderer.render(scene, camera); return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; };
    rider.group.visible = false; rider.mount.root.traverse((o) => { if (o.name === 'rein') o.visible = false; }); const m = one(); rider.group.visible = true; const both = one(); renderer.info.autoReset = true; return { mount: m, withRider: both, rider: { calls: both.calls - m.calls, tris: both.tris - m.tris } }; },
  stats() { const r = rider; return r ? { riderTris: r.animal.triangles } : null; },
  /** reference: the same hem-flip metric on the plain animal (no mount) in a gait clip, for comparison with the riding pose */
  async refFlips(animal: string, clip: string, speed: number) { const a = await loadAnimal3d(animal as never); await a.setStyle('sakura' as never, 'normal'); scene.add(a.root); a.play(clip as never, { speed, blend: 0 }); let worst = 0, worstAll = 0, ht = 0; for (let i = 0; i < 90; i++) { a.update(1 / 30); if (i > 20 && i % 4 === 0) { const f = flipReport({ animal: a }); worst = Math.max(worst, f.pct); worstAll = Math.max(worstAll, (100 * f.allFlipped) / f.tris); ht = f.hemTris; } } scene.remove(a.root); a.dispose(); return { clip, hemFlipPct: worst, allFlipPct: worstAll, hemTris: ht }; },
  /** N live riders in one scene (a Jupiter crowd): the frame's draws / triangles and the JS cost of the update (mount tick + pose + IK + reins) */
  async crowd(n: number, form: RideForm = 'jupiter') {
    if (rider) { rider.dispose(); rider = null; } if (mount) { mount.bati.dispose(); mount = null; }
    const ids = ['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer', 'hamster', 'koala']; const cols = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri']; const rs: Rider[] = []; const t0 = performance.now();
    for (let i = 0; i < n; i++) { const m = await createMount(form); const r = await createRider(ids[i % 8] as never, cols[(i * 3) % 8] as never, 'normal' as never, m); const a = (i / n) * Math.PI * 2; m.root.position.set(Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2); m.root.rotation.y = -a + Math.PI; scene.add(m.root); rs.push(r); }
    const loadMs = performance.now() - t0; let acc = 0; for (let k = 0; k < 40; k++) { const t1 = performance.now(); for (const r of rs) r.update(1 / 30); acc += performance.now() - t1; }
    camera.position.set(0, 5, 6.5); camera.lookAt(0, 0.4, 0); camera.fov = 40; camera.aspect = W / H; camera.updateProjectionMatrix(); renderer.info.autoReset = false; renderer.info.reset(); renderer.render(scene, camera); const info = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; renderer.info.autoReset = true;
    const mem = { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures };
    for (const r of rs) { const m = r.mount; r.dispose(); m.bati.dispose(); }
    return { n, loadMs, updateMsPerFrame: acc / 40, perRiderMs: acc / 40 / n, ...info, ...mem };
  },
  /** a bare Bati (any form: jupiter / mercury / moon), for the glasses preview (page opened with &glasses=1) */
  async loadBare(form: string) { if (rider) { rider.dispose(); rider = null; } if (mount) { mount.bati.dispose(); mount = null; } if (bare) { bare.dispose(); bare = null; } bare = await createBati(form as never); scene.add(bare.root); { const gg = bare.root.getObjectByName('batiGlasses'); if (gg) await gg.userData.ready; } bare.tick(0.016); bare.root.updateMatrixWorld(true); const g = bare.root.getObjectByName('batiGlasses'); return { glasses: !!g, er: g?.userData.er }; },
  stepBare(dt: number, n = 1) { for (let i = 0; i < n; i++) bare?.tick(dt); },
  /** camera on the glasses: yaw / pitch in deg, dist in multiples of the lens radius */
  drawFace(yaw: number, pitch: number, dist: number, fov = 28) { const root = bare?.root ?? mount?.root; const g = root?.getObjectByName('batiGlasses'); if (!root || !g) return false; root.updateMatrixWorld(true); const c = (g.userData.eyeCentre as THREE.Vector3).clone(); g.parent!.localToWorld(c); const er = (g.userData.er as number) * g.getWorldScale(new THREE.Vector3()).x; const d = dist * er; const p = (pitch * Math.PI) / 180, y = (yaw * Math.PI) / 180; camera.fov = fov; camera.aspect = W / H; camera.updateProjectionMatrix(); camera.position.set(c.x + Math.sin(y) * Math.cos(p) * d, c.y + Math.sin(p) * d, c.z + Math.cos(y) * Math.cos(p) * d); camera.lookAt(c); renderer.render(scene, camera); return true; },
  clearance() { return mount ? armsClearance(rider, mount) : null; },
  escape() { return mount?.bowl ? bowlEscape(mount) : null; },
  flips() { return rider ? flipReport(rider) : null; },
  /** hide the mount (the rider stays): a contrasting background shows every see-through hole of the rider */
  /** screen box (css px) around both legs' hip / knee / ankle joints in the last draw(): where a see-through hole counts as 'thigh / knee' */
  legBox(pad = 0.07) { if (!rider) return null; const rig = rider.animal.rig!; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const v = new THREE.Vector3(); for (const n of ['upperLegL', 'lowerLegL', 'footL', 'upperLegR', 'lowerLegR', 'footR'] as const) { const b = rig.bones[n]; b.getWorldPosition(v); const sc = rider.group.getWorldScale(new THREE.Vector3()).x * rider.animal.root.scale.x; for (const o of [[pad * sc, 0, 0], [-pad * sc, 0, 0], [0, pad * sc, 0], [0, -pad * sc, 0]]) { const q = v.clone().add(new THREE.Vector3(o[0], o[1], o[2])).project(camera); const X = (q.x * 0.5 + 0.5) * W, Y = (0.5 - q.y * 0.5) * H; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } } return [x0, y0, x1, y1]; },
  hideMount(on: boolean) { if (!mount) return; mount.root.traverse((o) => { if (o === mount!.root || rider?.group === o) return; let p: THREE.Object3D | null = o; let inRider = false; while (p) { if (p === rider?.group) inRider = true; p = p.parent; } if (!inRider && (o as THREE.Mesh).isMesh) o.visible = !on; }); },
  /** the rider's CURRENT bone pose (quaternions + the hips offset from its rest position) in the format of rig/qa/cpurender.mjs, so the CPU renderer / flip counter can replay the exact riding pose */
  dumpPose() { if (!rider) return null; const rig = rider.animal.rig!; const o: Record<string, number[]> = {}; for (const n of Object.keys(rig.bones)) { const q = rig.bones[n as never].quaternion; o[n] = [q.x, q.y, q.z, q.w]; } const h = rig.bones.hips.position; const d = rig.dims.hips; (o as Record<string, unknown>).__hips = [h.x - d[0], h.y - d[1], h.z - d[2]]; return o; },
  /** fly for `sec` seconds and dump `n` evenly spaced poses of the last loop */
  flyDump(n: number, k = 1.6) { const out: Record<string, number[]>[] = []; if (!rider || !mount) return out; const dt = 1 / 30; let t = 0; const want = Array.from({ length: n }, (_, i) => 4 + (i * 4) / n); while (want.length) { flightAt(t, mount.root, k); rider.update(dt); if (t + 1e-9 >= want[0]) { want.shift(); out.push(api.dumpPose()!); } t += dt; } return out; },
  /** fly for `sec` seconds (30 fps steps) and sample the clip + hem-flip reports every `every` seconds: the worst of each */
  sweep(sec: number, every = 0.4, k = 1) { const out: Record<string, number> = { minArmsToRider: 9, minArmsToGlasses: 9, minArmsToBowl: 9, maxInside: 0, maxDepth: 0, maxPct: 0, maxFlipPct: 0, maxFlipped: 0, hemTris: 0, samples: 0 }; if (!rider || !mount) return out; let t = 0, nx = 0; while (t < sec) { flightAt(t, mount.root, k); rider.update(1 / 30); t += 1 / 30; if (t >= nx) { nx += every; const c = clipReport(rider, mount); const f = flipReport(rider); out.maxInside = Math.max(out.maxInside, c.inside); out.maxPct = Math.max(out.maxPct, c.insidePct); out.maxDepth = Math.max(out.maxDepth, c.maxDepth); out.maxFlipPct = Math.max(out.maxFlipPct, f.pct); out.maxFlipped = Math.max(out.maxFlipped, f.flipped); out.hemTris = f.hemTris; out.samples++; const cl = armsClearance(rider, mount); if (cl) { if (cl.armsToRider !== null) out.minArmsToRider = Math.min(out.minArmsToRider, cl.armsToRider); if (cl.armsToGlasses !== null) out.minArmsToGlasses = Math.min(out.minArmsToGlasses, cl.armsToGlasses); if (cl.armsToBowl !== null) out.minArmsToBowl = Math.min(out.minArmsToBowl, cl.armsToBowl); } } } return out; },
  frameInfo() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
};
(window as unknown as { __r: typeof api }).__r = api;
