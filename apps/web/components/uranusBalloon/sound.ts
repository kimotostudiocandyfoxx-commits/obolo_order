import { armPlanetSound, playSample, playSfx, sfxOut } from '@/lib/planetTemplate/sfx';
import { CUES, type Cue } from '@/lib/uranusBalloon/cues';

/**
 * My Uranus on the planets' own effects bus: silent before the first tap, under 声を消す, at the viewer's 効果音の音量, and in manual QA mode. `wind` is a soft breath of filtered noise made in code (no file) that follows the speed.
 */
export type UranusSound = { cue(c: Cue): void; wind(k: number): void; stop(): void; /** QA: how often each cue was asked for */ log: Partial<Record<Cue, number>> };
export function openSound(silent: boolean): UranusSound {
  const disarm = silent ? () => undefined : armPlanetSound(); const log: Partial<Record<Cue, number>> = {}; let w: { src: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode; c: AudioContext } | null = null, tried = 0;
  const bed = () => { const o = sfxOut(); if (!o) return null; const n = o.c.sampleRate * 2, b = o.c.createBuffer(1, n, o.c.sampleRate), d = b.getChannelData(0); let y = 0; for (let i = 0; i < n; i++) { y = y * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = y * 6; } for (let i = 0; i < 2000; i++) { const k = i / 2000; d[i] = d[i] * k + d[n - 2000 + i] * (1 - k); } const src = o.c.createBufferSource(); src.buffer = b; src.loop = true; src.loopEnd = (n - 2000) / o.c.sampleRate; const f = o.c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6; const g = o.c.createGain(); g.gain.value = 0; src.connect(f).connect(g).connect(o.bus); src.start(); return { src, f, g, c: o.c }; };
  return {
    log, cue(c) { log[c] = (log[c] ?? 0) + 1; if (silent) return; const q = CUES[c]; if ('sfx' in q) playSfx(q.sfx, true); else playSample(q.sample, q.level); },
    wind(k) { if (silent) return; if (!w) { if (k < 0.05 || performance.now() - tried < 1000) return; tried = performance.now(); try { w = bed(); } catch { w = null; } if (!w) return; } const t = w.c.currentTime; w.g.gain.setTargetAtTime(0.16 * k, t, 0.35); w.f.frequency.setTargetAtTime(320 + 380 * k, t, 0.5); },
    stop() { if (w) { const x = w; w = null; try { x.g.gain.setTargetAtTime(0, x.c.currentTime, 0.15); x.src.stop(x.c.currentTime + 0.8); } catch { /* already stopped */ } } disarm(); },
  };
}
