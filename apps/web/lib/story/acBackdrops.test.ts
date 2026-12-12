import { describe, expect, it } from 'vitest';
import ANGLES from './acAngles.json';
import { acBackdrop, speakerKey } from './acBackdrops';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const A = ANGLES as unknown as { stills: Record<string, string | { place: string; angle?: string }>; places: Record<string, { base: string; by: Record<string, string> }> };

describe('the story places in the AC touch, an angle per speaker (client 2026-12-11)', () => {
  it('every plate the table names is a picture in public/onboarding/ac', () => {
    for (const p of Object.values(A.places))
      for (const id of [p.base, ...Object.values(p.by)]) expect(existsSync(join(__dirname, '../../public/onboarding/ac', `${id}.jpg`)), id).toBe(true);
  });
  it('a speaker with an angle gets it; anyone else (or a joint line) the base', () => {
    for (const [still, s] of Object.entries(A.stills)) {
      const place = A.places[typeof s === 'string' ? s : s.place];
      for (const [who, key] of [['KIMORIN', 'kimorin'], ['OBOLON', 'obolon']] as const) {
        const want = place.by[key] || (typeof s === 'object' && s.angle) || place.base;
        expect(acBackdrop(still, who)).toBe(`ac/${want}`);
      }
      expect(acBackdrop(still, 'OBOLON・KIMORIN')).toBe(`ac/${(typeof s === 'object' && s.angle) || place.base}`);
    }
  });
  it('a still not repainted stays itself (null)', () => {
    expect(acBackdrop('s/tk-kimorin-shock', 'KIMORIN')).toBeNull();
    expect(speakerKey('バティ')).toBe('bati');
  });
});
