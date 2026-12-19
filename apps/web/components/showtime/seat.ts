import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from '@/components/meadow/look';
import { FLAGS, hullMaterial, INK_SHODO } from '@/components/meadow/extras';
import { INK_MERGE, inkTwin, withInk } from '@/components/meadow/inkMerge';
import { START, type Solid, type TreeSpot } from '@/lib/meadow/world';
import type { PlanetConfig } from '@/lib/planet/planets';
import { currentPlanet } from '@/lib/planet/current';
import { paint } from './sofaModel';
import { SOFA_INK, SOFA_PALETTE as C, brushy, currentSofaGeometry } from './sofaVariants';
import { shellSeatGeometry, shellSofaGeometry } from './shellSeat';
import { showtimeThemeOf } from '@/lib/showtime/theme';
import { CLAM_SEAT_BOX, clamGlbOn, clamMaterial, fitClam, loadClam } from './clamModel';

/**
 * The one-person Showtime seats at the oshi trees (client 2026-12-19): the cloud sofa in miniature (same patchwork, toon, ink) at the root of
 * each ring tree (the home plaza's 8 and an island's sub trees), its back to the tree, facing the plaza's middle. Sitting plays ONLY that
 * tree's posts (lib/showtime/source.ts { kind: 'tree' }).
 *   - a seat shows only when the player is near (SEAT_NEAR), at most SEAT_MAX at once (the nearest), with a soft pop in / out (instant with
 *     reduced motion): no clutter at a distance
 *   - cost: ONE instanced mesh for every seat (+ its ink hull twin sharing the instance matrices): 2 draws in all, ~1.3k triangles each
 *   - the planet config's `seat` (lib/planet) picks the design and a tint; none = the template cloud seat, world-tinted on a placeholder planet
 */
export const SEAT_NEAR = 9;
export const SEAT_MAX = 2;
/** flying onto a seat (within this of its centre) sits down */
export const SEAT_SIT_R = 1.3;
/** how far from the tree's centre the seat stands (just clear of the trunk's root flare) */
export const SEAT_OFF = 2.5;

/** the seat's sideways share (of SEAT_OFF) when it steps aside from the door: clear of the door card's half width */
export const DOOR_CLEAR = 0.8;
/** a tree this far toward the camera's side (|uz| of the way to the middle) seats beside its trunk, not behind it */
export const SWING_UZ = 0.3;
/** a reef islet's seat: on its sand, at the door's flank */
export const REEF_SEAT_OFF = 2.9;

export type SeatSpot = { uid: number; x: number; z: number; yaw: number };

/** a ring tree's seat: on the side toward the plaza's middle (the home tree / an island's big tree at the origin), back to its own tree; a
 *  south-half tree's seat beside its trunk (in view of the fixed camera) */
export function seatSpotOf(t: Pick<TreeSpot, 'x' | 'z' | 'uid'>): SeatSpot {
  if (currentPlanet().world.style === 'reef') {
    // Mercury's oshi islands (components/planet/reef): the shell's door faces the plaza's start; the seat stands on the islet's sand at
    // the door's flank (about 80 degrees round from it, on the side toward the plaza's middle), never in front of the door
    const dl = Math.hypot(START.x - t.x, START.z - t.z) || 1, ddx = (START.x - t.x) / dl, ddz = (START.z - t.z) / dl;
    const pick = (sg: number) => { const a = sg * 1.4, c = Math.cos(a), s2 = Math.sin(a); return [ddx * c - ddz * s2, ddx * s2 + ddz * c] as const; };
    const [ax, az] = pick(1), [bx, bz] = pick(-1);
    let [sx, sz] = ax * -t.x + az * -t.z >= bx * -t.x + bz * -t.z ? [ax, az] : [bx, bz];
    // the middle's flank behind the shell (from the fixed camera) was never seen on approach (owner 12/19): the camera-side flank then
    if (sz < -SWING_UZ) [sx, sz] = sx === ax && sz === az ? [bx, bz] : [ax, az];
    const x = t.x + sx * REEF_SEAT_OFF, z = t.z + sz * REEF_SEAT_OFF, ml = Math.hypot(x, z) || 1;
    return { uid: t.uid, x, z, yaw: Math.atan2(-x / ml, -z / ml) };
  }
  const l = Math.hypot(t.x, t.z) || 1;
  const ux = -t.x / l, uz = -t.z / l;
  // the trunk's south face holds the oshi door (components/meadow/oshiDoor.ts, facing the fixed camera): a seat that would stand in front of
  // the door steps aside to the door's flank (still on the plaza side, still facing the middle), so it never hides or blocks the door
  let dx = ux, dz = uz;
  if (uz > 0.2 && Math.abs(ux) < DOOR_CLEAR) (dx = (ux < 0 ? -1 : 1) * DOOR_CLEAR), (dz = Math.sqrt(1 - DOOR_CLEAR * DOOR_CLEAR));
  // a tree on the camera's side of the middle (the south half): the plaza side is the trunk's far side, so a seat there hid behind the
  // trunk and was never seen on approach (owner 12/19, an island tree): it stands beside the trunk instead, on the middle's side,
  // its back to the tree and facing sideways (still toward the middle's side), in plain view of the fixed camera
  if (uz < -SWING_UZ) {
    const sx = ux < 0 ? -1 : 1, x = t.x + sx * SEAT_OFF, z = t.z;
    return { uid: t.uid, x, z, yaw: Math.atan2(sx, 0) };
  }
  const x = t.x + dx * SEAT_OFF, z = t.z + dz * SEAT_OFF, ml = Math.hypot(x, z) || 1;
  return { uid: t.uid, x, z, yaw: Math.atan2(-x / ml, -z / ml) };
}
export const seatTrees = (trees: readonly TreeSpot[]) => trees.filter((t) => t.kind === 'ring');

/** the seats to show for a player at (px, pz): the nearest SEAT_MAX within SEAT_NEAR (pure) */
export function visibleSeats(spots: readonly SeatSpot[], px: number, pz: number): SeatSpot[] {
  return spots
    .map((s) => ({ s, d: Math.hypot(s.x - px, s.z - pz) }))
    .filter((e) => e.d <= SEAT_NEAR)
    .sort((a, b) => a.d - b.d)
    .slice(0, SEAT_MAX)
    .map((e) => e.s);
}
/** the drawn pieces' boxes (local: half width x, half depth z, top): the cloud / clam seat and the sofa (the modelled clam is the tallest) */
export const SEAT_BOX = { hx: 1.36, hz: 1.0, top: 2.1 };
export const SOFA_BOX = { hx: 2.35, hz: 1.1, top: 2.6 };
/**
 * is the screen point (x, y) on the piece's projected box (its 8 corners' convex hull)? Returns the nearest corner's depth (NDC z; smaller
 * = nearer the camera) or null. A tap on a friend flying in front of the piece is compared by that depth (the nearer one wins).
 */
export function pieceHit(proj: (x: number, y: number, z: number) => { x: number; y: number; z?: number }, at: { x: number; z: number; yaw: number }, box: { hx: number; hz: number; top: number }, x: number, y: number): number | null {
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw);
  const pts: { x: number; y: number }[] = [];
  let zMin = Infinity;
  for (const lx of [-box.hx, box.hx]) for (const lz of [-box.hz, box.hz]) for (const ly of [0, box.top]) {
    // local x / z turned by yaw (three.js rotation.y): world = (lx c + lz s, ly, -lx s + lz c)
    const p = proj(at.x + lx * c + lz * s, ly, at.z - lx * s + lz * c);
    if ((p.z ?? 0) > 1) return null; // behind the camera
    pts.push({ x: p.x, y: p.y });
    zMin = Math.min(zMin, p.z ?? 0);
  }
  return inHull(pts, x, y) ? zMin : null;
}
/** point in the convex hull of a few points (monotone chain hull, then same-side test) */
export function inHull(pts: { x: number; y: number }[], x: number, y: number): boolean {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: typeof p = [], hi: typeof p = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  const h = [...lo.slice(0, -1), ...hi.slice(0, -1)];
  if (h.length < 3) return false;
  for (let i = 0; i < h.length; i++) if (cross(h[i], h[(i + 1) % h.length], { x, y }) < 0) return false;
  return true;
}
/** a seat as a solid the player walks round (seat footprint x +-1.36, z +-0.97, plus the figure's ~0.3) */
export const seatSolid = (s: SeatSpot): Solid => ({ x: s.x, z: s.z, yaw: s.yaw, half: 0.4, r: 1.27 });
/** a deliberate tap on furniture: the finger went down AND came up on the same piece (a press that began on the ground never sits) */
export function samePiece(a: { kind: string; uid?: number } | null | undefined, b: { kind: string; uid?: number } | null | undefined): boolean {
  return !!a && !!b && a.kind === b.kind && a.uid === b.uid;
}
/** the seat the player stands on (null: none; no longer sits by itself, owner 12/19: only a tap sits) */
export function seatUnder(spots: readonly SeatSpot[], px: number, pz: number): SeatSpot | null {
  const v = visibleSeats(spots, px, pz)[0];
  return v && Math.hypot(v.x - px, v.z - pz) < SEAT_SIT_R ? v : null;
}

/** the planet's seat theme (lib/showtime/theme.ts: the cloud seat unless the planet config / its world says otherwise; Mercury: shell) */
export function seatThemeOf(p: PlanetConfig): { design: 'cloud' | 'shell'; tint: string | null } {
  const t = showtimeThemeOf(p);
  return { design: t.seat, tint: t.tint };
}
/** the oshi seat's geometry for a planet */
export const seatGeometryFor = (p: PlanetConfig) => (seatThemeOf(p).design === 'shell' ? shellSeatGeometry() : seatGeometry());
/** the sofa's geometry (next to the My-○○) for a planet; the cloud sofa follows the lab's ?sofa= variants */
export const sofaGeometryFor = (p: PlanetConfig) => (seatThemeOf(p).design === 'shell' ? shellSofaGeometry() : currentSofaGeometry());

/** the mini cloud seat: two base lobes, one seat cushion, three back lobes, two arm lobes, a small pillow (local: front +z, seat top ~1.0) */
/** lite: the plaza's tree seats (a few dozen px): the same puffs at about 55 % of the triangles (owner 12/19: the plaza under 65k) */
export function seatGeometry(lite = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const P = (g: THREE.BufferGeometry, hex: string, o?: Parameters<typeof paint>[2]) => parts.push(paint(g, hex, o));
  const puff = (rx: number, ry: number, rz: number, w = 12, h = 8) => new THREE.SphereGeometry(1, lite ? Math.max(6, Math.round(w * 0.75)) : w, lite ? Math.max(5, Math.round(h * 0.75)) : h).scale(rx, ry, rz);
  [[-0.42, C.cream], [0.42, C.peach]].forEach(([x, c], i) => P(puff(0.7, 0.44, 0.9, 12, 8).translate(x as number, 0.46, 0.04), c as string, { under: 0.72, seed: i }));
  P(puff(0.86, 0.27, 0.76, 12, 7).translate(0, 0.96, 0.18), C.rose, { under: 0.8, topLift: 0.05, seed: 3 });
  [[-0.62, 1.36, C.mint], [0, 1.52, C.cream], [0.62, 1.36, C.lilac]].forEach(([x, y, c], i) => P(puff(0.5, 0.56, 0.42, 12, 8).translate(x as number, y as number, -0.58 + Math.abs(x as number) * 0.1), c as string, { under: 0.8, seed: i + 5 }));
  [[-0.98, C.butter], [0.98, C.sky]].forEach(([x, c], i) => P(puff(0.38, 0.46, 0.82, 12, 8).translate(x as number, 1.0, 0.04), c as string, { under: 0.76, seed: i + 9 }));
  P(puff(0.3, 0.3, 0.14, 10, 7).rotateX(-0.3).translate(0.2, 1.38, -0.18), C.peach, { under: 0.82, mottle: 0.02 });
  const g = mergeGeometries(parts)!;
  g.computeBoundingSphere();
  return g;
}

export function createTreeSeats(keep: <T extends { dispose(): void }>(x: T) => T, trees: readonly TreeSpot[], o: { reduced: boolean; planet: PlanetConfig }) {
  const spots = seatTrees(trees).map(seatSpotOf);
  const n = Math.max(1, spots.length);
  const theme = seatThemeOf(o.planet);
  const geo = keep(theme.design === 'shell' ? shellSeatGeometry() : seatGeometry(true));
  const body: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material> = new THREE.InstancedMesh(geo, keep(brushy(toon({ vertexColors: true, color: new THREE.Color(theme.tint ?? '#ffffff') }, 'seat'), 'seat')) as THREE.Material, n);
  const group = new THREE.Group();
  group.add(body);
  let hull: THREE.InstancedMesh | null = null;
  const FOLD = FLAGS.outline && INK_MERGE && !INK_SHODO;
  /** the seat's look: its ink in its own draw (components/meadow/inkMerge.ts) where it can, else the separate hull */
  const setLook = (g: THREE.BufferGeometry, mat: THREE.Material) => {
    if (FOLD && withInk(mat, { push: SOFA_INK * 0.9, wobble: true, color: '#5a3e2b' })) {
      body.geometry = keep(inkTwin(g));
      body.material = mat;
      if (hull) hull.visible = false;
      return;
    }
    body.geometry = g;
    body.material = mat;
    if (!FLAGS.outline) return;
    if (!hull) {
      hull = new THREE.InstancedMesh(g, keep(hullMaterial(SOFA_INK * 0.9, 'seat')), n);
      hull.instanceMatrix = body.instanceMatrix;
      hull.frustumCulled = false;
      hull.count = body.count;
      group.add(hull);
    }
    hull.geometry = g;
    hull.visible = true;
  };
  setLook(geo, body.material as THREE.Material);
  body.frustumCulled = false;
  body.count = 0;
  // Mercury: the modelled open clam (smaller copy of the sofa) replaces the procedural seat once its file is in
  if (theme.design === 'shell' && clamGlbOn())
    void loadClam().then((c) => {
      if (!c) return;
      setLook(keep(fitClam(c.geo, CLAM_SEAT_BOX)), keep(clamMaterial(c.map, 'clamseat')));
    });
  const k = new Map<number, number>();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  /** the soft pop: a small overshoot on the way in */
  const pop = (x: number) => (x >= 1 ? 1 : 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2));
  return {
    group,
    spots,
    update(px: number, pz: number, dt: number) {
      const want = new Set(visibleSeats(spots, px, pz).map((s) => s.uid));
      let c = 0;
      for (const s of spots) {
        const cur = k.get(s.uid) ?? 0;
        const next = o.reduced ? (want.has(s.uid) ? 1 : 0) : Math.max(0, Math.min(1, cur + (want.has(s.uid) ? dt * 3.2 : -dt * 4)));
        k.set(s.uid, next);
        if (next <= 0.001) continue;
        const f = want.has(s.uid) ? pop(next) : next;
        body.setMatrixAt(c++, m.compose(p.set(s.x, 0, s.z), q.setFromAxisAngle(Y, s.yaw), sc.setScalar(f)));
      }
      body.count = c;
      if (hull) (hull as THREE.InstancedMesh).count = c;
      body.instanceMatrix.needsUpdate = true;
    },
    /** a tap on a shown seat: its tree uid */
    hit(proj: (x: number, y: number, z: number) => { x: number; y: number; z?: number }, x: number, y: number): number | null {
      return this.hitAt(proj, x, y)?.uid ?? null;
    },
    /** a tap on a shown seat's own body (its projected box, not a generous screen rect): the uid and its depth (NDC z, nearest corner) */
    hitAt(proj: (x: number, y: number, z: number) => { x: number; y: number; z?: number }, x: number, y: number): { uid: number; z: number } | null {
      let best: { uid: number; z: number } | null = null;
      for (const s of spots) {
        if ((k.get(s.uid) ?? 0) < 0.6) continue;
        const z = pieceHit(proj, s, SEAT_BOX, x, y);
        if (z != null && (!best || z < best.z)) best = { uid: s.uid, z };
      }
      return best;
    },
  };
}
