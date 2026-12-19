import { describe, expect, it } from 'vitest';
import { CLUSTER, CZ, SPEED, dashTo, distToPath, edgeAt, islandD, keepFriend, gate, inside, startMeadow, stepMeadow, steps, crowdOf } from './world';

const idle = { hold: false, dx: 0, dz: 0, amt: 0 };

describe('meadow world', () => {
  it('keeps the player on the island when pushing at the edge', () => {
    const st = startMeadow([]);
    // toward the west rim (the south has the gate and its stepping clouds)
    for (let i = 0; i < 600; i++) stepMeadow(st, { hold: true, dx: -1, dz: 0, amt: 1 }, 1 / 60);
    expect(islandD(st.x, st.z)).toBeLessThan(edgeAt(st.x, st.z));
    expect(inside(st.x, st.z)).toBe(true);
  });
  it('at double speed the player still stops at the rim and never passes through a trunk', () => {
    const st = startMeadow([]);
    st.speedMul = 2;
    for (let i = 0; i < 400; i++) stepMeadow(st, { hold: true, dx: 0, dz: 1, amt: 1 }, 1 / 20);
    expect(inside(st.x, st.z)).toBe(true);
    // fly straight at My Tree's trunk from the south at 20 fps
    st.x = 0;
    st.z = 12;
    for (let i = 0; i < 60; i++) stepMeadow(st, { hold: true, dx: 0, dz: -1, amt: 1 }, 1 / 20);
    expect(Math.hypot(st.x, st.z)).toBeGreaterThanOrEqual(3.39);
    expect(st.z).toBeGreaterThan(0);
  });
  it('the gate and its stepping clouds are walkable and flag atGate', () => {
    const g = gate();
    expect(inside(g.x, g.z)).toBe(true);
    for (const s of steps()) expect(inside(s.x, s.z)).toBe(true);
    const st = startMeadow([]);
    st.x = g.x;
    st.z = g.z;
    stepMeadow(st, idle, 1 / 60);
    expect(st.atGate).toBe(true);
  });
  it('tap = fly to a friend and preview its work; second tap keeps it in Bluena', () => {
    const st = startMeadow([{ categoryId: 'ramen', pushedAt: 0 }]);
    const f = st.friends[0];
    expect(dashTo(st, f.id)).toBe(true);
    for (let i = 0; i < 120; i++) stepMeadow(st, idle, 1 / 60);
    expect(st.preview).toBe(f.id);
    expect(st.collected).not.toContain(f.id);
    expect(keepFriend(st, f.id)).toBe(true);
    expect(st.collected).toContain(f.id);
    expect(st.preview).toBe(null);
  });
  it('My Tree at the plaza centre, exactly 8 pushed trees in an even ring round it, clear of the rim and the path', () => {
    const st = startMeadow([{ categoryId: 'ramen', pushedAt: 0 }, { categoryId: 'kpop', pushedAt: 1 }]);
    const home = st.trees.find((t) => t.kind === 'home')!;
    expect(islandD(home.x, home.z)).toBeLessThan(0.5);
    const ring = st.trees.filter((t) => t.kind === 'ring');
    expect(ring).toHaveLength(8);
    expect(st.trees.filter((t) => t.kind !== 'ring' && t.kind !== 'home')).toHaveLength(0);
    expect(new Set(ring.map((t) => t.cat)).size).toBe(8);
    const r0 = Math.hypot(ring[0].x - home.x, ring[0].z - home.z);
    const ang = ring.map((t) => Math.atan2(t.z - home.z, t.x - home.x)).sort((a, b) => a - b);
    for (let i = 0; i < 8; i++) {
      expect(Math.abs(Math.hypot(ring[i].x - home.x, ring[i].z - home.z) - r0)).toBeLessThan(1e-6);
      const d = (ang[(i + 1) % 8] - ang[i] + Math.PI * 2) % (Math.PI * 2);
      expect(Math.abs(d - Math.PI / 4)).toBeLessThan(1e-6);
    }
    expect(r0).toBeGreaterThan(20);
    for (const t of ring) expect(edgeAt(t.x, t.z) - islandD(t.x, t.z)).toBeGreaterThan(10);
    for (const t of ring) expect(distToPath(t.x, t.z)).toBeGreaterThanOrEqual(3.5);
    // the start is on the island between the ring and the rim, clear of every trunk; the gate is on the start side (south)
    expect(inside(st.x, st.z)).toBe(true);
    expect(Math.hypot(st.x, st.z)).toBeGreaterThan(r0);
    expect(edgeAt(st.x, st.z) - islandD(st.x, st.z)).toBeGreaterThan(4);
    for (const t of st.trees) expect(Math.hypot(t.x - st.x, t.z - st.z)).toBeGreaterThan(6);
    expect(gate().z).toBeGreaterThan(r0);
    // ~5 s across at 2x speed
    expect((edgeAt(60, CZ) + edgeAt(-60, CZ)) / (SPEED * 2)).toBeLessThan(5.6);
  });
  it('every oshi tree has its own tight cluster of butterflies, nearer to it than to any other tree', () => {
    const st = startMeadow([]);
    for (const t of st.trees.filter((x) => x.kind === 'ring')) {
      const mine = st.friends.filter((f) => f.host === t.uid);
      // the planet's crowd (PLAZA_CROWD: owner 12/19, fewer at once): one per oshi tree by default
      expect(mine.length).toBe(crowdOf().perOshi);
      expect(crowdOf().perOshi).toBeLessThanOrEqual(CLUSTER);
      for (const f of mine) {
        expect(Math.hypot(f.ax - t.x, f.az - t.z)).toBeLessThan(5);
        for (const o of st.trees) if (o !== t) expect(Math.hypot(f.ax - o.x, f.az - o.z)).toBeGreaterThan(Math.hypot(f.ax - t.x, f.az - t.z) + 8);
      }
    }
  });
});
