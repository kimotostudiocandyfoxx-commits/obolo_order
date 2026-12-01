import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { drawArchetypes, GACHA_PALETTE, GACHA_PLANETS, gachaArchetype, gachaKey, gachaPullsOf, LOOK_GACHA_KEY, LOOK_GACHA_MODEL, LOOK_GACHA_PULL, LOOK_GACHA_SIZE, LookGachaBody, lookGachaPaid } from './lookGacha';
import { ABSORBED_FEATURES, MAKE_KINDS } from './manaPrice';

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
  it('Seedream 5.0 Flash at 3:4, four a pull', () => {
    expect(LOOK_GACHA_MODEL).toBe('bytedance:seedream@5.0-flash');
    expect(LOOK_GACHA_SIZE[0] / LOOK_GACHA_SIZE[1]).toBeCloseTo(3 / 4, 6);
    expect(LOOK_GACHA_PULL).toBe(4);
  });
});

describe('a pull', () => {
  it('draws four DIFFERENT archetypes of the chosen planet', () => {
    for (let k = 0; k < 200; k++) {
      const p = GACHA_PLANETS[k % 9];
      const got = drawArchetypes(p.id);
      expect(got).toHaveLength(4);
      expect(new Set(got.map((a) => a.id)).size).toBe(4);
      for (const a of got) expect(gachaArchetype(a.id)?.planet).toBe(p.id);
    }
  });
  it('can draw every archetype (no one left out), even with a rand at its ends', () => {
    const seen = new Set<string>();
    for (let k = 0; k < 400; k++) for (const a of drawArchetypes('neptune')) seen.add(a.id);
    expect(seen.size).toBe(8);
    expect(drawArchetypes('earth', 4, () => 0.9999999).map((a) => a.id)).toHaveLength(4);
    expect(new Set(drawArchetypes('earth', 4, () => 0).map((a) => a.id)).size).toBe(4);
    expect(() => drawArchetypes('sun')).toThrow();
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
  it('the first pull of a round is free, every re-roll paid (MakeKind lookGacha; the first one absorbed)', () => {
    expect(lookGachaPaid(0)).toBe(false);
    expect(lookGachaPaid(1)).toBe(true);
    expect(lookGachaPaid(5)).toBe(true);
    expect(MAKE_KINDS).toContain('lookGacha');
    expect(MAKE_KINDS).not.toContain('lookPick4');
    expect(ABSORBED_FEATURES).toContain('lookGachaFirst');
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
