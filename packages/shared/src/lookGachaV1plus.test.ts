import { describe, expect, it } from 'vitest';
import { gachaArchetype, gachaPlaceOf } from './lookGacha';
import { gachaV2ArchetypesOf } from './lookGachaV2';
import { gachaV3ArchetypesOf } from './lookGachaV3';
import { GACHA_V1PLUS_DESIGNS, GACHA_V1PLUS_READY_PLANETS, gachaV1plusArchetypesOf, v1plusKept } from './lookGachaV1plus';

describe('own-look gacha v1plus (client 2026-12-09)', () => {
  it('each curated planet has at least 8 kept designs per lean, ids unique and found like the other generations', () => {
    const ids = GACHA_V1PLUS_DESIGNS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of GACHA_V1PLUS_READY_PLANETS)
      for (const l of ['cool', 'cute'] as const) {
        expect(v1plusKept(p, l).length).toBeGreaterThanOrEqual(8);
        expect(gachaV1plusArchetypesOf(p, l)).toHaveLength(8);
      }
    expect(gachaArchetype('saturn-p-m-vinylcoat')?.planet).toBe('saturn');
  });
  it('mix takes four of each lean; every planet is curated now (2026-12-09: the other seven too)', () => {
    const m = gachaV1plusArchetypesOf('earth', 'mix');
    expect(m).toHaveLength(8);
    expect(m.filter((a) => a.id.includes('-p-m-'))).toHaveLength(4);
    for (const p of ['mercury', 'venus', 'mars', 'jupiter', 'uranus', 'pluto', 'neptune']) for (const lean of ['cool', 'cute'] as const) expect(gachaV1plusArchetypesOf(p, lean).filter((a) => a.id.includes('-p-')), p + lean).toHaveLength(8);
  });
  it('no role name is shown (the name and the line), and a design never shares its key with a costume colour it holds', () => {
    const roles = /魔王|門番|神官|執事|巫女|ゲーマー|勇者|新人|職人|用心棒|ラッパー|ダンサー|庭師|騎士|学者|アイドル/;
    for (const d of GACHA_V1PLUS_DESIGNS) {
      expect(roles.test(d.ja) || roles.test(d.desc), d.id).toBe(false);
      expect(d.desc.length).toBeGreaterThan(4);
      expect(d.avoidKeys ?? []).not.toContain(d.key);
    }
  });
  it('gachaPlaceOf: v2 / v3 looks get their own place (they all took 0 before)', () => {
    expect(gachaV2ArchetypesOf('earth').map((a) => gachaPlaceOf(a.id))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(gachaV3ArchetypesOf('earth').map((a) => gachaPlaceOf(a.id))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(gachaV1plusArchetypesOf('saturn', 'cute').map((a) => gachaPlaceOf(a.id, 'cute'))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});
