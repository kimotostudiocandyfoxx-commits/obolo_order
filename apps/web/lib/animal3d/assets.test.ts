import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { LOOK_IDS } from '@/lib/profile/looksOverlay';
import { REGION_NAMES } from './animalMaterial';
import { STORY_CHARACTERS } from '@/lib/animal3d-rig/story';

// Phase C asset checks (public/animal3d): every animal ships a model, two mask atlases, region stats and look overlays, and the stats cover the regions the 2D recolour tints.
// public/animal3d = the standing bodies, public/animal3d-next = the A-pose source bodies (TPOSE-EXPERIMENT.md): the same checks run on both
for (const DIR of [resolve(__dirname, '../../public/animal3d'), resolve(__dirname, '../../public/animal3d-next')]) {
const json = (f: string) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8'));
describe(`animal3d assets (${DIR.split('/').pop()})`, () => {
  // the story characters (the fox) ship the same files once their model exists (they are NOT profile animals)
  for (const a of ([...PROFILE_ANIMAL_IDS, ...STORY_CHARACTERS.filter((c) => existsSync(`${DIR}/${c}.glb`))] as string[]).filter((an) => DIR.endsWith('/animal3d') || existsSync(`${DIR}/${an}.glb`))) { // the next dir only ships the animals that have an A-pose body (sheep keeps its clasped hands)
    it(`${a}: files, stats, looks`, () => {
      for (const f of ['glb', 'maskA.png', 'maskB.png', 'maskC.png', 'stats.json', 'looks.json']) expect(existsSync(`${DIR}/${a}.${f}`), `${a}.${f}`).toBe(true);
      expect(statSync(`${DIR}/${a}.glb`).size).toBeLessThan(900_000);
      // rigged (ANIMAL-RIG.md): one skin with the 27 common bones, JOINTS_0 / WEIGHTS_0 on the one mesh (still one mesh / one material = one draw)
      const b = readFileSync(`${DIR}/${a}.glb`); const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { skins?: { joints: unknown[] }[]; meshes: { primitives: { attributes: Record<string, number> }[] }[]; materials: unknown[] };
      expect(j.skins?.length, `${a} skin`).toBe(1); expect(j.skins![0].joints.length).toBe(27); expect(j.meshes.length).toBe(1); expect(j.materials.length).toBe(1); expect(j.meshes[0].primitives[0].attributes.JOINTS_0).toBeDefined(); expect(j.meshes[0].primitives[0].attributes.WEIGHTS_0).toBeDefined();
      // masks and overlays are opaque RGB PNGs (colour type 2, no alpha): iOS Safari decodes alpha PNGs premultiplied
      for (const f of ['maskA.png', 'maskB.png', 'maskC.png', ...LOOK_IDS.map((l) => `look-${l}.A.png`)]) expect(readFileSync(`${DIR}/${a}.${f}`)[25], `${a}.${f} colour type`).toBe(2);
      const st = json(`${a}.stats.json`).stats as Record<string, { L: number; C: number; h: number; texels: number }>;
      for (const r of ['robe', 'trim', 'boot']) expect(st[r], `${a} region ${r}`).toBeTruthy();
      // a small mark is a real region (deer cheek 42, sheep forehead 91 texels since the weak-spot re-bake f0b44847d): 20 only guards "the region exists and was measured"
      for (const [name, s] of Object.entries(st)) { expect(REGION_NAMES as readonly string[]).toContain(name); expect(s.L).toBeGreaterThan(0); expect(s.L).toBeLessThan(1); expect(s.C).toBeGreaterThanOrEqual(0); expect(s.texels).toBeGreaterThan(20); }
      const lk = json(`${a}.looks.json`).looks as Record<string, { tint: string | null }>;
      for (const l of LOOK_IDS) {
        expect(lk[l], `${a} look ${l}`).toBeTruthy();
        expect(existsSync(`${DIR}/${a}.look-${l}.A.png`)).toBe(true);
        if (lk[l].tint) expect(existsSync(`${DIR}/${a}.look-${l}.B.png`)).toBe(true);
      }
    });
  }
});
}
