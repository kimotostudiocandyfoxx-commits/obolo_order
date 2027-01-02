'use client';
import { useEffect, useRef, useState } from 'react';
import type { MarsFilm } from '@/lib/marsplay/types';

/** one film: the still picture at once, the video over it as soon as it plays (mp4, or the webm beside it). When the video cannot play the still stays and `onFail` is told */
export function Film({ film, playing, muted, loopSec, onTime, onEnd, onFail, style }: { film: MarsFilm; playing: boolean; muted: boolean; /** a taste: starts again after this many seconds */ loopSec?: number; onTime?: (t: number, d: number) => void; onEnd?: () => void; onFail?: () => void; style?: React.CSSProperties }) {
  const ref = useRef<HTMLVideoElement>(null); const [on, setOn] = useState(false);
  useEffect(() => { setOn(false); }, [film.id]);
  useEffect(() => { const v = ref.current; if (!v) return; if (playing) void v.play().catch(() => { if (!v.muted) { v.muted = true; void v.play().catch(() => undefined); } }); else v.pause(); }, [playing, film.id]);
  return (
    <div style={{ position: 'relative', overflow: 'hidden', background: '#f3dcd9', ...style }}>
      <img src={film.poster} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
      <video key={film.id} ref={ref} muted={muted} playsInline preload="auto" onPlaying={() => setOn(true)} onEnded={() => { if (loopSec && ref.current) { ref.current.currentTime = 0; void ref.current.play().catch(() => undefined); } else onEnd?.(); }} onTimeUpdate={() => { const v = ref.current; if (!v) return; if (loopSec && v.currentTime > loopSec) v.currentTime = 0; onTime?.(v.currentTime, v.duration || film.seconds); }} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: on ? 1 : 0, clipPath: 'inset(0 round 2px)', /* without a clip Chromium's software compositor culls the (upside-down) WebGL canvas behind an opaque video in the wrong place: a flat rectangle above the film */ transition: 'opacity .25s' }}>
        <source src={film.src} type="video/mp4" /><source src={film.src.replace(/\.mp4$/, '.webm')} type="video/webm" onError={onFail} />
      </video>
    </div>
  );
}
