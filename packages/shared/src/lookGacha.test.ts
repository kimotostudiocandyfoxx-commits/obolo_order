import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GACHA_PALETTE, GACHA_PLANETS, gachaArchetype, gachaArchetypesOf, gachaCanChoose, gachaKey, gachaPullsOf, LOOK_GACHA_AT_ONCE, LOOK_GACHA_AT_ONCE_FALLBACK, LOOK_GACHA_KEY, LOOK_GACHA_MAX_PULLS, LOOK_GACHA_MIN_READY, LOOK_GACHA_MODEL, LOOK_GACHA_PULL, LOOK_GACHA_SIZE, LookGachaBody } from './lookGacha';
import { ABSORBED_FEATURES, DEFAULT_COST_RATES, estimateJpy, lookGachaPullEstimate, MAKE_KINDS, usageLineOf } from './manaPrice';

const JSON_PATH = join(__dirname, '../../../design/look-lab/archetypes.json');

describe('the look gacha menu', () => {
  it('9 planets in the client’s order, 8 archetypes each, 10 colours + おまかせ', () => {
    expect(GACHA_PLANETS.map((p) => p.ja).join('・')).toBe('水星・金星・地球・火星・木星・土星・天王星・冥王星・海王星');
    for (const p of GACHA_PLANETS) {
      expect(p.archetypes).toHaveLength(8);
      expect(p.desc).toMatch(/。$/);
    }
    expect(GACHA_PALETTE).toHaveLength(11);
    expect(GACHA_PALETTE[GACHA_PALETTE.length - 1]).toMatchObject({ id: 'omakase', hex: null, keys: null });
  });
  it('is the generated copy of design/look-lab/archetypes.json (run scripts/look-lab/gacha-export.mjs after editing it)', () => {
    const A = JSON.parse(readFileSync(JSON_PATH, 'utf8')) as { planets: { id: string; ja: string; desc: string; archetypes: { id: string; ja: string; desc: string; key: string }[] }[]; palette: { id: string }[] };
    expect(GACHA_PLANETS.map((p) => [p.id, p.ja, p.desc, p.archetypes.map((a) => [a.id, a.ja, a.desc, a.key])])).toEqual(A.planets.map((p) => [p.id, p.ja, p.desc, p.archetypes.map((a) => [a.id, a.ja, a.desc, a.key])]));
    expect(GACHA_PALETTE.map((c) => c.id)).toEqual(A.palette.map((c) => c.id));
  });
  it('Seedream 5.0 Flash at 3:4, the planet’s 8 a pull, 8 painted at once (4 after a refusal)', () => {
    expect(LOOK_GACHA_MODEL).toBe('bytedance:seedream@5.0-flash');
    expect(LOOK_GACHA_SIZE[0] / LOOK_GACHA_SIZE[1]).toBeCloseTo(3 / 4, 6);
    expect(LOOK_GACHA_PULL).toBe(8);
    expect(LOOK_GACHA_AT_ONCE).toBe(8);
    expect(LOOK_GACHA_AT_ONCE_FALLBACK).toBe(4);
  });
});

describe('a pull', () => {
  it('is every archetype of the chosen planet, in the menu’s order (client 2026-12-01: no random draw)', () => {
    for (const p of GACHA_PLANETS) {
      const got = gachaArchetypesOf(p.id);
      expect(got.map((a) => a.id)).toEqual(p.archetypes.map((a) => a.id));
      expect(got).toHaveLength(LOOK_GACHA_PULL);
      for (const a of got) expect(gachaArchetype(a.id)?.planet).toBe(p.id);
    }
    // a copy: the menu is never changed through it
    gachaArchetypesOf('earth').pop();
    expect(gachaArchetypesOf('earth')).toHaveLength(8);
    expect(() => gachaArchetypesOf('sun')).toThrow();
  });
  it('the choice opens when all are there, or after the wait with at least four ready', () => {
    expect(LOOK_GACHA_MIN_READY).toBe(4);
    expect(gachaCanChoose(8, true, false)).toBe(true);
    expect(gachaCanChoose(3, true, false)).toBe(true); // all done, some left out
    expect(gachaCanChoose(0, true, true)).toBe(false);
    expect(gachaCanChoose(7, false, false)).toBe(false);
    expect(gachaCanChoose(3, false, true)).toBe(false);
    expect(gachaCanChoose(4, false, true)).toBe(true);
  });
  it('M-R370: the key avoids the costume colour — the colour’s first key the archetype does not hold; おまかせ its own', () => {
    expect(gachaKey({ key: 'magenta' }, 'red')).toBe('green');
    expect(gachaKey({ key: 'green' }, 'green')).toBe('magenta');
    expect(gachaKey({ key: 'magenta', avoidKeys: ['green'] }, 'red')).toBe('cyan');
    expect(gachaKey({ key: 'blue', avoidKeys: ['magenta', 'red'] }, 'sky')).toBe('blue');
    expect(gachaKey({ key: 'red' }, 'omakase')).toBe('red');
    // every archetype in every colour gets a key it does not hold, never the colour's own hue
    for (const p of GACHA_PLANETS)
      for (const a of p.archetypes)
        for (const c of GACHA_PALETTE) {
          const k = gachaKey(a, c.id);
          expect(a.avoidKeys ?? []).not.toContain(k);
          if (c.id === 'green') expect(k).not.toBe('green');
          if (c.id === 'red' || c.id === 'pink') expect(k).not.toMatch(/red|magenta/);
        }
  });
  it('a pull is free (absorbed as lookGachaFirst, ≈ ¥25 for the 8); the re-roll kind is retired', () => {
    expect(MAKE_KINDS).not.toContain('lookGacha');
    expect(MAKE_KINDS).not.toContain('lookPick4');
    expect(usageLineOf('lookGacha')).toBe('usage:art'); // old rows
    expect(ABSORBED_FEATURES).toContain('lookGachaFirst');
    const yen = estimateJpy(lookGachaPullEstimate(), DEFAULT_COST_RATES);
    expect(yen).toBeGreaterThan(23);
    expect(yen).toBeLessThan(28);
    expect(LOOK_GACHA_MAX_PULLS).toBe(3);
    expect(gachaPullsOf({ [LOOK_GACHA_KEY]: '2' })).toBe(2);
    expect(gachaPullsOf({})).toBe(0);
    expect(gachaPullsOf(null)).toBe(0);
  });
  it('the body: a planet and a colour of the menu, a photo or words', () => {
    expect(LookGachaBody.safeParse({ planet: 'neptune', colour: 'omakase', wish: '銀髪の旅人' }).success).toBe(true);
    expect(LookGachaBody.safeParse({ planet: 'sun', colour: 'red' }).success).toBe(false);
    expect(LookGachaBody.safeParse({ planet: 'earth', colour: 'gold' }).success).toBe(false);
  });
});
