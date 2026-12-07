/**
 * 効果音の音量 (client 2026-12-07: 「効果音はうるさいと感じる視聴者も多いので、ちょっとちっちゃめに」). One setting for
 * every sound effect in the app — the planets' effects bus (warp, end cards, taps, the race) and the cypher's horns,
 * crowds and scratches — stored per viewer in this browser. 小 is the default; 中 is the old level a little lowered;
 * オフ silences the effects (never the works, the beat or the voices).
 */
export type SfxVolume = 'small' | 'mid' | 'off';

export const SFX_VOLUME_KEY = 'obolo.sfxVolume';
export const SFX_VOLUMES: readonly SfxVolume[] = ['small', 'mid', 'off'];
export const SFX_VOLUME_LABEL: Record<SfxVolume, string> = { small: '小', mid: '中', off: 'オフ' };
/** gain on top of each effect's own level: 小 ≈ −9 dB, 中 ≈ −4.5 dB from the levels before this setting existed */
export const SFX_VOLUME_GAIN: Record<SfxVolume, number> = { small: 0.35, mid: 0.6, off: 0 };
export const SFX_VOLUME_DEFAULT: SfxVolume = 'small';
const EVENT = 'obolo:sfx-volume';

export function sfxVolumeOf(stored: string | null | undefined): SfxVolume {
  return (SFX_VOLUMES as readonly string[]).includes(stored ?? '') ? (stored as SfxVolume) : SFX_VOLUME_DEFAULT;
}

export function getSfxVolume(): SfxVolume {
  try {
    return sfxVolumeOf(typeof localStorage === 'undefined' ? null : localStorage.getItem(SFX_VOLUME_KEY));
  } catch {
    return memo ?? SFX_VOLUME_DEFAULT;
  }
}

export function sfxGain(): number {
  return SFX_VOLUME_GAIN[getSfxVolume()];
}

export function setSfxVolume(v: SfxVolume): void {
  try {
    localStorage.setItem(SFX_VOLUME_KEY, v);
  } catch {
    // private window / blocked storage: the setting lasts for this page only
    memo = v;
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENT, { detail: v }));
}
let memo: SfxVolume | null = null;

/** the next step when the setting is tapped (小 → 中 → オフ → 小) */
export function nextSfxVolume(v: SfxVolume): SfxVolume {
  return SFX_VOLUMES[(SFX_VOLUMES.indexOf(v) + 1) % SFX_VOLUMES.length];
}

/** be told when the setting changes (in this tab); returns the unsubscribe */
export function onSfxVolume(fn: (v: SfxVolume) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const h = (e: Event) => fn(((e as CustomEvent).detail as SfxVolume) ?? memo ?? getSfxVolume());
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}
