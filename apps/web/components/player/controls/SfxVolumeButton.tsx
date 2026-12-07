'use client';

import { useEffect, useState } from 'react';
import { getSfxVolume, nextSfxVolume, onSfxVolume, setSfxVolume, SFX_VOLUME_LABEL, type SfxVolume } from '@/lib/sfxVolume';

/**
 * 効果音の音量 (client 2026-12-07): one small round button that steps 小 → 中 → オフ. The choice is kept for this viewer
 * (lib/sfxVolume) and is the same everywhere in the app.
 */
export function SfxVolumeButton({ className = '' }: { className?: string }) {
  const [v, setV] = useState<SfxVolume>('small');
  useEffect(() => {
    setV(getSfxVolume());
    return onSfxVolume(setV);
  }, []);
  const label = SFX_VOLUME_LABEL[v];
  return (
    <button
      type="button"
      onClick={() => setSfxVolume(nextSfxVolume(v))}
      aria-label={`効果音の音量: ${label}（タップで切りかえ）`}
      title={`効果音: ${label}`}
      className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full border border-white/20 bg-black/40 px-2.5 text-[11px] font-bold backdrop-blur ${className}`}
      data-testid="sfx-volume"
    >
      <SpeakerGlyph level={v} />
      <span>{label}</span>
    </button>
  );
}

function SpeakerGlyph({ level }: { level: SfxVolume }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none" />
      {level === 'off' ? (
        <path d="M16 9l5 6M21 9l-5 6" />
      ) : (
        <>
          <path d="M16.5 9.5a3.5 3.5 0 0 1 0 5" />
          {level === 'mid' && <path d="M19 7a7 7 0 0 1 0 10" />}
        </>
      )}
    </svg>
  );
}
