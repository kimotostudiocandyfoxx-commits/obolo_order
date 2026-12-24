import { describe, expect, it } from 'vitest';
import { HALL, WALKER_R, STATION_NEAR, isWalkable, newWalk, planStationTap, settle, standSpot, stationNear, stepWalk, steerTo } from './hall';
import { areaOf } from './areas';

describe('the hall layout', () => {
  it('the start, every station stand spot and the monban are walkable / apart', () => {
    expect(isWalkable(HALL, HALL.start.x, HALL.start.z)).toBe(true);
    for (const s of HALL.stations) {
      const p = standSpot(HALL, s);
      expect(isWalkable(HALL, p.x, p.z), s.id).toBe(true);
      expect(Math.hypot(p.x - s.x, p.z - s.z), s.id).toBeLessThanOrEqual(STATION_NEAR);
    }
    expect(Math.hypot(HALL.start.x - HALL.monban.x, HALL.start.z - HALL.monban.z)).toBeGreaterThan(1.5);
  });
  it('the three stations are the three the owner asked for, and the area registry falls back to the hall', () => {
    expect(HALL.stations.map((s) => s.id)).toEqual(['invite', 'mana', 'rules']);
    expect(areaOf('nope').id).toBe('hall');
    expect(areaOf(null).id).toBe('hall');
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
