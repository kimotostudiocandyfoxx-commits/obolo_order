import type { MemberColorId } from '@/lib/planet/memberColor';
import type { RobeStyle } from '@/lib/memberColor/robeRecolour';
import * as THREE from 'three';
import { createFriendKits, loadHead, type KitDraw } from '@/lib/trip3d/friendKits';
import { createMoonFriendKits } from '@/lib/trip3d/moonFriendKits';
import { createMoonWalkKits, type BodyProfile, type HeadMode, type MoonMotion } from '@/lib/trip3d/moonWalk';
import type { FriendSource } from '@/lib/moon3d/friendSource';
import { KIT_MEMBERS, standInKitOf } from '@/lib/moon3d/friendSource';
import type { HeadAsset } from '@/lib/user/head3d';
import { toonRamp } from './paint';
import { FULL_HEADS, FULL_HEADS_MOON } from '@/lib/moon3d/feel';

/** perf switch (design/spec/moon-core/PERF-NOTES.md): friends start on the light heads and fetch a full head when it is first needed; false restores the old all-full-first loading */
export const LAZY_FULL_HEADS = true;
const fullUrl = (id: string) => `/lab/planet-mini/heads/${id}.glb`;
const lodUrl = (id: string) => `/lab/moon/heads_lod/${id}.glb`;

/**
 * The Jupiter simplified friend model for the Moon plaza (friendKits.ts, the same module the Jupiter plaza uses): per kit instanced bodies (1 body draw
 * + 1 wing draw), the member's real head on the nearest friend and a baked head card (2 triangles, 1 draw) on the rest. Built exactly like the Jupiter plaza:
 * a 4 x 4 head-card atlas baked once from the members' heads (cell 8 + member), kit 'sit' (the tiny winged Bati, default), form 'winged'.
 * Friends float: the plaza drives position / bob / yaw; nothing is allocated per frame.
 */
export type KitFriends = {
  group: THREE.Group;
  /** bake the head cards and load the heads (async; shaders are compiled by the caller afterwards) */
  ready: Promise<void>;
  /** list: nearest first (MeadowCanvas.tsx: the first FULL_HEADS wear the real head); flap / ph as Jupiter computes them */
  update: (list: (Omit<KitDraw, 'who' | 'kit' | 'head'> & { userId: string })[], t: number, cam: THREE.Camera) => void;
  tris: () => Record<string, number>;
  /** drive one friend's gait (the standing walk body only; a no-op for the other kits): id = the KitDraw id */
  setMotion: (id: number, m: MoonMotion) => void;
  /** 'walk' (loaded) | 'loading' | 'failed' for the standing body; 'n/a' for the other kits */
  bodyKind: () => string;
  /** heads drawn real / LOD this frame (the walking kit only) */
  headStats: () => { real: number; lod: number };
  dispose: () => void;
};

export function createJupiterKitFriends(renderer: THREE.WebGLRenderer, max = 16, decorate: <M extends THREE.Material>(m: M, key: string) => M = (m) => m, source: FriendSource = 'jupiterKit', bodyUrl?: string, headOpts?: { heads?: HeadMode; realHeads?: number; /** stage 3B: the body to draw (FIG_BODY = modelled from the 2D figure body); absent = the Moon body */ profile?: BodyProfile; /** stage 3B: friends' own generated heads from the core (userId -> asset, fit registered); a friend without one keeps the stand-in head of whoOf */ coreHeads?: Record<string, HeadAsset>; /** stage 3B: every friend's member colour + robe style by user id (also friends without a generated head), figure body only */ friendRobes?: Record<string, { color: MemberColorId; style: RobeStyle }> }): KitFriends {
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  const CELL = 256, ROWS = 4;
  // the baked head-card atlas (1024 x 1024, 4x MSAA: ~20 MB of GPU memory) is only built when cards are used: Jupiter's kits and ?heads=bake; the walking friends draw real 3D heads
  const needBake = source !== 'moonWalk' || headOpts?.heads === 'bake';
  const atlas = keep(new THREE.WebGLRenderTarget(needBake ? CELL * 4 : 4, needBake ? CELL * ROWS : 4, { samples: needBake ? 4 : 0, colorSpace: THREE.SRGBColorSpace }));
  const o = {
    keep, max, cardTex: atlas.texture, headCell: (who: number) => 8 + (who % KIT_MEMBERS.length), gradientMap: toonRamp(), decorate,
    headScale: 0.5, headMode: 'full' as const, fullHeads: source === 'jupiterKit' ? FULL_HEADS : FULL_HEADS_MOON, form: 'winged' as const, // fullIn / fullOut: the kit's defaults (8 / 9.5 units), as on Jupiter
  };
  // the Moon friend (lib/trip3d/moonFriendKits.ts) takes Jupiter's options and head code as they are; 'standin' = its coded body (what draws before the modelled one has loaded)
  // perf (audit 2026-12-22): the friends start on the light heads (1200 tris, ~45 KB each) and a member's full head (4000 tris, ~100 KB) is fetched the first time a friend of theirs is near enough to wear it.
  // false = all 7 full heads are fetched before any head shows (the old way)
  // stage 3B: every friend with an own head gets a slot after the stand-in heads (who = KIT_MEMBERS.length + k); the walking kit indexes heads by who % heads.length
  const friendRobes = headOpts?.friendRobes;
  const extra = Object.entries(headOpts?.coreHeads ?? {}).map(([userId, a]) => ({ userId, a }));
  const slotOf = new Map(extra.map((e, k) => [e.userId, KIT_MEMBERS.length + k]));
  const memberUrl = (i: number, full: boolean) => (i < KIT_MEMBERS.length ? (full ? fullUrl : lodUrl)(KIT_MEMBERS[i]) : full ? extra[i - KIT_MEMBERS.length].a.m : extra[i - KIT_MEMBERS.length].a.s ?? extra[i - KIT_MEMBERS.length].a.m);
  const lazyHeads = LAZY_FULL_HEADS && source === 'moonWalk' && (headOpts?.heads ?? 'lod') === 'lod';
  const kits = source === 'jupiterKit' ? createFriendKits(o) : source === 'moonWalk' ? createMoonWalkKits({ ...o, body: 'glb', ...(headOpts?.profile ? { profile: headOpts.profile, robeMc: (who: number) => (who >= KIT_MEMBERS.length ? extra[who - KIT_MEMBERS.length]?.a.mc ?? null : null) } : {}), heads: headOpts?.heads, realHeads: headOpts?.realHeads, ...(lazyHeads ? { lazyFull: (i: number) => loadHead(memberUrl(i % (KIT_MEMBERS.length + extra.length), true), -90) } : { headLodUrls: [...KIT_MEMBERS.map((id) => lodUrl(id)), ...extra.map((_, k) => memberUrl(KIT_MEMBERS.length + k, false))] }) }) : createMoonFriendKits({ ...o, body: source === 'standin' ? 'coded' : 'glb', bodyUrl });
  const walkKit = source === 'moonWalk' ? (kits as ReturnType<typeof createMoonWalkKits>) : null;
  const bakeScene = new THREE.Scene();
  bakeScene.add(new THREE.HemisphereLight(new THREE.Color('#dfe3ff'), new THREE.Color('#bfe0a0'), 1.55));
  const sun = new THREE.DirectionalLight(new THREE.Color('#fff1dc'), 1.65);
  sun.position.set(-0.55, 1, 0.65);
  bakeScene.add(sun);
  const bakeCam = new THREE.PerspectiveCamera(22, 1, 0.1, 50);
  let gone = false;
  const bakeCell = (i: number, obj: THREE.Object3D) => {
    bakeScene.add(obj);
    obj.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(obj);
    const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    const r = Math.max(sz.x, sz.y) * 0.54;
    const d = r / Math.tan(THREE.MathUtils.degToRad(11));
    bakeCam.position.set(c.x, c.y + d * 0.12, c.z + d);
    bakeCam.lookAt(c);
    const x0 = (i % 4) * CELL, y0 = Math.floor(i / 4) * CELL;
    atlas.viewport.set(x0, y0, CELL, CELL);
    atlas.scissor.set(x0, y0, CELL, CELL);
    atlas.scissorTest = true;
    renderer.setRenderTarget(atlas);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(bakeScene, bakeCam);
    atlas.scissorTest = false;
    atlas.viewport.set(0, 0, CELL * 4, CELL * ROWS);
    renderer.setRenderTarget(null);
    bakeScene.remove(obj);
  };
  const ready = (async () => {
    const parts = await Promise.all([...KIT_MEMBERS.map((id) => id as string), ...extra.map((e) => e.userId)].map(async (id, i) => (lazyHeads ? (await loadHead(memberUrl(i, false), -90)) ?? loadHead(memberUrl(i, true), -90) : loadHead(memberUrl(i, true), -90))));
    if (gone) return;
    for (const p of parts) if (p) keep(p.geo);
    kits.setHeads(parts);
    const clearColor = new THREE.Color(); renderer.getClearColor(clearColor);
    const ca = renderer.getClearAlpha();
    if (needBake) for (let i = 0; i < KIT_MEMBERS.length; i++) { const h = kits.headMesh(i); if (h) bakeCell(8 + i, h); }
    renderer.setClearColor(clearColor, ca);
  })().catch((e) => console.warn('moon3d: Jupiter friend kit heads failed', e));
  const FH = source === 'jupiterKit' ? FULL_HEADS : FULL_HEADS_MOON;
  const draws: KitDraw[] = [];
  return {
    group: kits.group,
    ready,
    update(list, t, cam) {
      draws.length = 0;
      list.forEach((f, i) => draws.push({ x: f.x, y: f.y, z: f.z, face: f.face, s: f.s, who: slotOf.get(f.userId) ?? standInKitOf(f.userId), kit: 'sit', accent: f.accent, flap: f.flap, ph: f.ph, head: i < FH ? 'full' : 'card', id: f.id, d: f.d, ...(friendRobes?.[f.userId] ? { mc: friendRobes[f.userId] } : {}) }));
      kits.update(draws, t, cam);
    },
    tris: () => kits.tris(),
    setMotion: (id, m) => walkKit?.setMotion(id, m),
    bodyKind: () => (walkKit ? walkKit.bodyKind() : 'n/a'),
    headStats: () => (walkKit ? walkKit.headStats() : { real: 0, lod: 0 }),
    dispose() { gone = true; kits.group.removeFromParent(); for (const d of disposables) d.dispose(); },
  };
}
