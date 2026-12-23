import { describe, expect, it } from 'vitest';
import { qaHead, QA } from '../src/head3d/qa';
import { FIGURE_H, FIT_DX_MAX, FIT_DY_MAX, FIT_S_MAX, FIT_S_MIN, type FitRaw } from '../src/head3d/fit';

const fit = { s: 1.2, dy: 0, dx: 0, yaw: 0, roll: 0 };
const raw = (o: Partial<FitRaw> = {}): FitRaw => ({ s: 1.2, dy: 0, dx: 0, roll: 0, chinMesh: 0.11, chinFace: 0.12, lensHead: 0.3, lensFig: 0.15, ...o });
const mm = (pct: number) => (pct / 100) * FIGURE_H;

describe('qaHead: the fit must not have been clamped away from the 2D figure', () => {
  it('a clean fit is ok; no fit / no glasses is bad', () => {
    expect(qaHead(fit, raw()).level).toBe('ok');
    expect(qaHead(null, null)).toMatchObject({ level: 'bad', flags: ['no_glasses'] });
  });
  it('height / sideways: the part the clamp cut off, in % of the figure height, decides refine / bad', () => {
    expect(qaHead(fit, raw({ dy: FIT_DY_MAX + mm(QA.dyWarn + 0.5) })).level).toBe('refine');
    expect(qaHead(fit, raw({ dy: FIT_DY_MAX + mm(QA.dyBad + 0.5) })).level).toBe('bad');
    expect(qaHead(fit, raw({ dx: -FIT_DX_MAX - mm(QA.dxBad + 0.5) })).flags).toContain('sideways_clamped');
    expect(qaHead(fit, raw({ dy: FIT_DY_MAX - 0.001 })).level).toBe('ok'); // inside the clamp: nothing was lost
  });
  it('size: a head that wanted far more / less than the clamp is bad; a little is refine', () => {
    expect(qaHead(fit, raw({ s: FIT_S_MAX * 1.07 })).level).toBe('refine');
    expect(qaHead(fit, raw({ s: FIT_S_MAX * 1.3 })).level).toBe('bad');
    expect(qaHead(fit, raw({ s: FIT_S_MIN * 0.7 })).level).toBe('bad');
  });
  it('odd lens size and a chin that the mesh and the face disagree about ask for a refine', () => {
    expect(qaHead(fit, raw({ lensHead: 0.05 })).flags).toContain('lens_size_odd');
    expect(qaHead(fit, raw({ chinMesh: 0.1, chinFace: 0.5 })).flags).toContain('chin_mismatch');
    expect(qaHead({ ...fit, chin: 0.5 }, raw({ chinMesh: 0.1, chinFace: 0.25 })).level).toBe('ok'); // the face chin was already used
  });
});
