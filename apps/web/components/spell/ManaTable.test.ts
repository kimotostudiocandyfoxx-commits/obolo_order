import { describe, expect, it } from 'vitest';
import { MAKE_COST } from '@obolo/shared';
import { MANA_TABLE_ROWS, manaTableOf } from './ManaTable';

describe('the Earth temple mana table (M-R455)', () => {
  it('lists the magics that use mana, with their price', () => {
    const t = manaTableOf({ ...MAKE_COST });
    expect(t.length).toBe(MANA_TABLE_ROWS.filter((r) => (MAKE_COST[r.key] ?? 0) > 0).length);
    expect(t.every((r) => /^[0-9.,]+$/.test(r.mana))).toBe(true);
  });
  it('a magic with no cost is left out', () => {
    const t = manaTableOf({ ...MAKE_COST, game: 0 });
    expect(t.some((r) => r.magic === 'ゲーム魔法')).toBe(false);
  });
});
