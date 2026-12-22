import { describe, expect, it } from 'vitest';
import { SPOTS } from './itemPlacement';
import { HERO_H } from './feel';
import { PAD, padColliderR } from './summon';
import { DEFAULT_CAM_XZ, ROCKET, ROCKET_PLACES, detourPath, DOOR_CLOSE_S, DOOR_R, BACK_R, doorLift, doorHeroScale, DOOR_OPEN_S, DOOR_YAW, rocketDoorYaw, arcCamera, arcPlan, clearOfCircles, enterCam, routeAround, solidCircles, doorCloseCurve, doorDir, doorOpenCurve, doorTweenDone, doorTweenValue, enterBusy, enterGeo, enterIdle, enterStep, enterTap, avoidRocket, rocketColliderR, rocketIdle, rocketOn, rocketOverrideFrom, rocketPlaceFor, rocketSolid, rocketYawToward, screenClass } from './rocket';

const SOFA_CAPSULE_R = 1.15 + 0.3; // sofa b: box half-depth 1.15 (+ walker margin); the long half-length is 1.55
describe('rocket switch and place', () => {
  const WIDE = ROCKET_PLACES.wide, PHONE = ROCKET_PLACES.phone;
  it('?rocket=0 turns it off, anything else leaves it on', () => {
    expect(rocketOn('0')).toBe(false); expect(rocketOn(null)).toBe(true); expect(rocketOn('1')).toBe(true);
  });
  it('?rocketat overrides the place; junk is ignored', () => {
    expect(rocketOverrideFrom('-2,3')).toEqual({ x: -2, z: 3, h: WIDE.h });
    expect(rocketOverrideFrom('-2,3,1.2')).toEqual({ x: -2, z: 3, h: 1.2 });
    expect(rocketOverrideFrom('a,b')).toBeNull(); expect(rocketOverrideFrom(null)).toBeNull();
    expect(rocketPlaceFor('phone', { x: 1, z: 1, h: 1 })).toEqual({ x: 1, z: 1, h: 1 });
  });
  it('is at the LEFT of the sofa (screen left = -x) on every screen class, in front of the sofa line', () => {
    for (const p of Object.values(ROCKET_PLACES)) { expect(p.x).toBeLessThan(0); expect(p.z).toBeGreaterThan(0); }
    expect(rocketPlaceFor('phone')).toBe(PHONE); expect(rocketPlaceFor('wide')).toBe(WIDE);
  });
  it('is size 2 (the owner\'s pick): about 1.9x the first version, 2.7 to 3.1 heights', () => { for (const p of Object.values(ROCKET_PLACES)) { expect(p.h).toBeGreaterThan(2.6); expect(p.h).toBeLessThan(3.2); } });
  it('screen classes', () => { expect(screenClass(390, 844)).toBe('phone'); expect(screenClass(768, 1024)).toBe('tablet'); expect(screenClass(1180, 820)).toBe('wide'); });
});
describe('rocket collider and clearances', () => {
  const walkerR = 0.31, HERO_START = { x: 0.5, z: 5.17 };
  for (const [cls, p] of Object.entries(ROCKET_PLACES)) {
    it(`${cls}: clear of the sofa, the summon pad, the table and the hero's start`, () => {
      const r = rocketColliderR(p, walkerR);
      const cx = Math.max(-0.4, Math.min(0.4, p.x)), dSofa = Math.hypot(p.x - cx, p.z - 0);
      expect(dSofa).toBeGreaterThan(r + SOFA_CAPSULE_R);
      expect(Math.hypot(p.x - PAD.x, p.z - PAD.z)).toBeGreaterThan(r + padColliderR(walkerR) - (cls === 'wide' ? 0 : 0.01));
      expect(Math.hypot(p.x - 1.2, p.z - 1.05)).toBeGreaterThan(r);
      expect(Math.hypot(p.x - HERO_START.x, p.z - HERO_START.z)).toBeGreaterThan(r);
    });
  }
  it('the Jupiter-unit solid matches the avatar-height collider', () => {
    const P = ROCKET_PLACES.phone, s = rocketSolid(P, 0.3);
    expect(s.x).toBeCloseTo(P.x * HERO_H); expect(s.z).toBeCloseTo(P.z * HERO_H);
    expect(s.r).toBeCloseTo(rocketColliderR(P, 0.3) * HERO_H); expect(s.half).toBe(0);
  });
  it('a friend anchor inside the footprint is pushed out, one far away stays', () => {
    const p = ROCKET_PLACES.wide, cx = p.x * HERO_H, cz = p.z * HERO_H;
    const a = avoidRocket(cx + 0.2, cz, 0.5, HERO_H, p);
    expect(Math.hypot(a.ax - cx, a.az - cz)).toBeGreaterThanOrEqual(p.h * ROCKET.footR * HERO_H + 0.5);
    expect(avoidRocket(cx + 30, cz, 0.5, HERO_H, p)).toEqual({ ax: cx + 30, az: cz });
  });
});
describe('detourPath', () => {
  it('bends a leg that crosses the circle, leaves a clear one alone', () => {
    const c = { x: 0, z: 0, r: 1 };
    expect(detourPath({ x: 5, z: 5 }, [{ x: 6, z: 6 }], c)).toEqual([{ x: 6, z: 6 }]);
    const out = detourPath({ x: -3, z: 0.2 }, [{ x: 3, z: 0.2 }], c);
    expect(out.length).toBeGreaterThan(1); expect(out[out.length - 1]).toEqual({ x: 3, z: 0.2 });
    for (let i = 0; i < out.length - 1; i++) { const a = i ? out[i - 1] : { x: -3, z: 0.2 }, b = out[i]; for (let k = 0; k <= 20; k++) { const t = k / 20; expect(Math.hypot(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)).toBeGreaterThan(0.95); } }
  });
});
describe('rocket facing and idle', () => {
  for (const [cls, p] of Object.entries(ROCKET_PLACES)) it(`${cls}: the porthole faces right-front (about 40 degrees right of straight to the camera), the back door left-back, and the hero's stand spot is at least 1.0 clear of every spot ring, the cloud ring and the pad`, () => {
    const yaw = rocketDoorYaw(p), face = ((yaw + ROCKET.portholeRad) * 180) / Math.PI;
    expect(face).toBeGreaterThan(35); expect(face).toBeLessThan(45);
    const d = doorDir(yaw); expect(d.x).toBeLessThan(-0.4); expect(d.z).toBeLessThan(-0.5); // back-left, away from the camera
    const g = enterGeo(p, yaw, 0.31);
    for (const s of SPOTS) expect(Math.hypot(g.stand.x - s.x, g.stand.z - s.z) - s.r, `${cls} stand vs ${s.id}`).toBeGreaterThan(1.0);
    expect(Math.hypot(g.stand.x, g.stand.z) - 2.3).toBeGreaterThan(1.0); expect(Math.hypot(g.stand.x - PAD.x, g.stand.z - PAD.z) - padColliderR(0.31)).toBeGreaterThan(1.0);
    // and the hero can walk there from its start round the rocket, the pad, the sofa and an item (r 0.5 + the walker) on every spot, never into any of them
    const walker = 0.31, circles = [{ x: 0, z: 0, r: 2.0 }, { x: PAD.x, z: PAD.z, r: padColliderR(walker) }, { x: p.x, z: p.z, r: rocketColliderR(p, walker) + 0.05 }, ...SPOTS.map((s) => ({ x: s.x, z: s.z, r: 0.5 + walker }))];
    const start = { x: 0.5, z: 5.17 }, path = routeAround(start, g.stand, circles); let a = start;
    for (const b of path) { for (let k = 0; k <= 40; k++) { const t = k / 40, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; for (const c of circles) expect(Math.hypot(x - c.x, z - c.z), `${cls} route vs circle at ${c.x.toFixed(1)},${c.z.toFixed(1)}`).toBeGreaterThan(c.r * 0.8); } a = b; }
  });
  it('the rocket stands in the 308 degree gap round the sofa between the cloud ring and the spot ring (phone, tablet, wide)', () => {
    for (const p of Object.values(ROCKET_PLACES)) { const ang = (((Math.atan2(p.x, p.z) * 180) / Math.PI) + 360) % 360; expect(ang).toBeGreaterThan(300); expect(ang).toBeLessThan(322); expect(Math.hypot(p.x, p.z)).toBeGreaterThan(3.8); expect(Math.hypot(p.x, p.z)).toBeLessThan(4.6); }
  });
  it('the idle is tiny, bounded and still under reduced motion', () => {
    for (let t = 0; t < 60; t += 0.37) { const i = rocketIdle(t); expect(Math.abs(i.rx)).toBeLessThan(0.012); expect(Math.abs(i.rz)).toBeLessThan(0.012); expect(i.dy).toBeGreaterThanOrEqual(0); expect(i.dy).toBeLessThan(0.004); }
    expect(rocketIdle(5, true)).toEqual({ rx: 0, rz: 0, dy: 0 });
  });
});

describe('the door tween', () => {
  it('opens with a tiny overshoot, closes smoothly, both end exactly', () => {
    expect(doorOpenCurve(0)).toBe(0); expect(doorOpenCurve(1)).toBeCloseTo(1);
    const peak = Math.max(...Array.from({ length: 101 }, (_, i) => doorOpenCurve(i / 100)));
    expect(peak).toBeGreaterThan(1.01); expect(peak).toBeLessThan(1.06);
    expect(doorCloseCurve(0)).toBe(0); expect(doorCloseCurve(1)).toBe(1);
    expect(doorTweenValue({ from: 0, to: 1, t: DOOR_OPEN_S })).toBeCloseTo(1);
    expect(doorTweenValue({ from: 1, to: 0, t: DOOR_CLOSE_S })).toBeCloseTo(0);
    expect(doorTweenValue({ from: 0.4, to: 1, t: 0 })).toBeCloseTo(0.4);
    expect(doorTweenDone({ from: 0, to: 1, t: DOOR_OPEN_S })).toBe(true); expect(doorTweenDone({ from: 0, to: 0, t: 0.1 })).toBe(false);
  });
});
describe('the enter prototype', () => {
  const p = { x: -0.4, z: 3.7, h: 2.16 }, yaw = rocketDoorYaw(p), g = enterGeo(p, yaw, 0.31);
  it('the door direction is a unit vector', () => { const d = doorDir(yaw); expect(Math.hypot(d.x, d.z)).toBeCloseTo(1); });
  it('the stand spot is outside the collider, the inside point is inside the hull', () => {
    expect(Math.hypot(g.stand.x - p.x, g.stand.z - p.z)).toBeGreaterThan(g.collider.r - 0.01);
    expect(Math.hypot(g.inside.x - p.x, g.inside.z - p.z)).toBeLessThan(0.1 * p.h);
  });
  it('a tap starts it from idle, reverses from inside, and does nothing while busy', () => {
    expect(enterTap(enterIdle()).stage).toBe('walkTo'); expect(enterTap({ stage: 'inside', t: 0 }).stage).toBe('openingOut'); expect(enterTap({ stage: 'goIn', t: 0 }).stage).toBe('goIn');
    expect(enterBusy(enterIdle())).toBe(false); expect(enterBusy({ stage: 'inside', t: 0 })).toBe(false); expect(enterBusy({ stage: 'walkTo', t: 0 })).toBe(true);
  });
  it('plays through: walk -> open -> in (hidden) -> close -> inside', () => {
    let s = enterTap(enterIdle()), hero = { x: 0.5, z: 5.17 }, door = 0; const seen: string[] = []; let hidden = 0;
    for (let k = 0; k < 4000 && s.stage !== 'inside'; k++) {
      const o = enterStep(s, 1 / 30, hero, g, door); s = o.s; if (!seen.includes(s.stage)) seen.push(s.stage);
      if (o.door === 'open') door = Math.min(1, door + 0.05); else if (o.door === 'close') door = Math.max(0, door - 0.05); else if (s.stage === 'opening' || s.stage === 'goIn') door = Math.min(1, door + 0.05); else if (s.stage === 'closing') door = Math.max(0, door - 0.05);
      if (o.steer) { const dx = o.steer.x - hero.x, dz = o.steer.z - hero.z, l = Math.hypot(dx, dz) || 1; hero = { x: hero.x + (dx / l) * 0.04, z: hero.z + (dz / l) * 0.04 }; }
      if (o.hold) hero = { ...g.inside }; hidden = Math.max(hidden, o.hide);
    }
    expect(s.stage).toBe('inside'); expect(seen).toEqual(['walkTo', 'opening', 'goIn', 'closing', 'inside']); expect(hidden).toBe(1);
  });
});

describe('routes and the entrance camera', () => {
  const circles = [{ x: 0, z: 0, r: 2.4 }, { x: 2.1, z: 3.0, r: 1.33 }, { x: -0.7, z: 4.0, r: 1.54 }];
  it('solidCircles: a round solid is one circle, a capsule a row of them, in scene units', () => {
    const U = 1 / 2.9, c = solidCircles([{ x: 2.9, z: 5.8, yaw: 0, half: 0, r: 2.9 }, { x: 0, z: 0, yaw: 0, half: 1.16, r: 4.2 }], U);
    expect(c[0]).toEqual({ x: 1, z: 2, r: 1 }); expect(c.length).toBeGreaterThanOrEqual(3);
    expect(Math.min(...c.slice(1).map((q) => q.x))).toBeLessThan(-0.3); expect(Math.max(...c.slice(1).map((q) => q.x))).toBeGreaterThan(0.3);
  });
  it('routeAround: no leg of the route enters a circle', () => {
    const from = { x: 0.5, z: 5.17 }, to = { x: -1.8, z: 1.4 };
    const path = routeAround(from, to, circles); let a = from;
    for (const b of path) { for (let k = 0; k <= 30; k++) { const t = k / 30, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; for (const c of circles) expect(Math.hypot(x - c.x, z - c.z)).toBeGreaterThan(c.r * 0.8); } a = b; }
    expect(path[path.length - 1]).toEqual(to);
  });
  it('clearOfCircles pushes a point out and leaves a free one', () => {
    const q = clearOfCircles({ x: 0.2, z: 0.1 }, circles, 0.5); expect(Math.hypot(q.x, q.z)).toBeGreaterThanOrEqual(2.9 - 1e-6);
    expect(clearOfCircles({ x: 9, z: 9 }, circles, 0.5)).toEqual({ x: 9, z: 9 });
  });
  for (const cls of ['phone', 'tablet', 'wide'] as const) it(`${cls}: the entrance camera arc stays out of every collider, moves smoothly, and ends at the door camera`, () => {
    const p = ROCKET_PLACES[cls], yaw = rocketDoorYaw(p), g = enterGeo(p, yaw, 0.31), ec = enterCam(p, g);
    const cs = [{ x: 0, z: 0, r: 2.4 }, { x: PAD.x, z: PAD.z, r: padColliderR(0.31) }, { x: p.x, z: p.z, r: rocketColliderR(p, 0.31) }];
    const start = { x: 0.9, y: 6.0, z: 10.8 }, dir = arcPlan(start, ec.pos, { x: p.x, z: p.z }, cs, 0.9);
    let prev = start;
    for (let i = 0; i <= 60; i++) {
      const q = arcCamera(start, ec.pos, { x: p.x, z: p.z }, cs, i / 60, dir, 0.9);
      for (const c of cs) expect(Math.hypot(q.x - c.x, q.z - c.z)).toBeGreaterThan(c.r + 0.9 - 1e-6 - (c === cs[2] && i === 60 ? 0.9 : 0));
      expect(Math.hypot(q.x - prev.x, q.z - prev.z)).toBeLessThan(1.6); prev = q;
    }
    const last = arcCamera(start, ec.pos, { x: p.x, z: p.z }, cs, 1, dir, 0.9);
    expect(Math.hypot(last.x - ec.pos.x, last.z - ec.pos.z)).toBeLessThan(1.0);
  });
});

describe('walking into the doorway (the hero climbs the step and walks in upright, it does not sink)', () => {
  it('the walking surface only goes up toward the door: the ground, the pad, the step, the doorway floor', () => {
    let prev = 0; for (let r = 0.5; r >= -0.1; r -= 0.005) { const y = doorLift(r); expect(y).toBeGreaterThanOrEqual(prev - 1e-9); prev = y; }
    expect(doorLift(0.5)).toBe(0); expect(doorLift(0.2)).toBeCloseTo(0.35, 1); expect(doorLift(-0.05)).toBeCloseTo(0.355, 2);
  });
  it('the hero shrinks only a little (to about 0.9) and only near the doorway', () => { expect(doorHeroScale(3, 3)).toBe(1); expect(doorHeroScale(0.1, 3)).toBeCloseTo(0.9); expect(doorHeroScale(0.6, 3)).toBeGreaterThan(0.9); });
  const p = ROCKET_PLACES.phone, g = enterGeo(p, rocketDoorYaw(p), 0.31);
  const side = (q: { x: number; z: number }) => g.plane.nx * q.x + g.plane.nz * q.z + g.plane.c; // >= 0: in front of the clip plane (visible)
  it('the clip plane is the doorway\'s back wall: the stand spot and the door sill are in front of it, the hero\'s resting place behind it', () => {
    expect(side(g.stand)).toBeGreaterThan(0.5); expect(side(g.door)).toBeGreaterThan(0.3); expect(side(g.inside)).toBeLessThan(-0.2);
    expect(g.doorR).toBeCloseTo(DOOR_R * p.h); expect(Math.abs(side({ x: p.x + g.dir.x * BACK_R * p.h, z: p.z + g.dir.z * BACK_R * p.h }))).toBeLessThan(1e-9);
  });
  it('the door starts to shut once the hero is through it, never before', () => {
    const at = (r: number) => ({ x: p.x + g.dir.x * r, z: p.z + g.dir.z * r });
    expect(enterStep({ stage: 'goIn', t: 1 }, 0.03, at(0.9 * p.h), g, 1).door).toBe(null);
    expect(enterStep({ stage: 'goIn', t: 1 }, 0.03, at(0.0), g, 1).door).toBe('close');
  });
  it('nobody is hidden by shrinking: the hero stays unhidden while it walks in and out, hidden only while it rests inside', () => {
    expect(enterStep({ stage: 'goIn', t: 1 }, 0.03, g.stand, g, 1).hide).toBe(0); expect(enterStep({ stage: 'goOut', t: 1 }, 0.03, g.inside, g, 1).hide).toBe(0); expect(enterStep({ stage: 'closing', t: 1 }, 0.03, g.inside, g, 0.5).hide).toBe(1);
  });
});
