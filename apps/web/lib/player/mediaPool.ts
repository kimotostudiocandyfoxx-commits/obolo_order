import { unlockAudio } from '@/lib/onboarding/audio';

/**
 * client 2026-12-06 (iPhone の音): iPhone Safari only lets a media element play with sound once `play()` was called on
 * THAT element inside a tap. The Mars theater starts its film after the warp and the 3·2·1 leader — well after the tap —
 * so it plays through one video and one audio element kept here for the whole visit: the first tap anywhere on the page
 * calls play() on both (unlocking them for good), and the theater borrows them (PooledMedia) instead of making new ones.
 * The big ▶ stays as the fallback when a browser still holds the sound back.
 */
export type MediaKind = 'video' | 'audio';

const pool: Partial<Record<MediaKind, HTMLMediaElement>> = {};
const busy: Partial<Record<MediaKind, boolean>> = {};
let silent: string | null = null;
let primed = false;

/** a 0.05 s silent WAV (what the elements "play" while being unlocked) */
export function silentSrc(): string {
  if (silent) return silent;
  const n = 2205;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 44100, true);
  v.setUint32(28, 88200, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, n * 2, true);
  silent = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  return silent;
}

function make(kind: MediaKind): HTMLMediaElement {
  const el = document.createElement(kind);
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');
  if (el instanceof HTMLVideoElement) el.playsInline = true;
  return el;
}

/** the kept element of a kind (made on first use) */
export function pooled(kind: MediaKind): HTMLMediaElement {
  return (pool[kind] ??= make(kind));
}

/** call inside a tap: unlocks the kept elements (and the shared AudioContext) for sound later on */
export function primeMedia(): void {
  if (primed || typeof document === 'undefined') return;
  primed = true;
  try {
    unlockAudio();
  } catch {
    // no Web Audio: the media elements alone
  }
  for (const kind of ['video', 'audio'] as const) {
    const el = pooled(kind);
    if (busy[kind]) continue;
    try {
      el.muted = false;
      el.src = silentSrc();
      const p = el.play();
      void Promise.resolve(p).then(
        () => {
          if (!busy[kind]) el.pause();
        },
        () => undefined,
      );
    } catch {
      // not allowed: the theater's big ▶ asks for a tap
    }
  }
}

/**
 * audit 2 (a show's beat kept playing with the phone on another app): every borrowed element that is playing when the
 * page is hidden is paused, and played again when the page comes back. Elements in the page (a theater's <video>) too.
 */
const lent = new Set<HTMLMediaElement>();
const held = new Set<HTMLMediaElement>();
let watching = false;
function watchVisibility() {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      const all = new Set<HTMLMediaElement>([...lent, ...document.querySelectorAll<HTMLMediaElement>('audio,video')]);
      for (const el of all) {
        if (el.paused || el.ended) continue;
        held.add(el);
        el.pause();
      }
    } else {
      for (const el of held) void Promise.resolve(el.play()).catch(() => undefined);
      held.clear();
    }
  });
}

/**
 * client 2026-12-08 (バティに相談する間、ショーは止まる): every borrowed / in-page element that is playing is paused until
 * the returned release plays them again. A page hidden meanwhile leaves them to the visibility watch above.
 */
export function holdMedia(): () => void {
  if (typeof document === 'undefined') return () => undefined;
  const mine = new Set<HTMLMediaElement>();
  const all = new Set<HTMLMediaElement>([...lent, ...document.querySelectorAll<HTMLMediaElement>('audio,video')]);
  for (const el of all) {
    if (el.paused || el.ended) continue;
    mine.add(el);
    el.pause();
  }
  let done = false;
  return () => {
    if (done) return;
    done = true;
    if (document.visibilityState === 'hidden') {
      for (const el of mine) held.add(el);
      return;
    }
    for (const el of mine) if (el.isConnected || lent.has(el)) void Promise.resolve(el.play()).catch(() => undefined);
  };
}

/** borrow the kept element (a fresh one if it is already borrowed); give it back with `release` */
export function borrow(kind: MediaKind): HTMLMediaElement {
  if (typeof document === 'undefined') throw new Error('no document');
  watchVisibility();
  if (busy[kind]) {
    const el = make(kind);
    lent.add(el);
    return el;
  }
  busy[kind] = true;
  const el = pooled(kind);
  el.pause();
  lent.add(el);
  return el;
}

export function release(kind: MediaKind, el: HTMLMediaElement): void {
  lent.delete(el);
  held.delete(el);
  try {
    el.pause();
    el.removeAttribute('src');
    el.removeAttribute('poster');
    el.load();
  } catch {
    // already gone
  }
  el.remove();
  if (pool[kind] === el) busy[kind] = false;
}

/** the first tap anywhere on the page primes the elements (installed once, by the theater's module) */
export function installMediaPrimer(): void {
  if (typeof document === 'undefined' || primed) return;
  const once = () => {
    primeMedia();
    document.removeEventListener('touchend', once, true);
    document.removeEventListener('click', once, true);
    document.removeEventListener('keydown', once, true);
  };
  document.addEventListener('touchend', once, true);
  document.addEventListener('click', once, true);
  document.addEventListener('keydown', once, true);
}

/** for tests */
export function _resetMediaPool(): void {
  for (const k of ['video', 'audio'] as const) {
    delete pool[k];
    delete busy[k];
  }
  primed = false;
}
