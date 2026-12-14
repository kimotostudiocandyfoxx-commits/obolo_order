'use client';

import { getSfxVolume } from '@/lib/sfxVolume';

/**
 * A tiny buzz under the finger where the phone can (Android Chrome; iPhone Safari has no web vibration, so it is simply
 * silent there). Follows the sound setting: 効果音 オフ also turns the buzz off, and so does reduced motion.
 */
export type Haptic = 'tap' | 'confirm' | 'swipe' | 'error' | 'reward';

export const HAPTIC_PATTERN: Record<Haptic, number | number[]> = {
  tap: 6,
  swipe: 8,
  confirm: [8, 40, 12],
  error: [14, 60, 14],
  reward: [10, 30, 10, 30, 18],
};

export function haptic(kind: Haptic): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (getSfxVolume() === 'off') return;
  // never before the visitor has touched the page (the browser refuses it and logs a warning)
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (ua && !ua.hasBeenActive) return;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  try {
    navigator.vibrate(HAPTIC_PATTERN[kind]);
  } catch {
    /* not allowed here (no user gesture yet): nothing */
  }
}
