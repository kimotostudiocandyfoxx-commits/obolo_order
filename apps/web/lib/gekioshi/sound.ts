import { audioCtx, isMicBusy, masterBus } from '@/lib/onboarding/audio';
import { levelsOf, MASTER_LEVEL, MIX_KEY, MUTE_KEY } from '@/lib/planetTemplate/sound';
import { sfxGain } from '@/lib/sfxVolume';

/**
 * 激推しモード sounds: procedural WebAudio, no files (design/spec/gekioshi.md). A soft pop per collect on a pentatonic ladder (the combo climbs it),
 * a short rising strain, the transform fanfare and the tired "kuta" drop. At most MAX_VOICES at once, pooled gain nodes, quiet, and always under the viewer's
 * own settings (the mute / mix / 効果音の音量, never while a mic take is open or before the first tap).
 */
export const MAX_VOICES = 4;
/** C major pentatonic, two octaves + one: the combo's pitch ladder (semitone offsets from C5) */
export const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24] as const;
export const ladderHz = (step: number): number => 523.25 * Math.pow(2, LADDER[Math.min(LADDER.length - 1, Math.max(0, step))] / 12);
/** how loud (0..1) a sound plays from the stored settings (pure) */
export function gekiGain(muted: string | null, mix: string | null, volume: number): number {
  return Math.max(0, 0.5 * levelsOf(muted, mix).sfx * volume * MASTER_LEVEL * 2.2);
}
const stored = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
let voices = 0;
let pool: { g: GainNode; free: boolean }[] = [];
let poolCtx: AudioContext | null = null;

function ready(): { c: AudioContext; k: number } | null {
  if (typeof window === 'undefined' || isMicBusy()) return null;
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (ua && !ua.hasBeenActive) return null;
  const k = gekiGain(stored(MUTE_KEY), stored(MIX_KEY), sfxGain());
  if (k <= 0.001 || voices >= MAX_VOICES) return null;
  const c = audioCtx();
  if (!c) return null;
  if (c.state !== 'running') void c.resume().catch(() => undefined);
  return { c, k };
}
function tone(c: AudioContext, k: number, o: { f0: number; f1?: number; dur: number; type?: OscillatorType; vol: number; delay?: number }) {
  if (poolCtx !== c) { pool = []; poolCtx = c; }
  let slot = pool.find((p) => p.free);
  if (!slot) {
    const g = c.createGain();
    g.connect(masterBus(c));
    pool.push((slot = { g, free: true }));
  }
  const s = slot;
  s.free = false;
  voices++;
  const t0 = c.currentTime + (o.delay ?? 0);
  const osc = c.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f0, t0);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t0 + o.dur * 0.8);
  s.g.gain.cancelScheduledValues(t0);
  s.g.gain.setValueAtTime(0.0001, t0);
  s.g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol * k), t0 + 0.012);
  s.g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(s.g);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.02);
  osc.onended = () => { osc.disconnect(); s.free = true; voices = Math.max(0, voices - 1); };
}
/** the soft pop of one collect: a short sine blip a pentatonic step higher per combo count, with a quiet octave sparkle above */
export function playPop(step: number) {
  const r = ready();
  if (!r) return;
  const f = ladderHz(step);
  tone(r.c, r.k, { f0: f * 0.94, f1: f, dur: 0.16, vol: 0.34 });
  if (voices < MAX_VOICES) tone(r.c, r.k, { f0: f * 2, dur: 0.1, vol: 0.08, delay: 0.015, type: 'triangle' });
}
/** the strain: a soft low wobble that rises while the hold builds (p 0..1) */
export function playStrain(p: number) {
  const r = ready();
  if (!r) return;
  tone(r.c, r.k, { f0: 180 + p * 120, f1: 210 + p * 160, dur: 0.22, vol: 0.12, type: 'triangle' });
}
/** the transform: a quick pentatonic run up */
export function playTransform() {
  const r = ready();
  if (!r) return;
  [0, 2, 4, 7].forEach((s, i) => voices < MAX_VOICES && tone(r.c, r.k, { f0: ladderHz(s) * 0.5, dur: 0.22, vol: 0.22, delay: i * 0.07 }));
}
/** the tired "kuta" at the end: a small sliding-down note */
export function playTired() {
  const r = ready();
  if (!r) return;
  tone(r.c, r.k, { f0: 520, f1: 260, dur: 0.38, vol: 0.2, type: 'triangle' });
}
