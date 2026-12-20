/**
 * The Moon plaza's state machine: plaza -> seatedLoading -> seated (dome up) -> leaving (dome down) -> plaza.
 *   plaza          walking around, friends / Bati tappable
 *   seatedLoading  walking to the seat and lying back; the dome's pictures are being readied
 *   seated         lying, the dome is up and the works are projected
 *   leaving        standing up, the dome lowers (about 1.2 s)
 * Pure reducer (tested). The animation values (dome height, lying amount) are driven by the world from the phase and the time since it began.
 */
export type Phase = 'plaza' | 'seatedLoading' | 'seated' | 'leaving';
export type SitEvent =
  | { type: 'sit'; slot?: number }
  | { type: 'settled' }
  | { type: 'stand' }
  | { type: 'domeDown' };
export type MoonState = { phase: Phase; slot: number };
export const initial = (forceDome = false): MoonState => ({ phase: forceDome ? 'seated' : 'plaza', slot: 0 });

export function reduce(s: MoonState, e: SitEvent): MoonState {
  switch (e.type) {
    case 'sit': return s.phase === 'plaza' ? { phase: 'seatedLoading', slot: e.slot ?? s.slot } : s;
    case 'settled': return s.phase === 'seatedLoading' ? { ...s, phase: 'seated' } : s;
    case 'stand': return s.phase === 'seated' || s.phase === 'seatedLoading' ? { ...s, phase: 'leaving' } : s;
    case 'domeDown': return s.phase === 'leaving' ? { ...s, phase: 'plaza' } : s;
  }
}
export const interactive = (s: MoonState) => s.phase === 'plaza';
export const domeWanted = (s: MoonState) => s.phase === 'seated';
/** smooth ease for the dome and the camera (zero speed at both ends) */
export const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (x * 6 - 15) + 10); };
