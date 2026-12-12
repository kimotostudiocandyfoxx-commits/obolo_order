'use client';

import { useEffect, useRef, useState } from 'react';
import type { AcStage } from '@/lib/acHome/stages';
import { onScreen, type AcCover } from '@/lib/acHome/layout';

/**
 * Client 2026-12-12 (the homes that move): a painted stage as an ambient loop — the painting without its hero object
 * (the plate, also the video's poster and its fallback) playing a seamless Seedance loop of itself (first frame = last
 * frame, camera locked), and the hero object (Uranus's big balloon, Pluto's flying book) cut out on its own layer above
 * it, moving slowly so it feels three-dimensional: a bob, a slow sway, a breath of scale and a turn in depth, its light
 * sliding over it. The plate and the hero sit exactly where the painting has them (fractions of the picture), so every
 * tap target (the things, the members) stays where it was. Reduced motion or a tab out of view: the plate still and the
 * hero at rest.
 */
export function AcStageMotion({ stage, cover, W, H }: { stage: AcStage; cover: AcCover | null; W: number; H: number }) {
  const m = stage.motion!;
  const video = useRef<HTMLVideoElement>(null);
  const [still, setStill] = useState(true);
  useEffect(() => {
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)');
    // `?acloop=off`: the still plate with only the hero moving (the comparison in design/style-ac/motion)
    const off = new URLSearchParams(window.location.search).get('acloop') === 'off';
    const sync = () => setStill(rm.matches || off);
    sync();
    rm.addEventListener('change', sync);
    return () => rm.removeEventListener('change', sync);
  }, []);
  // only playing while the page is in view (a phone's battery)
  useEffect(() => {
    const v = video.current;
    if (!v || still) return;
    const go = () => {
      if (document.hidden) v.pause();
      else void v.play().catch(() => {});
    };
    go();
    document.addEventListener('visibilitychange', go);
    return () => document.removeEventListener('visibilitychange', go);
  }, [still]);
  const pos = cover ? `${cover.f[0] * 100}% ${cover.f[1] * 100}%` : `${stage.focus[0] * 100}% 40%`;
  const hero = m.hero;
  const [x0, y0] = cover ? onScreen(cover, stage, [hero.box.x, hero.box.y]) : [0, 0];
  const [x1, y1] = cover ? onScreen(cover, stage, [hero.box.x + hero.box.w, hero.box.y + hero.box.h]) : [0, 0];
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={m.plate} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" style={{ objectPosition: pos }} draggable={false} />
      {!still && (
        <video
          ref={video}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: pos }}
          poster={m.plate}
          muted
          loop
          playsInline
          autoPlay
          preload="metadata"
          aria-hidden
          data-testid="ac-stage-loop"
        >
          {m.webm && <source src={m.webm} type="video/webm" />}
          <source src={m.loop} type="video/mp4" />
        </video>
      )}
      {cover && W > 0 && H > 0 && (
        <span
          className="pointer-events-none absolute block"
          style={{ left: x0, top: y0, width: x1 - x0, height: y1 - y0, perspective: `${Math.round((x1 - x0) * 3)}px` }}
          data-testid="ac-stage-hero"
        >
          <span className={`ac-hero-${hero.motion} absolute inset-0 block`} style={{ transformOrigin: hero.motion === 'balloon' ? '50% 0%' : '50% 60%' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={hero.src} alt="" draggable={false} className="absolute inset-0 h-full w-full" style={{ objectFit: 'fill', filter: 'drop-shadow(0 10px 18px rgba(10,14,40,.28))' }} />
            {/* the light sliding over it as it turns */}
            <span
              className="ac-hero-sheen absolute inset-0 block"
              style={{ WebkitMaskImage: `url(${hero.src})`, maskImage: `url(${hero.src})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%', background: 'linear-gradient(105deg, transparent 35%, rgba(255,246,225,.32) 50%, transparent 65%)', backgroundSize: '260% 100%', mixBlendMode: 'screen' }}
            />
          </span>
        </span>
      )}
    </>
  );
}

/** the hero's slow moves (kept with the scene's own CSS; reduced motion: none) */
export const AC_HERO_CSS = `
@keyframes ac-hero-balloon{0%{transform:translate3d(0,0,0) rotateZ(-1.1deg) rotateY(-5deg) scale(1)}25%{transform:translate3d(.6%,-1.6%,0) rotateZ(.2deg) rotateY(0deg) scale(1.012)}50%{transform:translate3d(1.2%,-2.4%,0) rotateZ(1.2deg) rotateY(5deg) scale(1.022)}75%{transform:translate3d(.5%,-1.1%,0) rotateZ(.3deg) rotateY(1deg) scale(1.01)}100%{transform:translate3d(0,0,0) rotateZ(-1.1deg) rotateY(-5deg) scale(1)}}
@keyframes ac-hero-book{0%{transform:translate3d(0,0,0) rotateX(6deg) rotateZ(-.8deg) scale(1)}33%{transform:translate3d(-.6%,-1.8%,0) rotateX(-2deg) rotateZ(.4deg) scale(1.018)}66%{transform:translate3d(.7%,-.9%,0) rotateX(3deg) rotateZ(1deg) scale(1.01)}100%{transform:translate3d(0,0,0) rotateX(6deg) rotateZ(-.8deg) scale(1)}}
@keyframes ac-hero-sheen{0%{background-position:120% 0}100%{background-position:-120% 0}}
.ac-hero-balloon{animation:ac-hero-balloon 11s ease-in-out infinite;will-change:transform;transform-style:preserve-3d}
.ac-hero-book{animation:ac-hero-book 9s ease-in-out infinite;will-change:transform;transform-style:preserve-3d}
.ac-hero-sheen{animation:ac-hero-sheen 9s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){.ac-hero-balloon,.ac-hero-book,.ac-hero-sheen{animation:none}}
`;
