import { removeFigure, type FigureDeps } from '../figure/service';
import { removeHead3d, type Head3dDeps } from '../head3d/service';

/**
 * THE DELETION HOOK for a member's whole avatar (stage 3B round 4): the finished figure, its robe-repainted variants, the 3D head (R / M / S / card) and their media rows. The account / photo
 * deletion flow calls this one function. Safe to call twice (nothing left = nothing to do); the job cost history (figure_jobs / head3d_jobs, numbers only, no pictures) stays for settlement.
 * The original photo is never stored anywhere, so there is nothing of it to delete.
 */
export async function removeAvatar(d: Pick<FigureDeps & Head3dDeps, 'db' | 'backend' | 'clock'>, userId: string): Promise<void> {
  await removeHead3d(d, userId);
  await removeFigure(d, userId); // also drops the robe variants (their keys are in users.robe_figure, see below)
}
