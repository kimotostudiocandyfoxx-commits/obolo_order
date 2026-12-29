import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Solid } from '@/lib/meadow/world';
import { FURNITURE, spotOf, type FurnitureDef, type FurnitureState } from '@/lib/moon3d/furniture';
import { flyPose, hoverPose, FLY } from '@/lib/moon3d/furnitureFly';
import { PLANETS as SKY_PLANETS } from '@/lib/moon3d/planets';
import type { PlanetId } from '@/lib/planet/planets';
import { toonMat } from './paint';
import { buildFurniture, trisOf } from './furnitureModel';
import { defaultLayout, type FurnLayout } from '@/lib/moon3d/furnitureLayout';

/**
 * The Moon's furniture in the plaza (design/spec/moon-core/FURNITURE-LAUNCH.md): the 8 pieces as ONE merged mesh (one draw), the walk colliders, tap picking, the item that hovers over a piece while the core call is
 * on its way, and the fly-away (a small card that pops, rises in an arc toward its planet in the sky with a short trail of flat paint dabs; NO glow, NO bloom: plain opaque / alpha-blended materials).
 * Draws: 1 (the pieces) + 1 (the card) + 1 (the trail) = 3. Triangles: about 3k + 4 + 12 x 10. The world owns the frame: it calls `frame(t, dt)` once per frame and `hit(x, y)` from its pick.
 */
export type FurnitureWorldOpts = {
  scene: THREE.Scene;
  camera: THREE.Camera;
  decorate: <M extends THREE.Material>(m: M, key: string) => M;
  /** the world's walk colliders (Jupiter units); the pieces add their own */
  solids: Solid[];
  /** HERO_H (Jupiter units per avatar height) and the walker's radius (avatar heights) */
  hero: number; walkerR: number;
  shadow: (x: number, z: number, sx: number, sz?: number) => void;
  /** a world point (avatar heights, unbent) as the bend draws it, in canvas pixels; z < 1 = in front of the camera */
  project: (x: number, y: number, z: number) => { x: number; y: number; z: number };
  states: Record<string, FurnitureState>;
  /** the member's rotation / design per piece (lib/moon3d/furnitureLayout.ts) */
  layout?: FurnLayout;
  reduced: boolean;
};
export type FlyingItem = { kind: string; /** a picture or a cover's dominant colour (the card's centre); optional */ tint?: string };
export type FurnitureWorld = {
  group: THREE.Group;
  frame: (t: number, dt: number) => void;
  /** the piece under a press (canvas pixels), or null. A sleeping piece is returned too (the page shows its quiet line) */
  hit: (sx: number, sy: number) => string | null;
  /** the item hovers over a piece while the core call is on its way (null = put it away) */
  hover: (id: string | null, item?: FlyingItem) => void;
  /** the fly-away from a piece; `done` is called once when it ends */
  fly: (id: string, item: FlyingItem, done: () => void) => void;
  setStates: (s: Record<string, FurnitureState>) => void;
  /** the member turned or swapped a piece: redraw (one geometry rebuilt, no new draw) */
  setLayout: (l: FurnLayout) => void;
  /** a piece's screen anchor (canvas px): the base and the top, for labels and tests */
  screenOf: (id: string) => { base: { x: number; y: number }; top: { x: number; y: number }; front: boolean } | null;
  stats: () => { tris: number; draws: number; flying: boolean; hovering: string | null; colliders: number; active: number };
  dispose: () => void;
};

const TRAIL_N = 12;
const cardGeo = (song: boolean) => {
  const a = song ? new THREE.CircleGeometry(0.5, 16) : new THREE.PlaneGeometry(1, 1), b = song ? new THREE.CircleGeometry(0.34, 14) : new THREE.PlaneGeometry(0.74, 0.74);
  b.translate(0, 0, 0.004);
  const col = (g: THREE.BufferGeometry, c: THREE.Color) => { const n = g.attributes.position.count, arr = new Float32Array(n * 3); for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); g.deleteAttribute('uv'); return g; };
  return { a: col(a, new THREE.Color('#fff4e2')), b: (c: THREE.Color) => col(b.clone(), c) };
};

export function createFurnitureWorld(o: FurnitureWorldOpts): FurnitureWorld {
  const group = new THREE.Group();
  group.name = 'moon-furniture';
  o.scene.add(group);
  let states = o.states, layout = o.layout ?? defaultLayout();
  const mat = o.decorate(toonMat({ vertexColors: true }), 'furn');
  let mesh: THREE.Mesh | null = null, tris = 0;
  const rebuild = () => {
    if (mesh) { group.remove(mesh); mesh.geometry.dispose(); }
    const g = buildFurniture(states, layout);
    tris = trisOf(g);
    mesh = new THREE.Mesh(g, mat);
    mesh.name = 'furniture'; mesh.frustumCulled = false;
    group.add(mesh);
  };
  rebuild();

  // colliders: a disc round every piece (the hero walks round them, never through)
  const mine: Solid[] = FURNITURE.map((f) => { const s = spotOf(f); return { x: s.x * o.hero, z: s.z * o.hero, yaw: 0, half: 0, r: (f.footprintR + o.walkerR) * o.hero }; });
  for (const c of mine) o.solids.push(c);

  // the card + the trail
  const flat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true });
  const cardMat = o.decorate(flat, 'furncard');
  const cards = { art: cardGeo(false), song: cardGeo(true) };
  const card = new THREE.Group(); card.visible = false; card.renderOrder = 3;
  const cardMesh = new THREE.Mesh(new THREE.BufferGeometry(), cardMat);
  cardMesh.frustumCulled = false;
  card.add(cardMesh);
  group.add(card);
  const dotGeo = new THREE.CircleGeometry(0.5, 10);
  const dotMat = o.decorate(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }), 'furntrail');
  const trail = new THREE.InstancedMesh(dotGeo, dotMat, TRAIL_N);
  trail.frustumCulled = false; trail.count = 0; trail.renderOrder = 2; trail.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TRAIL_N * 3), 3);
  group.add(trail);
  const cardGeoms: THREE.BufferGeometry[] = [];
  const setCard = (item: FlyingItem, planet: PlanetId) => {
    const song = item.kind === 'song' || item.kind === 'voice' || item.kind === 'radio';
    const c = new THREE.Color(item.tint ?? PLAN_COL[planet]);
    const parts = song ? cards.song : cards.art;
    const inner = parts.b(c);
    const merged = mergeTwo(parts.a, inner);
    cardGeoms.push(merged);
    cardMesh.geometry = merged;
    while (cardGeoms.length > 2) cardGeoms.shift()!.dispose();
  };

  type Play = { id: string; planet: PlanetId; t: number; dur: number; done: () => void; sx: number; sz: number; h: number; ex: number; trailT: number[]; trailP: { x: number; y: number; z: number }[] };
  let play: Play | null = null, hovering: { id: string; planet: PlanetId; t0: number } | null = null;
  const m4 = new THREE.Matrix4(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color();
  const tipOf = (f: FurnitureDef) => { const s = spotOf(f); return { x: s.x, z: s.z, h: f.height }; };
  const planetOf = (f: FurnitureDef) => f.planet;
  const skyAz = (p: PlanetId) => SKY_PLANETS.find((q) => q.id === p)?.sky.az ?? 0;
  const place = (x: number, y: number, z: number, s: number, op = 1) => { card.position.set(x, y, z); card.quaternion.copy(o.camera.quaternion); card.scale.setScalar(s); cardMat.opacity = op; card.visible = s > 0.001; };

  function frame(t: number, dt: number) {
    for (const f of FURNITURE) { const s = spotOf(f); o.shadow(s.x, s.z, f.footprintR * 2.4, f.footprintR * 2.1); }
    if (hovering && !play) {
      const f = FURNITURE.find((q) => q.id === hovering!.id)!, tip = tipOf(f), h = hoverPose(t - hovering.t0, tip.h, o.reduced);
      place(tip.x, h.y, tip.z, h.s);
    }
    if (play) {
      play.t += dt;
      const f = FURNITURE.find((q) => q.id === play!.id)!, tip = tipOf(f);
      const pose = flyPose(play.t / play.dur, { x: tip.x, z: tip.z, h: tip.h, azTo: skyAz(f.planet), reduced: o.reduced });
      place(pose.x, pose.y, pose.z, pose.s, pose.a);
      // the trail: a dab every 1/40 s of the flight, each shrinking and fading by its own age
      if (!o.reduced && pose.s > 0.05 && play.t < play.dur) { if (play.trailP.length === 0 || play.t - play.trailT[play.trailT.length - 1] > 0.045) { play.trailP.push({ x: pose.x, y: pose.y, z: pose.z }); play.trailT.push(play.t); if (play.trailP.length > TRAIL_N) { play.trailP.shift(); play.trailT.shift(); } } }
      const c = new THREE.Color(PLAN_COL[f.planet]);
      let n = 0;
      for (let i = 0; i < play.trailP.length; i++) {
        const age = (play.t - play.trailT[i]) / FLY.trailLife, k = Math.max(0, 1 - age);
        if (k <= 0) continue;
        const p = play.trailP[i];
        m4.compose(p3.set(p.x, p.y, p.z), o.camera.quaternion, s3.setScalar(0.22 * k * pose.s + 0.01));
        trail.setMatrixAt(n, m4); trail.setColorAt(n, col.copy(c).lerp(new THREE.Color('#fff4e2'), age * 0.6)); n++;
      }
      trail.count = n; trail.instanceMatrix.needsUpdate = true; if (trail.instanceColor) trail.instanceColor.needsUpdate = true;
      if (play.t >= play.dur) { const d = play.done; play = null; card.visible = false; trail.count = 0; hovering = null; d(); }
    } else if (trail.count) trail.count = 0;
  }

  const screenOf = (id: string) => {
    const f = FURNITURE.find((q) => q.id === id);
    if (!f) return null;
    const s = spotOf(f), b = o.project(s.x, 0, s.z), tp = o.project(s.x, f.height, s.z);
    return { base: { x: b.x, y: b.y }, top: { x: tp.x, y: tp.y }, front: b.z < 1 };
  };
  const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, u = L2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
    return Math.hypot(px - (ax + dx * u), py - (ay + dy * u));
  };
  /** a press hits the piece whose base-to-top line is nearest within its footprint radius on screen (at least 30 px: a thumb), the nearest of two overlapping ones wins */
  function hit(sx: number, sy: number): string | null {
    let best: { id: string; d: number } | null = null;
    for (const f of FURNITURE) {
      const s = spotOf(f), b = o.project(s.x, 0, s.z), tp = o.project(s.x, f.height, s.z);
      if (b.z >= 1) continue;
      const e = o.project(s.x + f.footprintR, 0, s.z), rpx = Math.max(Math.hypot(e.x - b.x, e.y - b.y) * 1.15, 30);
      const sc = segDist(sx, sy, b.x, b.y, tp.x, tp.y) / rpx;
      if (sc < 1 && (!best || sc < best.d)) best = { id: f.id, d: sc };
    }
    return best?.id ?? null;
  }

  return {
    group, frame, hit, screenOf,
    hover(id, item) {
      if (!id) { hovering = null; if (!play) card.visible = false; return; }
      const f = FURNITURE.find((q) => q.id === id);
      if (!f) return;
      setCard(item ?? { kind: f.kind }, planetOf(f));
      hovering = { id, planet: f.planet, t0: performance.now() / 1000 };
    },
    fly(id, item, done) {
      const f = FURNITURE.find((q) => q.id === id);
      if (!f) { done(); return; }
      setCard(item, planetOf(f));
      const tip = tipOf(f);
      play = { id, planet: f.planet, t: 0, dur: o.reduced ? FLY.reducedS : FLY.s, done, sx: tip.x, sz: tip.z, h: tip.h, ex: 0, trailT: [], trailP: [] };
    },
    setStates(s) { states = s; rebuild(); },
    setLayout(l) { layout = l; rebuild(); },
    stats: () => ({ tris: tris + 4 + (play ? TRAIL_N * 10 : 0), draws: 1 + (card.visible ? 1 : 0) + (trail.count ? 1 : 0), flying: !!play, hovering: hovering?.id ?? null, colliders: mine.length, active: FURNITURE.filter((f) => states[f.id] === 'active').length }),
    dispose() {
      for (const c of mine) { const i = o.solids.indexOf(c); if (i >= 0) o.solids.splice(i, 1); }
      mesh?.geometry.dispose(); mat.dispose(); flat.dispose(); cardMat.dispose(); dotGeo.dispose(); dotMat.dispose(); trail.dispose();
      cards.art.a.dispose(); cards.song.a.dispose(); for (const g of cardGeoms) g.dispose(); cardMesh.geometry.dispose();
      o.scene.remove(group);
    },
  };
}

/** the planets' flat colours (the member-colour hues of lib/planet/planets.ts, as light pastels) for the card centre and the trail */
const PLAN_COL: Record<PlanetId, string> = { jupiter: '#9ccf8a', saturn: '#f6dc8a', mercury: '#8fd6cf', venus: '#f29a8c', pluto: '#b7a5e0', mars: '#f2a3b8', uranus: '#9fd0ee', neptune: '#8da8ee' };

function mergeTwo(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const x = a.index ? a.toNonIndexed() : a.clone(), y = b.index ? b.toNonIndexed() : b.clone();
  for (const g of [x, y]) g.deleteAttribute('uv');
  const m = mergeGeometries([x, y], false)!;
  x.dispose(); y.dispose();
  return m;
}
