import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BATI_LOOK } from './talkLab';
import { BATI_LOOKS, BATI_PLANET_IDS, DEFAULT_BATI_LOOK, batiLook, batiTint } from './looks';

const PUBLIC = join(__dirname, '../../public');
const KB = 1024;

describe('Bati looks per planet', () => {
  it('the Moon and every planet of the jump sky have their own look', () => {
    expect(BATI_PLANET_IDS).toContain('moon');
    for (const id of BATI_PLANET_IDS) expect(BATI_LOOKS[id], id).toBeTruthy();
  });
  it('the Moon is the original Moon Bati, and it is the fallback', () => {
    const l = batiLook('moon');
    expect(l.image).toBe('/lab/moon/bati-original.webp');
    expect(l.image).not.toContain('/talk/bati/');
    expect(l.name).toBe('バティ');
  });
  it('an unknown / missing planet falls back to the default look', () => {
    expect(DEFAULT_BATI_LOOK).toBe(BATI_LOOKS.moon);
    expect(batiLook('pluto')).toBe(DEFAULT_BATI_LOOK);
    expect(batiLook(null)).toBe(DEFAULT_BATI_LOOK);
    expect(batiLook(undefined)).toBe(DEFAULT_BATI_LOOK);
    expect(batiLook('toString')).toBe(DEFAULT_BATI_LOOK);
  });
  it('every look has a name, an accent colour and existing art within the size limit', () => {
    for (const l of [...Object.values(BATI_LOOKS), DEFAULT_BATI_LOOK]) {
      expect(l.name.length).toBeGreaterThan(0);
      expect(l.accent).toMatch(/^#[0-9a-f]{6}$/i);
      for (const src of [l.image, l.imageAlt].filter((x): x is string => !!x)) {
        const f = join(PUBLIC, src);
        expect(existsSync(f), src).toBe(true);
        expect(statSync(f).size, src).toBeLessThanOrEqual(src.startsWith('/lab/moon/') ? 100 * KB : 120 * KB);
      }
    }
  });
  it('no look uses the old standing Bati, and each planet has its own picture', () => {
    for (const l of [...Object.values(BATI_LOOKS), DEFAULT_BATI_LOOK]) { expect(l.image).not.toContain('/talk/bati/'); expect(l.imageAlt ?? '').not.toContain('/talk/bati/'); }
    expect(new Set(BATI_PLANET_IDS.map((id) => batiLook(id).image)).size).toBe(BATI_PLANET_IDS.length);
    expect(batiLook('jupiter').image).toBe('/lab/bati/jupiter.webp');
    expect(batiLook('mercury').image).toBe('/lab/bati/mercury.webp');
  });
  it('the Bati lab uses the registry Moon look', () => {
    expect(BATI_LOOK.src).toBe(batiLook('moon').image);
  });
  it('the tint derives from the accent', () => {
    expect(batiTint(batiLook('moon'))).toContain(batiLook('moon').accent);
  });
});
