import * as THREE from 'three';
import { ROCKET_SPEED } from '@/lib/moon3d/rocketSpeed';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonMat } from './paint';
import { tintMember } from './memberTint';
import { splitFinRemnants } from '@/lib/moon3d/rocketFins';
import { ROCKET, DOOR_OPEN_RAD, rocketDoorYaw, doorTweenDone, doorTweenValue, rocketIdle, type DoorTween, type RocketPlace, type V3 } from '@/lib/moon3d/rocket';

/**
 * The Moon rocket (public/lab/moon/rocket_door.glb: Tripo multiview of the owner's concept 1 with a back door, cut up by scripts/moonassets/rocket-door-process.mjs): ~4.3k triangles, ONE baked texture (no emissive,
 * no glow), toon-lit like the sofa. Nodes: base (the quilted pad and the cloud puffs, stays on the ground), rocket (hull, frame, hinges, step, fins), glass (the porthole's glass dome, a separate tinted
 * node), door (the leaf, its origin on the hinge: rotation.y swings it) and interior (a dark recessed doorway behind the hole, vertex colours). 5 draws. The hull rocks a hair about the pad's top
 * (rocketIdle) and carries the glass, door and doorway with it. The door opens / closes with a tween (lib/moon3d/rocket.ts). `flight` lifts the hull + glass + door + doorway off the pad (the launch
 * prototype, lib/moon3d/rocketLaunch.ts) with a painted flame; the base stays. Loaded before the plaza shows (like the sofa and the shell); null = no rocket.
 */
export const ROCKET_URL = '/lab/moon/rocket_door.glb';
export type RocketData = { scene: THREE.Object3D; tris: number; extras: Record<string, unknown> };
let cache: Promise<RocketData | null> | null = null;
export function loadRocketGlb(url = ROCKET_URL): Promise<RocketData | null> {
  cache ??= (async () => {
    try {
      const g = await new GLTFLoader().loadAsync(url);
      const need = ['base', 'rocket', 'glass', 'door', 'interior'].filter((n) => !(g.scene.getObjectByName(n) as THREE.Mesh | undefined)?.isMesh);
      if (need.length) throw new Error(`${url} has no ${need.join(', ')} mesh`);
      let tris = 0;
      g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
      return { scene: g.scene, tris, extras: (g.scenes[0]?.userData ?? {}) as Record<string, unknown> };
    } catch (e) { console.warn(`moon3d: ${url} failed, no rocket`, e); return null; }
  })();
  return cache;
}

/** the painted flame: a few soft brush tongues, flat colours with a streaky edge (no glow, no additive blending) */
function flameTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d')!;
  const tongue = (w: number, h: number, col: string, a: number, wob: number) => {
    g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.moveTo(64, 0);
    g.bezierCurveTo(64 + w * 1.1, h * 0.15 + wob, 64 + w * 0.9, h * 0.6, 64 + wob * 0.6, h);
    g.bezierCurveTo(64 - w * 0.9, h * 0.6, 64 - w * 1.1, h * 0.15 - wob, 64, 0); g.fill();
  };
  tongue(52, 250, '#ff9aa8', 0.92, 4); tongue(40, 215, '#ffbf8a', 0.95, -3); tongue(27, 170, '#ffe3a6', 0.97, 3); tongue(14, 115, '#fff8de', 1, -2);
  g.globalAlpha = 0.55; g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? '#ff7f9a' : '#ffd18a'; g.lineWidth = 2 + (i % 3); const x = 64 + (i - 4) * 9; g.beginPath(); g.moveTo(x * 0.5 + 32, 10 + i * 4); g.quadraticCurveTo(x, 90 + i * 8, 64 + (x - 64) * 0.35, 170 + i * 6); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export type FlightPose = { offset: V3; dir: V3 | null; squash: number; wobble: number; flame: number; t: number; /** 1 = full size, toward 0 as it arrives at the planet */ size?: number };
export type RocketBuild = {
  group: THREE.Group; tris: number; update: (t: number) => void; place: (p: RocketPlace) => void; dispose: () => void;
  door: { open: () => void; close: () => void; openness: () => number; setOpen: (k: number) => void };
  /** the launch: the hull flies (world offset from the pad), `reset` puts it back */
  flight: { set: (p: FlightPose) => void; reset: () => void; active: () => boolean };
};
export type RocketOpts = { reduced?: boolean };
export function buildRocket(data: RocketData, place: RocketPlace, decorate: <M extends THREE.Material>(m: M, key: string) => M, opts: RocketOpts = {}): RocketBuild {
  const src = data.scene.clone(true);
  const mats: THREE.Material[] = [];
  src.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const old = m.material as THREE.MeshStandardMaterial;
    const interior = m.name === 'interior', glass = m.name === 'glass';
    // the glass keeps its baked texture but is its own node with its own material, a little cooler (a tint) so it reads as glass against the cream hull
    const nm = decorate(toonMat(interior ? { color: new THREE.Color(1, 1, 1), vertexColors: true, side: THREE.DoubleSide } : { map: old.map ?? null, color: glass ? new THREE.Color(0.9, 0.95, 1.12) : new THREE.Color(1, 1, 1), side: THREE.FrontSide }), 'rocket' + mats.length);
    if (nm.map) nm.map.colorSpace = THREE.SRGBColorSpace;
    if (!interior && !glass && m.name !== 'base') tintMember(nm as THREE.MeshToonMaterial, 'rocket_door'); // member colour (?mc=, off by default); the pad ('base') stays untinted (owner decision 12/22)
    m.material = nm; mats.push(nm);
  });
  const rocket = src.getObjectByName('rocket') as THREE.Mesh;
  // the fins' outer tips were left in `base` by the model's cut: they would stay on the pad when the hull lifts (the launch, the Temple's landing); they move to the hull (lib/moon3d/rocketFins.ts)
  { const baseM = src.getObjectByName('base') as THREE.Mesh | undefined;
    if (baseM?.isMesh && rocket.parent) {
      const sp = splitFinRemnants(baseM.geometry);
      if (sp.parts) {
        src.updateMatrixWorld(true);
        baseM.geometry = sp.main;
        const fins = new THREE.Mesh(sp.parts, baseM.material); fins.name = 'fins'; fins.castShadow = false;
        fins.applyMatrix4(new THREE.Matrix4().copy(rocket.parent.matrixWorld).invert().multiply(baseM.matrixWorld));
        rocket.parent.add(fins);
      }
    } }
  // the hull rocks about a pivot on the pad's top: the hull and what is fixed to it (glass, door, doorway) sit in a pivot group, the meshes moved back down
  const pivot = new THREE.Group();
  pivot.position.y = ROCKET.padTopY;
  rocket.parent?.add(pivot);
  for (const n of ['rocket', 'fins', 'glass', 'door', 'interior']) { const o = src.getObjectByName(n) as THREE.Mesh | undefined; if (!o) continue; o.position.y -= ROCKET.padTopY; pivot.add(o); }
  const group = new THREE.Group();
  group.name = 'moon-rocket';
  group.add(src);
  const put = (p: RocketPlace) => { group.scale.setScalar(p.h); group.position.set(p.x, 0, p.z); group.rotation.y = rocketDoorYaw(p); };
  put(place);
  // ---- the door
  const doorNode = src.getObjectByName('door') as THREE.Mesh;
  let tween: DoorTween = { from: 0, to: 0, t: 99 }, doorK = 0, lastT = 0;
  const applyDoor = (k: number) => { doorK = k; doorNode.rotation.y = DOOR_OPEN_RAD * k; };
  const door: RocketBuild['door'] = {
    open: () => { if (tween.to === 1 && (!doorTweenDone(tween) || doorK > 0.98)) return; tween = { from: doorK, to: 1, t: 0 }; },
    close: () => { if (tween.to === 0 && (!doorTweenDone(tween) || doorK < 0.02)) return; tween = { from: doorK, to: 0, t: 0 }; },
    openness: () => doorK, setOpen: (k) => { tween = { from: k, to: k > 0.5 ? 1 : 0, t: 99 }; applyDoor(k); },
  };
  // ---- the flame (only while flying): two crossed painted quads in one draw, under the hull's collar
  const tex = flameTexture();
  const fg = new THREE.BufferGeometry();
  { const W = 0.1, Hh = 0.3, pos: number[] = [], uv: number[] = [], idx: number[] = []; for (const a of [0, Math.PI / 2]) { const cx = Math.cos(a) * W, cz = Math.sin(a) * W, b = pos.length / 3; pos.push(-cx, 0, -cz, cx, 0, cz, cx, -Hh, cz, -cx, -Hh, -cz); uv.push(0, 1, 1, 1, 1, 0, 0, 0); idx.push(b, b + 2, b + 1, b, b + 3, b + 2); } fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fg.setIndex(idx); }
  const flameMat = decorate(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), 'rocketFlame');
  const flame = new THREE.Mesh(fg, flameMat); flame.position.set(0, -0.045, 0); flame.visible = false; flame.renderOrder = 3; flame.frustumCulled = false;
  pivot.add(flame);
  // the pad's bare middle once the hull has left: the cut-out under the hull would show as a dark hole, so a quilted lilac disc with a stitched ring lies there while it flies
  const sc = document.createElement('canvas'); sc.width = sc.height = 128; { const g = sc.getContext('2d')!; g.fillStyle = '#c3b3ee'; g.beginPath(); g.arc(64, 64, 62, 0, 6.3); g.fill(); g.strokeStyle = '#8e7bc4'; g.lineWidth = 3; g.setLineDash([9, 7]); g.beginPath(); g.arc(64, 64, 50, 0, 6.3); g.stroke(); g.fillStyle = '#d9cdf6'; g.beginPath(); g.arc(64, 64, 26, 0, 6.3); g.fill(); }
  const scTex = new THREE.CanvasTexture(sc); scTex.colorSpace = THREE.SRGBColorSpace;
  const scorchMat = decorate(toonMat({ map: scTex, side: THREE.DoubleSide }), 'rocketScorch');
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(0.19, 24), scorchMat); scorch.rotation.x = -Math.PI / 2; scorch.position.y = ROCKET.padTopY - 0.012; scorch.visible = false;
  src.add(scorch);
  // the hull's open underside (seen from below once it flies): a lilac cap under the collar
  const cap = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20), scorchMat); cap.rotation.x = Math.PI / 2; cap.position.set(0, -0.052, 0); cap.visible = false; pivot.add(cap);
  let flying = false;
  // the far ground bend moves the hull on the GPU, so the CPU's box test (at its unbent place) would wrongly cull it while it flies: culling is off only then (off screen it costs no draws at rest)
  const cull = (on: boolean) => src.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = on; });
  const flight: RocketBuild['flight'] = {
    active: () => flying,
    reset: () => { cull(true); flying = false; flame.visible = false; scorch.visible = false; cap.visible = false; pivot.quaternion.identity(); pivot.scale.set(1, 1, 1); pivot.position.set(0, ROCKET.padTopY, 0); },
    set: (p) => {
      if (!flying) cull(false);
      flying = true; scorch.visible = cap.visible = p.offset.y > 0.02 || p.offset.x !== 0 || p.offset.z !== 0;
      const yaw = group.rotation.y, cy = Math.cos(-yaw), sy = Math.sin(-yaw), h = group.scale.x; // world -> the group's local frame
      const loc = (v: V3) => ({ x: (v.x * cy + v.z * sy) / h, y: v.y / h, z: (-v.x * sy + v.z * cy) / h });
      const o = loc(p.offset);
      pivot.position.set(o.x, ROCKET.padTopY + o.y, o.z);
      const dl = p.dir ? loc(p.dir) : { x: 0, y: 1, z: 0 };
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dl.x, dl.y, dl.z).normalize());
      q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p.wobble, 0, p.wobble * 0.7)));
      pivot.quaternion.copy(q);
      const sz = Math.max(0.001, p.size ?? 1);
      pivot.scale.set((1 + 0.05 * p.squash) * sz, (1 - 0.09 * p.squash) * sz, (1 + 0.05 * p.squash) * sz);
      flame.visible = p.flame > 0.02;
      const fl = p.flame * (0.88 + 0.16 * Math.sin(p.t * 41) + 0.07 * Math.sin(p.t * 23));
      flame.scale.set(0.8 + 0.5 * p.flame, Math.max(0.01, fl * 1.15), 0.8 + 0.5 * p.flame); flame.rotation.y = p.t * 3;
    },
  };
  return {
    group, tris: data.tris, place: put, door, flight,
    update: (t) => {
      const dt = lastT ? Math.min(0.1, Math.max(0, t - lastT)) : 0; lastT = t;
      if (!flying) { const i = rocketIdle(t, opts.reduced); pivot.rotation.set(i.rx, 0, i.rz); pivot.position.y = ROCKET.padTopY + i.dy; }
      if (!doorTweenDone(tween)) { tween.t += dt * ROCKET_SPEED; applyDoor(doorTweenValue(tween)); if (doorTweenDone(tween)) applyDoor(tween.to); }
    },
    dispose: () => { mats.forEach((m) => m.dispose()); scorch.geometry.dispose(); cap.geometry.dispose(); scorchMat.dispose(); scTex.dispose(); fg.dispose(); flameMat.dispose(); tex.dispose(); },
  };
}
