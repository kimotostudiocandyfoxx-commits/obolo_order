import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyseHead, computeHeadFit, DY_BIAS, FIGURE_H, HEAD_H, SEAT_Y } from '../src/head3d/fit';
import { alphaBox, findGlasses, measureFigure, silhouetteIoU, type Rgba } from '../src/head3d/figureMetrics';

/** a synthetic figure: an opaque body block with two round dark lenses (r) at (cx -+ d/2, cy) */
function fig(o: { W?: number; H?: number; cx: number; cy: number; d: number; r: number; hairBlob?: boolean }): Rgba {
  const W = o.W ?? 512, H = o.H ?? 768;
  const data = new Uint8Array(W * H * 4);
  for (let y = 20; y < 750; y++) for (let x = 150; x < 360; x++) { const i = (y * W + x) * 4; data.set([200, 140, 110, 255], i); }
  const disc = (cx: number, cy: number, r: number, c: number[]) => { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) data.set([...c, 255], (y * W + x) * 4); };
  if (o.hairBlob) for (let y = 40; y < 120; y++) for (let x = 170; x < 340; x++) data.set([20, 20, 20, 255], (y * W + x) * 4); // big black hair: must not be taken for a lens
  disc(o.cx - o.d / 2, o.cy, o.r, [10, 10, 12]);
  disc(o.cx + o.d / 2, o.cy, o.r, [10, 10, 12]);
  return { data, width: W, height: H };
}

describe('figure metrics (free, code only)', () => {
  it('finds the two lenses, not black hair; positions are fractions of the figure height measured up from the feet', () => {
    const img = fig({ cx: 262, cy: 230, d: 70, r: 22, hairBlob: true });
    const m = measureFigure(img)!;
    expect(m.box).toEqual({ x0: 150, y0: 20, x1: 359, y1: 749 });
    expect(m.glasses!.dist).toBeCloseTo(70, 0);
    expect(m.glasses!.cy).toBeCloseTo(230, 0);
    expect(m.lensDistFrac!).toBeCloseTo(70 / 730, 3);
    expect(m.glassesYUp!).toBeCloseTo((749 - 230) / 730, 3);
  });
  it('no lenses -> null (the fit then stays default), an empty picture -> null', () => {
    const plain = fig({ cx: 262, cy: 230, d: 70, r: 22 });
    for (let i = 0; i < plain.data.length; i += 4) if (plain.data[i] < 50) plain.data.set([200, 140, 110, 255], i);
    expect(measureFigure(plain)!.glasses).toBeNull();
    expect(measureFigure({ data: new Uint8Array(16), width: 2, height: 2 })).toBeNull();
    expect(alphaBox({ data: new Uint8Array(16), width: 2, height: 2 })).toBeNull();
    expect(findGlasses(plain, alphaBox(plain)!)).toBeNull();
  });
  it('silhouette IoU: identical = 1, shifted horizontally is aligned away (centre), a different shape is lower', () => {
    const a = fig({ cx: 262, cy: 230, d: 70, r: 22 });
    expect(silhouetteIoU(a, a)).toBeCloseTo(1, 3);
    const b = fig({ cx: 262, cy: 230, d: 70, r: 22 });
    for (let y = 400; y < 750; y++) for (let x = 360; x < 420; x++) b.data.set([200, 140, 110, 255], (y * 512 + x) * 4); // a wide skirt
    expect(silhouetteIoU(a, b)).toBeLessThan(0.95);
  });
});

describe('head fit: the 3D head is sized and seated so its sunglasses land where the 2D figure has them', () => {
  it('arithmetic: the head is scaled by the lens-distance ratio and shifted so its glasses land at the 2D glasses height', () => {
    const head = measureFigure(fig({ W: 1024, H: 1024, cx: 512, cy: 480, d: 226, r: 60 }))!;
    const figure = measureFigure(fig({ cx: 262, cy: 230, d: 100, r: 30 }))!;
    const f = computeHeadFit({ head, figure, chin: 0.1 })!;
    // size: figure lens fraction * FIGURE_H / (head lens fraction * HEAD_H * CAL_S)
    expect(f.s).toBeCloseTo(((100 / 730) * FIGURE_H) / ((226 / 730) * HEAD_H * 0.975) * (730 / 730), 1);
    const sc = f.s;
    const glassesNow = SEAT_Y + (head.glassesYUp! - 0.1) * HEAD_H * sc + f.dy - DY_BIAS;
    expect(glassesNow).toBeCloseTo(figure.glassesYUp! * FIGURE_H, 3); // unless clamped
  });
  it('clamps wild values; a missing landmark gives null', () => {
    const head = measureFigure(fig({ W: 1024, H: 1024, cx: 512, cy: 450, d: 300, r: 90 }))!;
    const tiny = measureFigure(fig({ cx: 262, cy: 230, d: 30, r: 22 }))!; // lens distance far below any real head
    const f = computeHeadFit({ head, figure: tiny, chin: 0.1 });
    expect(f?.s ?? 0.85).toBeGreaterThanOrEqual(0.85);
    const none = { ...head, glasses: null, lensDistFrac: null, glassesYUp: null };
    expect(computeHeadFit({ head: none, figure: tiny, chin: 0.1 })).toBeNull();
    expect(analyseHead({ data: new Uint8Array(16), width: 2, height: 2 }, { data: new Uint8Array(16), width: 2, height: 2 }, 0.1)).toEqual({ fit: null, colours: null, raw: null });
  });
});

// the real fixtures: the stage-2B figure (apps/web/public/lab/face-figure) and the head-only front view of the stage-3B feasibility run
const ROOT = resolve(__dirname, '../../..');
const FIG = (id: string) => resolve(ROOT, `apps/web/public/lab/face-figure/${id}.D.webp`);
const FRONT = (id: string) => resolve(ROOT, `design/style-ac/planetmini/e2e-fig/out/${id}/front.webp`);
const CHIN = { e02: 0.108, e05: 0.115, e10: 0.12 } as const; // measured on the M tier (web chinOf)
const have = Object.keys(CHIN).every((id) => existsSync(FIG(id)) && existsSync(FRONT(id)));
describe.skipIf(!have)('head fit on the three synthetic test people (real pictures)', () => {
  // values measured in the acceptance run (HEAD3D-3B.md): the 3D render of the fitted head lands within 2 % of figure height of the 2D glasses
  const EXPECT = { e02: { s: 1.139, dy: -0.036 }, e05: { s: 1.13, dy: -0.042 }, e10: { s: 1.085, dy: -0.035 } } as const;
  it.each(Object.keys(CHIN))('%s', async (id) => {
    const { default: sharp } = await import('sharp');
    const rgba = async (f: string): Promise<Rgba> => { const { data, info } = await sharp(readFileSync(f)).ensureAlpha().resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height }; };
    const a = analyseHead(await rgba(FRONT(id)), await rgba(FIG(id)), CHIN[id as keyof typeof CHIN]);
    expect(a.fit).not.toBeNull();
    expect(a.fit!.s).toBeCloseTo(EXPECT[id as keyof typeof EXPECT].s, 1);
    expect(a.fit!.dy).toBeCloseTo(EXPECT[id as keyof typeof EXPECT].dy, 1);
    expect(Math.abs(a.fit!.dx)).toBeLessThanOrEqual(0.04);
    expect(Math.abs(a.fit!.yaw)).toBeLessThanOrEqual(0.08);
    expect(a.colours!.skin).toMatch(/^#[0-9a-f]{6}$/);
    expect(a.colours!.hair).toMatch(/^#[0-9a-f]{6}$/);
  });
});

// regression: the first run of the REAL adapter (core-lab, e10) gave a front view whose big lenses were clipped by an earlier search window (fit null)
const CORE_FRONT = resolve(ROOT, 'design/style-ac/planetmini/e2e-fig/out/e10/core/front.webp');
describe.skipIf(!existsSync(CORE_FRONT) || !existsSync(FIG('e10')))('fit from the real adapter\'s own front view', () => {
  it('e10: the sunglasses are found and the fit is sane', async () => {
    const { default: sharp } = await import('sharp');
    const rgba = async (f: string): Promise<Rgba> => { const { data, info } = await sharp(readFileSync(f)).ensureAlpha().resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height }; };
    const a = analyseHead(await rgba(CORE_FRONT), await rgba(FIG('e10')), 0.1132);
    expect(a.fit).toMatchObject({ s: expect.closeTo(1.09, 1), dy: expect.closeTo(-0.034, 1) });
    expect(a.colours).not.toBeNull();
  });
});
