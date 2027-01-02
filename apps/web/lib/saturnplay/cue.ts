// Saturn cue sounds (polish 2027-01-02): tiny WebAudio synth, no asset files. Soft sine / triangle notes with a quick attack and a long release (bells, a gentle whoosh, a soft landing thump). Silent in the test harness and when muted; the context is created lazily on the first cue (a user gesture always precedes: a tap on the take-off button / a landing after a tap).
export type CueKind = 'takeoff' | 'land' | 'pick';
/** the notes of a cue: [frequency Hz, start s, length s, gain, 'sine' | 'triangle', glide-to Hz | 0] */
export const CUES: Record<CueKind, readonly [number, number, number, number, OscillatorType, number][]> = {
  takeoff: [[392, 0, 0.5, 0.09, 'triangle', 0], [523.25, 0.12, 0.6, 0.08, 'sine', 0], [659.25, 0.26, 0.9, 0.07, 'sine', 0], [220, 0, 1.2, 0.05, 'sine', 660]],
  land: [[659.25, 0, 0.5, 0.07, 'sine', 0], [523.25, 0.14, 0.6, 0.07, 'sine', 0], [392, 0.3, 1.0, 0.08, 'triangle', 0], [110, 0.9, 0.35, 0.1, 'sine', 70]],
  pick: [[880, 0, 0.25, 0.06, 'sine', 0], [1318.5, 0.07, 0.5, 0.05, 'sine', 0]],
};
export const cueLength = (k: CueKind): number => Math.max(...CUES[k].map((n) => n[1] + n[2]));
let ctx: AudioContext | null = null;
export function cue(kind: CueKind, vol = 1): void {
  if (typeof window === 'undefined') return; const w = window as unknown as { __saturnMute?: boolean; __saturn?: unknown; AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  if (w.__saturnMute || new URLSearchParams(window.location.search).has('manual')) return; /* the manual clock (tests / stills) is silent */
  try {
    const AC = w.AudioContext ?? w.webkitAudioContext; if (!AC) return; ctx ??= new AC(); if (ctx.state === 'suspended') void ctx.resume(); const t0 = ctx.currentTime + 0.02;
    for (const [f, s, len, g, type, glide] of CUES[kind]) { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0 + s); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t0 + s + len); a.gain.setValueAtTime(0.0001, t0 + s); a.gain.exponentialRampToValueAtTime(g * vol, t0 + s + 0.02); a.gain.exponentialRampToValueAtTime(0.0001, t0 + s + len); o.connect(a).connect(ctx.destination); o.start(t0 + s); o.stop(t0 + s + len + 0.05); }
  } catch { /* no audio: stay silent */ }
}
