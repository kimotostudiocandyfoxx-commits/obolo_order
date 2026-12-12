import { describe, expect, it } from 'vitest';
import {
  AC_LOOKS_KEY,
  AC_PERSONA_KEY,
  AC_PERSONA_TRIES,
  AC_PERSONA_TYPES,
  acBackdropOf,
  acLooksOf,
  acPalmOf,
  acPersonaOn,
  acPersonaRecordOf,
  acPersonaToMake,
  acPersonaType,
  acPersonaTypeOf,
  acPersonaTypesOf,
  acPersonaViewOf,
} from './acPersona';
import { gachaArchetype } from './lookGacha';

describe('AC persona types (data)', () => {
  it('the test set: 8 types, unique ids, exactly one safe, no hand-held props in the words', () => {
    const t = acPersonaTypesOf('test');
    expect(t).toHaveLength(8);
    expect(new Set(t.map((x) => x.id)).size).toBe(8);
    expect(t.filter((x) => x.safe)).toHaveLength(1);
    for (const x of AC_PERSONA_TYPES) expect(x.outfit).not.toMatch(/\b(holding|holds|in (his|her|their) hands?)\b/i);
  });
  it('a planet without its own set falls back to the test set', () => {
    expect(acPersonaTypesOf('neptune').map((x) => x.id)).toEqual(acPersonaTypesOf('test').map((x) => x.id));
  });
  it('the type: chosen wins, else the colour, else fixed by the id', () => {
    expect(acPersonaTypeOf({ id: 'u', colour: 'red', chosen: 'test-bard' })).toBe('test-bard');
    expect(acPersonaTypeOf({ id: 'u', colour: 'red', chosen: 'gone' })).toBe('test-street');
    const a = acPersonaTypeOf({ id: 'someone', colour: null });
    expect(acPersonaTypeOf({ id: 'someone', colour: null })).toBe(a);
    expect(acPersonaType(a)).toBeTruthy();
  });
  it('gachaArchetype knows the AC types (the choice screen names them)', () => {
    expect(gachaArchetype('test-oracle')?.ja).toBe(acPersonaType('test-oracle')!.ja);
  });
  it('a backdrop only when the design made one', () => {
    expect(acBackdropOf('test-oracle')).toBeNull();
    expect(acBackdropOf('nope')).toBeNull();
  });
});

describe('AC persona record', () => {
  const stand = { url: 'https://x/s.webp', aspect: 0.5, palm: [0.7, 0.4] };
  it('the view: only for the look worn now and once the stand is made', () => {
    const j = { [AC_PERSONA_KEY]: JSON.stringify({ of: 'L', type: 'test-oracle', stand }) };
    expect(acPersonaViewOf(j, 'L')).toEqual({ stand: { src: stand.url, aspect: 0.5, palm: [0.7, 0.4] }, fly: null });
    expect(acPersonaViewOf(j, 'other')).toBeNull();
    expect(acPersonaViewOf({ [AC_PERSONA_KEY]: JSON.stringify({ of: 'L', type: 't' }) }, 'L')).toBeNull();
    expect(acPersonaRecordOf({ [AC_PERSONA_KEY]: 'not json' })).toBeNull();
  });
  it('what to make next, tries counted', () => {
    expect(acPersonaToMake(null, 'L')).toBe('stand');
    expect(acPersonaToMake({ of: 'X', type: 't' }, 'L')).toBe('stand');
    expect(acPersonaToMake({ of: 'L', type: 't', tries: { stand: AC_PERSONA_TRIES } }, 'L')).toBeNull();
    expect(acPersonaToMake({ of: 'L', type: 't', stand: stand as never }, 'L')).toBe('fly');
    expect(acPersonaToMake({ of: 'L', type: 't', stand: stand as never, tries: { fly: AC_PERSONA_TRIES } }, 'L')).toBeNull();
    expect(acPersonaToMake({ of: 'L', type: 't', failed: true }, 'L')).toBeNull();
  });
  it('the switch: on for all, else a tester with the flag only', () => {
    expect(acPersonaOn(null, 'on')).toBe(true);
    expect(acPersonaOn({ tester: false, flag: '1' }, 'off')).toBe(false);
    expect(acPersonaOn({ tester: true, flag: '1' }, 'off')).toBe(true);
    expect(acPersonaOn({ tester: true, flag: null }, undefined)).toBe(false);
  });
  it('the gacha looks map', () => {
    expect(acLooksOf({ [AC_LOOKS_KEY]: JSON.stringify({ u1: 'test-bard' }) })).toEqual({ u1: 'test-bard' });
    expect(acLooksOf({ [AC_LOOKS_KEY]: '{bad' })).toEqual({});
    expect(acLooksOf(null)).toEqual({});
  });
});

describe('acPalmOf (silhouette)', () => {
  it('finds the outstretched hand on the right at chest height, the item above it', () => {
    const w = 200;
    const h = 400;
    const a = new Uint8Array(w * h);
    const fill = (x0: number, y0: number, x1: number, y1: number) => {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) a[y * w + x] = 255;
    };
    fill(70, 20, 130, 390); // the body
    fill(130, 150, 160, 165); // the arm
    fill(160, 140, 180, 165); // the open hand
    const p = acPalmOf(a, w, h)!;
    expect(p).toBeTruthy();
    expect(p.palm[0] * w).toBeGreaterThan(150);
    expect(p.palm[0] * w).toBeLessThan(180);
    expect(p.palm[1] * h).toBeGreaterThan(135);
    expect(p.palm[1] * h).toBeLessThan(155);
    expect(p.y).toBeLessThan(p.palm[1]);
  });
  it('nothing on the right: none', () => {
    const a = new Uint8Array(100 * 100);
    for (let y = 10; y < 90; y++) for (let x = 10; x < 30; x++) a[y * 100 + x] = 255;
    expect(acPalmOf(a, 100, 100)).toBeNull();
  });
});
