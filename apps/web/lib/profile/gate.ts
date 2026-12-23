import type { PhotoState } from './stage';

/**
 * May the confirm button wait on a figure? ONLY when a photo was taken. With no photo (the photo path is closed on this core, or the member chose an animal / a mask) nothing is generated,
 * so nothing may block the button. With a photo: the real figure job (figureApi) or the lab's mock generator must have said `ready`; a failed job blocks until the retry succeeds.
 * Pure so the four paths are unit-tested (lib/profile/gate.test.ts).
 */
export function figureReadyOf(o: { hasFigureApi: boolean; photoTaken: boolean; jobState: PhotoState | null; genState: PhotoState }): boolean {
  if (!o.photoTaken) return true;
  return o.hasFigureApi ? o.jobState === 'ready' : o.genState === 'ready';
}
