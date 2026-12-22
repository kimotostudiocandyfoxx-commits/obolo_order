import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonMat } from './paint';
import { ROCKET, DOOR_OPEN_RAD, DOOR_YAW, doorTweenDone, doorTweenValue, rocketIdle, rocketYawToward, DEFAULT_CAM_XZ, type DoorTween, type RocketPlace } from '@/lib/moon3d/rocket';

/**
 * The modelled Moon rocket (public/lab/moon/rocket.glb: Tripo multiview of the owner's concept 1, cleaned by scripts/moonassets/rocket-process.mjs): two meshes, 'base' (the quilted pad and
 * the cloud puffs) and 'rocket' (nose, body, porthole, fins), ~3.2k triangles in total, ONE baked texture (no emissive, no glow), toon-lit like the sofa. Two draws. The rocket rocks a
 * hair about the pad's top (rocketIdle); the base stays still. Loaded before the plaza shows (like the sofa and the shell); null = no rocket.
 *
 * ?rocketdoor=1 loads rocket_door.glb instead (rocket-door-process.mjs): the same rocket with a modelled hatch on its BACK: nodes base, rocket (hull + frame + hinges + step), glass (the porthole's
 * glass dome), door (the leaf, its origin on the hinge: rotation.y swings it), interior (a dark recessed doorway behind the hole, vertex colours). The door opens / closes with a tween (rocket.ts).
 * ?rocketwindow=1 (door model only) turns the porthole into a small WINDOW onto a lit cabin with the seated hero: a stencil portal, see the window peek below.
 */
export const ROCKET_URL = '/lab/moon/rocket.glb', ROCKET_DOOR_URL = '/lab/moon/rocket_door.glb';
export type RocketData = { scene: THREE.Object3D; tris: number; door: boolean; extras: Record<string, unknown> };
const caches = new Map<string, Promise<RocketData | null>>();
export function loadRocketGlb(url = ROCKET_URL): Promise<RocketData | null> {
  let c = caches.get(url);
  if (!c) {
    const door = url === ROCKET_DOOR_URL;
    c = (async () => {
      try {
        const g = await new GLTFLoader().loadAsync(url);
        const need = (door ? ['base', 'rocket', 'door', 'interior', 'glass'] : ['base', 'rocket']).filter((n) => !(g.scene.getObjectByName(n) as THREE.Mesh | undefined)?.isMesh);
        if (need.length) throw new Error(`${url} has no ${need.join(', ')} mesh`);
        let tris = 0;
        g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
        return { scene: g.scene, tris, door, extras: (g.scenes[0]?.userData ?? {}) as Record<string, unknown> };
      } catch (e) { console.warn(`moon3d: ${url} failed, no rocket`, e); return null; }
    })();
    caches.set(url, c);
  }
  return c;
}

export type RocketBuild = {
  group: THREE.Group; tris: number; update: (t: number) => void; place: (p: RocketPlace) => void; dispose: () => void;
  /** the door (null on the plain model) */
  door: null | { open: () => void; close: () => void; openness: () => number; setOpen: (k: number) => void };
  /** the window peek's extra draws and triangles (0 when off) */
  windowCost: { draws: number; tris: number };
};
export type RocketOpts = { reduced?: boolean; window?: { chibi: string } | null };
export function buildRocket(data: RocketData, place: RocketPlace, decorate: <M extends THREE.Material>(m: M, key: string) => M, opts: RocketOpts = {}): RocketBuild {
  const src = data.scene.clone(true);
  const mats: THREE.Material[] = [];
  const extra: { dispose: () => void }[] = [];
  const windowOn = !!(opts.window && data.door);
  src.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const old = m.material as THREE.MeshStandardMaterial;
    const interior = m.name === 'interior';
    const nm = decorate(toonMat(interior ? { color: new THREE.Color(1, 1, 1), vertexColors: true, side: THREE.DoubleSide } : { map: old.map ?? null, color: new THREE.Color(1, 1, 1), side: THREE.FrontSide }), 'rocket' + mats.length);
    if (nm.map) nm.map.colorSpace = THREE.SRGBColorSpace;
    m.material = nm; mats.push(nm);
  });
  const rocket = src.getObjectByName('rocket') as THREE.Mesh;
  // the rocket rocks about a pivot on the pad's top: the hull, and what is fixed to it (glass, door, doorway), sit in a pivot group, the meshes moved back down
  const pivot = new THREE.Group();
  pivot.position.y = ROCKET.padTopY;
  const hullParts = ['rocket', 'glass', 'door', 'interior'].map((n) => src.getObjectByName(n) as THREE.Mesh | undefined).filter((o): o is THREE.Mesh => !!o);
  rocket.parent?.add(pivot);
  for (const o of hullParts) { o.position.y -= ROCKET.padTopY; pivot.add(o); }
  const group = new THREE.Group();
  group.name = 'moon-rocket';
  group.add(src);
  const put = (p: RocketPlace) => { group.scale.setScalar(p.h); group.position.set(p.x, 0, p.z); group.rotation.y = rocketYawToward(p, DEFAULT_CAM_XZ.x, DEFAULT_CAM_XZ.z) + (data.door ? DOOR_YAW : 0); };
  put(place);
  // ---- the door
  const doorNode = src.getObjectByName('door') as THREE.Mesh | undefined;
  let tween: DoorTween = { from: 0, to: 0, t: 99 }, doorK = 0, lastT = 0;
  const applyDoor = (k: number) => { doorK = k; if (doorNode) doorNode.rotation.y = DOOR_OPEN_RAD * k; };
  const door: RocketBuild['door'] = doorNode ? {
    open: () => { if (tween.to === 1 && (!doorTweenDone(tween) || doorK > 0.98)) return; tween = { from: doorK, to: 1, t: 0 }; },
    close: () => { if (tween.to === 0 && (!doorTweenDone(tween) || doorK < 0.02)) return; tween = { from: doorK, to: 0, t: 0 }; },
    openness: () => doorK, setOpen: (k) => { tween = { from: k, to: k > 0.5 ? 1 : 0, t: 99 }; applyDoor(k); },
  } : null;
  // ---- the window peek (stencil portal): the glass dome writes stencil 1 (no colour); the cabin (a dark back disc, a lilac seat, the seated hero's picture) is drawn only where stencil == 1, ignoring depth; then the glass is
  // drawn over it as a see-through layer with its baked highlights. Three small flat draws + the mask, no bloom.
  let windowCost = { draws: 0, tris: 0 };
  const glass = src.getObjectByName('glass') as THREE.Mesh | undefined;
  if (windowOn && glass) {
    const ex = (data.extras.glass ?? { c: [0, 0.59, 0.25], r: 0.12 }) as { c: number[]; r: number };
    const mask = new THREE.Mesh(glass.geometry, decorate(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }), 'rocketMask'));
    mask.renderOrder = 4; pivot.add(mask); mask.position.copy(glass.position);
    // the cabin, in the hull's frame (model units): centre at the glass, a little inside, facing out along the glass's normal (+z, a few degrees to +x)
    const cabin = new THREE.Group();
    cabin.position.set(ex.c[0], ex.c[1] - ROCKET.padTopY, ex.c[2] - 0.07);
    cabin.rotation.y = ROCKET.portholeRad;
    const stencilMat = <M extends THREE.Material>(m: M, key: string): M => { const o = m as unknown as { depthTest: boolean; depthWrite: boolean; stencilWrite: boolean; stencilRef: number; stencilFunc: number }; o.depthTest = false; o.depthWrite = false; o.stencilWrite = true; o.stencilRef = 1; o.stencilFunc = THREE.EqualStencilFunc; return decorate(m, key); };
    const R = ex.r * 1.7;
    const wall = new THREE.Mesh(new THREE.CircleGeometry(R, 20), stencilMat(new THREE.MeshBasicMaterial({ color: '#2d2750' }), 'rocketWall')); wall.position.z = -0.03; wall.renderOrder = 5;
    const seat = new THREE.Mesh(new THREE.CircleGeometry(R * 0.8, 16), stencilMat(new THREE.MeshBasicMaterial({ color: '#8f7fc4' }), 'rocketSeat')); seat.scale.y = 0.4; seat.position.set(0, -R * 0.66, -0.02); seat.renderOrder = 6;
    const tex = new THREE.TextureLoader().load(opts.window!.chibi, (t) => { t.colorSpace = THREE.SRGBColorSpace; });
    const fig = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.5, R * 1.5 * 1.5), stencilMat(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35 }), 'rocketHero')); fig.renderOrder = 7;
    fig.position.set(0, -R * 0.78, -0.01); // only the head and shoulders show through the window
    cabin.add(wall, seat, fig); pivot.add(cabin);
    // the glass itself becomes the see-through layer (still the baked texture: blue, with the highlights)
    const gm = glass.material as THREE.MeshToonMaterial; gm.transparent = true; gm.opacity = 0.4; gm.depthWrite = false; glass.renderOrder = 8;
    windowCost = { draws: 4, tris: 50 + 20 + 16 + 2 };
    extra.push({ dispose: () => { wall.geometry.dispose(); seat.geometry.dispose(); fig.geometry.dispose(); tex.dispose(); (wall.material as THREE.Material).dispose(); (seat.material as THREE.Material).dispose(); (fig.material as THREE.Material).dispose(); (mask.material as THREE.Material).dispose(); } });
  }
  return {
    group, tris: data.tris, place: put, door, windowCost,
    update: (t) => {
      const dt = lastT ? Math.min(0.1, Math.max(0, t - lastT)) : 0; lastT = t;
      const i = rocketIdle(t, opts.reduced); pivot.rotation.set(i.rx, 0, i.rz); pivot.position.y = ROCKET.padTopY + i.dy;
      if (doorNode && !doorTweenDone(tween)) { tween.t += dt; applyDoor(doorTweenValue(tween)); if (doorTweenDone(tween)) applyDoor(tween.to); }
    },
    dispose: () => { mats.forEach((m) => m.dispose()); extra.forEach((e) => e.dispose()); },
  };
}
