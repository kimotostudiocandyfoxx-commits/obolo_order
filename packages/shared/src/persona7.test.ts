import { describe, expect, it } from 'vitest';
import { COSMOS_AFTER_KEY } from './chapters';
import {
  p7StartBack,
  p7StartBackOf,
  P7_ACCENTS,
  P7_BODIES,
  P7_FACES,
  P7_KEY,
  P7_START_BODY,
  P7_START_FACES,
  P7_SWITCH_KEY,
  P7_TYPES_KEY,
  P7WearBody,
  isP7Start,
  p7Body,
  p7AccentOfColour,
  p7FaceLayerOf,
  p7TypesOn,
  labToRgb,
  p7Accent,
  p7BodiesOf,
  p7DefaultSet,
  p7RecordOf,
  p7Recolour,
  persona7On,
  rgbToLab,
} from './persona7';

describe('persona v7 (client 2026-12-13)', () => {
  it('two sets of 8: the pretty set 1, 3, 5, 7, 9, 11, 13, 16 and the cool set 4, 8, 15, 17–21', () => {
    expect(P7_BODIES).toHaveLength(16);
    expect(p7BodiesOf('pretty').map((b) => b.id)).toEqual(['c01-f', 'c03-f', 'c05-f', 'c07-f', 'c09-f', 'c11-f', 'c13-f', 'c16-f']);
    expect(p7BodiesOf('cool').map((b) => b.id)).toEqual(['c04-m', 'c08-m', 'c15-m', 'c17-m', 'c18-m', 'c19-m', 'c20-m', 'c21-m']);
    for (const b of P7_BODIES) expect(b.ja).toBeTruthy();
  });
  it('the first set comes from the photo’s look, never asked; neutral looks start with きれい系', () => {
    expect(p7DefaultSet('masc')).toBe('cool');
    expect(p7DefaultSet('fem')).toBe('pretty');
    expect(p7DefaultSet('neutral')).toBe('pretty');
    expect(p7DefaultSet(null)).toBe('pretty');
  });
  it('8 accents + おまかせ; the face catalogue: 12 world masks (2 from Japan) + sunglasses + cloth mask (+ both)', () => {
    expect(P7_ACCENTS.filter((a) => a.id !== 'auto')).toHaveLength(8);
    expect(p7Accent('nope').id).toBe('auto');
    expect(P7_FACES.filter((f) => f.kind === 'mask')).toHaveLength(12);
    expect(P7_FACES.filter((f) => f.kind === 'mask' && f.from === '日本')).toHaveLength(2);
    expect(P7_FACES.some((f) => f.kind === 'shades')).toBe(true);
    expect(P7_FACES.some((f) => f.id === 'cloth')).toBe(true);
    // no gendered words, no emoji in the names shown
    for (const f of P7_FACES) expect(f.ja).not.toMatch(/\p{Extended_Pictographic}/u);
  });
  it('Lab round trip', () => {
    for (const c of [
      [0, 0, 0],
      [255, 255, 255],
      [200, 120, 80],
      [20, 160, 220],
    ] as const) {
      const [L, a, b] = rgbToLab(c[0], c[1], c[2]);
      const back = labToRgb(L, a, b);
      back.forEach((v, i) => expect(Math.abs(v - c[i])).toBeLessThanOrEqual(1));
    }
  });
  it('the accent recolour: only under the mask, keeps each pixel’s luminosity, takes the accent’s hue; おまかせ is a no-op', () => {
    const px = new Uint8Array([200, 40, 40, 255, 30, 30, 30, 255, 120, 120, 120, 255]);
    const mask = new Uint8Array([255, 255, 0]);
    const lum = (o: number, p = px) => 0.3 * p[o] + 0.59 * p[o + 1] + 0.11 * p[o + 2];
    const before = [lum(0), lum(4)];
    const auto = Uint8Array.from(px);
    p7Recolour(auto, mask, p7Accent('auto'));
    expect(auto).toEqual(px);
    p7Recolour(px, mask, p7Accent('teal'));
    expect(Math.abs(lum(0) - before[0])).toBeLessThan(2);
    expect(Math.abs(lum(4) - before[1])).toBeLessThan(2);
    // red became teal-ish (green and blue above red)
    expect(px[1]).toBeGreaterThan(px[0]);
    expect(px[2]).toBeGreaterThan(px[0]);
    // unmasked pixel untouched
    expect([...px.slice(8, 12)]).toEqual([120, 120, 120, 255]);
  });
  it('the record reads safely', () => {
    expect(p7RecordOf(null)).toBeNull();
    expect(p7RecordOf({ [P7_KEY]: 'not json' })).toBeNull();
    expect(p7RecordOf({ [P7_KEY]: JSON.stringify({ photo: 'h', set: 'odd', made: {} }) })).toBeNull();
    const r = p7RecordOf({ [P7_KEY]: JSON.stringify({ photo: 'h', set: 'cool', made: { 'c04-m': 'u' }, heads: { f: 'x' } }) });
    expect(r).toMatchObject({ photo: 'h', set: 'cool', made: { 'c04-m': 'u' }, heads: { f: 'x' }, faces: {}, fly: {}, ids: {} });
  });
  it('the switch: on in コスモス後, for a tester with their own switch, or PERSONA7=on; off for everyone else', () => {
    expect(persona7On({ tester: false, story: {} }, 'off')).toBe(false);
    expect(persona7On({ tester: false, story: { [P7_SWITCH_KEY]: '1' } }, undefined)).toBe(false);
    expect(persona7On({ tester: true, story: { [P7_SWITCH_KEY]: '1' } }, 'off')).toBe(true);
    expect(persona7On({ tester: true, story: {} }, 'off')).toBe(false);
    expect(persona7On({ tester: false, story: { [COSMOS_AFTER_KEY]: 'true' } }, 'off')).toBe(true);
    expect(persona7On(null, 'on')).toBe(true);
  });
  it('決定’s body: accent from the 9, a face item optional', () => {
    expect(P7WearBody.safeParse({ id: 'x', accent: 'teal', face: 'kitsune' }).success).toBe(true);
    expect(P7WearBody.safeParse({ id: 'x', accent: 'pink' }).success).toBe(false);
  });
  it('the start look (client 2026-12-14): KIMORIN’s hood, never in a set of 8; the types behind their unlock', () => {
    expect(p7Body('kh')).toBe(P7_START_BODY);
    expect(isP7Start('kh')).toBe(true);
    expect(isP7Start('c03-f')).toBe(false);
    for (const s of ['cool', 'pretty'] as const) expect(p7BodiesOf(s).some((b) => b.id === 'kh')).toBe(false);
    expect(p7TypesOn({})).toBe(false);
    expect(p7TypesOn(null)).toBe(false);
    expect(p7TypesOn({ [P7_TYPES_KEY]: '1' })).toBe(true);
  });
  it('the start look’s face items: every catalogue item but the see-through veil, each with its painted layer', () => {
    expect(P7_START_FACES.map((f) => f.id)).not.toContain('veil');
    expect(P7_START_FACES).toHaveLength(P7_FACES.length - 1);
    expect(p7FaceLayerOf('kh', 'oni')).toBe('/look/p7/face/kh/oni.webp');
    // the hood starts in the colour picked at the water bowl
    expect(p7AccentOfColour('blue')).toBe('cobalt');
    expect(p7AccentOfColour('black')).toBe('auto');
    expect(p7AccentOfColour(null)).toBe('auto');
  });
});

describe('the start look back view (client 2026-12-14)', () => {
  const rec = (wear: Record<string, unknown> | undefined) => ({ 'look.p7': JSON.stringify({ photo: 'h', set: 'pretty', heads: {}, made: { kh: '/m/kh.png' }, ...(wear ? { wear } : {}) }) });
  it('is the hood body painted once from behind, in the hood colour worn', () => {
    expect(p7StartBackOf('teal')).toBe('/look/p7/back/kh/teal.webp');
    expect(p7StartBackOf('nonsense')).toBe('/look/p7/back/kh/auto.webp');
    expect(p7StartBack(rec({ body: 'kh', accent: 'cobalt', face: null, stand: '/m/worn.png', fly: null }), '/m/worn.png')).toBe('/look/p7/back/kh/cobalt.webp');
  });
  it('only while the start look is the look worn now', () => {
    expect(p7StartBack(rec({ body: 'kh', accent: 'cobalt', face: null, stand: '/m/worn.png', fly: null }), '/m/other.png')).toBeNull();
    expect(p7StartBack(rec({ body: 'c09-f', accent: 'cobalt', face: null, stand: '/m/worn.png', fly: null }), '/m/worn.png')).toBeNull();
    expect(p7StartBack(rec(undefined), '/m/worn.png')).toBeNull();
    expect(p7StartBack(null, '/m/worn.png')).toBeNull();
    expect(p7StartBack(rec({ body: 'kh', accent: 'teal', face: null, stand: '/m/worn.png', fly: null }), null)).toBeNull();
  });
  it('has a picture for every hood colour', () => {
    for (const a of P7_ACCENTS) expect(p7StartBackOf(a.id)).toBe(`/look/p7/back/kh/${a.id}.webp`);
  });
});
