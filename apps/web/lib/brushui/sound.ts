'use client';

import { audioCtx, isMicBusy, masterBus } from '@/lib/onboarding/audio';
import { levelsOf, MASTER_LEVEL, MIX_KEY, MUTE_KEY } from '@/lib/planetTemplate/sound';
import { sfxGain } from '@/lib/sfxVolume';

/**
 * The brush UI kit's sound effects (client 2026-12-14: UI・操作感・効果音を本番レベルに). Ten short sounds of paper, brush,
 * ink and a soft bell (made on ElevenLabs, scripts/brushui-se; one take each picked and loudness-matched), played through
 * the app's one AudioContext and its master limiter, and always under the viewer's own settings:
 *  - 効果音の音量 (小 / 中 / オフ, lib/sfxVolume) — オフ is silence
 *  - the talk's 声を消す and the story mixer's 効果音 level (lib/planetTemplate/sound levelsOf)
 *  - never before the visitor's first tap (autoplay), never while a mic take is open (it would be recorded)
 * The same sound is not stacked within 45 ms (a double fire of one tap), and at most 4 play at once.
 */
export const BRUSHUI_SE = ['tap', 'confirm', 'cancel', 'swipe', 'appear', 'reward', 'cutin', 'transition', 'toast', 'error'] as const;
export type BrushSe = (typeof BRUSHUI_SE)[number];

/** each sound's own level (the files are loudness-matched; these set the roles: a tap is a whisper, a reward is heard) */
export const SE_LEVEL: Record<BrushSe, number> = {
  tap: 0.45,
  confirm: 0.7,
  cancel: 0.5,
  swipe: 0.45,
  appear: 0.6,
  reward: 0.8,
  cutin: 0.8,
  transition: 0.6,
  toast: 0.45,
  error: 0.55,
};

export const seUrl = (id: BrushSe) => `/sfx/brushui/${id}.mp3`;

/** the gain one sound plays at (0: silent), from the stored settings — pure, so it is tested */
export function seGain(id: BrushSe, muted: string | null, mix: string | null, volume: number): number {
  const lv = levelsOf(muted, mix).sfx;
  return Math.max(0, SE_LEVEL[id] * lv * volume * MASTER_LEVEL);
}

/** no stacking: the same id within this many ms is dropped */
export const SE_GAP_MS = 45;
export const SE_MAX_VOICES = 4;

/** the throttle as a pure rule: may `id` start at `now`, given when each last started and how many play */
export function mayStart(id: BrushSe, now: number, last: Partial<Record<BrushSe, number>>, playing: number): boolean {
  if (playing >= SE_MAX_VOICES) return false;
  const t = last[id];
  return t == null || now - t >= SE_GAP_MS;
}

const buffers = new Map<BrushSe, Promise<AudioBuffer | null>>();
const last: Partial<Record<BrushSe, number>> = {};
let playing = 0;

function stored(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

function tapped(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return ua ? ua.hasBeenActive : true;
}

function load(c: AudioContext, id: BrushSe): Promise<AudioBuffer | null> {
  let p = buffers.get(id);
  if (!p) {
    p = fetch(seUrl(id))
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .catch(() => null);
    buffers.set(id, p);
  }
  return p;
}

/** fetch and decode the sounds ahead (call once a screen with the kit opens; cheap: ten tiny files) */
export function preloadSe(ids: readonly BrushSe[] = BRUSHUI_SE): void {
  if (typeof window === 'undefined') return;
  const c = audioCtx();
  if (c) for (const id of ids) void load(c, id);
}

/** play one of the kit's sounds (never throws; silent when the settings or the moment say so) */
export function playSe(id: BrushSe): void {
  if (typeof window === 'undefined' || !tapped() || isMicBusy()) return;
  const g = seGain(id, stored(MUTE_KEY), stored(MIX_KEY), sfxGain());
  if (g <= 0.001) return;
  const now = performance.now();
  if (!mayStart(id, now, last, playing)) return;
  const c = audioCtx();
  if (!c) return;
  if (c.state !== 'running') void c.resume().catch(() => undefined);
  last[id] = now;
  void load(c, id).then((buf) => {
    if (!buf) return;
    const src = c.createBufferSource();
    src.buffer = buf;
    const gain = c.createGain();
    gain.gain.value = g;
    src.connect(gain).connect(masterBus(c));
    playing++;
    src.onended = () => {
      playing = Math.max(0, playing - 1);
      src.disconnect();
      gain.disconnect();
    };
    src.start();
  });
}
