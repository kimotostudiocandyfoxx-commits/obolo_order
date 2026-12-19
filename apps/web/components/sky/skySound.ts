import { audioCtx, masterBus } from '@/lib/onboarding/audio';
import { levelsOf, MIX_KEY, MUTE_KEY } from '@/lib/planetTemplate/sound';
import { sfxGain } from '@/lib/sfxVolume';

/**
 * The wind at altitude (sky exploration): a soft procedural breeze (filtered noise, slow gusts), very quiet, under the app's own sound
 * settings (the talk's mute and the effects level). Starts only after the user has touched the page; `stop()` fades it out.
 * One-shot sounds use the brush UI kit (lib/brushui/sound: transition = lift-off whoosh, appear = landing, reward = planting).
 */
const stored = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};

type Wind = { stop: () => void; level: (k: number) => void };
/**
 * the wind; before the page has been touched (no audio allowed yet, e.g. a reload straight into the sky) it waits for the first touch or
 * key and starts then (audit #19: it used to stay silent until the next sky entry)
 */
export function startWind(): Wind {
  return gated(() => startWindNow());
}

/**
 * The meadow plaza's air (Jupiter and the template, owner 12/19): the same procedural breeze as the sky's wind, much quieter, darker and
 * with slower gusts, so it reads as a calm field rather than altitude. No file.
 */
export function startBreeze(): Wind {
  return gated(() => startWindNow(0.035, 360, 0.06));
}

/**
 * The sea (Mercury's plaza and its sea trip, audit r2 12/19): a soft procedural surf, slow swells (filtered noise whose level and
 * brightness rise and fall about every 7 s, a second slower swell under it so it never loops audibly), very quiet, under the same
 * sound settings as the wind, started after the first touch. ¥0, no file.
 */
export function startSurf(): Wind {
  return gated(startSurfNow);
}

/** start now if the page may play sound, else on the first touch / key */
function gated(startNow: () => Wind): Wind {
  const none = { stop: () => undefined, level: () => undefined };
  if (typeof window === 'undefined') return none;
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (!ua || ua.hasBeenActive) return startNow();
  let inner: Wind | null = null, k = 1, stopped = false;
  const go = () => {
    off();
    if (stopped) return;
    inner = startNow();
    inner.level(k);
  };
  const off = () => (window.removeEventListener('pointerup', go, true), window.removeEventListener('keydown', go, true));
  window.addEventListener('pointerup', go, true);
  window.addEventListener('keydown', go, true);
  return {
    level(v) {
      k = v;
      inner?.level(v);
    },
    stop() {
      stopped = true;
      off();
      inner?.stop();
    },
  };
}

function startWindNow(volK = 0.09, cutoff = 520, gust = 0.09): Wind {
  const none = { stop: () => undefined, level: () => undefined };
  const c = audioCtx();
  if (!c) return none;
  const vol = levelsOf(stored(MUTE_KEY), stored(MIX_KEY)).sfx * sfxGain() * volK;
  if (vol <= 0.001) return none;
  if (c.state !== 'running') void c.resume().catch(() => undefined);
  const len = c.sampleRate * 2;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < len; i++) d[i] = b = b * 0.985 + (Math.random() * 2 - 1) * 0.12; // brown-ish noise
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = cutoff;
  const gain = c.createGain();
  gain.gain.value = 0;
  // slow gusts: an LFO on the filter and the level
  const lfo = c.createOscillator();
  lfo.frequency.value = gust;
  const lfoG = c.createGain();
  lfoG.gain.value = 240;
  lfo.connect(lfoG).connect(lp.frequency);
  src.connect(lp).connect(gain).connect(masterBus(c));
  src.start();
  lfo.start();
  let k = 1;
  gain.gain.setTargetAtTime(vol, c.currentTime, 1.2);
  return {
    level(v: number) {
      k = v;
      gain.gain.setTargetAtTime(vol * k, c.currentTime, 0.4);
    },
    stop() {
      gain.gain.setTargetAtTime(0, c.currentTime, 0.3);
      window.setTimeout(() => {
        try {
          src.stop();
          lfo.stop();
        } catch {
          /* already stopped */
        }
        src.disconnect();
        lfo.disconnect();
        gain.disconnect();
      }, 1500);
      void k;
    },
  };
}

function startSurfNow(): Wind {
  const none = { stop: () => undefined, level: () => undefined };
  const c = audioCtx();
  if (!c) return none;
  const vol = levelsOf(stored(MUTE_KEY), stored(MIX_KEY)).sfx * sfxGain() * 0.08;
  if (vol <= 0.001) return none;
  if (c.state !== 'running') void c.resume().catch(() => undefined);
  const len = c.sampleRate * 3;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < len; i++) d[i] = b = b * 0.96 + (Math.random() * 2 - 1) * 0.2; // pink-brown noise: the hiss of foam
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 700;
  const swell = c.createGain();
  swell.gain.value = 0.55;
  const gain = c.createGain();
  gain.gain.value = 0;
  // the swells: a ~7 s wave on the level and the brightness, and a slower ~19 s one under it
  const lfoA = c.createOscillator(), lfoB = c.createOscillator();
  lfoA.frequency.value = 0.14;
  lfoB.frequency.value = 0.053;
  const aLevel = c.createGain(), bLevel = c.createGain(), aBright = c.createGain();
  aLevel.gain.value = 0.32;
  bLevel.gain.value = 0.13;
  aBright.gain.value = 380;
  lfoA.connect(aLevel).connect(swell.gain);
  lfoB.connect(bLevel).connect(swell.gain);
  lfoA.connect(aBright).connect(lp.frequency);
  src.connect(lp).connect(swell).connect(gain).connect(masterBus(c));
  src.start();
  lfoA.start();
  lfoB.start();
  gain.gain.setTargetAtTime(vol, c.currentTime, 1.5);
  return {
    level(v: number) {
      gain.gain.setTargetAtTime(vol * v, c.currentTime, 0.4);
    },
    stop() {
      gain.gain.setTargetAtTime(0, c.currentTime, 0.3);
      window.setTimeout(() => {
        try {
          src.stop();
          lfoA.stop();
          lfoB.stop();
        } catch {
          /* already stopped */
        }
        for (const n of [src, lfoA, lfoB, lp, swell, gain, aLevel, bLevel, aBright]) n.disconnect();
      }, 1500);
    },
  };
}
