/**
 * M-R384 (client 2026-12-01): the client's music from the moment 〔もちろん、明日まで待てない〕 is pressed at the end of
 * day 2 — through the waking eyes (M-R383) and the clock rolling to zero — fading out softly as day 3 begins. One player
 * for the page (it outlives the countdown screen by its fade). Web Audio gain where there is a context (iOS ignores an
 * element's volume), the element alone otherwise.
 */
import { unlockAudio } from './audio';

/** the music (story/bgm/skip-wait.mp3, copied to R2 by Story media to R2) */
export const SKIP_WAIT_URL = 'https://media.obolo.life/story/bgm/skip-wait.mp3';

let el: HTMLAudioElement | null = null;
let gain: GainNode | null = null;

/** start it now (call inside the tap) */
export function startSkipMusic(url = SKIP_WAIT_URL) {
  if (typeof window === 'undefined') return;
  stopSkipMusic();
  const a = new Audio(url);
  a.crossOrigin = 'anonymous';
  a.preload = 'auto';
  a.setAttribute('playsinline', '');
  const ctx = unlockAudio();
  if (ctx) {
    try {
      const g = ctx.createGain();
      g.gain.value = 0.9;
      ctx.createMediaElementSource(a).connect(g).connect(ctx.destination);
      gain = g;
    } catch {
      gain = null;
    }
  }
  el = a;
  void a.play().catch(() => undefined);
}

/** a soft fade to silence, then stopped */
export function fadeSkipMusic(seconds = 2.5) {
  const a = el;
  if (!a) return;
  const g = gain;
  el = null;
  gain = null;
  if (g) {
    const t = g.context.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + seconds);
  } else {
    const from = a.volume;
    const steps = Math.max(1, Math.round(seconds * 20));
    let k = 0;
    const id = setInterval(() => {
      k++;
      a.volume = Math.max(0, from * (1 - k / steps));
      if (k >= steps) clearInterval(id);
    }, 50);
  }
  setTimeout(() => a.pause(), seconds * 1000 + 100);
}

export function stopSkipMusic() {
  el?.pause();
  el = null;
  gain = null;
}
