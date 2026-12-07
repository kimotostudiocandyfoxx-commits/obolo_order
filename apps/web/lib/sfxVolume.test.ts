import { describe, expect, it } from 'vitest';
import { levelVoice, VOICE_PEAK_MAX, VOICE_RMS_DB } from './player/cypher/fx';
import { CYPHER_MODES } from './player/cypher/modes';
import { nextSfxVolume, SFX_VOLUME_DEFAULT, SFX_VOLUME_GAIN, sfxVolumeOf } from './sfxVolume';

describe('client 2026-12-07: 効果音の音量 and the cypher mix', () => {
  it('effects are quieter by default (小 ≈ −9 dB), 中 a little louder, オフ silent; unknown stored values fall back to 小', () => {
    expect(SFX_VOLUME_DEFAULT).toBe('small');
    expect(20 * Math.log10(SFX_VOLUME_GAIN.small)).toBeLessThan(-8);
    expect(SFX_VOLUME_GAIN.mid).toBeGreaterThan(SFX_VOLUME_GAIN.small);
    expect(SFX_VOLUME_GAIN.mid).toBeLessThan(1);
    expect(SFX_VOLUME_GAIN.off).toBe(0);
    expect(sfxVolumeOf('nonsense')).toBe('small');
    expect(sfxVolumeOf(null)).toBe('small');
    expect(sfxVolumeOf('off')).toBe('off');
    expect([nextSfxVolume('small'), nextSfxVolume('mid'), nextSfxVolume('off')]).toEqual(['mid', 'off', 'small']);
  });

  it('every voice is set to the same loudness with headroom, never to full-scale peaks', () => {
    const sr = 44100;
    const make = (amp: number) => {
      const L = new Float32Array(sr);
      for (let k = 0; k < sr; k++) L[k] = amp * Math.sin((2 * Math.PI * 220 * k) / sr) * (k % 8820 < 6000 ? 1 : 0);
      return [L, L.slice()] as const;
    };
    for (const amp of [0.05, 0.9]) {
      const [L, R] = make(amp);
      levelVoice(L, R, sr);
      let peak = 0;
      let e = 0;
      let n = 0;
      for (let k = 0; k < sr; k++) {
        peak = Math.max(peak, Math.abs(L[k]));
        if (Math.abs(L[k]) > 1e-4) (e += L[k] * L[k]), n++;
      }
      expect(peak).toBeLessThanOrEqual(VOICE_PEAK_MAX + 1e-6);
      expect(Math.abs(10 * Math.log10(e / n) - VOICE_RMS_DB)).toBeLessThan(1.5);
    }
  });

  it('the beat only dips a little under a voice (no pumping) and stays near its own level', () => {
    for (const m of CYPHER_MODES) {
      expect(m.duckDb).toBeGreaterThanOrEqual(-3);
      expect(m.beat.gainDb).toBeGreaterThanOrEqual(-4);
      expect(m.speed).toBeLessThanOrEqual(1.15);
    }
  });
});
