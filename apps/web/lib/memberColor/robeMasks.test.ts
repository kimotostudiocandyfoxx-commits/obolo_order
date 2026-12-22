import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { robeMasksFromPixels } from './robeMasks';
import { coatTopRow, recolourPixels } from './robeRecolour';

// sharp is only needed to decode the committed webp figures; without it those cases skip (the synthetic ones always run)
const TOOLS = process.env.M3D_TOOLS;
let sharp: ((p: string) => any) | null = null; // eslint-disable-line @typescript-eslint/no-explicit-any
try { sharp = createRequire(TOOLS ? `${TOOLS}/` : import.meta.url)('sharp'); } catch { sharp = null; }

const W = 512, H = 768;
/** a synthetic figure: transparent, a red robe body, a cream trim stripe, a blue gem; nothing else */
function synthetic(): Uint8ClampedArray {
  const px = new Uint8ClampedArray(W * H * 4);
  const put = (x0: number, y0: number, x1: number, y1: number, rgb: [number, number, number]) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4; px[i] = rgb[0]; px[i + 1] = rgb[1]; px[i + 2] = rgb[2]; px[i + 3] = 255; }
  };
  put(150, 330, 360, 640, [150, 40, 35]); // coat
  put(250, 330, 262, 640, [238, 214, 176]); // trim
  put(250, 350, 262, 362, [30, 60, 200]); // gem
  return px;
}

describe('robeMasksFromPixels (port of rv.py masks)', () => {
  it('finds nothing on an empty picture', () => {
    expect(robeMasksFromPixels(new Uint8ClampedArray(W * H * 4), W, H)).toBeNull();
  });
  it('finds the coat on a synthetic robe and the recolour changes only the masked pixels', () => {
    const px = synthetic();
    const m = robeMasksFromPixels(px, W, H);
    expect(m).not.toBeNull();
    expect(m!.coat.filter((v) => v > 127).length).toBeGreaterThan(20_000);
    const out = new Uint8ClampedArray(px);
    recolourPixels(out, m!, 'ruri', 'full', 1, coatTopRow(m!));
    const at = (a: Uint8ClampedArray, x: number, y: number) => [a[(y * W + x) * 4], a[(y * W + x) * 4 + 1], a[(y * W + x) * 4 + 2]];
    expect(at(out, 200, 500)).not.toEqual(at(px, 200, 500)); // the coat changed
    expect(at(out, 20, 20)).toEqual(at(px, 20, 20)); // the background did not
    expect(out[(20 * W + 20) * 4 + 3]).toBe(0);
  });
});

// numbers measured with the Python masks (scripts/moonassets/robevariants/rv.py) on the generated figures of run 51090151919 (pixels over 127 of 255)
const REF: Record<string, [number, number, number]> = { e02: [38677, 12999, 156], e04: [25199, 7218, 123], e07: [39004, 8939, 216], e10: [35393, 11900, 310] };
const figDir = resolve(__dirname, '../../public/lab/face-figure');
describe.skipIf(!sharp || !existsSync(`${figDir}/e02.D.webp`))('on generated figures (Direct route)', () => {
  for (const [id, [coat, trim, gem]] of Object.entries(REF)) {
    it(`${id}: the masks match the Python ones`, async () => {
      const raw = await sharp!(`${figDir}/${id}.D.webp`).ensureAlpha().resize(W, H, { kernel: 'lanczos3' }).raw().toBuffer();
      const m = robeMasksFromPixels(new Uint8ClampedArray(raw), W, H)!;
      expect(m).not.toBeNull();
      const n = (a: Uint8Array | Uint8ClampedArray) => a.filter((v) => v > 127).length;
      expect(Math.abs(n(m.coat) - coat) / coat).toBeLessThan(0.02);
      expect(Math.abs(n(m.trim) - trim) / trim).toBeLessThan(0.02);
      expect(Math.abs(n(m.gem) - gem) / gem).toBeLessThan(0.05);
    });
  }
});
