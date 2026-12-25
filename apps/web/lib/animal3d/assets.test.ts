import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { LOOK_IDS } from '@/lib/profile/looksOverlay';
import { REGION_NAMES } from './animalMaterial';

// Phase C asset checks (public/animal3d): every animal ships a model, two mask atlases, region stats and look overlays, and the stats cover the regions the 2D recolour tints.
const DIR = resolve(__dirname, '../../public/animal3d');
const json = (f: string) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8'));
describe('animal3d assets', () => {
  for (const a of PROFILE_ANIMAL_IDS) {
    it(`${a}: files, stats, looks`, () => {
      for (const f of ['glb', 'maskA.png', 'maskB.png', 'maskC.png', 'stats.json', 'looks.json']) expect(existsSync(`${DIR}/${a}.${f}`), `${a}.${f}`).toBe(true);
      expect(statSync(`${DIR}/${a}.glb`).size).toBeLessThan(900_000);
      // masks and overlays are opaque RGB PNGs (colour type 2, no alpha): iOS Safari decodes alpha PNGs premultiplied
      for (const f of ['maskA.png', 'maskB.png', 'maskC.png', ...LOOK_IDS.map((l) => `look-${l}.A.png`)]) expect(readFileSync(`${DIR}/${a}.${f}`)[25], `${a}.${f} colour type`).toBe(2);
      const st = json(`${a}.stats.json`).stats as Record<string, { L: number; C: number; h: number; texels: number }>;
      for (const r of ['robe', 'trim', 'boot']) expect(st[r], `${a} region ${r}`).toBeTruthy();
      for (const [name, s] of Object.entries(st)) { expect(REGION_NAMES as readonly string[]).toContain(name); expect(s.L).toBeGreaterThan(0); expect(s.L).toBeLessThan(1); expect(s.C).toBeGreaterThanOrEqual(0); expect(s.texels).toBeGreaterThan(100); }
      const lk = json(`${a}.looks.json`).looks as Record<string, { tint: string | null }>;
      for (const l of LOOK_IDS) {
        expect(lk[l], `${a} look ${l}`).toBeTruthy();
        expect(existsSync(`${DIR}/${a}.look-${l}.A.png`)).toBe(true);
        if (lk[l].tint) expect(existsSync(`${DIR}/${a}.look-${l}.B.png`)).toBe(true);
      }
    });
  }
});
