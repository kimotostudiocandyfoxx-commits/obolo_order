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

export function startWind(): { stop: () => void; level: (k: number) => void } {
  const none = { stop: () => undefined, level: () => undefined };
  if (typeof window === 'undefined') return none;
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (ua && !ua.hasBeenActive) return none;
  const c = audioCtx();
  if (!c) return none;
  const vol = levelsOf(stored(MUTE_KEY), stored(MIX_KEY)).sfx * sfxGain() * 0.09;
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
  lp.frequency.value = 520;
  const gain = c.createGain();
  gain.gain.value = 0;
  // slow gusts: an LFO on the filter and the level
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.09;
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
