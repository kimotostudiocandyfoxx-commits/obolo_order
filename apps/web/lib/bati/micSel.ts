import { speechAvailability, type RecognizerCtor } from '@/lib/moonchat/speech';
import type { MicEnv } from '@/lib/mic/core';

/**
 * Which recogniser the Bati chat uses (owner bug 12/21: on a real iPad the lab's FAKE recogniser answered instead of the microphone).
 * Default = the REAL browser recogniser (webkitSpeechRecognition / SpeechRecognition). The fake one exists ONLY with an explicit `?mic=fake`
 * (screenshots and tests); `?mic=denied` / `?mic=unsupported` simulate the failure states. No transcript = nothing is sent.
 */
export type MicKind = 'real' | 'fake' | 'denied' | 'unsupported' | 'none';
export const NOTE_EMPTY = 'きこえなかったよ。もういちど';
export const NOTE_UNAVAILABLE = 'マイクが つかえません';

export function pickMic(param: string | null | undefined, real: RecognizerCtor | null, fake: () => RecognizerCtor, denied: () => RecognizerCtor): { kind: MicKind; ctor: RecognizerCtor | null } {
  if (param === 'fake') return { kind: 'fake', ctor: fake() };
  if (param === 'denied') return { kind: 'denied', ctor: denied() };
  if (param === 'unsupported') return { kind: 'unsupported', ctor: null };
  return real ? { kind: 'real', ctor: real } : { kind: 'none', ctor: null };
}
/** what to do with a finished take: the trimmed transcript to send, or a calm note when nothing was heard */
export function takeOutcome(text: string | null | undefined): { send: string | null; note: string | null } {
  const t = (text ?? '').trim();
  return t ? { send: t, note: null } : { send: null, note: NOTE_EMPTY };
}
/** the note for a failed take: no recogniser / permission refused -> the mic cannot be used and the keyboard is the alternative */
export const noteForFault = (fault: string): { note: string; keyboard: boolean } => ({ note: NOTE_UNAVAILABLE, keyboard: fault === 'denied' || fault === 'unsupported' || fault === 'no-device' || fault === 'failed' || fault === 'network' });

/**
 * Is the mic button usable? EXPLICIT rule (no URL param is needed for the real mic): it is enabled whenever the browser has a recogniser that works here
 * (Safari / Chrome with SpeechRecognition / webkitSpeechRecognition; not iOS Chrome, not in-app browsers) and the permission was not refused.
 * Blocked only when: no recogniser (headless sandboxes, old browsers), an unusable environment, `?mic=denied|unsupported` (simulated), or permission refused during a take.
 * `?mic=real` means the same as no param. The fake recogniser (`?mic=fake`) is never blocked.
 */
export function micGate(kind: MicKind, ctor: RecognizerCtor | null, env: MicEnv, dead = false): { blocked: boolean; reason: 'ok' | 'none' | 'unusable' | 'denied' | 'simulated' } {
  if (dead) return { blocked: true, reason: 'denied' };
  if (kind === 'unsupported') return { blocked: true, reason: 'simulated' };
  if (!ctor) return { blocked: true, reason: 'none' };
  if (kind === 'real' && !speechAvailability(ctor, env).ok) return { blocked: true, reason: 'unusable' };
  return { blocked: false, reason: 'ok' };
}
