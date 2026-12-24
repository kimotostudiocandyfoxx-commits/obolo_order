import { describe, expect, it } from 'vitest';
import { U } from '@/lib/moon3d/feel';
import { HALL, WALKER_R, STATION_NEAR, isWalkable, newWalk, planStationTap, settle, standSpot, stationNear, stepWalk, steerTo } from './hall';
import { areaFor, areaOf } from './areas';

describe('the hall layout', () => {
  it('the start, every station stand spot and the monban are walkable / apart', () => {
    expect(isWalkable(HALL, HALL.start.x, HALL.start.z)).toBe(true);
    for (const s of HALL.stations) {
      const p = standSpot(HALL, s);
      expect(isWalkable(HALL, p.x, p.z), s.id).toBe(true);
      expect(Math.hypot(p.x - s.x, p.z - s.z), s.id).toBeLessThanOrEqual(STATION_NEAR);
    }
    expect(Math.hypot(HALL.start.x - HALL.monban!.x, HALL.start.z - HALL.monban!.z)).toBeGreaterThan(1.5);
  });
  it('the three stations are the three the owner asked for, and the area registry falls back to the gate front', () => {
    expect(HALL.stations.map((s) => s.id)).toEqual(['invite', 'mana', 'rules']);
    expect(areaOf('nope').id).toBe('gate');
    expect(areaOf(null).id).toBe('gate');
    expect(areaOf('hall').id).toBe('hall');
  });
});

describe('bounds and solids', () => {
  it('keeps a point inside the walls', () => {
    for (const p of [{ x: 99, z: 99 }, { x: -99, z: -99 }, { x: 0, z: 50 }]) {
      const q = settle(HALL, p.x, p.z);
      expect(q.x).toBeGreaterThanOrEqual(HALL.bounds.x0 + WALKER_R - 1e-9);
      expect(q.x).toBeLessThanOrEqual(HALL.bounds.x1 - WALKER_R + 1e-9);
      expect(q.z).toBeGreaterThanOrEqual(HALL.bounds.z0 + WALKER_R - 1e-9);
      expect(q.z).toBeLessThanOrEqual(HALL.bounds.z1 - WALKER_R + 1e-9);
    }
  });
  it('pushes a point out of the dais, the desks and the monban, never inside (the colonnade is outside the nave)', () => {
    for (const s of HALL.solids) {
      if (Math.abs(s.x) - s.r - WALKER_R >= HALL.bounds.x1) continue; // the colonnade lies outside the walkable nave: the bounds already keep the walker off it
      const q = settle(HALL, s.x + 0.01, s.z + (s.r + WALKER_R) * 0.9); // just inside its rim on the entrance side, where the walker comes from
      expect(Math.hypot(q.x - s.x, q.z - s.z)).toBeGreaterThanOrEqual(s.r + WALKER_R - 1e-6);
    }
  });
  it('a walker pressing into the back wall / a column for 3 s never leaves the hall or enters a solid', () => {
    for (const dir of [{ dx: 0, dz: -1 }, { dx: 1, dz: 0 }, { dx: -1, dz: 0.3 }, { dx: 0.4, dz: 1 }]) {
      const st = newWalk(HALL);
      const n = Math.hypot(dir.dx, dir.dz);
      for (let i = 0; i < 180; i++) {
        stepWalk(HALL, st, { hold: true, dx: dir.dx / n, dz: dir.dz / n, amt: 1 }, 1 / 60, 2.5);
        expect(isWalkable(HALL, st.x, st.z, WALKER_R - 1e-4)).toBe(true);
      }
    }
  });
  it('walks at about the wanted speed in the open and stops when let go', () => {
    const st = newWalk(HALL);
    for (let i = 0; i < 60; i++) stepWalk(HALL, st, { hold: true, dx: 0, dz: -1, amt: 1 }, 1 / 60, 1.7);
    expect(Math.abs(st.vz)).toBeGreaterThan(1.4);
    expect(Math.abs(st.vz)).toBeLessThan(1.8);
    for (let i = 0; i < 120; i++) stepWalk(HALL, st, { hold: false, dx: 0, dz: 0, amt: 0 }, 1 / 60, 1.7);
    expect(Math.hypot(st.vx, st.vz)).toBeLessThan(0.01);
  });
});

describe('station triggers', () => {
  it('a hero beside a station opens it at once; a far one walks to its stand spot first', () => {
    const near = HALL.stations[0];
    expect(planStationTap(HALL, { x: near.x + 1, z: near.z }, 'invite')).toEqual({ type: 'open' });
    const far = planStationTap(HALL, HALL.start, 'mana');
    expect(far.type).toBe('walk');
    if (far.type === 'walk') expect(far.to).toEqual(standSpot(HALL, HALL.stations[1]));
  });
  it('stationNear finds the nearest one only inside the radius', () => {
    expect(stationNear(HALL, 99, 99)).toBeNull();
    const s = HALL.stations[2];
    expect(stationNear(HALL, s.x, s.z + 1)?.id).toBe('rules');
  });
  it('walking from the start to each stand spot by steerTo arrives without getting stuck', () => {
    for (const s of HALL.stations) {
      const goal = standSpot(HALL, s);
      const st = newWalk(HALL);
      let arrived = false;
      for (let i = 0; i < 60 * 40 && !arrived; i++) {
        const v = steerTo(st, goal);
        if (v.arrived) { arrived = true; break; }
        stepWalk(HALL, st, { hold: true, dx: v.dx, dz: v.dz, amt: 1 }, 1 / 60, 2.5);
      }
      expect(arrived, s.id).toBe(true);
    }
  });
});

import { GATE, GATE_GEN, GATE_Z } from './gate';
import { gateIsGen } from './areas';
import { exitAt } from './hall';
describe('the gate front', () => {
  it('starts walkable, the gate opening and the path to the door are clear, the door is an exit to the hall and the hall entrance an exit back', () => {
    expect(isWalkable(GATE, GATE.start.x, GATE.start.z)).toBe(true);
    for (let z = GATE.start.z; z > GATE.bounds.z0 + 0.5; z -= 0.5) expect(isWalkable(GATE, 0, z), `z=${z}`).toBe(true);
    expect(exitAt(GATE, 0, -27)?.to).toBe('hall');
    expect(exitAt(GATE, 0, 5)).toBeNull();
    expect(exitAt(HALL, 0, 10.05)?.to).toBe('gate');
    expect(exitAt(HALL, 0, 7)).toBeNull();
    expect(isWalkable(HALL, HALL.arrive!.gate.x, HALL.arrive!.gate.z)).toBe(true);
    expect(isWalkable(GATE, GATE.arrive!.hall.x, GATE.arrive!.hall.z)).toBe(true);
    expect(exitAt(HALL, HALL.arrive!.gate.x, HALL.arrive!.gate.z)).toBeNull();
    expect(exitAt(GATE, GATE.arrive!.hall.x, GATE.arrive!.hall.z)).toBeNull();
  });
  it('the walls beside the gate stop the walker; walking straight from the start reaches the door exit', () => {
    const st = newWalk(GATE);
    for (let i = 0; i < 60 * 30; i++) stepWalk(GATE, st, { hold: true, dx: 0, dz: -1, amt: 1 }, 1 / 60, 2.5);
    expect(exitAt(GATE, st.x, st.z)?.to).toBe('hall');
    const w2 = { ...newWalk(GATE), x: 7, z: 3 };
    for (let i = 0; i < 60 * 8; i++) stepWalk(GATE, w2, { hold: true, dx: 0, dz: -1, amt: 1 }, 1 / 60, 2.5);
    expect(w2.z).toBeGreaterThan(-1.5); // held back by the wall line (z = -2)
  });
  it('?gate=gen (generated arch): the same door exit, the wider pillars and the walls still stop the walker, the opening is clear', () => {
    expect(areaFor('gate', true)).toBe(GATE_GEN);
    expect(areaFor('gate', false)).toBe(GATE);
    expect(areaFor('hall', true).id).toBe('hall');
    const st = newWalk(GATE_GEN);
    for (let i = 0; i < 60 * 30; i++) stepWalk(GATE_GEN, st, { hold: true, dx: 0, dz: -1, amt: 1 }, 1 / 60, 2.5);
    expect(exitAt(GATE_GEN, st.x, st.z)?.to).toBe('hall');
    for (const x of [-2.2, 0, 2.2]) expect(isWalkable(GATE_GEN, x, GATE_Z), `opening x ${x}`).toBe(true);
    for (const x of [-4.3, 4.3, -8, 8]) expect(isWalkable(GATE_GEN, x, GATE_Z), `solid x ${x}`).toBe(false);
  });
});

describe('temple walking speed = the Moon plaza on screen', () => {
  it('the per-camera factors follow the ground-flow maths (analytic within 8 %: the hero is not exactly on the optical axis) and are >= the Moon', async () => {
    const { analyticSpeedK, GATE_SPEED_K, HALL_SPEED_K, HALL_CAM, GATE_CAM, speedKOf } = await import('./hall');
    expect(Math.abs(GATE_SPEED_K / analyticSpeedK(GATE_CAM) - 1)).toBeLessThan(0.08);
    expect(Math.abs(HALL_SPEED_K / analyticSpeedK(HALL_CAM) - 1)).toBeLessThan(0.08);
    expect(speedKOf('gate')).toBe(GATE_SPEED_K);
    expect(speedKOf('hall')).toBe(HALL_SPEED_K);
    expect(GATE_SPEED_K).toBeGreaterThan(HALL_SPEED_K); // the gate camera is lower and wider
  });
  it('the ease-in uses the Moon rates whatever the screen factor (same time to reach 90 % of the speed)', () => {
    const run = (k: number) => {
      const st = newWalk(HALL); st.z = 0; st.x = 0; let t = 0;
      const sp = 1.7 * U * k; // Moon walk-ish speed x k
      for (; t < 3; t += 1 / 60) { stepWalk(HALL, st, { hold: true, dx: 0, dz: -1, amt: 1 }, 1 / 60, sp, sp / k); if (Math.abs(st.vz) >= 0.9 * sp) break; }
      return t;
    };
    expect(Math.abs(run(2.3) - run(1))).toBeLessThan(0.05);
  });
  it('the generated gate is the default; ?gate=proc keeps the procedural one', () => {
    expect(gateIsGen('')).toBe(true);
    expect(gateIsGen('?core=1&area=gate')).toBe(true);
    expect(gateIsGen('?gate=gen')).toBe(true);
    expect(gateIsGen('?gate=proc')).toBe(false);
  });
});
