import { ROCKET_SPEED } from '@/lib/moon3d/rocketSpeed';
import { enterBusy, enterIdle, enterStep, enterTap, type EnterGeo, type EnterState, type Enter2 } from '@/lib/moon3d/rocket';

/**
 * A DOOR PLAY (TEMPLE-START.md section 19): the Moon's enter machine (`enterStep`) run for the rocket's back door or the booth's cloth flap; the host (TempleStart) gives it the hero, the door and the geometry and reads what to do
 * each frame (steer, hide, ghost = no solid, the camera swing `entK`, the doorway plane that clips the hero). `arrival` runs the same machine from `inside` (openingOut -> goOut -> closingOut).
 */
export type DoorPlayCtx = {
  geo: () => EnterGeo;
  door: { open: () => void; close: () => void; openness: () => number };
  hero: () => Enter2; setHero: (x: number, z: number) => void; steer: (dx: number, dz: number) => void; stop: () => void; face: (x: number, z: number) => void;
  /** the walking surface under the hero and its scale at this place */
  fx: (hero: Enter2) => { lift: number; scale: number };
};
const TIMEOUT = 40;
export function createDoorPlay(ctx: DoorPlayCtx) {
  let enter: EnterState = enterIdle(), hide = 0, ghost = false, entK = 0, lift = 0, scale = 1, busyT = 0;
  let resolve: (() => void) | null = null;
  const settle = () => { const r = resolve; resolve = null; r?.(); };
  const frame = (dt: number, o: { keepLift?: boolean } = {}) => {
    const me = ctx.hero(), f = ctx.fx(me), active = enter.stage !== 'idle';
    lift += ((active || o.keepLift ? f.lift : 0) - lift) * Math.min(1, dt * 16); scale = active ? f.scale : 1;
    if (!active) { entK += Math.max(-dt / 1.5, Math.min(dt / 1.5, 0 - entK)); hide += Math.max(-dt * 3, Math.min(dt * 3, 0 - hide)); ghost = false; return; }
    if (enterBusy(enter)) { busyT += dt; if (busyT > TIMEOUT) { cancel(); return; } }
    const g = ctx.geo(), prev = enter.stage;
    const eo = enterStep(enter, dt * ROCKET_SPEED, me, g, ctx.door.openness());
    enter = eo.s;
    if (eo.door === 'open') ctx.door.open(); else if (eo.door === 'close') ctx.door.close();
    // (the machine asks once, in the first 50 ms of a stage: at a low frame rate that frame can be missed; the commands are idempotent, so they are repeated while the stage lasts)
    if (enter.stage === 'opening' || enter.stage === 'openingOut') ctx.door.open(); else if (enter.stage === 'closing' || enter.stage === 'closingOut') ctx.door.close();
    ghost = eo.ghost; hide = eo.hide; entK += Math.max(-dt / 1.5, Math.min(dt / 1.5, eo.cam - entK));
    if (eo.hold) { ctx.setHero(g.inside.x, g.inside.z); ctx.stop(); }
    else if (eo.steer) { const dx = eo.steer.x - me.x, dz = eo.steer.z - me.z, l = Math.hypot(dx, dz) || 1; ctx.steer(dx / l, dz / l); }
    else ctx.stop();
    if (eo.face) ctx.face(eo.face.x, eo.face.z);
    // a play is over when it is idle again (the way out) or the hero is inside and the door shut (the way in)
    if ((enter.stage === 'inside' && prev !== 'inside') || (enter.stage === 'idle' && prev !== 'idle')) settle();
  };
  const cancel = () => { enter = enterIdle(); ghost = false; busyT = 0; ctx.stop(); ctx.door.close(); settle(); };
  return {
    frame,
    /** walk to the door, it opens, walk in, it closes; resolves when the hero is inside */
    enterIn: () => new Promise<void>((res) => { if (enter.stage !== 'idle') { res(); return; } enter = enterTap(enter); busyT = 0; resolve = res; }),
    /** the hero is inside (hidden, the door shut): the door opens, it walks out, the door closes; resolves when idle */
    leave: () => new Promise<void>((res) => { if (enter.stage !== 'inside') { res(); return; } enter = enterTap(enter); busyT = 0; resolve = res; }),
    /** start a way-out from nothing: the hero is put inside, hidden, then leaves (arrival / the booth's exit) */
    startInside: () => { const g = ctx.geo(); enter = { stage: 'inside', t: 0 }; hide = 1; ghost = true; ctx.setHero(g.inside.x, g.inside.z); ctx.stop(); },
    /** run the machine from a state set by the host (arrival) */
    setState: (s: EnterState) => { enter = s; busyT = 0; },
    state: () => enter, stage: () => enter.stage,
    cancel,
    active: () => enter.stage !== 'idle', inside: () => enter.stage === 'inside',
    hide: () => hide, ghost: () => ghost, entK: () => entK, lift: () => lift, scale: () => scale,
    clip: () => (enter.stage === 'idle' ? null : ctx.geo().plane),
  };
}
export type DoorPlay = ReturnType<typeof createDoorPlay>;
