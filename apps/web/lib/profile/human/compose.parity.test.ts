import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, symlinkSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createHumanComposer } from './compose';
import { loadSharp, nodeAssets, readCatalog } from './testAssets';
import { defaultHumanSpec, renderOf, type HumanRender } from './spec';

/**
 * PARITY: the web compositor (lib/profile/human/compose.ts, typed arrays) against the node reference (scripts/profile/hparts-compose.mjs, sharp). Same specs, both flattened on the same cream ground;
 * the differences allowed are the ones a different resampler / decoder makes (ear rotation, webp decode, a table for the sRGB encode): tiny mean error, few pixels off by more than 24 levels.
 * Skipped when sharp or the design art is not in the checkout.
 */
const repo = path.resolve(__dirname, '../../../../..');
const sharp = loadSharp() as unknown as ((i: unknown, o?: unknown) => { raw(): { toBuffer(): Promise<Buffer> } }) | null;
const have = !!sharp && existsSync(path.join(repo, 'design/concepts/moon/human-parts/catalog.json')) && existsSync(path.join(repo, 'scripts/profile/hparts-compose.mjs'));

const SPECS: { name: string; r: HumanRender; node: Record<string, unknown> }[] = (() => {
  const b = { ...defaultHumanSpec('mint'), skin: 6, ears: 'deer' as const };
  const mk = (name: string, over: Partial<HumanRender>, node: Record<string, unknown>) => ({ name, r: { ...renderOf(b, 'sakura', 'normal'), ...over } as HumanRender, node });
  return [
    mk('bob-deer-normal', { hair: { id: 'hair-bob', c: 3 } }, { hair: { id: 'hair-bob', c: 3 }, ears: 'deer', look: 'normal' }),
    mk('curls-beard-soft-dog', { skin: 10, ears: 'dog', look: 'soft', hair: { id: 'hair-curls', c: 0 }, facial: { id: 'beard-full', c: 'same' }, marks: ['mark-freckles'] }, { skin: 10, ears: 'dog', look: 'soft', hair: { id: 'hair-curls', c: 0 }, beard: { id: 'beard-full', c: 'same' }, marks: [{ id: 'mark-freckles' }] }),
    mk('hijab-bold-sheep', { skin: 2, ears: 'sheep', look: 'bold', robe: 'ruri', hair: { id: 'hair-long', c: 7 }, cover: { id: 'hijab', c: 'robe' } }, { skin: 2, ears: 'sheep', look: 'bold', robe: 'ruri', hair: { id: 'hair-long', c: 7 }, cover: { id: 'hijab', c: 'robe' } }),
    mk('pattern-C-wolf-puffs', { skin: 5, ears: 'wolf', look: 'normal', glasses: 'C', hair: { id: 'hair-puffs', c: 2 } }, { skin: 5, ears: 'wolf', look: 'normal', glasses: 'C', hair: { id: 'hair-puffs', c: 2 } }),
    mk('bald-koala-moles', { skin: 0, ears: 'koala', hair: null, marks: ['mark-moles', 'mark-vitiligo'], cover: { id: 'cover-skullcap', c: 4 } }, { skin: 0, ears: 'koala', hair: null, marks: [{ id: 'mark-moles' }, { id: 'mark-vitiligo' }], cover: { id: 'cover-skullcap', c: 4 }, look: 'normal' }),
  ];
})();

describe.skipIf(!have)('human compose parity with the node reference', () => {
  it('matches closely on five specs (the mochi head, every slot kind, ear table with mode override, a glasses pattern)', async () => {
    const tools = mkdtempSync(path.join(tmpdir(), 'hp-tools-')); mkdirSync(path.join(tools, 'node_modules'));
    const sharpMain = createRequire(createRequire(import.meta.url).resolve('next/package.json')).resolve('sharp'); const sharpDir = sharpMain.slice(0, sharpMain.lastIndexOf('/node_modules/sharp/') + '/node_modules/sharp'.length);
    symlinkSync(sharpDir, path.join(tools, 'node_modules/sharp'));
    process.env.M3D_TOOLS = tools; const prevCwd = process.cwd(); process.chdir(repo);
    try {
      const mod = await import(/* @vite-ignore */ path.join(repo, 'scripts/profile/hparts-compose.mjs'));
      const ref = await mod.makeHumanComposer(path.join(repo, 'design/concepts/moon/human-parts'), repo);
      const web = createHumanComposer(nodeAssets(sharp as never), readCatalog());
      for (const s of SPECS) {
        const rr = await ref.compose({ skin: s.r.skin, robe: s.r.robe, look: s.r.look, ...s.node, contour: s.r.contour }, { bg: { r: 253, g: 252, b: 246, alpha: 1 }, raw: true }) as Buffer;
        const o = await web.compose(s.r);
        let sum = 0, big = 0, n = 0; const px = o.w * o.h;
        for (let p = 0; p < px; p++) {
          const a = o.rgba[p * 4 + 3] / 255; let m = 0;
          for (let c = 0; c < 3; c++) { const bg = [253, 252, 246][c]; const v = o.rgba[p * 4 + c] * a + bg * (1 - a); const d = Math.abs(v - rr[p * 4 + c]); sum += d; if (d > m) m = d; }
          if (m > 24) big++; n += 3;
        }
        const mean = sum / n, bigFrac = big / px;
        console.log(`parity ${s.name}: mean abs ${mean.toFixed(3)}, >24 levels ${(bigFrac * 100).toFixed(3)} %`);
        expect(mean).toBeLessThan(0.6);
        expect(bigFrac).toBeLessThan(0.004);
      }
    } finally { process.chdir(prevCwd); }
  }, 240000);
});
