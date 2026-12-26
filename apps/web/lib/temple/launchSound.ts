import { audioCtx, isMicBusy, masterBus } from '@/lib/onboarding/audio';
import { levelsOf, MASTER_LEVEL, MIX_KEY, MUTE_KEY } from '@/lib/planetTemplate/sound';
import { sfxGain } from '@/lib/sfxVolume';

/**
 * The hall launch's sounds (components/temple/hallLaunch.ts drives them from the timeline's events). The Moon's launch has no sound of its own, so nothing is reused but the app's audio bus: all
 * of it is synthesised here with Web Audio (no files): a low rumble that swells under the rocket, a rising whoosh at the ignition, a glass break at the burst (a dry crack, a noise shatter and a
 * handful of high pings). Always under the viewer's own settings, like the brush UI kit's sounds (lib/brushui/sound.ts): 効果音の音量 (オフ = silence), the talk's 声を消す and the story mixer's
 * 効果音 level; never before the visitor's first tap and never while a mic take is open. Reduced motion plays only a short soft whoosh (the cross-fade's) and no rumble or glass.
 * Every sound goes through one master gain per launch, so `stop()` (unmount, tab hidden, abort) fades everything out in 80 ms.
 */
/** this sound's level (the effects bus is loudness-matched at about 0.6 for a mid effect; a launch is a big moment but the 小 setting still applies) */
export const LAUNCH_LEVEL = 0.8;
export function launchGain(muted: string | null, mix: string | null, volume: number): number {
  return Math.max(0, LAUNCH_LEVEL * levelsOf(muted, mix).sfx * volume * MASTER_LEVEL);
}
const stored = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const tapped = (): boolean => { const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation; return ua ? ua.hasBeenActive : true; };

export type LaunchSound = { start: () => void; ignite: () => void; touch: () => void; burst: () => void; stop: () => void };
const NONE: LaunchSound = { start() {}, ignite() {}, touch() {}, burst() {}, stop() {} };
export function createLaunchSound(reduced: boolean): LaunchSound {
  if (typeof window === 'undefined' || !tapped() || isMicBusy()) return NONE;
  const g0 = launchGain(stored(MUTE_KEY), stored(MIX_KEY), sfxGain());
  if (g0 <= 0.001) return NONE;
  const c = audioCtx();
  if (!c) return NONE;
  if (c.state !== 'running') void c.resume().catch(() => undefined);
  const master = c.createGain(); master.gain.value = g0; master.connect(masterBus(c));
  const live: AudioNode[] = [master];
  let stopped = false;
  const noiseBuf = (() => { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); let s = 1; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; } return b; })();
  const noise = (type: BiquadFilterType, f0: number, f1: number, q: number, t0: number, dur: number, peak: number, attack: number) => {
    const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(master); src.start(t0, 0); src.stop(t0 + dur + 0.05); live.push(src, f, g);
  };
  const ping = (freq: number, t0: number, dur: number, peak: number) => {
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(master); o.start(t0); o.stop(t0 + dur + 0.02); live.push(o, g);
  };
  return {
    // the anticipation: a low rumble that swells (about 1.6 s) and carries on under the climb
    start: () => { if (stopped) return; const t = c.currentTime; if (reduced) { noise('bandpass', 500, 1800, 1.2, t, 0.7, 0.18, 0.25); return; } noise('lowpass', 90, 260, 0.9, t, 5.5, 0.5, 1.5); },
    // the ignition: the rising whoosh
    ignite: () => { if (stopped || reduced) return; const t = c.currentTime; noise('bandpass', 300, 3200, 0.8, t, 1.8, 0.4, 0.5); noise('lowpass', 200, 700, 0.7, t, 3.5, 0.45, 0.4); },
    // the tip meets the glass: a dry crack
    touch: () => { if (stopped || reduced) return; const t = c.currentTime; noise('highpass', 2600, 4200, 1, t, 0.12, 0.55, 0.004); ping(3100, t, 0.1, 0.12); },
    // the burst: the shatter, a spray of pings
    burst: () => {
      if (stopped || reduced) return; const t = c.currentTime;
      noise('highpass', 3600, 2200, 0.7, t, 1.0, 0.6, 0.006); noise('bandpass', 1400, 600, 0.8, t, 0.5, 0.35, 0.005);
      let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      for (let i = 0; i < 16; i++) ping(2200 + rnd() * 5200, t + 0.015 + rnd() * 0.65, 0.08 + rnd() * 0.32, 0.05 + rnd() * 0.07);
    },
    stop: () => { if (stopped) return; stopped = true; const t = c.currentTime; try { master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + 0.08); } catch { /* */ } window.setTimeout(() => { for (const n of live) { try { (n as AudioScheduledSourceNode).stop?.(); } catch { /* */ } try { n.disconnect(); } catch { /* */ } } }, 160); },
  };
}
