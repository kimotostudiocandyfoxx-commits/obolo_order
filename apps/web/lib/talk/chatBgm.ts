'use client';

import { useSyncExternalStore } from 'react';
import type { BgmMood } from '@obolo/shared';
import { isTalkMuted, isTalkPlaying } from './talkSound';

/**
 * Client 2026-12-10 (「バックミュージック流して」): a ダチ / group talk's BGM, asked of {bati}. One quiet loop under the
 * talk — the app's own loops by mood (public/planets/beats/ace), or a song of yours / one sent in this talk. It drops
 * low while a voice plays (the lines come first), is silent while the talk is muted, and stops when the talk closes.
 * This phone only: the other person hears nothing of it.
 */

export interface BgmNow {
  title: string;
  maker: string;
}

const LOOPS = 3;
const VOL = { full: 0.22, duck: 0.05 } as const;

let audio: HTMLAudioElement | null = null;
let now: BgmNow | null = null;
let tick: ReturnType<typeof setInterval> | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** the app's own loop of a mood */
export function bgmLoopUrl(mood: BgmMood, pick = Math.random()): string {
  return `/planets/beats/ace/${mood}-${1 + Math.min(LOOPS - 1, Math.floor(pick * LOOPS))}.mp3`;
}

export function playChatBgm(url: string, what: BgmNow) {
  if (typeof window === 'undefined') return;
  stopChatBgm(false);
  const a = new Audio(url);
  a.loop = true;
  a.volume = isTalkMuted() ? 0 : VOL.full;
  audio = a;
  now = what;
  void a.play().catch(() => undefined);
  // the voices first: the loop steps back while one plays, and is silent while the talk is muted
  tick = setInterval(() => {
    if (!audio) return;
    const want = isTalkMuted() ? 0 : isTalkPlaying() ? VOL.duck : VOL.full;
    audio.volume += (want - audio.volume) * 0.35;
  }, 120);
  emit();
}

export function stopChatBgm(notify = true) {
  if (tick) clearInterval(tick);
  tick = null;
  if (audio) {
    audio.pause();
    audio.src = '';
  }
  audio = null;
  now = null;
  if (notify) emit();
}

export function chatBgmNow(): BgmNow | null {
  return now;
}

export function useChatBgmNow(): BgmNow | null {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => now,
    () => null,
  );
}
