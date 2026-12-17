import { describe, expect, it } from 'vitest';
import { dashTo, edgeAt, islandD, gate, inside, startMeadow, stepMeadow, steps } from './world';

const idle = { hold: false, dx: 0, dz: 0, amt: 0 };

describe('meadow world', () => {
  it('keeps the player on the island when pushing at the edge', () => {
    const st = startMeadow([]);
    for (let i = 0; i < 600; i++) stepMeadow(st, { hold: true, dx: 0, dz: 1, amt: 1 }, 1 / 60);
    expect(islandD(st.x, st.z)).toBeLessThan(edgeAt(st.x, st.z));
    expect(inside(st.x, st.z)).toBe(true);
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
  it('tap-dash reaches a friend and collects it', () => {
    const st = startMeadow([{ categoryId: 'ramen', pushedAt: 0 }]);
    const f = st.friends[0];
    expect(dashTo(st, f.id)).toBe(true);
    for (let i = 0; i < 120; i++) stepMeadow(st, idle, 1 / 60);
    expect(st.collected).toContain(f.id);
  });
  it('places the pushed ring and four category trees', () => {
    const st = startMeadow([{ categoryId: 'ramen', pushedAt: 0 }, { categoryId: 'kpop', pushedAt: 1 }]);
    expect(st.trees.filter((t) => t.kind === 'ring')).toHaveLength(2);
    expect(st.trees.filter((t) => t.kind === 'cat')).toHaveLength(4);
    for (const t of st.trees) expect(islandD(t.x, t.z)).toBeLessThan(edgeAt(t.x, t.z));
  });
});
