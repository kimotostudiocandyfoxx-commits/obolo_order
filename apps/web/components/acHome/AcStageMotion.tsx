'use client';

import { useEffect, useRef, useState } from 'react';
import type { AcStage } from '@/lib/acHome/stages';
import type { AcCover } from '@/lib/acHome/layout';

/**
 * Client 2026-12-12 (the homes that move — B: the whole background as a loop only, "the most gorgeous"): the painted
 * stage plays a seamless Seedance loop of itself (first frame = last frame, camera locked, calm ambient motion; every
 * frame warped back onto the painting, design/style-ac/motion/tools/align.py, so the things and the members stay where
 * their taps are). A planet keeps several loops; one is picked per visit so it never gets old. The painting is the
 * poster and the fallback: it shows first and the video fades in once it plays. Reduced motion: the painting still.
 * A tab out of view: paused (a phone's battery).
 */
export function AcStageMotion({ stage, cover }: { stage: AcStage; cover: AcCover | null; W?: number; H?: number }) {
  const loops = stage.motion!.loops;
  const video = useRef<HTMLVideoElement>(null);
  const [still, setStill] = useState(true);
  // picked after mount (the server and the first paint agree on the painting)
  const [pick, setPick] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const q = new URLSearchParams(window.location.search).get('acloop');
    // `?acloop=off`: the painting still; `?acloop=<n>`: that loop (the review of the patterns)
    const n = Number(q);
    setPick(q !== null && q !== '' && Number.isInteger(n) && n >= 0 && n < loops.length ? n : Math.floor(Math.random() * loops.length));
    const sync = () => setStill(rm.matches || q === 'off');
    sync();
    rm.addEventListener('change', sync);
    return () => rm.removeEventListener('change', sync);
  }, [loops.length]);
  // only playing while the page is in view
  useEffect(() => {
    const v = video.current;
    if (!v || still || pick === null) return;
    const go = () => {
      if (document.hidden) v.pause();
      else void v.play().catch(() => {});
    };
    go();
    document.addEventListener('visibilitychange', go);
    return () => document.removeEventListener('visibilitychange', go);
  }, [still, pick]);
  const pos = cover ? `${cover.f[0] * 100}% ${cover.f[1] * 100}%` : `${stage.focus[0] * 100}% 40%`;
  const loop = pick === null ? null : loops[pick];
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={stage.src} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ objectPosition: pos }} draggable={false} />
      {!still && loop && (
        <video
          key={loop.mp4}
          ref={video}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-700"
          style={{ objectPosition: pos, opacity: playing ? 1 : 0 }}
          poster={stage.src}
          muted
          loop
          playsInline
          autoPlay
          preload="metadata"
          aria-hidden
          onPlaying={() => setPlaying(true)}
          data-testid="ac-stage-loop"
          data-loop={pick ?? undefined}
        >
          {loop.webm && <source src={loop.webm} type="video/webm" />}
          <source src={loop.mp4} type="video/mp4" />
        </video>
      )}
    </>
  );
}
