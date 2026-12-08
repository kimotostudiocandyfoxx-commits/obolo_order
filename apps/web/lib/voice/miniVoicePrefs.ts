'use client';

import { MINI_ANIMALS, MINI_PITCHES, miniPitchOf, miniSeedOf, type MiniAnimal, type MiniPitch, type MiniVoiceSpec } from '@obolo/shared';
import { useEffect, useState } from 'react';

/**
 * Your own mini voice (client 2026-12-09): the animal and the pitch step you chose (ひくめ / ふつう / たかめ — never a
 * gender label), kept on this phone. Unset: the animal from your profile look when it has one (else one picked from
 * you), the step from your own voice once it was measured (else ふつう). The seed is your id: the same quirk on every
 * phone. Each message carries the spec, so the others hear what you chose.
 */
const KEY = 'obolo.miniVoice';
export const MINI_PREFS_CHANGED = 'obolo:mini-voice';
export type MiniPrefs = { animal?: MiniAnimal; pitch?: MiniPitch; measuredHz?: number };

/** the profile look's animal (shared lookGachaV3 LOOK_ANIMALS ids) → its mini voice */
const FROM_LOOK: Record<string, MiniAnimal> = { cat: 'neko', rabbit: 'usagi', fox: 'kitsune', dog: 'inu', bear: 'kuma', wolf: 'ookami', panda: 'panda', squirrel: 'risu' };
export const miniAnimalOfLook = (id: string | null | undefined): MiniAnimal | undefined => (id ? FROM_LOOK[id] : undefined);

export function readMiniPrefs(): MiniPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as MiniPrefs;
    return {
      ...((MINI_ANIMALS as readonly string[]).includes(raw.animal ?? '') ? { animal: raw.animal } : {}),
      ...((MINI_PITCHES as readonly string[]).includes(raw.pitch ?? '') ? { pitch: raw.pitch } : {}),
      ...(typeof raw.measuredHz === 'number' && raw.measuredHz > 50 && raw.measuredHz < 600 ? { measuredHz: raw.measuredHz } : {}),
    };
  } catch {
    return {};
  }
}
export function saveMiniPrefs(p: Partial<MiniPrefs>) {
  const next = { ...readMiniPrefs(), ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode: this visit only */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(MINI_PREFS_CHANGED, { detail: next }));
}

/** your spec now */
export function miniSpecOf(meId: string, prefs: MiniPrefs, lookAnimal?: string | null): MiniVoiceSpec {
  const seed = miniSeedOf(meId || 'me');
  return {
    animal: prefs.animal ?? miniAnimalOfLook(lookAnimal) ?? MINI_ANIMALS[seed % MINI_ANIMALS.length],
    pitch: prefs.pitch ?? miniPitchOf(prefs.measuredHz),
    seed,
  };
}

export function useMiniPrefs(): MiniPrefs {
  const [p, setP] = useState<MiniPrefs>({});
  useEffect(() => {
    setP(readMiniPrefs());
    const on = () => setP(readMiniPrefs());
    window.addEventListener(MINI_PREFS_CHANGED, on);
    return () => window.removeEventListener(MINI_PREFS_CHANGED, on);
  }, []);
  return p;
}

/**
 * The pitch of a stretch of your own voice: the median F0 of its voiced frames (autocorrelation, 70–500 Hz). Pure (the
 * samples in); null when too little of it was voiced. Measured on the phone; nothing is uploaded.
 */
export function medianF0(samples: Float32Array, sr: number): number | null {
  const frame = Math.floor(sr * 0.04);
  const hop = Math.floor(frame / 2);
  const minLag = Math.floor(sr / 500);
  const maxLag = Math.floor(sr / 70);
  const found: number[] = [];
  for (let s = 0; s + frame + maxLag < samples.length; s += hop) {
    let energy = 0;
    for (let i = 0; i < frame; i++) energy += samples[s + i] * samples[s + i];
    if (energy / frame < 1e-4) continue;
    const cs = new Float64Array(maxLag + 1);
    let best = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let c = 0;
      for (let i = 0; i < frame; i++) c += samples[s + i] * samples[s + i + lag];
      cs[lag] = c;
      if (c > best) best = c;
    }
    // the shortest period near the best (two periods correlate as well: never an octave too low)
    let bestLag = 0;
    for (let lag = minLag + 1; lag < maxLag; lag++) {
      if (cs[lag] >= 0.9 * best && cs[lag] >= cs[lag - 1] && cs[lag] >= cs[lag + 1]) {
        bestLag = lag;
        break;
      }
    }
    best = bestLag ? cs[bestLag] : 0;
    // a clear period only (voiced, not noise)
    if (bestLag && best / energy > 0.55) found.push(sr / bestLag);
  }
  if (found.length < 8) return null;
  found.sort((a, b) => a - b);
  return found[Math.floor(found.length / 2)];
}

/** records `ms` of your voice (only here, in memory) and returns its median pitch; null when it cannot */
export async function measureMyPitch(ms = 3000): Promise<number | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    src.connect(an);
    const chunks: Float32Array[] = [];
    const buf = new Float32Array(an.fftSize);
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      await new Promise((r) => setTimeout(r, (an.fftSize / ctx.sampleRate) * 1000));
      an.getFloatTimeDomainData(buf);
      chunks.push(buf.slice());
    }
    const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
    let o = 0;
    for (const c of chunks) all.set(c, (o += c.length) - c.length);
    return medianF0(all, ctx.sampleRate);
  } finally {
    for (const t of stream.getTracks()) t.stop();
    void ctx.close().catch(() => undefined);
  }
}
