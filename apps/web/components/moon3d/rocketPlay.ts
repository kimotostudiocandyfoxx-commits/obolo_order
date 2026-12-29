import * as THREE from 'three';
import { ROCKET_SPEED } from '@/lib/moon3d/rocketSpeed';
import type { RocketBuild } from './rocketModel';
import {
  ARRIVAL_DOOR_VIEW, arcCamera, arcPlan, clearOfCircles, doorHeroScale, doorLift, enterBusy, enterCam, enterGeo, enterIdle, enterStep, enterTap, rocketSolid, solidCircles, ROCKET,
  type Circle, type EnterState, type RocketPlace, type V3,
} from '@/lib/moon3d/rocket';
import { ANTI, LAUNCH_TOTAL, PUFFS, RETURN_TOTAL, launchPath, launchSample, returnSample } from '@/lib/moon3d/rocketLaunch';
import { DESCENT_TOTAL, arrivalBusy, arrivalHeroHidden, arrivalStart, arrivalStep, arrivalFarPoint, descentSample, puffsDue, type ArrEvent, type ArrState } from '@/lib/moon3d/arrival';

/**
 * The rocket's two plays, glued to the plaza (everything the plaza owns comes in through `ctx`):
 *  - ENTER (a tap on the rocket; ?rocketenter=0 turns it off): the hero walks round every collider to the back door, the door opens, the hero walks in and is hidden, the door closes; a tap anywhere lets them out.
 *    The camera swings round to the door on an ARC (lib/moon3d/rocket.ts arcCamera: eased, every sample kept outside every collider, the sofa ring and the pad). Input is locked while it plays; it can be
 *    cancelled (cancel(): the door shuts, the hero stands at the door) and it cancels itself after 40 s, when the plaza leaves the plaza phase and on dispose. A resize only changes the rocket's place, the geometry is rebuilt every frame.
 *  - LAUNCH (?rocketlaunch=1, or world.rocket.launch(planetId)): see lib/moon3d/rocketLaunch.ts. After the hero is inside, the hull (not the pad) lifts off with a painted flame and trail, flies toward the planet's disc, the
 *    camera follows and pulls back, the BRUSH COVER paints the screen over while it is still flying toward the planet (lib/moon3d/brushCover.ts), then onLaunchComplete(planetId, palette) is called: true = the page hands
 *    over (it navigates to the planet; the cover stays until the arrival uncovers it); anything else = the plaza uncovers with the same strokes and the rocket is back on its pad with a puff burst. Reduced motion: a short cross-fade only.
 */
export type RocketPlayCtx = {
  rocket: RocketBuild; at: RocketPlace; solid: { x: number; z: number; yaw: number; half: number; r: number }; solids: () => { x: number; z: number; yaw: number; half: number; r: number }[];
  U: number; walkerR: number; reduced: boolean; enterOn: boolean; launchOn: boolean;
  hero: () => { x: number; z: number }; setHero: (x: number, z: number) => void; steer: (dx: number, dz: number) => void; stop: () => void; face: (x: number, z: number) => void;
  bendY: (x: number, z: number) => number;
  /** puffs (Jupiter-style brush fx): a burst at a scene point, and the trail point for this frame (set each frame, null = none) */
  puff: (x: number, y: number, z: number, h: number, big: boolean) => void; trail: (x: number, y: number, z: number, size: number) => void;
  /** the planet's disc: the unit direction from the camera, and a way to make it grow (1 = normal) */
  planet: (id: string) => { dir: V3; palette: string[] } | null; grow: (id: string, k: number) => void;
  /** the brush cover's progress 0..1 over the whole screen (0 = none) */
  cover: (k: number) => void; onLaunchComplete?: (planetId: string, palette: string[]) => boolean | void;
  plazaOk: () => boolean;
  /** the Moon ARRIVAL (lib/moon3d/arrival.ts): called for each event of its machine ('touch' | 'out' | 'give' | 'done'); the world shows / hides the animal figure on them */
  onArrival?: (ev: ArrEvent) => void;
  /** the hero is inside and the doors are shut with no destination chosen yet (a tap on the rocket): the host opens its destination card; `launch(id)` flies, a press lets the hero out. Not called when `launchOn` (the old auto launch) */
  onInside?: () => void;
  /** true while an animal figure stands in for the hero (the hero stays hidden until the hand-off); false = the plaza's own hero walks out */
  animalOn?: () => boolean;
};
const ease = (k: number) => k * k * (3 - 2 * k);
const ENTER_TIMEOUT = 40;
export function createRocketPlay(ctx: RocketPlayCtx) {
  let enter: EnterState = enterIdle(), entK = 0, hide = 0, busyT = 0, arcDir: 1 | -1 | null = null, ghost = false, liftS = 0, heroScale = 1;
  type Launch = { t: number; planet: string; phase: 'run' | 'dark' | 'away'; ret: number; sent: boolean; puffs: number; reduced: boolean; hold: number };
  let launch: Launch | null = null, launchWait = 0, trailT = 0, pendingDest: string | null = null, insideAsked = false;
  // the ARRIVAL: the launch played the other way round (arrive() below); `arrCam` = the camera position when it began (the sky end of the path stays put while the camera moves)
  let arr: ArrState | null = null, arrCam: V3 | null = null, arrPlanet = 'earth', arrView = false, arrCenterK = 0, lastDt = 0.016;
  /** where the rocket comes from in the sky (a unit direction from the camera): up and to the left, away from the plaza */
  const ARR_SKY = { x: -0.28, y: 0.5, z: -0.82 };
  const rv = new THREE.Vector3(), rr = new THREE.Vector3();
  const v = new THREE.Vector3();
  const others = (): Circle[] => solidCircles(ctx.solids().filter((s) => s !== ctx.solid), ctx.U);
  const allCircles = (): Circle[] => [{ x: 0, z: 0, r: 2.4 }, ...solidCircles(ctx.solids(), ctx.U)]; // the sofa's cloud ring is not a solid, the camera keeps out of it too
  const geo = () => { const g = enterGeo(ctx.at, ctx.rocket.group.rotation.y, ctx.walkerR, others()); g.stand = clearOfCircles(g.stand, g.others, 0.15); return g; };
  const reset = () => { enter = enterIdle(); ghost = false; arcDir = null; busyT = 0; };
  const cancel = () => {
    pendingDest = null;
    if (launch || arr) return; // a launch / an arrival plays out
    if (enter.stage === 'idle') return;
    const g = geo();
    ctx.rocket.door.close(); ctx.stop();
    if (['goIn', 'closing', 'inside', 'openingOut', 'goOut'].includes(enter.stage)) ctx.setHero(g.stand.x, g.stand.z);
    hide = 0; reset();
  };
  const startLaunch = (planet: string, reduced: boolean) => {
    if (launch) return false;
    const g = geo();
    ctx.setHero(g.inside.x, g.inside.z); ctx.stop(); hide = 1; ghost = true; ctx.rocket.door.setOpen(0);
    enter = { stage: 'inside', t: 0 }; launch = { t: 0, planet, phase: 'run', ret: 0, sent: false, puffs: 0, reduced, hold: 0 };
    return true;
  };
  const startArrival = (planet: string, reduced: boolean) => {
    if (launch || arr) return false;
    const g = geo();
    ctx.setHero(g.inside.x, g.inside.z); ctx.stop(); hide = 1; ghost = true; ctx.rocket.door.setOpen(0);
    enter = { stage: 'inside', t: 0 }; arr = arrivalStart(reduced); arrCam = null; arrPlanet = planet; arrView = true; arrCenterK = 1; liftS = 0; heroScale = 1;
    return true;
  };
  const sky = () => { const p = launch ? ctx.planet(launch.planet) : null; return p; };
  const pad = () => ({ x: ctx.at.x, y: ROCKET.padTopY * ctx.at.h, z: ctx.at.z });
  /** the hull's world position along the flight (scene units) and its direction; the bend of the far ground is cancelled so it stays where the path says */
  const flightAt = (u: number, camPos: V3) => {
    const s = pad(), pl = sky(), dir = pl?.dir ?? { x: -0.3, y: 0.3, z: -0.9 };
    const far = 70, e = { x: camPos.x + dir.x * far, y: camPos.y + dir.y * far, z: camPos.z + dir.z * far };
    return launchPath(s, e, 5 * ctx.at.h + 6, u);
  };
  function frame(dt0: number, camPos: V3) {
    const dt = dt0 * ROCKET_SPEED; // every rocket timeline (entrance, arrival, launch, cover hold) runs at the shared rocket pace
    lastDt = dt;
    if (!ctx.plazaOk() && (enterBusy(enter) || launch)) { if (!launch) cancel(); }
    // ---- the launch
    if (launch) {
      const L = launch; L.t += dt;
      liftS = 0; heroScale = 1;
      if (!L.ret) { ghost = true; hide = 1; ctx.solid.r = 0; const g = geo(); ctx.setHero(g.inside.x, g.inside.z); ctx.stop(); } else ctx.solid.r = rocketSolid(ctx.at, ctx.walkerR).r;
      if (L.phase === 'run') {
        const sm = launchSample(L.t, L.reduced);
        ctx.cover(sm.cover);
        if (!L.reduced) {
          while (L.puffs < PUFFS.length && L.t >= PUFFS[L.puffs]) { const s = pad(); ctx.puff(s.x, s.y, s.z, 1.1 * ctx.at.h, L.puffs >= 3); L.puffs++; }
          const cam = camPos, tr = flightAt(sm.u, cam), s = pad();
          const dy = (tr.p.y - s.y) - (ctx.bendY(tr.p.x, tr.p.z) - ctx.bendY(s.x, s.z));
          ctx.rocket.flight.set({ offset: { x: tr.p.x - s.x, y: sm.u > 0 ? dy : 0, z: tr.p.z - s.z }, dir: sm.u > 0 ? tr.d : null, squash: sm.squash, wobble: sm.wobble, flame: sm.flame, t: L.t, size: sm.shrink });
          if (sm.u > 0 && sm.u < 0.3) { const ex = { x: tr.p.x - tr.d.x * 0.45 * ctx.at.h, y: tr.p.y - tr.d.y * 0.45 * ctx.at.h, z: tr.p.z - tr.d.z * 0.45 * ctx.at.h }; trailT += dt; if (trailT > 0.085) { trailT = 0; ctx.trail(ex.x, Math.max(0.3, ex.y), ex.z, ctx.at.h * (0.075 + 0.05 * (1 - sm.u))); } }
          ctx.grow(L.planet, sm.grow);
        }
        if (L.t >= (L.reduced ? 0.7 : LAUNCH_TOTAL)) { L.phase = 'dark'; L.hold = 0; if (!L.sent) { L.sent = true; const handed = ctx.onLaunchComplete?.(L.planet, sky()?.palette ?? []) === true; if (handed) { L.phase = 'away'; ctx.cover(1); } } }
      } else if (L.phase === 'away') { ctx.cover(1); // handed over: the page is going to the planet, the cover stays full until the arrival uncovers it
      } else {
        L.hold += dt; const r = returnSample(L.hold);
        ctx.cover(r.cover);
        if (r.back && L.ret === 0) {
          L.ret = 1; ctx.rocket.flight.reset(); ctx.grow(L.planet, 1);
          const s = pad(); ctx.puff(s.x, s.y, s.z, 1.3 * ctx.at.h, true);
          const g2 = geo(); ctx.setHero(g2.stand.x, g2.stand.z); hide = 0; ghost = false; reset(); entK = 0;
        }
        if (L.hold >= RETURN_TOTAL) { ctx.cover(0); launch = null; }
      }
      return;
    }
    // ---- the arrival: the descent and the landing run here; the door and the walk out are the entrance machine's openingOut -> goOut -> closingOut (below)
    if (arr) {
      const wasDescent = arr.phase === 'descend' || arr.phase === 'land', prevT = arr.t;
      const r = arrivalStep(arr, dt, { entranceIdle: arr.phase === 'out' && enter.stage === 'idle' });
      arr = r.s;
      if (wasDescent) {
        arrCam ??= { x: camPos.x, y: camPos.y, z: camPos.z };
        const tNow = r.ev.includes('out') ? DESCENT_TOTAL : arr.t, sm = descentSample(tNow), s = pad();
        ghost = true; hide = 1; ctx.solid.r = 0; const g0 = geo(); ctx.setHero(g0.inside.x, g0.inside.z); ctx.stop();
        if (r.ev.includes('out')) { ctx.rocket.flight.reset(); enter = { stage: 'openingOut', t: 0 }; }
        else if (sm.u > 0 || sm.squash !== 0 || sm.flame > 0) {
          const e = arrivalFarPoint(arrCam, ARR_SKY), tr = launchPath(s, e, 5 * ctx.at.h + 6, sm.u);
          const dy = (tr.p.y - s.y) - (ctx.bendY(tr.p.x, tr.p.z) - ctx.bendY(s.x, s.z));
          ctx.rocket.flight.set({ offset: { x: tr.p.x - s.x, y: sm.u > 0 ? dy : 0, z: tr.p.z - s.z }, dir: sm.u > 0 ? tr.d : null, squash: sm.squash, wobble: sm.wobble, flame: sm.flame, t: tNow, size: 1 });
        } else ctx.rocket.flight.reset();
        if (!r.ev.includes('out')) for (const i of puffsDue(prevT, arr.t)) ctx.puff(s.x, s.y, s.z, (i === 0 ? 1.25 : 0.95) * ctx.at.h, i === 0);
        for (const ev of r.ev) ctx.onArrival?.(ev);
        if (!r.ev.includes('out')) return;
      } else {
        for (const ev of r.ev) {
          // (no swap any more: the animal that walked out IS the controlled hero, so no cloud puff covers a hand-off)
          ctx.onArrival?.(ev);
        }
        if (arr.phase === 'done') arr = null;
      }
    }
    // ---- the entrance
    const g = geo();
    ctx.solid.r = ghost ? 0 : rocketSolid(ctx.at, ctx.walkerR).r; // (Jupiter units, as the world's solids)
    const me = ctx.hero();
    { const d = Math.hypot(me.x - ctx.at.x, me.z - ctx.at.z), k = enter.stage === 'idle' ? 0 : 1; liftS += (k * doorLift(d / ctx.at.h) * ctx.at.h - liftS) * Math.min(1, dt * 16); heroScale = k ? doorHeroScale(d, ctx.at.h) : 1; }
    if (enter.stage === 'idle') { entK += Math.max(-dt / 1.5, Math.min(dt / 1.5, 0 - entK)); hide += Math.max(-dt * 3, Math.min(dt * 3, 0 - hide)); ghost = false; return; }
    if (enterBusy(enter)) { busyT += dt; if (busyT > ENTER_TIMEOUT) { cancel(); return; } }
    const eo = enterStep(enter, dt, me, g, ctx.rocket.door.openness());
    enter = eo.s;
    if (eo.door === 'open') ctx.rocket.door.open(); else if (eo.door === 'close') ctx.rocket.door.close();
    ghost = eo.ghost;
    entK += Math.max(-dt / 1.5, Math.min(dt / 1.5, eo.cam - entK)); hide = eo.hide;
    if (eo.hold) { ctx.setHero(g.inside.x, g.inside.z); ctx.stop(); }
    else if (eo.steer) { const dx = eo.steer.x - me.x, dz = eo.steer.z - me.z, l = Math.hypot(dx, dz) || 1; ctx.steer(dx / l, dz / l); }
    else ctx.stop();
    if (eo.face) ctx.face(eo.face.x, eo.face.z);
    if (enter.stage === 'inside' && pendingDest) { launchWait += dt; if (launchWait > 0.7) { launchWait = 0; const d = pendingDest; pendingDest = null; startLaunch(d, ctx.reduced); } }
    else if (enter.stage === 'inside' && ctx.launchOn) { launchWait += dt; if (launchWait > 0.7) { launchWait = 0; startLaunch('jupiter', ctx.reduced); } }
    else if (enter.stage === 'inside' && ctx.onInside && !insideAsked) { insideAsked = true; ctx.onInside(); }
    else launchWait = 0;
    if (enter.stage !== 'inside') insideAsked = false;
    if (enter.stage === 'idle') { arcDir = null; busyT = 0; }
  }
  /** the camera: `pos` / `look` come in as the plaza's own, go out moved by the entrance's arc or the launch's follow */
  function camera(pos: THREE.Vector3, look: THREE.Vector3) {
    if (launch && launch.phase === 'run' && !launch.reduced) {
      const sm = launchSample(launch.t), tr = flightAt(sm.u, pos), pl = sky();
      // slight follow (turn up toward the rocket), then pull back along the view, then settle on the planet's direction
      const dir = pl?.dir ?? { x: -0.3, y: 0.3, z: -0.9 };
      const rk = new THREE.Vector3(tr.p.x, Math.max(0.6, tr.p.y), tr.p.z);
      pos.add(v.copy(pos).sub(look).multiplyScalar(0.55 * sm.pull));
      look.add(rk.sub(look).multiplyScalar(0.8 * sm.follow));
      look.lerp(new THREE.Vector3(pos.x + dir.x * 60, pos.y + dir.y * 60, pos.z + dir.z * 60), sm.settle * 0.85);
      return;
    }
    if (arrView && arrCenterK > 0) {
      // the arrival keeps the rocket in the middle of the picture (the plaza's portrait camera is panned toward the summon pad, which would put the rocket on the edge): slide the camera sideways
      const live = !!arr && arr.phase !== 'give' && arr.phase !== 'done';
      arrCenterK = Math.max(0, Math.min(1, arrCenterK + (live ? 1 : -1) * lastDt / 1.2));
    }
    if (arr && (arr.phase === 'descend' || arr.phase === 'land') && !ctx.reduced) {
      const sm = descentSample(arr.t), s0 = pad(), tr = arrCam ? launchPath(s0, arrivalFarPoint(arrCam, ARR_SKY), 5 * ctx.at.h + 6, sm.u) : null;
      if (tr) {
        const rk = new THREE.Vector3(tr.p.x, Math.max(0.6, tr.p.y), tr.p.z);
        pos.add(v.copy(pos).sub(look).multiplyScalar(0.32 * sm.pull));
        look.add(rk.sub(look).multiplyScalar(0.92 * sm.follow));
        look.lerp(new THREE.Vector3(pos.x + ARR_SKY.x * 60, pos.y + ARR_SKY.y * 60, pos.z + ARR_SKY.z * 60), 0.1 * sm.pull);
      }
    }
    if (arrView && arrCenterK > 0.001) {
      const e0 = ease(arrCenterK); rv.copy(look).sub(pos); rv.y = 0; if (rv.lengthSq() > 1e-6) { rv.normalize(); rr.set(rv.z, 0, -rv.x); const off = ((ctx.at.x - look.x) * rr.x + (ctx.at.z - look.z) * rr.z) * e0; pos.addScaledVector(rr, off); look.addScaledVector(rr, off); }
    }
    if (arr && (arr.phase === 'descend' || arr.phase === 'land') && !ctx.reduced) return;
    if (entK <= 0.001) { if (!arr && arrCenterK <= 0.001) arrView = false; return; }
    const g = geo(), ec = enterCam(ctx.at, g, arrView ? ARRIVAL_DOOR_VIEW : undefined), e = ease(Math.min(1, entK));
    if (!arr && entK <= 0.002) arrView = false;
    const circles = allCircles(), start = { x: pos.x, y: pos.y, z: pos.z };
    const centre = { x: ctx.at.x, z: ctx.at.z };
    arcDir ??= arcPlan(start, ec.pos, centre, circles, 0.9);
    const p = arcCamera(start, ec.pos, centre, circles, e, arcDir, 0.9);
    pos.set(p.x, p.y, p.z);
    look.lerp(v.set(ec.look.x, ec.look.y, ec.look.z), e);
  }
  return {
    frame, camera,
    tap: () => { if (!ctx.enterOn || launch) return enter.stage; enter = enterTap(enter); if (enter.stage === 'walkTo') { busyT = 0; arcDir = null; } return enter.stage; },
    cancel, launch: (planet = 'jupiter') => startLaunch(planet, ctx.reduced),
    /** BOARD for a destination: walk round to the door, go in, the door shuts, then the launch flies there (a tap on the rocket does the same without a destination: onInside asks for one). A destination can also be chosen once inside: `launch(id)` */
    board: (dest: string) => { if (launch || arr) return false; pendingDest = dest; if (enter.stage === 'inside') return true; if (enter.stage === 'idle') { enter = enterTap(enter); busyT = 0; arcDir = null; } return true; },
    cancelBoard: () => { pendingDest = null; },
    busy: () => !!launch || arrivalBusy(arr) || enterBusy(enter), inside: () => enter.stage === 'inside' && !launch && !arr,
    stage: () => (launch ? `launch:${launch.phase}:${launch.t.toFixed(1)}` : enter.stage),
    hide: () => (arrivalHeroHidden(arr) && (ctx.animalOn?.() ?? false) ? 1 : hide), arrival: () => (arr ? { phase: arr.phase, t: arr.t } : null), arrive: (planet = 'earth') => startArrival(planet, ctx.reduced), launching: () => !!launch, entK: () => entK,
    /** the walking surface under the hero while it goes in / out (scene units up), its scale, and the door plane that hides what is inside (null = no clipping) */
    lift: () => liftS, heroScale: () => heroScale,
    clip: () => (enter.stage === 'idle' || launch ? null : geo().plane),
    dispose: () => { if (launch?.phase !== 'away') ctx.cover(0); ctx.grow('jupiter', 1); launch = null; arr = null; },
  };
}
