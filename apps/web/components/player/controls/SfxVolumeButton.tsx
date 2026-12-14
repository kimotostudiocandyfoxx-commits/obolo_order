'use client';

import { useEffect, useState } from 'react';
import { InkIconButton } from '@/components/brushui';
import { PLAIN_FACE } from '@/lib/brushui/tokens';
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
  // stage 1 of the polish (client 2026-12-14, C1): an ink blot of the kit, the level written small under the speaker
  return (
    <InkIconButton
      label={`効果音の音量: ${label}（タップで切りかえ）`}
      size={46}
      onClick={() => setSfxVolume(nextSfxVolume(v))}
      className={className}
      data-testid="sfx-volume"
    >
      <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1, gap: 1 }}>
        <SpeakerGlyph level={v} />
        <span style={{ fontSize: 'calc(9px * var(--bu, 1))', fontWeight: 700, fontFamily: PLAIN_FACE }}>{label}</span>
      </span>
    </InkIconButton>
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
