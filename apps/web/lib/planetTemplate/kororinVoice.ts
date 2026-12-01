import type { HomeWork } from '@obolo/shared';
import { MUTE_KEY } from './sound';
import { trackMedia } from './sfx';

/**
 * Saturn's kororin voices, ready before the tap (client 2026-12-01: 「昔のデモはタッチした瞬間に声が出た」).
 *
 * Before: the voice was a `new Audio(url)` made 300 ms after the tap (a timer in the pop), so the phone first waited for
 * the timer, then fetched the file, then decoded it — and, being outside the tap, a phone could refuse it outright.
 * Now: the voices of the kororins on the floor (and the next few waiting) are fetched and buffered ahead in their own
 * <audio> elements (`warmVoice`), and the tap itself starts the voice (`startVoice`, called inside the pointer event)
 * together with the pop's sound. The pop on the screen only follows the voice already sounding (`voiceOf`) and ends
 * when it has ended (never on a timer).
 */

const KEEP = 32;
const els = new Map<string, HTMLAudioElement>();
const fetched = new Set<string>();
let current: { id: string; el: HTMLAudioElement } | null = null;

const playable = (url: string | null | undefined): url is string => !!url && !url.startsWith('tts:');

function muted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function elementFor(url: string): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  let a = els.get(url);
  if (a) {
    // most recently wanted last (the oldest idle ones go first)
    els.delete(url);
    els.set(url, a);
    return a;
  }
  try {
    // tracked: ▶'s club music and the home's music dip under it (M-R275)
    a = trackMedia(new Audio());
    a.preload = 'auto';
    a.src = url;
    a.load();
  } catch {
    return null;
  }
  els.set(url, a);
  for (const [u, el] of els) {
    if (els.size <= KEEP) break;
    if (el.paused && current?.el !== el) els.delete(u);
  }
  return a;
}

/** fetch and buffer a work's voice ahead (the kororins on the floor, the next ones waiting, the groove's next) */
export function warmVoice(w: Pick<HomeWork, 'url'> | null | undefined): void {
  const url = w?.url;
  if (!playable(url) || typeof window === 'undefined') return;
  elementFor(url);
  // a phone that ignores `preload` (iOS) still finds the file in its cache when the tap plays it
  if (!fetched.has(url) && typeof fetch === 'function') {
    fetched.add(url);
    fetch(url, { cache: 'force-cache' }).catch(() => fetched.delete(url));
  }
}

/** start a work's voice NOW — call it inside the tap (a phone lets a voice sound only from a gesture) */
export function startVoice(w: Pick<HomeWork, 'id' | 'url'> | null | undefined, o: { alone?: boolean } = {}): HTMLAudioElement | null {
  const url = w?.url;
  if (!w || !playable(url)) return null;
  const a = elementFor(url);
  if (!a) return null;
  // one voice at a time on the floor; the cypher's overlap a little (alone: false)
  if (o.alone !== false && current && current.el !== a) current.el.pause();
  try {
    a.muted = muted();
    a.currentTime = 0;
    const p = a.play();
    if (p) p.catch(() => undefined);
  } catch {
    // no sound on this device: the pop goes on without it
  }
  current = { id: w.id, el: a };
  return a;
}

/**
 * the voice the tap started for this work (null: none started — the pop starts it itself). One stopped by stopVoice
 * and not ended goes on from where it was (a screen shown again at once — React's development double run — never
 * starts it over).
 */
export function voiceOf(w: Pick<HomeWork, 'id'> | null | undefined): HTMLAudioElement | null {
  if (!w || current?.id !== w.id) return null;
  const a = current.el;
  if (a.paused && !a.ended) a.play().catch(() => undefined);
  return a;
}

/** stop a work's voice (the pop was closed early: a profile, a pinch) */
export function stopVoice(w: Pick<HomeWork, 'id'> | null | undefined): void {
  if (!w || current?.id !== w.id) return;
  try {
    current.el.pause();
  } catch {
    // nothing was playing
  }
}

/**
 * When the voice is over: `ended` (or an error / a file that never starts). Calls `done` once; a voice that cannot play
 * gives up after `stallMs` without sound, and a voice never keeps the pop longer than `maxMs`. Returns the clean-up.
 */
export function onVoiceEnd(a: HTMLAudioElement, done: () => void, o: { stallMs?: number; maxMs?: number } = {}): () => void {
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    off();
    done();
  };
  const stall = () => {
    // refused or stopped (no gesture, another voice took over): do not keep the words up for nothing; still loading:
    // it keeps going (up to maxMs)
    if (a.paused) finish();
  };
  const evs = ['ended', 'error'] as const;
  for (const e of evs) a.addEventListener(e, finish);
  const t1 = setTimeout(stall, o.stallMs ?? 3000);
  const t2 = setTimeout(finish, o.maxMs ?? 30_000);
  if (a.ended) queueMicrotask(finish);
  function off() {
    for (const e of evs) a.removeEventListener(e, finish);
    clearTimeout(t1);
    clearTimeout(t2);
  }
  return () => {
    over = true;
    off();
  };
}

/** for the tests */
export function resetVoicesForTest(): void {
  els.clear();
  fetched.clear();
  current = null;
}
