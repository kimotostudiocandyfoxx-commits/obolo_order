import { describe, expect, it } from 'vitest';
import { beatRecipe, budgetOf, clashes } from './beatRecipe';

const strong = { gag: 'strong', show: 'strong' } as const;
const normal = { gag: 'normal', show: 'normal' } as const;
const calm = { gag: 'calm', show: 'calm' } as const;
const fixed = (x: number) => () => x;

describe('beat recipes (client 2026-12-08)', () => {
  it('the budget of layers by the dials', () => {
    expect(budgetOf(calm)).toBe(0);
    expect(budgetOf(normal)).toBe(3);
    expect(budgetOf(strong)).toBe(5);
    expect(budgetOf({ gag: 'calm', show: 'normal' })).toBe(2);
  });
  it('「OK！」 at つよめ: muscle OK arms and heroic eyes', () => {
    const r = beatRecipe('OK！まかせて！', { level: strong, ladder: 'L2', rand: fixed(0.5) });
    expect(r.arms?.kind).toBe('muscle-ok');
    expect(r.face?.kind).toBe('heroic');
    expect(r.snap).toBe(true);
    expect(r.layers).toBeLessThanOrEqual(5);
  });
  it('ひかえめ: nothing at all', () => {
    const r = beatRecipe('やった！！合格した！！', { level: calm, ladder: 'L3', rand: fixed(0.5) });
    expect(r.layers).toBe(0);
    expect(r.face ?? r.arms ?? r.backdrop ?? r.particles).toBeUndefined();
  });
  it('L1 is one small layer; L3 can bring the backdrop', () => {
    expect(beatRecipe('やった！！合格した！！', { level: strong, ladder: 'L1', rand: fixed(0.5) }).layers).toBeLessThanOrEqual(1);
    const l3 = beatRecipe('やった！！合格した！！', { level: strong, ladder: 'L3', rand: fixed(0.5) });
    expect(l3.backdrop?.kind).toBe('celebrate');
    expect(l3.arms?.kind).toBe('muscle-flex');
  });
  it('ふつう never goes past three layers', () => {
    for (const t of ['やった！！合格した！！', 'OK！', 'ゆるさん……！！', '月の魔法キラキラ']) expect(beatRecipe(t, { level: normal, ladder: 'L3', rand: fixed(0.3) }).layers).toBeLessThanOrEqual(3);
  });
  it('clashing layers never come together', () => {
    expect(clashes({ arms: { kind: 'demon', variant: 'a' }, backdrop: { kind: 'celebrate', variant: 'clouds' } })).toBe(true);
    const r = beatRecipe('最悪、ゆるさん', { level: strong, ladder: 'L3', rand: fixed(0.5) });
    expect(r.arms?.kind).toBe('demon');
    expect(clashes(r)).toBe(false);
  });
  it('variety: the same line, three different combos', () => {
    const seen = new Set<string>();
    let recent: Record<string, string[]> = {};
    for (let k = 0; k < 3; k++) {
      const r = beatRecipe('やった！！合格した！！', { level: strong, ladder: 'L3', recent, rand: fixed(0.5) });
      seen.add(`${r.backdrop?.variant}|${r.arms?.variant}|${r.entrance}`);
      recent = { backdrop: [`celebrate:${r.backdrop?.variant}`, ...(recent.backdrop ?? [])], arms: [`muscle-flex:${r.arms?.variant}`, ...(recent.arms ?? [])] };
    }
    expect(seen.size).toBe(3);
  });
});
