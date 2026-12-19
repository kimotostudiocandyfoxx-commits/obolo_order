'use client';

import { useEffect, useState } from 'react';
import { songLine, songsOn } from '@/lib/planet/songPlayer';
import { planetTheme } from '@/lib/planet/current';
import { titleFamily, titleWeight } from './fonts';

/**
 * One lyric line under the front record while its whole song plays (song planets' rooms, owner 12/19). Painted-word look: the title face,
 * cream fill with a warm-brown outline (paint-order stroke, no glow), ONE line that shrinks to fit (never cut), fades between lines.
 * Nothing at all on a planet without songs, or while no whole song plays.
 */
export function SongLyric({ cx, top, maxW }: { cx: number; top: number; maxW: number }) {
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    if (!songsOn()) return;
    const id = window.setInterval(() => setLine((p) => { const l = songLine(); return l === p ? p : l; }), 200);
    return () => window.clearInterval(id);
  }, []);
  const [shown, setShown] = useState('');
  useEffect(() => { if (line) setShown(line); }, [line]);
  if (line === null) return null;
  const n = Math.max(4, [...shown].length);
  const fs = Math.max(11, Math.min(17, (maxW / n) * 0.95));
  const th = planetTheme();
  return (
    <div
      data-testid="song-lyric"
      style={{ position: 'absolute', left: cx, top, translate: '-50% 0', maxWidth: maxW, whiteSpace: 'nowrap', pointerEvents: 'none', textAlign: 'center', font: `${titleWeight(th)} ${fs}px ${titleFamily(th)}`, color: '#fff7e6', WebkitTextStroke: `${Math.max(2, fs * 0.16)}px #6b4423`, paintOrder: 'stroke fill', opacity: line ? 1 : 0, transition: 'opacity .35s', letterSpacing: '0.02em' }}
    >
      {shown}
    </div>
  );
}
