import * as THREE from 'three';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { RobeStyle } from '@/lib/memberColor/robeRecolour';
import { loadHead, type KitDraw } from '@/lib/trip3d/friendKits';
import { createMoonFriendKits } from '@/lib/trip3d/moonFriendKits';
import { createMoonHeroKit, type BodyProfile, type MoonGait } from '@/lib/trip3d/moonWalk';
import { HERO_K, HERO_FLOAT_J, S_U } from '@/lib/moon3d/scale';
import { toonRamp } from './paint';
import type { Avatar } from './avatar';

/**
 * The player as a Moon figure (?hero=moon, the default): exactly the Moon friend (lib/trip3d/moonFriendKits.ts: the modelled chibi body in its one floating pose,
 * the neck patch, the per-head chin fit) with the player's OWN head, at the same scale as the friends (HERO_K = 1).
 *
 * HEAD PIPELINE REUSED: `loadHead('/lab/planet-mini/heads/<member>.glb', -90)` from lib/trip3d/friendKits.ts, the very loader and the very head files
 * (public/lab/planet-mini/heads/p2.glb ...) the Jupiter / Moon friends wear, so the player's head is the friends' head code unchanged: front to +z, unit height,
 * the kit's skinOf (the member's own skin tone on the hands and the neck patch), chinOf (the chin sits the same depth in the collar) and MOON_FLOAT.neck.
 * NOT reused: createPlanetMini's head seat (packages/shared head3dSeat, face-size gate from heads/meta.json, ears): that fits a head onto the walking avatar's
 * skeleton socket, which the Moon body does not have. The Moon body has a fixed neck and a collar fitted to the Jupiter head scale, so the friends' fit is the
 * right one for it. (Ears: none; the member's 3D head carries its own hair.)
 *
 * It is drawn UNBENT inside the `player` group (the plaza places the player at the globe bend's y itself and rotates the group: lean into the move, lying on the sofa),
 * so the kit's materials are not decorated with the bend. One body draw, one head draw, the sparks: 3 draws; ~1000 + head triangles.
 */
export type MoonHero = Avatar & { ready: Promise<boolean>; tris: () => number; skin: () => string };

export function createMoonHero(member: string, cam: THREE.Camera, body: 'glb' | 'coded' = 'glb', sU: number = S_U * HERO_K, bodyUrl?: string): MoonHero {
  const root = new THREE.Group();
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  const blank = keep(new THREE.DataTexture(new Uint8Array([255, 255, 255, 0]), 1, 1, THREE.RGBAFormat)); // no head card is ever shown: the hero always wears the real head
  blank.needsUpdate = true;
  const kit = createMoonFriendKits({
    keep, max: 1, cardTex: blank, headCell: () => 0, gradientMap: toonRamp(), decorate: (m) => m,
    headScale: 0.5, headMode: 'full', fullHeads: 1, fullIn: 1e4, fullOut: 1e4 + 1, form: 'winged', body, bodyUrl,
  });
  root.add(kit.group);
  const draw: KitDraw = { x: 0, y: 0, z: 0, face: 0, s: sU, who: 0, kit: 'sit', accent: '#ffd77a', flap: 1, ph: 0.7, head: 'full', id: 0, d: 0 };
  let t = 0, headOk = false, gone = false;
  const step = (dt: number) => { t += dt; draw.y = 0; kit.update([draw], t, cam); };
  const ready = loadHead(`/lab/planet-mini/heads/${member}.glb`, -90).then(async (hp) => {
    if (gone || !hp) return false;
    keep(hp.geo);
    kit.setHeads([hp]);
    for (let i = 0; i < 5; i++) step(0.1); // the real head fades in over ~0.3 s: let it finish before the first frame is shown
    // the modelled body loads on its own (GLTF): wait for it, so the hero never swaps from the coded body to the modelled one in front of the player
    for (let i = 0; i < 60 && body === 'glb' && kit.bodyKind() !== 'glb' && !gone; i++) await new Promise((r) => setTimeout(r, 100));
    headOk = true;
    return true;
  }).catch(() => false);
  return {
    root, real: true, ready,
    setClip: () => {}, // the Moon body has one pose (it floats); the plaza drives the group
    tick: (dt) => { if (headOk) step(dt); },
    tris: () => Object.values(kit.tris()).reduce((a, b) => a + b, 0),
    skin: () => kit.bodyKind(),
    dispose: () => { gone = true; root.removeFromParent(); kit.group.removeFromParent(); for (const d of disposables) d.dispose(); },
  };
}
export const HERO_GLIDE_J = HERO_FLOAT_J;

/**
 * ?hero=moonBody (the default): the STANDING walk / run Moon body (lib/trip3d/moonWalk.ts createMoonHeroKit, the same body and the same shader pose as the friends) with the
 * player's own head (the same loadHead path as the friends and the floating hero). Drawn unbent inside the `player` group at the local origin (the feet): the plaza moves and turns the
 * group (steering, the lying pose on the sofa); this only sets the gait (idle / walk / run) and the ground speed that sets the step cadence.
 */
export type MoonBodyHero = Avatar & { ready: Promise<boolean>; tris: () => number; drive: (mode: MoonGait, speedU: number, run?: number) => void };
export function createMoonBodyHero(member: string, cam: THREE.Camera, sU: number, bodyUrl?: string, headUrl?: string, profile?: BodyProfile, robeMc?: { color: MemberColorId; style: RobeStyle } | null): MoonBodyHero {
  const root = new THREE.Group();
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  const blank = keep(new THREE.DataTexture(new Uint8Array([255, 255, 255, 0]), 1, 1, THREE.RGBAFormat));
  blank.needsUpdate = true;
  const kit = createMoonHeroKit({ keep, cardTex: blank, headCell: () => 0, gradientMap: toonRamp(), decorate: (m) => m, headScale: 0.5, headMode: 'full', fullHeads: 1, fullIn: 1e4, fullOut: 1e4 + 1, form: 'winged', bodyUrl, ...(profile ? { profile } : {}), ...(robeMc ? { robeMc: () => robeMc } : {}) });
  root.add(kit.group);
  const draw = kit.drive(0, 0, 0, 0, 'idle', 0, sU, 0);
  let t = 0, ok = false, gone = false, mode: MoonGait = 'idle', speed = 0, runK: number | undefined;
  const step = (dt: number) => { t += dt; kit.setMotion(0, { mode, speed, heading: 0, run: runK }); kit.update([draw], t, cam); };
  const ready = loadHead(headUrl ?? `/lab/planet-mini/heads/${member}.glb`, -90).then(async (hp) => {
    if (gone || !hp) return false;
    keep(hp.geo);
    kit.setHeads([hp]);
    for (let i = 0; i < 5; i++) step(0.1);
    for (let i = 0; i < 80 && kit.bodyKind() === 'loading' && !gone; i++) await new Promise((r) => setTimeout(r, 100));
    ok = kit.bodyKind() === 'walk';
    return ok;
  }).catch(() => false);
  return {
    root, real: true, ready,
    setClip: () => {},
    drive: (m, sp, run) => { mode = m; speed = sp; runK = run; },
    tick: (dt) => { if (ok) step(dt); },
    tris: () => Object.values(kit.tris()).reduce((a, b) => a + b, 0),
    dispose: () => { gone = true; root.removeFromParent(); kit.group.removeFromParent(); for (const d of disposables) d.dispose(); },
  };
}
