import type { PhotoState } from './stage';
import type { EarId } from './ears';

/**
 * The waiting state machine of the photo -> figure generation (pure, no DOM). The generation itself is a `PhotoGenerator`: the web adapter ships a MOCK
 * (?gen=fast|slow|fail); the real status comes from core through the same `PhotoState` values (idle > captured > generating > ready | failed).
 * The picture / the figure never live in this state (the screen holds the object URL); `figureUrl` is only a hand-over slot for a finished result.
 */
export type GenState = { state: PhotoState; /** ms epoch the current wait began (the Stage's elapsed clock reads it) */ startedAt: number | null; attempt: number; /** what the wait was started for (photo + ears: ears are baked in, a change means a new generation) */ key: string | null; figureUrl: string | null; /** why the last attempt failed (stable code like the core's errorCode), null otherwise */ errorCode: string | null };
export const GEN_IDLE: GenState = { state: 'idle', startedAt: null, attempt: 0, key: null, figureUrl: null, errorCode: null };
export type GenAction =
  | { t: 'start'; now: number; key: string }
  | { t: 'ok'; figureUrl?: string | null }
  | { t: 'fail'; code?: string }
  | { t: 'retry'; now: number }
  | { t: 'reset' };

export function genReduce(s: GenState, a: GenAction): GenState {
  switch (a.t) {
    case 'start': // same photo + ears already running or finished: keep it
      if (s.key === a.key && (s.state === 'generating' || s.state === 'ready')) return s;
      return { state: 'generating', startedAt: a.now, attempt: s.attempt + 1, key: a.key, figureUrl: null, errorCode: null };
    case 'ok': return s.state === 'generating' ? { ...s, state: 'ready', figureUrl: a.figureUrl ?? null } : s;
    case 'fail': return s.state === 'generating' ? { ...s, state: 'failed', errorCode: a.code ?? 'upstream' } : s;
    case 'retry': return s.state === 'failed' ? { ...s, state: 'generating', startedAt: a.now, attempt: s.attempt + 1, figureUrl: null, errorCode: null } : s;
    case 'reset': return GEN_IDLE;
  }
}
export const genKey = (photoUrl: string | null, ears: EarId | null): string | null => (photoUrl ? `${photoUrl}|${ears ?? ''}` : null);

export type GenResult = { ok: true; figureUrl?: string | null } | { ok: false; code?: string };
export type PhotoGenerator = (input: { photoUrl: string; ears: EarId | null }, signal: AbortSignal) => Promise<GenResult>;

/** fail = the first try fails (upstream), failphoto = the first try fails with bad_photo, failever = every try fails */
export type GenMode = 'fast' | 'slow' | 'fail' | 'failphoto' | 'failever';
export const GEN_MS: Record<GenMode, number> = { fast: 3000, slow: 45000, fail: 4000, failphoto: 4000, failever: 4000 };
export const genModeOf = (v: string | null | undefined): GenMode => (v === 'slow' || v === 'fail' || v === 'failphoto' || v === 'failever' ? v : 'fast');
/** the MOCK generator: waits, then answers. 'fail' fails the FIRST attempt only (so the retry path can be walked); nothing is sent anywhere. */
export function mockGenerator(mode: GenMode = 'fast'): PhotoGenerator {
  let n = 0;
  return (_input, signal) => new Promise<GenResult>((resolve, reject) => {
    n += 1;
    const failNow = mode === 'failever' || ((mode === 'fail' || mode === 'failphoto') && n === 1);
    const ms = (mode === 'fail' || mode === 'failphoto') && !failNow ? GEN_MS.fast : GEN_MS[mode];
    const h = setTimeout(() => resolve(failNow ? { ok: false, code: mode === 'failphoto' ? 'bad_photo' : 'upstream' } : { ok: true }), ms);
    signal.addEventListener('abort', () => { clearTimeout(h); reject(new DOMException('aborted', 'AbortError')); }, { once: true });
  });
}

/** which part of the waiting picture is due after `ms` of generating (the Stage maps these to looks; pure so it is testable) */
export type WaitPhase = 'absorb' | 'loop' | 'deep';
export const ABSORB_MS = 1500;
/** after this long the shell gets one more, subtle change (a second slow ring) so a long wait does not look stuck */
export const DEEP_MS = 40000;
export const waitPhase = (ms: number): WaitPhase => (ms < ABSORB_MS ? 'absorb' : ms < DEEP_MS ? 'loop' : 'deep');
