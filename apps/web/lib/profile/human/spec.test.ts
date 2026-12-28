import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS } from '../defaultProfile';
import { LOOK_IDS } from '../looksOverlay';
import { HUMAN_BEARD_IDS, HUMAN_CONTOURS, HUMAN_COVER_IDS, HUMAN_HAIR_IDS, HUMAN_MARK_IDS, EARS_OF_COLOUR, checkHumanSpec, defaultHumanSpec, hpToken, sameHumanSpec, humanRenderOf, mulberry32, parseHpToken, randomHumanSpec, renderOf, skinHex, type HumanSpec } from './spec';
import { createHumanComposer } from './compose';
import { loadSharp, nodeAssets, readCatalog } from './testAssets';
import { DEFAULT_COLOUR_OF } from '../defaultFigure';

const cat = readCatalog();
describe('human spec', () => {
  it('the id lists equal the shipped catalog (parts exist in the one shipped head)', () => {
    expect([...HUMAN_HAIR_IDS]).toEqual(cat.lists.hair); expect([...HUMAN_BEARD_IDS]).toEqual(cat.lists.beard); expect([...HUMAN_COVER_IDS]).toEqual(cat.lists.cover); expect([...HUMAN_MARK_IDS]).toEqual(cat.lists.mark);
    for (const c of HUMAN_CONTOURS) for (const id of [...HUMAN_HAIR_IDS, ...HUMAN_BEARD_IDS, ...HUMAN_COVER_IDS, ...HUMAN_MARK_IDS]) expect(cat.contours[c].parts[id], `${c} ${id}`).toBeTruthy();
    for (const a of PROFILE_ANIMAL_IDS) expect(cat.ears.meta[a].parts.length).toBeGreaterThan(0);
    expect(Object.keys(cat.contours).sort()).toEqual([...HUMAN_CONTOURS].sort());
    expect(HUMAN_CONTOURS).toEqual(['mochi']);   // round 5: ONE head, no contour step
    expect(cat.contours.mochi.earScale).toBeGreaterThan(0); expect(Object.keys(cat.ears.fit)).toEqual(['puffy-mochi']);
  });
  it('the palettes equal the node compositor (skin / hair / cloth)', async () => {
    const src = readFileSync(path.resolve(__dirname, '../../../../../scripts/profile/hparts-compose.mjs'), 'utf8');
    const m = /export const SKIN = (\[\[.*?\]\])\.map/.exec(src)!; expect(JSON.parse(m[1])).toEqual([[0.93,0.035,65],[0.89,0.045,62],[0.85,0.055,60],[0.80,0.065,58],[0.74,0.075,57],[0.68,0.08,55],[0.62,0.08,52],[0.55,0.075,50],[0.48,0.07,48],[0.42,0.06,46],[0.38,0.05,44],[0.33,0.04,42]]);
    const hair = /export const HAIR = (\[.*?\])\.map/.exec(src)![1].replace(/'/g, '"'); const cloth = /export const CLOTH = (\[.*?\])\.map/.exec(src)![1].replace(/'/g, '"');
    const { HAIR_HEX, CLOTH_HEX } = await import('./spec'); expect(JSON.parse(hair)).toEqual(HAIR_HEX); expect(JSON.parse(cloth)).toEqual(CLOTH_HEX);
  });
  it('accepts the default spec and refuses everything strict does', () => {
    const d = defaultHumanSpec('ruri'); expect(checkHumanSpec(d)).toEqual(d); expect(d.ears).toBe('wolf');
    const bad: unknown[] = [null, 1, [], {}, { ...d, v: 2 }, { ...d, extra: 1 }, { ...d, skin: 12 }, { ...d, skin: -1 }, { ...d, skin: 1.5 }, { ...d, contour: 'square' }, { ...d, ears: 'bear' }, { ...d, ears: 'fox' },
      { ...d, hair: { id: 'hair-nope', c: 1 } }, { ...d, hair: { id: 'hair-bob', c: 14 } }, { ...d, hair: { id: 'hair-bob', c: 1, z: 1 } }, { ...d, hair: { id: 'hair-bob' } }, { ...d, facial: { id: 'beard-full', c: 'robe' } }, { ...d, facial: { id: 'beard-full', c: 14 } },
      { ...d, cover: { id: 'hijab', c: 'same' } }, { ...d, cover: { id: 'hijab', c: 12 } }, { ...d, marks: ['mark-moles', 'mark-moles'] }, { ...d, marks: ['mark-x'] }, { ...d, marks: [...HUMAN_MARK_IDS] }, { ...d, marks: 'mark-moles' }];
    for (const b of bad) expect(checkHumanSpec(b), JSON.stringify(b)).toBeNull();
    expect(checkHumanSpec({ ...d, hair: null, facial: { id: 'beard-full', c: 'same' }, cover: { id: 'hijab', c: 'robe' }, marks: ['mark-vitiligo', 'mark-freckles'] })!.marks).toEqual(['mark-freckles', 'mark-vitiligo']); // canonical order
  });
  it('the contour is optional; the retired round-3 ids are accepted and read as the one mochi head (old saved specs)', () => {
    const d = defaultHumanSpec('sky'); const { contour: _c, ...no } = d; void _c;
    expect(checkHumanSpec(no)).toEqual({ ...d, contour: 'mochi' });
    for (const c of ['mochi', 'round', 'wide', 'slim']) expect(checkHumanSpec({ ...d, contour: c })!.contour, c).toBe('mochi');
    expect(sameHumanSpec({ ...d, contour: 'wide' as never }, d)).toBe(true);
    expect(checkHumanSpec({ ...d, contour: 'square' })).toBeNull();
    expect(randomHumanSpec(mulberry32(3)).contour).toBe('mochi'); expect(d.contour).toBe('mochi');
  });
  it('every default ear animal of a member colour is one of the 8 and the inverse of the animals own colour', () => {
    for (const c of MEMBER_COLOR_IDS) expect(DEFAULT_COLOUR_OF[EARS_OF_COLOUR[c]]).toBe(c);
  });
  it('token roundtrip for every id, colour, contour, ears and look; non-canonical or unknown strings are refused', () => {
    const rnd = mulberry32(7); let n = 0;
    for (let i = 0; i < 400; i++) { const s = randomHumanSpec(rnd, MEMBER_COLOR_IDS[i % 8]); const r = renderOf(s, MEMBER_COLOR_IDS[(i * 3) % 8], LOOK_IDS[i % 3]); const t = hpToken(r); expect(parseHpToken(t)).toEqual(r); n++; }
    for (const id of HUMAN_HAIR_IDS) for (const c of [0, 13]) { const r = renderOf({ ...defaultHumanSpec(), hair: { id, c } }, 'mint'); expect(parseHpToken(hpToken(r))).toEqual(r); }
    for (const id of HUMAN_BEARD_IDS) for (const c of ['same', 0, 13] as const) { const r = renderOf({ ...defaultHumanSpec(), facial: { id, c } }, 'mint'); expect(parseHpToken(hpToken(r))).toEqual(r); }
    for (const id of HUMAN_COVER_IDS) for (const c of ['robe', 0, 11] as const) { const r = renderOf({ ...defaultHumanSpec(), cover: { id, c } }, 'mint'); expect(parseHpToken(hpToken(r))).toEqual(r); }
    for (const a of PROFILE_ANIMAL_IDS) for (const ct of HUMAN_CONTOURS) { const r = renderOf({ ...defaultHumanSpec(), ears: a, contour: ct, skin: 11 }, 'fuji', 'bold'); expect(parseHpToken(hpToken(r))).toEqual(r); }
    expect(n).toBe(400);
    for (const b of [null, '', 'dp:cat:ruri:soft', 'hp:', 'hp:1', 'hp:2.3.round._._._._.dog.mint.normal', 'hp:1.3.round.hair-bob+3._._._.dog.mint.loud', 'hp:1.3.round.hair-bob+03._._._.dog.mint.normal', 'hp:1.3.round._._._._.bear.mint.normal', 'hp:1.3.round._._._.mark-moles+mark-freckles.dog.mint.normal']) expect(parseHpToken(b as string)).toBeNull();
  });
  it('humanRenderOf: only a human avatar with a valid spec; look and colour fall back', () => {
    const spec = defaultHumanSpec('sky');
    expect(humanRenderOf({ avatar: { kind: 'human', id: null }, humanSpec: spec, memberColor: 'ruri', avatarLook: 'bold' }, 'mint')).toEqual({ ...spec, robe: 'ruri', look: 'bold' });
    expect(humanRenderOf({ avatar: { kind: 'human', id: null }, humanSpec: spec }, 'mint')).toEqual({ ...spec, robe: 'mint', look: 'normal' });
    expect(humanRenderOf({ avatar: { kind: 'human', id: null } }, 'mint')).toBeNull(); // an older core: no spec
    expect(humanRenderOf({ avatar: { kind: 'human', id: null }, humanSpec: { ...spec, v: 9 } }, 'mint')).toBeNull();
    expect(humanRenderOf({ avatar: { kind: 'animal', id: 'cat' }, humanSpec: spec }, 'mint')).toBeNull();
  });
  it('random is deterministic and always valid; skin swatches are 12 distinct hex values', () => {
    const a = randomHumanSpec(mulberry32(5)), b = randomHumanSpec(mulberry32(5)); expect(a).toEqual(b);
    for (let i = 0; i < 300; i++) expect(checkHumanSpec(randomHumanSpec(mulberry32(i)))).not.toBeNull();
    const hex = Array.from({ length: 12 }, (_, i) => skinHex(i)); expect(new Set(hex).size).toBe(12); for (const h of hex) expect(h).toMatch(/^#[0-9a-f]{6}$/);
  });
});

const sharp = loadSharp();
describe.skipIf(!sharp)('human compose: every part combination draws', () => {
  it('all 20 hair x 8 covers x beards x marks x 8 ears (the one mochi head) compose without error and with sane ears', async () => {
    const C = createHumanComposer(nodeAssets(sharp!), cat);
    const base: HumanSpec = { ...defaultHumanSpec('mint'), skin: 5 };
    const crop = { x: 0, y: 0, w: 1024, h: 760 };
    const draw = async (s: Partial<HumanSpec>, look: 'soft' | 'normal' | 'bold' = 'normal') => { const o = await C.compose(renderOf({ ...base, ...s }, 'sakura', look), { crop }); let a = 0; for (let i = 3; i < o.rgba.length; i += 4 * 97) a += o.rgba[i] > 0 ? 1 : 0; expect(a).toBeGreaterThan(500); return o; };
    for (const h of HUMAN_HAIR_IDS) for (const cv of [null, ...HUMAN_COVER_IDS]) await draw({ hair: { id: h, c: 2 }, cover: cv ? { id: cv, c: 'robe' } : null, ears: PROFILE_ANIMAL_IDS[(HUMAN_HAIR_IDS.indexOf(h) + (cv ? HUMAN_COVER_IDS.indexOf(cv) : 0)) % 8], contour: HUMAN_CONTOURS[0] });
    for (const b of HUMAN_BEARD_IDS) for (const c of ['same', 0, 13] as const) await draw({ facial: { id: b, c } });
    for (const m of HUMAN_MARK_IDS) for (const sk of [0, 6, 11]) await draw({ skin: sk, marks: [m] });
    for (const a of PROFILE_ANIMAL_IDS) for (const ct of HUMAN_CONTOURS) for (const l of ['soft', 'normal', 'bold'] as const) await draw({ ears: a, contour: ct, hair: null }, l);
    // a hat hides the hair sprite; a skullcap does not (the images differ)
    const withHair = await draw({ hair: { id: 'hair-long', c: 2 }, cover: { id: 'cover-beanie', c: 3 } }), without = await draw({ hair: null, cover: { id: 'cover-beanie', c: 3 } });
    expect(Buffer.from(withHair.rgba).equals(Buffer.from(without.rgba))).toBe(true);
    const sk1 = await draw({ hair: { id: 'hair-long', c: 2 }, cover: { id: 'cover-skullcap', c: 3 } }), sk2 = await draw({ hair: null, cover: { id: 'cover-skullcap', c: 3 } });
    expect(Buffer.from(sk1.rgba).equals(Buffer.from(sk2.rgba))).toBe(false);
  }, 240000);
  it('warm composes are fast (an already seen part or colour is a few blits)', async () => {
    const C = createHumanComposer(nodeAssets(sharp!), cat); const r = renderOf({ ...defaultHumanSpec('mint'), hair: { id: 'hair-bob', c: 3 } }, 'sakura');
    await C.compose(r); await C.compose({ ...r, hair: { id: 'hair-bob', c: 5 } });
    const t = performance.now(); await C.compose({ ...r, hair: { id: 'hair-bob', c: 5 } }); await C.compose(r); const ms = (performance.now() - t) / 2;
    expect(ms).toBeLessThan(150);
  }, 60000);
});
