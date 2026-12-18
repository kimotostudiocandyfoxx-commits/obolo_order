import { describe, expect, it } from 'vitest';
import { dashTo, distToPath, edgeAt, islandD, keepFriend, gate, inside, startMeadow, stepMeadow, steps } from './world';

const idle = { hold: false, dx: 0, dz: 0, amt: 0 };

describe('meadow world', () => {
  it('keeps the player on the island when pushing at the edge', () => {
    const st = startMeadow([]);
    for (let i = 0; i < 600; i++) stepMeadow(st, { hold: true, dx: 0, dz: 1, amt: 1 }, 1 / 60);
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
  it('shows My Tree and exactly 8 pushed trees, evenly spaced, off the path, nothing else', () => {
    const st = startMeadow([{ categoryId: 'ramen', pushedAt: 0 }, { categoryId: 'kpop', pushedAt: 1 }]);
    const ring = st.trees.filter((t) => t.kind === 'ring');
    expect(ring).toHaveLength(8);
    expect(st.trees.filter((t) => t.kind !== 'ring' && t.kind !== 'home')).toHaveLength(0);
    expect(new Set(ring.map((t) => t.cat)).size).toBe(8);
    for (const t of st.trees) expect(islandD(t.x, t.z)).toBeLessThan(edgeAt(t.x, t.z) - 3);
    for (const t of ring) expect(distToPath(t.x, t.z)).toBeGreaterThanOrEqual(3.5);
    for (const a of ring) for (const b of ring) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(7.5);
    // the south (the start, the door) stays open
    for (const t of ring) expect(t.z < 6 || Math.abs(t.x) > 6).toBe(true);
  });
});
