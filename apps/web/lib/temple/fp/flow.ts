import type { LookId } from '@/lib/profile/looksOverlay';
import type { RobeId } from '@/lib/profile/robePattern';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';

/**
 * The start flow's state machine (design/spec/moon-core/TEMPLE-START.md): a pure reducer, no three.js, no DOM.
 *   gate (first person, walk up to the gate) -> reception (MONBAN asks name and birth) -> path (first person, through the gate and the door) -> hall (first person, to the fitting room's curtain)
 *   -> fitting (inside the fitting room: the view is the avatar on the pedestal) -> exit (the camera rises into the overhead view, the new avatar appears) -> rocket (overhead walk to the rocket) -> launch -> done
 * What is saved when: the name and the birth month at the reception's 「これで いい」 (`received`), the avatar at 「きる」 (`dressed`). A reload resumes at `resumeStep` (the start of the scene the member stopped in, never mid-dialog).
 */
export const STEPS = ['gate', 'reception', 'path', 'hall', 'fitting', 'exit', 'rocket', 'launch', 'done'] as const;
export type StepId = (typeof STEPS)[number];
export const isStepId = (s: unknown): s is StepId => typeof s === 'string' && (STEPS as readonly string[]).includes(s);
/** the first-person steps (eye-height camera, no avatar on screen) and the overhead ones (the follow camera); `fitting` and `exit` are their own views */
export const FIRST_PERSON: readonly StepId[] = ['gate', 'reception', 'path', 'hall'];
export const isFirstPerson = (s: StepId) => FIRST_PERSON.includes(s);
export type View = 'fp' | 'room' | 'overhead';
export const viewOf = (s: StepId): View => (isFirstPerson(s) ? 'fp' : s === 'fitting' ? 'room' : 'overhead');
/** the area (scene) each step lives in: the gate front, or the hall (the fitting room is a part of the hall scene) */
export const areaOfStep = (s: StepId): 'gate' | 'hall' => (s === 'gate' || s === 'reception' || s === 'path' ? 'gate' : 'hall');

/** robe: the robe pattern (classic / whitish / ombre / deep / midnight); ABSENT = classic (so a saved avatar from before the choice stays byte-identical) */
export type Avatar = { animal: ProfileAnimalId; colour: MemberColorId; look: LookId; robe?: RobeId };
export const DEFAULT_AVATAR: Avatar = { animal: 'cat', colour: 'sakura', look: 'normal' };
export type Net = 'idle' | 'saving' | 'error';
export type StartState = {
  step: StepId;
  /** the name, once typed; `received` = saved (name and birth month at the reception) */
  name: string;
  received: boolean;
  /** the avatar being tried in the fitting room (a draft until 「きる」), and the saved one */
  draft: Avatar | null;
  avatar: Avatar | null;
  /** the member has dressed at least once: the first 「きる」 is what ends the first-person story */
  dressed: boolean;
  net: Net;
  /** an error to show (plain Japanese key; the screen words it) */
  error: null | 'save_reception' | 'save_avatar' | 'name' | 'birth';
  /** the member is in the fitting room again later (a revisit from the hall): leaving goes back to the overhead hall, not to `exit` of the story */
  revisit: boolean;
};
export const initialState = (): StartState => ({ step: 'gate', name: '', received: false, draft: null, avatar: null, dressed: false, net: 'idle', error: null, revisit: false });

export type Ev =
  | { t: 'near-monban' }
  | { t: 'name'; name: string }
  | { t: 'save-start' }
  | { t: 'received' }
  | { t: 'save-fail'; what: 'save_reception' | 'save_avatar' }
  | { t: 'invalid'; what: 'name' | 'birth' }
  | { t: 'through-door' }
  | { t: 'at-curtain' }
  | { t: 'draft'; avatar: Avatar }
  | { t: 'revert' }
  | { t: 'dressed' }
  | { t: 'exited' }
  | { t: 'enter-room' }
  | { t: 'leave-room' }
  | { t: 'launch' }
  | { t: 'launched' }
  | { t: 'again' }
  /** the すすむ button: jump to the next step (QA and impatient members) */
  | { t: 'skip' }
  | { t: 'goto'; step: StepId };

const next = (s: StepId): StepId => STEPS[Math.min(STEPS.length - 1, STEPS.indexOf(s) + 1)];

export function reduce(st: StartState, ev: Ev): StartState {
  switch (ev.t) {
    case 'near-monban': return st.step === 'gate' ? { ...st, step: 'reception', error: null } : st;
    case 'name': return { ...st, name: ev.name };
    case 'save-start': return { ...st, net: 'saving', error: null };
    case 'received': return st.step === 'reception' ? { ...st, received: true, net: 'idle', error: null, step: 'path' } : st;
    case 'save-fail': return { ...st, net: 'error', error: ev.what };
    case 'invalid': return { ...st, error: ev.what };
    case 'through-door': return st.step === 'path' ? { ...st, step: 'hall' } : st;
    case 'at-curtain': return st.step === 'hall' ? { ...st, step: 'fitting', revisit: false, draft: st.draft ?? st.avatar ?? DEFAULT_AVATAR } : st;
    case 'draft': return st.step === 'fitting' ? { ...st, draft: ev.avatar, error: null } : st;
    case 'revert': return st.step === 'fitting' ? { ...st, draft: st.avatar ?? DEFAULT_AVATAR } : st;
    case 'dressed': return st.step === 'fitting' && st.draft ? { ...st, avatar: st.draft, dressed: true, net: 'idle', error: null, step: st.revisit ? 'rocket' : 'exit' } : st;
    case 'exited': return st.step === 'exit' ? { ...st, step: 'rocket' } : st;
    // a later visit: from the overhead hall, the walk to the curtain opens the room with the current avatar
    case 'enter-room': return st.step === 'rocket' && st.avatar ? { ...st, step: 'fitting', revisit: true, draft: st.avatar } : st;
    case 'leave-room': return st.step === 'fitting' && st.revisit ? { ...st, step: 'rocket', draft: null } : st;
    case 'launch': return st.step === 'rocket' ? { ...st, step: 'launch' } : st;
    case 'launched': return st.step === 'launch' ? { ...st, step: 'done' } : st;
    case 'again': return st.step === 'done' ? { ...st, step: 'rocket' } : st;
    case 'skip': return skipTo(st);
    case 'goto': return withDefaults({ ...st, step: ev.step });
  }
}
/** a state that can stand in the step it is put in (QA / skip): the name, the received mark, the avatar */
export function withDefaults(st: StartState): StartState {
  const i = STEPS.indexOf(st.step);
  let s = st;
  if (i >= STEPS.indexOf('path') && !s.received) s = { ...s, name: s.name || 'ゆめ', received: true };
  if (i >= STEPS.indexOf('exit') && !s.avatar) s = { ...s, avatar: s.draft ?? DEFAULT_AVATAR, draft: null, dressed: true };
  return s;
}
/** すすむ: the next step; the reception can only be skipped with a name (a placeholder one), the fitting room with the draft (or the default avatar) */
export function skipTo(st: StartState): StartState {
  if (st.step === 'launch' || st.step === 'done') return st;
  return withDefaults({ ...st, step: next(st.step), error: null, net: 'idle' });
}

/** where a reload goes on: the start of the scene the member was in */
export function resumeStep(st: Pick<StartState, 'step' | 'received' | 'dressed'>): StepId {
  if (st.dressed) return 'rocket'; // the avatar is saved: the story's first-person part is over
  if (st.received) return 'path';
  return 'gate';
}
/** the button that skips ahead is shown while there is something to skip to and no dialog is open */
export const canSkip = (st: StartState) => st.step !== 'launch' && st.step !== 'done' && st.step !== 'exit' && st.net !== 'saving';
