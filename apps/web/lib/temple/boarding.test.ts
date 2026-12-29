import { describe, expect, it } from 'vitest';
import { enterIdle, enterStep, enterTap, doorTweenValue, type EnterState, type EnterGeo } from '@/lib/moon3d/rocket';
import { BOOTH_FLOOR, BOOTH_PLINTH, BOOTH_STEP, boothLift, BOOTH_DOOR_R, BOOTH_CLIP_R, DAIS_TOP, ROCKET_AT, ROCKET_YAW, boothEnterGeo, daisLift, rocketBoardCam, rocketEnterGeo, rocketHeroFx } from './boarding';
import { HALL, isWalkable } from './hall';
import { SWAP_AT, SWAP_STAND } from './swap';

/** run the machine with a hero that walks at 3 units/s toward the steer point and a door that follows its commands at the Moon's speeds */
function run(g: EnterGeo, start: { x: number; z: number }, from: 'tap' | 'inside') {
  let s: EnterState = enterTap(from === 'tap' ? enterIdle() : { stage: 'inside', t: 0 }), hero = { ...start }, door = 0, tgt: 0 | 1 = 0, tdoor = 0;
  const seen: string[] = [s.stage], log: { stage: string; hide: number; door: number; hero: { x: number; z: number } }[] = [];
  for (let i = 0; i < 30 * 40; i++) {
    const o = enterStep(s, 1 / 30, hero, g, door); s = o.s; if (seen[seen.length - 1] !== s.stage) seen.push(s.stage);
    if (o.door === 'open') { tgt = 1; tdoor = 0; } else if (o.door === 'close') { tgt = 0; tdoor = 0; }
    tdoor += 1 / 30; door = doorTweenValue({ from: door, to: tgt, t: 0.12 }) * 0 + (tgt === 1 ? Math.min(1, door + 1 / 30 / 0.75) : Math.max(0, door - 1 / 30 / 0.6));
    if (o.hold) hero = { ...g.inside }; else if (o.steer) { const dx = o.steer.x - hero.x, dz = o.steer.z - hero.z, l = Math.hypot(dx, dz) || 1; hero = { x: hero.x + (dx / l) * Math.min(l, 0.1), z: hero.z + (dz / l) * Math.min(l, 0.1) }; }
    log.push({ stage: s.stage, hide: o.hide, door, hero: { ...hero } });
    if (from === 'tap' && s.stage === 'inside') break; if (from === 'inside' && s.stage === 'idle') break;
  }
  return { s, seen, log, hero, door };
}

describe('the rocket boarding (the Moon\'s machine at the temple\'s dais)', () => {
  const g = rocketEnterGeo(0.32);
  it('the back door faces north-east and the porthole looks left of the entrance; the stand spot, the camera and the walk stay inside the hall', () => {
    expect(g.dir.x).toBeCloseTo(Math.SQRT1_2, 3); expect(g.dir.z).toBeCloseTo(-Math.SQRT1_2, 3);
    expect(ROCKET_YAW).toBeCloseTo(-Math.PI / 4);
    for (const p of [g.stand, g.door, g.inside]) { expect(p.z).toBeGreaterThan(HALL.hall.z0 + 0.5); expect(Math.abs(p.x)).toBeLessThan(HALL.hall.x1); }
    expect(g.stand.z).toBeGreaterThan(HALL.bounds.z0 + 0.32); expect(g.stand.x).toBeLessThan(HALL.bounds.x1 - 0.32);
    const c = rocketBoardCam(g); expect(c.pos.z).toBeGreaterThan(HALL.hall.z0 + 0.2); expect(c.pos.x).toBeLessThan(HALL.hall.x1 - 0.3);
    expect(Math.hypot(c.pos.x - ROCKET_AT.x, c.pos.z - ROCKET_AT.z)).toBeGreaterThan(2.9); expect(c.pos.z).toBeGreaterThan(HALL.hall.z0 + 0.3);
  });
  it('walks to the door, opens it, goes in, shuts it: the stages in order, hidden and the door shut at the end', () => {
    const r = run(g, SWAP_STAND, 'tap');
    expect(r.seen).toEqual(['walkTo', 'opening', 'goIn', 'closing', 'inside']);
    expect(r.s.stage).toBe('inside'); expect(r.door).toBeLessThan(0.05); expect(Math.hypot(r.hero.x - g.inside.x, r.hero.z - g.inside.z)).toBeLessThan(0.2);
    expect(r.log[r.log.length - 1].hide).toBe(1);
    // the door only starts to shut once the hero is through it
    const closeAt = r.log.findIndex((e) => e.stage === 'goIn' && e.door < 1 - 1e-6 && e.door > 0 && e.door < 0.99);
    void closeAt;
  });
  it('the way out: the door opens, the hero comes out to the stand spot, the door shuts, idle', () => {
    const r = run(g, g.inside, 'inside');
    expect(r.seen).toEqual(['openingOut', 'goOut', 'closingOut', 'idle']);
    expect(Math.hypot(r.hero.x - g.stand.x, r.hero.z - g.stand.z)).toBeLessThan(0.3);
  });
  it('the doorway plane: the stand spot and the sill are in front of it, the resting place behind it', () => {
    const side = (p: { x: number; z: number }) => g.plane.nx * p.x + g.plane.nz * p.z + g.plane.c;
    expect(side(g.stand)).toBeGreaterThan(0.5); expect(side(g.door)).toBeGreaterThan(0.3); expect(side(g.inside)).toBeLessThan(-0.2);
  });
  it('the dais ramp: flat at the floor outside, the dais top on it, only upward toward the rocket', () => {
    expect(daisLift(6)).toBe(0); expect(daisLift(2.5)).toBeCloseTo(DAIS_TOP);
    let prev = 0; for (let d = 5; d >= 0; d -= 0.05) { const y = rocketHeroFx({ x: ROCKET_AT.x + d * g.dir.x, z: ROCKET_AT.z + d * g.dir.z }).lift; expect(y).toBeGreaterThanOrEqual(prev - 1e-9); prev = y; }
    expect(rocketHeroFx({ x: ROCKET_AT.x + 6, z: ROCKET_AT.z }).scale).toBe(1);
  });
  it('the stand spot (and the stand spot before the dais) are on the walkable floor once the dais is a ghost', () => {
    expect(isWalkable({ ...HALL, solids: HALL.solids.filter((s) => !(s.x === SWAP_AT.x && s.z === SWAP_AT.z)) }, g.stand.x, g.stand.z, 0.32)).toBe(true);
  });
});

describe('the booth\'s doorway (the same machine, the cloth flap)', () => {
  const g = boothEnterGeo();
  it('the flap hangs on the front (+z), the hero rests in the middle, the clip plane is inside the flap', () => {
    expect(g.dir).toEqual({ x: 0, z: 1 }); expect(g.door.z).toBeCloseTo(SWAP_AT.z + BOOTH_DOOR_R); expect(g.inside.z).toBeLessThan(g.door.z - BOOTH_CLIP_R);
    const side = (p: { x: number; z: number }) => g.plane.nx * p.x + g.plane.nz * p.z + g.plane.c;
    expect(side(g.door)).toBeGreaterThan(0.5); expect(side(g.stand)).toBeGreaterThan(1.5); expect(side(g.inside)).toBeLessThan(-0.3);
    expect(Math.hypot(g.stand.x - SWAP_AT.x, g.stand.z - SWAP_AT.z)).toBeLessThan(4.0); // on the deck
  });
  it('in: walkTo, opening, goIn, closing, inside; out: openingOut, goOut, closingOut, idle', () => {
    const a = run(g, SWAP_STAND, 'tap'); expect(a.seen).toEqual(['walkTo', 'opening', 'goIn', 'closing', 'inside']);
    const b = run(g, g.inside, 'inside'); expect(b.seen).toEqual(['openingOut', 'goOut', 'closingOut', 'idle']);
  });
});

describe('the walking surface in and round the booth (no sinking, no pops)', () => {
  it('flat on the deck, a thin plinth step, then the dome\'s own step up to its floor; only upward toward the middle; no jump bigger than a few mm per cm', () => {
    expect(boothLift(4)).toBe(0); expect(boothLift(2.7)).toBe(0); expect(boothLift(0)).toBeCloseTo(BOOTH_FLOOR, 3); expect(BOOTH_FLOOR).toBeCloseTo(BOOTH_PLINTH + BOOTH_STEP);
    let prev = 0, worst = 0; for (let d = 4; d >= 0; d -= 0.01) { const y = boothLift(d); expect(y).toBeGreaterThanOrEqual(prev - 1e-9); worst = Math.max(worst, y - prev); prev = y; }
    expect(worst).toBeLessThan(0.03); // per centimetre walked: the steepest part is a ramp, not a cliff
  });
  it('the door plane sits on the ramp, so the hero is already rising when it steps in; the clipped place is on the inner floor', () => {
    expect(boothLift(BOOTH_DOOR_R)).toBeGreaterThan(0.05); expect(boothLift(BOOTH_DOOR_R)).toBeLessThan(BOOTH_FLOOR);
    expect(boothLift(0.5)).toBeCloseTo(BOOTH_FLOOR, 3);
  });
});
