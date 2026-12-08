import { describe, expect, it } from 'vitest';
import { assignBatiVibes, BATI_FACES, BATI_FACES_V2, BATI_PRESET_FORMS, BATI_SHAPE_IDS, BATI_VIBES, batiShapesByHash, batiAccessoriesOf, BATI_VIBE_ACCESSORIES, BATI_FAMILIARS, batiTouchOf, BATI_TOUCH_COLOUR_KEY, BATI_TOUCH_PLANET_KEY, GACHA_PALETTE } from './index';

describe('Bati v2 vibes (client 2026-12-08)', () => {
  it('has the four vibes, each with Japanese and English words', () => {
    expect(BATI_VIBES.map((v) => v.id)).toEqual(['kawaii', 'kakkoii', 'fushigi', 'itazura']);
    for (const v of BATI_VIBES) {
      expect(v.ja.length).toBeGreaterThan(0);
      expect(v.en.length).toBeGreaterThan(10);
    }
  });

  it('gives a birth of four four different vibes, whatever the shapes', () => {
    for (const food of ['メロンパン', 'いちご大福', 'カレー', 'おにぎり', 'pizza', 'すし']) {
      const v = assignBatiVibes(batiShapesByHash(food));
      expect(new Set(v).size).toBe(4);
    }
    for (const p of BATI_PRESET_FORMS) expect(new Set(assignBatiVibes(p.forms.map((f) => f.shape))).size).toBe(4);
  });

  it('matches a shape to the vibe it carries best when that vibe is free', () => {
    expect(assignBatiVibes(['ghost', 'hamster', 'dragon', 'cat'])).toEqual(['fushigi', 'kawaii', 'kakkoii', 'itazura']);
  });

  it('never leaves a form without a vibe (unknown shapes, every shape of the list)', () => {
    expect(assignBatiVibes(['x', 'y', 'z', 'w']).every(Boolean)).toBe(true);
    expect(assignBatiVibes(BATI_SHAPE_IDS).every(Boolean)).toBe(true);
  });

  it('adds only shy to the v2 expression sheet (v1 keeps its six)', () => {
    expect(BATI_FACES).toHaveLength(6);
    expect(BATI_FACES_V2).toEqual([...BATI_FACES, 'shy']);
  });

  it('draws each form its own accessory, never two alike in a birth, and not the same for every member', () => {
    const vibes = ['kawaii', 'kakkoii', 'fushigi', 'itazura'] as const;
    const kakkoii = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const a = batiAccessoriesOf(vibes, `member-${i}|たこ焼き`);
      expect(new Set(a).size).toBe(4);
      vibes.forEach((v, k) => expect(BATI_VIBE_ACCESSORIES[v]).toContain(a[k]));
      kakkoii.add(a[1]);
    }
    expect(kakkoii.size).toBeGreaterThanOrEqual(5);
    expect(batiAccessoriesOf(vibes, 'x')).toEqual(batiAccessoriesOf(vibes, 'x'));
    const two = batiAccessoriesOf(['kakkoii', 'kakkoii'], 'y');
    expect(two[0]).not.toBe(two[1]);
  });

  it("has moon and sun familiar marks, and wears the member's chosen colour and planet (not おまかせ)", () => {
    expect(BATI_FAMILIARS.moon.crest).toMatch(/crescent/);
    expect(BATI_FAMILIARS.sun.crest).toMatch(/sun-disc/);
    expect(batiTouchOf({ [BATI_TOUCH_COLOUR_KEY]: GACHA_PALETTE[0].id, [BATI_TOUCH_PLANET_KEY]: 'saturn' })).toEqual({ accent: GACHA_PALETTE[0].words, planet: 'Saturn' });
    expect(batiTouchOf({ [BATI_TOUCH_COLOUR_KEY]: 'omakase' })).toEqual({});
    expect(batiTouchOf(null)).toEqual({});
  });
});
