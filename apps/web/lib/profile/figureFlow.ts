import type { FigureRes, FigureStatus } from './figureClient';
import type { Draft } from './flow';

/**
 * The figure-generation UX rules as pure functions (no DOM, no network), so the waiting / failure / retry / resume behaviour is unit-tested.
 *
 *  phase   meaning                                         colour -> confirm   confirm button
 *  none    no figure is needed (animal / mask avatar)      allowed             allowed
 *  idle    a photo avatar, the job has not started yet     refused             refused
 *  pending a job is running (shell wait, nothing pressable) refused             refused
 *  ready   the figure exists                               allowed             allowed
 *  failed  the job failed (one screen, one retry button)   refused             refused
 */
export type FigurePhase = 'none' | 'idle' | 'pending' | 'ready' | 'failed';

/** the job (real core: FigureStatus.state; mock: GenState.state) -> phase. `usesFigure` = the draft has a photo avatar (NOT "is a picture in memory": a reload loses the picture, the need stays) */
export function figurePhaseOf(o: { usesFigure: boolean; state: 'idle' | 'captured' | 'generating' | 'ready' | 'failed' | null }): FigurePhase {
  if (!o.usesFigure) return 'none';
  switch (o.state) {
    case 'generating': return 'pending';
    case 'ready': return 'ready';
    case 'failed': return 'failed';
    default: return 'idle';
  }
}
export const usesFigure = (d: Pick<Draft, 'face'>): boolean => d.face?.kind === 'photo';
/** may the member leave the colour step (and press the confirm button)? Only with no figure needed, or a ready one */
export const figureAllowsConfirm = (p: FigurePhase): boolean => p === 'none' || p === 'ready';
/** while a job runs or has failed the member can neither go back nor forward; only the failure screen's one retry button is live */
export const figureFreezesNav = (p: FigurePhase): boolean => p === 'pending' || p === 'failed';
/** the colour / confirm screens show the single failure screen when the job failed, or when a photo avatar has no job at all (e.g. the picture is gone) */
export const showsFailure = (p: FigurePhase, step: string): boolean => (step === 'colour' || step === 'confirm') && (p === 'failed' || p === 'idle');

/** error codes meaning "the picture itself is the problem" (server: bad_photo; the photo route: empty / bad_type / too_large). Everything else is a plain "could not make it". */
export type FailKind = 'photo' | 'other' | 'short';
const PHOTO_CODES = new Set(['bad_photo', 'photo', 'empty', 'bad_type', 'too_large']);
/** stage 6A: the core answered the photo route with 402 MANA_SHORT (reason avatar_max_not_covered): not enough mana for the avatar's maximum. It has its own screen (ManaShort), not the failure screen. */
const SHORT_CODES = new Set(['MANA_SHORT', 'avatar_max_not_covered']);
export const failKindOf = (code: string | null | undefined): FailKind => (code && SHORT_CODES.has(code) ? 'short' : code && PHOTO_CODES.has(code) ? 'photo' : 'other');
/** stage 6A: 409 STATE_CONFLICT with this reason = the member already has an avatar (billing on: no remake) */
export const ALREADY_MADE = 'avatar_already_made';
export const FAIL_TEXT: Record<FailKind, string> = { photo: 'しゃしんが うまく よめなかったよ', other: 'うまく つくれなかったよ', short: 'マナが たりないよ' };
export const WAIT_TEXT = 'つくっているよ';
export const RETRY_TEXT = 'もういちど';

// ---------------- polling ----------------
export const POLL_MS = 1500;
/** the core's own job timeout is FIGURE_TIMEOUT_SECONDS (180 s) + 60 s before a dead job is reported failed; the screen gives up a little before that last margin */
export const JOB_DEADLINE_MS = 200_000;
/** this many failed status requests in a row (no network / 5xx) end the wait with a failure instead of spinning forever */
export const MAX_POLL_ERRORS = 6;
export type PollDecision =
  | { kind: 'wait'; errors: number }
  | { kind: 'update'; job: FigureStatus }
  | { kind: 'fail'; code: string };
/** one poll answer -> what the screen does next (pure). `elapsedMs` = time since this wait began. */
export function decidePoll(o: { res: FigureRes; errors: number; elapsedMs: number }): PollDecision {
  if (o.res.ok) {
    const j = o.res.value;
    if (j.state === 'generating') return o.elapsedMs >= JOB_DEADLINE_MS ? { kind: 'fail', code: 'timeout' } : { kind: 'update', job: j };
    if (j.state === 'idle') return { kind: 'fail', code: 'internal' }; // the core lost the job: no figure and nothing running
    return { kind: 'update', job: j };
  }
  if (o.res.error.status === 401 || o.res.error.status === 403) return { kind: 'fail', code: 'unauthenticated' };
  const errors = o.errors + 1;
  if (errors >= MAX_POLL_ERRORS || o.elapsedMs >= JOB_DEADLINE_MS) return { kind: 'fail', code: o.elapsedMs >= JOB_DEADLINE_MS ? 'timeout' : 'upstream' };
  return { kind: 'wait', errors };
}

// ---------------- idempotency ----------------
/**
 * The key of the next start request. The server answers a REPEATED key with the existing job (also a failed one) and starts nothing, so every retry after an ANSWER
 * (a failed job, a refusal) must carry a FRESH key. Only when the last request got no answer at all (the network dropped) is the old key kept: the same key then
 * never starts or pays for a second job if the first request did reach the core.
 */
export function keyForAttempt(prev: string | null, lastGotAnswer: boolean, fresh: () => string): string {
  return prev && !lastGotAnswer ? prev : fresh();
}

// ---------------- reload resume ----------------
export type ResumeInfo = { draft: Partial<Draft>; job: FigureStatus };
type ProfileLike = { displayName: string; memberColor: string | null; robeStyle: string | null; avatar: { kind: string } | null; glassesId: string | null; glassesWear: 'eyes' | 'forehead' | null; earsId: string | null; figureUrl?: string | null; birth?: { year: number; month: number } };
/**
 * A reload (or a new tab) while the figure is made: the profile was saved early (provisional colour) so the core says "complete", but the figure job is the truth.
 * `generating` -> resume the waiting screen; `failed` with no figure yet -> resume the failure screen (the picture is gone after a reload, so its one button starts over at the photo).
 * A member who already has a figure, or a non-photo avatar, is not resumed.
 */
export function shouldResume(p: ProfileLike, job: FigureStatus): boolean {
  if (p.avatar?.kind !== 'face' || p.figureUrl) return false;
  return job.state === 'generating' || job.state === 'failed';
}
export function resumeDraftOf(p: ProfileLike, birth: { year: number; month: number } | null): Partial<Draft> {
  return {
    step: 'colour',
    name: p.displayName,
    ...(birth ? { birthYear: birth.year, birthMonth: birth.month } : {}),
    face: { kind: 'photo', taken: true, consent: true },
    ears: (p.earsId as Draft['ears']) ?? null,
    glasses: (p.glassesId as Draft['glasses']) ?? 'round',
    glassesWear: p.glassesWear ?? 'eyes',
    colour: (p.memberColor as Draft['colour']) ?? null,
    ...(p.robeStyle ? { robe: p.robeStyle as Draft['robe'] } : {}),
  };
}
