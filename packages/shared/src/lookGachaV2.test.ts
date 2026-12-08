import { describe, expect, it } from 'vitest';
import { gachaArchetype, LookGachaBody } from './lookGacha';
import { GACHA_TEMPLATES, gachaPaletteOf, gachaV2ArchetypesOf, leanOf, PLANET_FLAVOURS, v2Parts } from './lookGachaV2';

describe('own-look gacha v2 (client 2026-12-08)', () => {
  it('8 nuance designs per planet: 2 always unisex, 1 playful, the rest lean with the member', () => {
    expect(GACHA_TEMPLATES).toHaveLength(8);
    expect(GACHA_TEMPLATES.filter((t) => t.unisex)).toHaveLength(2);
    expect(GACHA_TEMPLATES.filter((t) => t.playful).length).toBeGreaterThanOrEqual(1);
    expect(GACHA_TEMPLATES.filter((t) => t.playful).length).toBeLessThanOrEqual(2);
    for (const t of GACHA_TEMPLATES.filter((x) => x.unisex)) expect(new Set(Object.values(t.cut)).size).toBe(1);
    for (const p of Object.keys(PLANET_FLAVOURS)) {
      const a = gachaV2ArchetypesOf(p);
      expect(a).toHaveLength(8);
      expect(new Set(a.map((x) => x.id)).size).toBe(8);
    }
  });

  it('v2 ids are found by the shared lookup and split back into template and planet', () => {
    expect(gachaArchetype('saturn-v2-witch')?.planet).toBe('saturn');
    expect(gachaArchetype('saturn-v2-witch')?.ja).toBe('レコードの月の魔法使い');
    expect(v2Parts('neptune-v2-pilot')?.template.playful).toBe(true);
    expect(v2Parts('mercury-sunburn')).toBeUndefined();
    expect(gachaArchetype('mercury-sunburn')).toBeDefined();
  });

  it('the colour is a key accent in a palette, never the whole outfit', () => {
    const p = gachaPaletteOf('red', 'the jacket', 0, 'navy');
    expect(p.line).toMatch(/NEVER head-to-toe one colour/);
    expect(p.line).toMatch(/about a third/);
    expect(p.base).toMatch(/cream|camel|espresso|oatmeal/); // warm key → warm neutral
    expect(p.metal).toBe('gold');
    const b = gachaPaletteOf('blue', 'the jacket', 1, 'navy');
    expect(b.base).toMatch(/sand|cream|camel|oatmeal/); // round 2: blue keys on warm neutrals only
    expect(b.metal).toBe('silver');
    // the base rotates across the pull
    expect(new Set([0, 1, 2, 3].map((v) => gachaPaletteOf('red', 'x', v, '').base)).size).toBe(4);
    // a blue key never sits on a navy base (it read as one colour in the samples); other cool keys may
    expect([0, 1, 2, 3].map((v) => gachaPaletteOf('blue', 'x', v, '').base)).not.toContain('deep navy');
    expect(gachaPaletteOf('green', 'x', 2, '').base).toBe('deep navy');
    expect(p.line).toMatch(/shapes and materials, never as extra colour/);
    // white / black keys get a contrasting base
    expect(gachaPaletteOf('white', 'x', 0, '').base).not.toMatch(/white|ivory/);
    expect(gachaPaletteOf('black', 'x', 0, '').base).not.toMatch(/black|charcoal/);
    // おまかせ: the planet's own palette
    expect(gachaPaletteOf('omakase', 'x', 0, 'pink, mint and lavender').line).toMatch(/pink, mint and lavender/);
  });

  it('the lean: the member first, then the private guess, else mix', () => {
    expect(leanOf('cute', 'masc')).toBe('cute');
    expect(leanOf(undefined, 'masc')).toBe('cool');
    expect(leanOf(undefined, 'fem')).toBe('cute');
    expect(leanOf(undefined, null)).toBe('mix');
  });

  it('blue keys sit on warm neutrals only and are kept to the one accent (round 2)', () => {
    for (const v of [0, 1, 2, 3]) expect(gachaPaletteOf('blue', 'x', v, '').base).toMatch(/sand|cream|camel|oatmeal/);
    expect(gachaPaletteOf('blue', 'x', 0, '').line).toMatch(/no other blue, navy or violet/);
    expect(gachaPaletteOf('red', 'x', 0, '').line).toMatch(/ONLY there/);
    expect(PLANET_FLAVOURS.neptune.materials).not.toMatch(/iridescent|pearlescent/);
  });

  it('every design names bold signature elements; the cute cut offers skirts and frills', () => {
    for (const t of GACHA_TEMPLATES) expect(t.signature.length).toBeGreaterThan(20);
    expect(GACHA_TEMPLATES.find((t) => t.id === 'idol')?.cut.cute).toMatch(/skirt/);
  });

  it('the body takes the lean as an optional field (v1 clients unchanged); 似せ度 is gone', () => {
    expect(LookGachaBody.safeParse({ colour: 'red', planet: 'saturn', wish: 'x' }).success).toBe(true);
    expect(LookGachaBody.safeParse({ colour: 'red', planet: 'saturn', wish: 'x', lean: 'mix' }).success).toBe(true);
    expect('likeness' in (LookGachaBody.parse({ colour: 'red', planet: 'saturn', wish: 'x', likeness: 'close' }) as object)).toBe(false);
    expect(LookGachaBody.safeParse({ colour: 'red', planet: 'saturn', wish: 'x', lean: 'boy' }).success).toBe(false);
  });
});
