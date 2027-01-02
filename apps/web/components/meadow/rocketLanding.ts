import { ROCKET_SPEED } from '@/lib/moon3d/rocketSpeed';
import * as THREE from 'three';
import { loadRocketGlb, buildRocket, type RocketBuild } from '@/components/moon3d/rocketModel';
import { createRocketFx, type RocketFx } from '@/components/moon3d/rocketFx';
import { createRocketPlay } from '@/components/moon3d/rocketPlay';
import { createAnimalFig, type AnimalFig } from '@/components/moon3d/animalHero';
import { createBrushFx } from './extras';
import { JUPITER_PAL, createPlazaFx } from './plazaFx';
import { rocketDoorYaw, enterGeo, type RocketPlace } from '@/lib/moon3d/rocket';
import type { ArrEvent } from '@/lib/moon3d/arrival';
import { VANISH, VANISH_BIG, vanishPose } from '@/lib/moon3d/landing';

/**
 * THE JUPITER LANDING (owner 2026-12-29: the Moon -> Jupiter rocket journey; docs: design/spec/moon-core/MOON-ARRIVAL.md section 10): the Moon rocket lands on the free space in front of My Tree, the back door opens, the member's animal
 * (the unified avatar, skeleton walk clips) walks out, the door shuts, the member's Jupiter hero (the rider) takes over, and the rocket, which would be in the way on Jupiter, SINKS INTO THE GROUND with the same brush strokes the
 * plaza uses for a figure that vanishes (components/meadow/plazaFx.ts playVanish). It is the Moon's own arrival (components/moon3d/rocketPlay.ts `arrive`, lib/moon3d/arrival.ts) glued to the Jupiter meadow:
 * `createRocketPlay` runs with a context that has no Moon around it (no bend, no planet disc, no cover).
 */
export type LandingSpec = { animal?: string | null; colour?: string | null; look?: string | null; robe?: string | null };
/** the avatar spec the last landing used (the departure from the same planet walks the same animal) */
export const specMemory: { spec: LandingSpec | null } = { spec: null };
export type Landing = {
  /** per frame, after the world step: `dt`, the camera position */
  frame: (dt: number, camPos: THREE.Vector3) => void;
  /** the plaza's own controls are locked while this is true (the animal walks, the rocket vanishes) */
  busy: () => boolean;
  /** the Jupiter hero (the rider) must stay hidden while this is true */
  heroHidden: () => boolean;
  state: () => { phase: string | null; t: number; vanish: number; fig: { shown: boolean; clip: string; v: number; x: number; z: number; y: number; yaw: number } | null; ready: boolean; stand: { x: number; z: number }; rocketVisible: boolean };
  dispose: () => void;
};
/** where the rocket stands: the free space in front of My Tree (My Tree is at 0,0; the hero starts at z 28; the path runs along x 0): left of the path, door toward the camera and a little to the right */
export const LANDING_AT: RocketPlace = { x: -6.5, z: 14, h: 7.2 };
export const LANDING_YAW = Math.PI + 0.3;
/** the animal's drawn height (the rider hero is 2.9) and the walking speed (world units / s) */
export const LANDING_FIG_H = 2.7, LANDING_WALK = 4.3;

/** the ground plane (y = 0) clips whatever is below it: a rocket sinking into / rising out of the floor shows only the part above (owner 2026-12-29: full size, no shrinking). The renderer needs localClippingEnabled (MeadowCanvas). */
export const GROUND_CLIP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02);
export function clipAtGround(root: THREE.Object3D) {
  root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const x of Array.isArray(m.material) ? m.material : [m.material]) { x.clippingPlanes = [GROUND_CLIP]; x.needsUpdate = true; } });
}
/** the camera's right (x, z) in the ground plane: the strokes' angles and drift use it (plazaFx.ts does the same) */
export function brushBasis(cam: THREE.Camera): { rx: number; rz: number } { cam.updateMatrixWorld(); const e = cam.matrixWorld.elements, l = Math.hypot(e[0], e[2]) || 1; return { rx: e[0] / l, rz: e[2] / l }; }
/** burst `i` of the rocket's big vanish: the strokes peel it from the base upward over and round the whole rocket (bands rise with i) */
export function bigVanish(bfx: ReturnType<typeof createBrushFx>, at: RocketPlace, i: number, b: { rx: number; rz: number }) {
  bfx.vanish(at.x, 0.05, at.z, at.h * 0.16, JUPITER_PAL, b, VANISH_BIG); // from the GROUND round the footprint, flying up and out
}
export function createLanding(o: { scene: THREE.Scene; keep: <T extends { dispose(): void }>(x: T) => T; cam: THREE.Camera; spec: LandingSpec | null; reduced: boolean; place: (x: number, z: number) => void; showHero: () => void; onEvent?: (ev: ArrEvent | 'begin' | 'vanished') => void }): Landing {
  const { scene } = o;
  if (o.spec) specMemory.spec = o.spec;
  const pos = { x: 0, z: 0 }, dir = { x: 0, z: 0 };
  let yaw = 0, speed = 0, rocket: RocketBuild | null = null, fig: AnimalFig | null = null, fx: RocketFx | null = null, play: ReturnType<typeof createRocketPlay> | null = null, gone = false, ready = false;
  let clock = 0, vanishT = -1, handed = false, doneAll = false, rocketVisible = false, vanishPuffs = 0;
  const bfx = createBrushFx(scene, o.keep, 1, 420); // a deeper pool: the big vanish is hundreds of strokes
  const pfx = createPlazaFx(bfx, o.cam, 'jupiter', { reduced: o.reduced });
  const basis = () => brushBasis(o.cam);
  const g0 = enterGeo(LANDING_AT, LANDING_YAW, 0.3, []);
  const stand = { x: g0.stand.x, z: g0.stand.z };
  const ctxAt = { ...LANDING_AT };
  const solid = { x: LANDING_AT.x, z: LANDING_AT.z, yaw: 0, half: 0, r: 0 };
  fx = createRocketFx(scene, (m) => m);
  fig = o.spec ? createAnimalFig(o.spec) : null;
  let figShown = false, figOk = false, figY = 0; if (fig) { fig.root.visible = false; scene.add(fig.root); void fig.ready.then((ok) => { figOk = ok; }); }
  const showFig = (v: boolean) => { figShown = v; if (fig) fig.root.visible = v && figOk; };
  o.place(stand.x, stand.z); // the controlled hero is already at the stand spot (the camera follows it); it is hidden until the hand-off
  void loadRocketGlb().then((data) => {
    if (gone || !data) { if (!data) { o.showHero(); doneAll = true; } return; }
    rocket = buildRocket(data, ctxAt, (m) => m, { reduced: o.reduced });
    rocket.group.rotation.y = LANDING_YAW;
    clipAtGround(rocket.group);
    rocketVisible = true;
    scene.add(rocket.group);
    play = createRocketPlay({
      rocket, at: ctxAt, solid, solids: () => [], U: 1, walkerR: 0.3, reduced: o.reduced, enterOn: false, launchOn: false,
      hero: () => ({ x: pos.x, z: pos.z }), setHero: (x, z) => { pos.x = x; pos.z = z; }, steer: (dx, dz) => { dir.x = dx; dir.z = dz; speed = LANDING_WALK; }, stop: () => { speed = 0; dir.x = dir.z = 0; },
      face: (x, z) => { yaw = Math.atan2(x - pos.x, z - pos.z); },
      bendY: () => 0,
      puff: (x, y, z, h, big) => { fx?.burst(x, y, z, h * 0.55, big); }, trail: () => {},
      planet: () => null, grow: () => {}, cover: () => {}, plazaOk: () => true,
      onArrival: (ev) => {
        if (ev === 'out') showFig(true);
        else if (ev === 'give') { showFig(false); handed = true; o.place(stand.x, stand.z); o.showHero(); vanishT = 0; pfx.playAppear({ x: stand.x, y: 0.3, z: stand.z }, 2.9, JUPITER_PAL); }
        o.onEvent?.(ev);
      },
    });
    if (play.arrive('moon')) o.onEvent?.('begin');
    ready = true;
  });
  const frame = (dt: number, camPos: THREE.Vector3) => {
    if (gone) return;
    fx?.update(dt, o.cam);
    bfx.update(dt, o.cam, null);
    if (!play || !rocket) return;
    // walking: integrate the steered direction (the Moon's world does this with its own walker)
    if (speed > 0) { pos.x += dir.x * speed * dt; pos.z += dir.z * speed * dt; yaw = Math.atan2(dir.x, dir.z); }
    play.frame(dt, { x: camPos.x, y: camPos.y, z: camPos.z });
    clock += dt; rocket.update(clock); // the door tween and the idle (absolute time)
    if (fig && !figShown) fig.root.visible = false; // the model shows itself when it has loaded: not before it steps out
    if (fig && figShown) {
      if (figOk && !fig.root.visible) fig.root.visible = true;
      const lift = play.lift(), sc = LANDING_FIG_H * play.heroScale();
      figY = lift; fig.root.position.set(pos.x, lift, pos.z); fig.root.rotation.y = yaw; fig.root.scale.setScalar(Math.max(0.001, sc));
      fig.drive(dt, speed, yaw, sc);
    }
    // the rocket sinks into the ground with the brush strokes once the animal has been handed over
    if (vanishT >= 0 && rocketVisible) {
      vanishT += dt * ROCKET_SPEED;
      const h = LANDING_AT.h, p = vanishPose(vanishT);
      if (vanishPuffs < VANISH.strokeAt.length && vanishT >= VANISH.strokeAt[vanishPuffs] && !o.reduced) { const i = vanishPuffs++; bigVanish(bfx, LANDING_AT, i, basis()); if (i === 0) fx?.burst(LANDING_AT.x, 0.4, LANDING_AT.z, h * 0.3, false); }
      rocket.group.position.y = -p.sink * h; // straight down at full size; the part under the floor is clipped
      if (p.k >= 1) { rocketVisible = false; rocket.group.visible = false; doneAll = true; o.onEvent?.('vanished'); }
    }
  };
  return {
    frame,
    busy: () => !doneAll,
    heroHidden: () => !handed,
    state: () => ({ phase: play?.arrival()?.phase ?? null, t: play?.arrival()?.t ?? 0, vanish: vanishT, fig: fig ? { shown: figShown && fig.root.visible, clip: fig.info().clip, v: fig.info().v, x: fig.root.position.x, z: fig.root.position.z, y: figY, yaw: fig.root.rotation.y } : null, ready, stand, rocketVisible }),
    dispose: () => { gone = true; fig?.dispose(); fx?.dispose(); if (rocket) { scene.remove(rocket.group); rocket.dispose(); } play?.dispose(); },
  };
}
