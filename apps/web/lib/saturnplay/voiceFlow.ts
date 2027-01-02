// The voice card's state machine (SATURN-DESIGN b4; owner 2026-12-29, Mario-Kart-item style): driving into an orb plays the voice AT ONCE (<= 60 s); a tap on the card/orb stores it in Bluena
// (works while it plays AND in the 3 s after the end); 3 s after the end it is kept BY ITSELF (owner 2027-01-02, as Jupiter); the minimal "ブルーナに入れました" confirms; a swipe throws it away.
// Swipe / つぎへ = skip (seen). Pure: the component feeds time + audio events and runs the effects named in `fx`.
import { PLAY } from './config';
import type { Orb } from './types';

export type Phase = 'closed' | 'loading' | 'playing' | 'ended' | 'confirm';
export type Fx = { kind: 'play' | 'stop' | 'seen-picked' | 'seen-finished' | 'seen-skipped' | 'collect' | 'closed' | 'returned'; orb: Orb };
export type Voice = { phase: Phase; orb: Orb | null; elapsed: number; duration: number; /** seconds left of the end window / the confirm */ left: number; /** a collect tap was made for this card */ collected: boolean; finished: boolean; result: 'none' | 'collected' | 'already' | 'full' | 'failed'; fx: Fx[] };

export const createVoice = (): Voice => ({ phase: 'closed', orb: null, elapsed: 0, duration: 0, left: 0, collected: false, finished: false, result: 'none', fx: [] });
const emit = (v: Voice, kind: Fx['kind']) => { if (v.orb) v.fx.push({ kind, orb: v.orb }); };

export function openVoice(v: Voice, orb: Orb) { v.phase = 'loading'; v.orb = orb; v.elapsed = 0; v.duration = Math.min(orb.durationSec, PLAY.maxVoiceSecs); v.left = 0; v.collected = false; v.finished = false; v.result = 'none'; emit(v, 'seen-picked'); emit(v, 'play'); }
export function audioPlaying(v: Voice) { if (v.phase === 'loading') v.phase = 'playing'; }
/** clock tick; `audioT` / `audioDur` come from the real audio element (omitted = the virtual clock of the lab) */
export function tickVoice(v: Voice, dt: number, audioT?: number, audioDur?: number) {
  if (v.phase === 'playing' || v.phase === 'loading') {
    if (v.phase === 'loading' && audioT === undefined) v.phase = 'playing';
    if (audioDur && isFinite(audioDur) && audioDur > 0) v.duration = Math.min(audioDur, PLAY.maxVoiceSecs);
    if (v.phase === 'playing') { v.elapsed = audioT !== undefined ? audioT : v.elapsed + dt; if (v.elapsed >= v.duration - 1e-6) endVoice(v); }
  } else if (v.phase === 'ended' || v.phase === 'confirm') { v.left -= dt; if (v.left <= 0) { if (v.phase === 'ended' && !v.collected) { v.collected = true; v.left = 6; emit(v, 'collect'); /* kept by itself (as Jupiter); the answer shows the confirm and closes the card, 6 s at the latest */ } else closeVoice(v); } }
}
/** playback reached its end: 3 s later the voice is kept by itself; until then a swipe throws it away and a tap keeps it at once. A voice kept while it played just closes */
export function endVoice(v: Voice) { if (v.phase !== 'playing' && v.phase !== 'loading') return; v.phase = 'ended'; v.finished = true; v.elapsed = v.duration; v.left = v.collected ? PLAY.confirmSecs : PLAY.keepAfter; emit(v, 'stop'); emit(v, 'seen-finished'); }
/** the tap that stores it in Bluena: while playing or in the end window, once */
export function tapCollect(v: Voice): boolean { if ((v.phase !== 'playing' && v.phase !== 'ended') || v.collected) return false; v.collected = true; emit(v, 'collect'); return true; }
/** the collect answer: the confirm shows; while the voice still plays it keeps playing (the card keeps its own phase, the confirm is a flag via `result`) */
export function collectResult(v: Voice, r: { ok: boolean; collected?: boolean; already?: boolean }) {
  v.result = !r.ok ? 'failed' : r.collected ? 'collected' : r.already ? 'already' : 'full';
  if (v.phase === 'ended') { v.phase = 'confirm'; v.left = PLAY.confirmSecs; }
}
/** swipe / つぎへ: stop; a voice that was still playing is skipped (seen); a finished one just closes */
export function skipVoice(v: Voice) { if (v.phase === 'closed') return; if (v.phase === 'loading' || v.phase === 'playing') { emit(v, 'stop'); emit(v, 'seen-skipped'); } closeVoice(v); }
/** the audio could not play: quiet failure, the orb returns */
export function failVoice(v: Voice) { if (v.phase !== 'loading' && v.phase !== 'playing') return; emit(v, 'stop'); emit(v, 'returned'); v.phase = 'closed'; v.orb = null; }
export function closeVoice(v: Voice) { if (v.phase === 'closed') return; emit(v, 'closed'); v.phase = 'closed'; v.orb = null; }
export const takeFx = (v: Voice): Fx[] => { const f = v.fx; v.fx = []; return f; };
export const progressOf = (v: Voice) => (v.duration > 0 ? Math.min(1, v.elapsed / v.duration) : 0);
/** card opacity: full until the voice is kept, then an eased fade */
export const cardAlpha = (v: Voice) => { if (v.phase !== 'confirm') return 1; const k = Math.min(1, Math.max(0, v.left / 1.2)); return k * k * (3 - 2 * k); };
/** is the minimal "入れる" affordance shown (not yet stored)? */
/** the next voice was picked while this one still waited: keep it now and make room */
export function finishVoice(v: Voice) { if (v.phase === 'ended' && !v.collected) { v.collected = true; emit(v, 'collect'); } if (v.phase === 'ended' || v.phase === 'confirm') closeVoice(v); }
export const canCollect = (v: Voice) => (v.phase === 'playing' || v.phase === 'ended') && !v.collected;
