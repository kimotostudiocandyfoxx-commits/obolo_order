'use client';
import { useEffect, useState } from 'react';
import { SFX_VOLUME_LABEL, getSfxVolume, nextSfxVolume, onSfxVolume, setSfxVolume, type SfxVolume } from '@/lib/sfxVolume';

/** the app-wide 効果音の音量 (小 / 中 / オフ, lib/sfxVolume) in this planet's button style */
export function VolumeButton({ style }: { style: React.CSSProperties }) {
  const [v, setV] = useState<SfxVolume>('small'); useEffect(() => { setV(getSfxVolume()); return onSfxVolume(setV); }, []);
  return <button data-ui data-testid="volume" style={style} aria-label={`効果音の音量: ${SFX_VOLUME_LABEL[v]}（タップで切りかえ）`} onClick={() => setSfxVolume(nextSfxVolume(v))}>おと {SFX_VOLUME_LABEL[v]}</button>;
}
