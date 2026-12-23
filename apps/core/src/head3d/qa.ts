import { FIT_DX_MAX, FIT_DY_MAX, FIT_ROLL_MAX, FIT_S_MAX, FIT_S_MIN, FIGURE_H, type FitRaw } from './fit';
import type { HeadFit } from './types';

/**
 * Runtime quality check of a finished head (stage 3B round 4), run in the core after every build with numbers the job already has (no rendering): how far the fit
 * had to be clamped (the head would then NOT sit where the member's own 2D figure has it), whether the sunglasses were found in both pictures, and whether the lens
 * size / chin the fit relied on look plausible. Pure; the thresholds are the acceptance numbers of design/spec/moon-core/HEAD3D-3B.md (% of the figure height).
 *
 *  ok      ship it
 *  refine  ship only after the fit was recomputed another way (face chin, no pose) and came out ok
 *  bad     never ship: re-roll the head once (within the caps), else keep the 2D figure / stand-in head and flag the job for review
 */
export type QaLevel = 'ok' | 'refine' | 'bad';
export interface HeadQa { level: QaLevel; flags: string[]; /** error that is left after the clamps, % of the figure height / % size / degrees */ resid: { dy: number; dx: number; size: number; roll: number } }

export const QA = { dyWarn: 1.5, dyBad: 4, dxWarn: 1.5, dxBad: 3.5, sizeWarn: 5, sizeBad: 12, rollWarn: 3, rollBad: 8, lensMin: 0.1, lensMax: 0.45, chinGapWarn: 0.12, chinGapBad: 0.3 };

export function qaHead(fit: HeadFit | null, raw: FitRaw | null): HeadQa {
  if (!fit || !raw) return { level: 'bad', flags: ['no_glasses'], resid: { dy: 0, dx: 0, size: 0, roll: 0 } };
  const flags: string[] = [];
  let level: QaLevel = 'ok';
  const up = (l: QaLevel, f: string) => { flags.push(f); if (l === 'bad' || (l === 'refine' && level === 'ok')) level = l; };
  const pct = (u: number) => Math.abs(u) / FIGURE_H * 100;
  const dy = pct(raw.dy - Math.max(-FIT_DY_MAX, Math.min(FIT_DY_MAX, raw.dy))), dx = pct(raw.dx - Math.max(-FIT_DX_MAX, Math.min(FIT_DX_MAX, raw.dx)));
  const size = Math.abs(raw.s / Math.max(FIT_S_MIN, Math.min(FIT_S_MAX, raw.s)) - 1) * 100;
  const roll = (Math.abs(raw.roll - Math.max(-FIT_ROLL_MAX, Math.min(FIT_ROLL_MAX, raw.roll))) * 180) / Math.PI;
  if (dy > QA.dyBad) up('bad', 'height_clamped'); else if (dy > QA.dyWarn) up('refine', 'height_clamped');
  if (dx > QA.dxBad) up('bad', 'sideways_clamped'); else if (dx > QA.dxWarn) up('refine', 'sideways_clamped');
  if (size > QA.sizeBad) up('bad', 'size_clamped'); else if (size > QA.sizeWarn) up('refine', 'size_clamped');
  if (roll > QA.rollBad) up('bad', 'tilt_clamped'); else if (roll > QA.rollWarn) up('refine', 'tilt_clamped');
  if (raw.lensHead < QA.lensMin || raw.lensHead > QA.lensMax || raw.lensFig < QA.lensMin || raw.lensFig > QA.lensMax) up('refine', 'lens_size_odd');
  if (raw.chinFace != null) { const g = Math.abs(raw.chinFace - raw.chinMesh); if (g > QA.chinGapBad) up('refine', 'chin_mismatch'); else if (g > QA.chinGapWarn && !('chin' in fit)) up('refine', 'chin_mismatch'); }
  return { level, flags, resid: { dy: +dy.toFixed(2), dx: +dx.toFixed(2), size: +size.toFixed(1), roll: +roll.toFixed(1) } };
}
