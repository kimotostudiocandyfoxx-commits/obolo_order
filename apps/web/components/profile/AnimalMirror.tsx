'use client';

import { useEffect, useRef, useState } from 'react';
import { EarsShape } from './Glasses';
import { Carousel } from './Carousel';
import type { EarId } from '@/lib/profile/ears';

/**
 * Two ways to show the animal on the MIRROR (lab flag ?animalstage=holo|mirrors, owner compare 2026-12-22). In both the member's photo stays in the glass.
 *  holo:    the cloud mirror stays fixed; the EARS are drawn as a hologram (pastel tint, scan lines, a little transparency); on a swipe the old ears dissolve with a flicker
 *           and a tiny sparkle while the new ones materialise (~320 ms; reduced motion = a plain crossfade).
 *  mirrors: a whole pre-made mirror per animal (ears + tint in the art, public/lab/profile/mirror-ears/<id>.webp; cloud1 until a file exists); swiping swaps the mirror
 *           (slide / scale, a brief shimmer; reduced motion = crossfade).
 * Plain props only (the Stage rule): animal, photo url, size.
 */
const CLOUD = '/lab/profile/mirror-cloud1.webp';
export const GLASS_CLOUD = { cx: 0.4995, cy: 0.4897, d: 0.534 };
/** the 8 ear mirrors (art agent: glass centre x=512, y=620, radius 225 of 1024) */
export const GLASS_EARS = { cx: 512 / 1024, cy: 620 / 1024, d: 450 / 1024 };

export const MIRROR_CSS = `
@keyframes hin{0%{opacity:0;transform:translateY(7px) scale(.96)}30%{opacity:.9}42%{opacity:.35}60%{opacity:.88}100%{opacity:.82;transform:none}}
@keyframes hout{0%{opacity:.82}25%{opacity:.25}40%{opacity:.7}100%{opacity:0;transform:translateY(-6px)}}
@keyframes hspark{0%{opacity:0;transform:scale(.2) rotate(0)}40%{opacity:1;transform:scale(1) rotate(30deg)}100%{opacity:0;transform:scale(.3) rotate(70deg)}}
@keyframes mirin{0%{opacity:0;transform:translateX(34px) scale(.86)}100%{opacity:1;transform:none}}
@keyframes mirout{0%{opacity:1}100%{opacity:0;transform:translateX(-34px) scale(.9)}}
@keyframes shimmer{0%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
@keyframes cloudout{0%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.06)}}
@keyframes earin{0%{opacity:0;transform:scale(.94)}100%{opacity:1;transform:none}}
@keyframes fadein{from{opacity:0}to{opacity:1}}@keyframes fadeout{from{opacity:1}to{opacity:0}}
.hin{animation:hin .34s steps(1,end) both;animation-timing-function:ease-out}.hout{animation:hout .3s ease-in both}
.cloudout{animation:cloudout .42s ease-out both;pointer-events:none}.earin{animation:earin .42s ease-out both}
.hspark{animation:hspark .34s ease-out both}.mirin{animation:mirin .34s cubic-bezier(.3,.9,.3,1) both}.mirout{animation:mirout .3s ease-in both}.shim{animation:shimmer .38s ease-out both}
@media (prefers-reduced-motion:reduce){.cloudout{animation:fadeout .2s linear both}.earin{animation:fadein .2s linear both}.hin,.mirin{animation:fadein .2s linear both}.hout,.mirout{animation:fadeout .2s linear both}.hspark,.shim{display:none}}
`;

function usePrev<T>(v: T, ms: number): { cur: T; prev: T | null; tick: number } {
  const [st, setSt] = useState<{ cur: T; prev: T | null; tick: number }>({ cur: v, prev: null, tick: 0 });
  const last = useRef(v);
  useEffect(() => {
    if (last.current === v) return;
    const old = last.current; last.current = v;
    setSt((s) => ({ cur: v, prev: old, tick: s.tick + 1 }));
    const h = window.setTimeout(() => setSt((s) => ({ ...s, prev: null })), ms);
    return () => window.clearTimeout(h);
  }, [v, ms]);
  return st;
}

export function Glass({ glass, photoUrl, children }: { glass: { cx: number; cy: number; d: number }; photoUrl: string | null; children?: React.ReactNode }) {
  return (
    <span data-glass style={{ position: 'absolute', left: `${(glass.cx - glass.d / 2) * 100}%`, top: `${(glass.cy - glass.d / 2) * 100}%`, width: `${glass.d * 100}%`, height: `${glass.d * 100}%`, borderRadius: '50%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center',
      WebkitMaskImage: 'radial-gradient(circle, #000 80%, transparent 100%)', maskImage: 'radial-gradient(circle, #000 80%, transparent 100%)' }}>
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt="" data-photo-preview draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} />
      ) : (
        <svg width="42%" viewBox="0 0 64 64" aria-hidden><circle cx="32" cy="24" r="11" fill="none" stroke="#8c84b4" strokeWidth="3.4" /><path d="M10 56c2-12 11-18 22-18s20 6 22 18" fill="none" stroke="#8c84b4" strokeWidth="3.4" strokeLinecap="round" /></svg>
      )}
      {children}
    </span>
  );
}

/** pastel hologram ears: tinted, a little transparent, scan lines through a mask */
function HoloEars({ id, cls }: { id: EarId; cls: string }) {
  const k = id.replace(/[^a-z]/g, '');
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" overflow="visible" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} className={cls} aria-hidden data-holo-ears={id}>
      <defs>
        <filter id={`ht-${k}`}><feColorMatrix type="matrix" values=".66 .12 .22 0 .13  .14 .66 .22 0 .1  .22 .12 .78 0 .16  0 0 0 .9 0" /></filter>
        <pattern id={`hs-${k}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="scale(.5)"><rect width="4" height="4" fill="#aaa" /><rect width="4" height="2" fill="#fff" /></pattern>
        <mask id={`hm-${k}`} maskUnits="userSpaceOnUse" x="-40" y="-40" width="180" height="180"><rect x="-40" y="-40" width="180" height="180" fill={`url(#hs-${k})`} /></mask>
      </defs>
      <g mask={`url(#hm-${k})`}><g filter={`url(#ht-${k})`} opacity=".9"><g transform="translate(50 80) scale(.46)"><EarsShape id={id} /></g></g></g>
    </svg>
  );
}

export function HoloMirror({ animal, photoUrl, size }: { animal: EarId | null; photoUrl: string | null; size: number }) {
  const { cur, prev, tick } = usePrev(animal, 340);
  return (
    <div data-stage="animal-holo" style={{ position: 'relative', width: size, height: size, animation: 'pfbob 4.2s ease-in-out infinite' }}>
      <style>{MIRROR_CSS}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={CLOUD} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
      <Glass glass={GLASS_CLOUD} photoUrl={photoUrl} />
      {prev && <HoloEars key={`o${tick}`} id={prev} cls="hout" />}
      {cur && <HoloEars key={`i${tick}`} id={cur} cls={tick ? 'hin' : ''} />}
      {tick > 0 && <svg key={`s${tick}`} className="hspark" viewBox="0 0 100 100" width="100%" height="100%" aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', transformOrigin: '50% 14%' }}><path d="M50 4l2.6 7 7 2.6-7 2.6L50 23l-2.6-6.8-7-2.6 7-2.6z" fill="#fff6de" /></svg>}
    </div>
  );
}

export function MirrorsSwap({ animal, photoUrl, size }: { animal: EarId | null; photoUrl: string | null; size: number }) {
  const { cur, prev, tick } = usePrev(animal, 340);
  const [bad, setBad] = useState<Record<string, true>>({});
  const art = (id: EarId | null) => (id && !bad[id] ? `/lab/profile/mirror-ears/${id}.webp` : CLOUD);
  const layer = (id: EarId | null, cls: string, key: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img key={key} src={art(id)} alt="" draggable={false} className={cls} onError={() => id && setBad((b) => ({ ...b, [id]: true }))} data-mirror-ears={id ?? ''} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
  );
  const glass = cur && !bad[cur] ? GLASS_EARS : GLASS_CLOUD;
  return (
    <div data-stage="animal-mirrors" style={{ position: 'relative', width: size, height: size, animation: 'pfbob 4.2s ease-in-out infinite' }}>
      <style>{MIRROR_CSS}</style>
      {prev && layer(prev, 'mirout', `o${tick}`)}
      {layer(cur, tick ? 'mirin' : '', `i${tick}`)}
      <Glass glass={glass} photoUrl={photoUrl} />
      {tick > 0 && <span key={`sh${tick}`} className="shim" aria-hidden style={{ position: 'absolute', inset: '8% 8%', borderRadius: '50%', overflow: 'hidden', pointerEvents: 'none' }}><span style={{ position: 'absolute', top: 0, bottom: 0, width: '28%', left: '36%', background: 'linear-gradient(100deg, transparent, rgba(255,246,222,.5), transparent)' }} /></span>}
    </div>
  );
}

/**
 * The DEFAULT animal step: a carousel of whole mirrors (one per animal); the mirrors themselves are the selector (swipe / drag, snap, momentum). The centre mirror is big,
 * the neighbours peek from behind it, smaller. The photo stays in every glass. On arrival the cloud mirror of the photo step (same place, same size) dissolves into the
 * first ear mirror, so the mirror reads as the same object.
 */
export function MirrorCarousel({ animals, value, onPick, photoUrl, size }: { animals: readonly EarId[]; value: EarId | null; onPick: (id: EarId) => void; photoUrl: string | null; size: number }) {
  const idx = Math.max(0, animals.findIndex((a) => a === value));
  const [bad, setBad] = useState<Record<string, true>>({});
  useEffect(() => { if (!value && animals[0]) onPick(animals[0]); }, [value, animals, onPick]);
  const overlap = size * 0.34; // the neighbours sit behind the centre mirror
  return (
    <div data-stage="animal-mirrors" style={{ position: 'relative', width: '100%' }}>
      <style>{MIRROR_CSS}</style>
      <Carousel big label="どうぶつ" count={animals.length} index={idx} onIndex={(i) => onPick(animals[i])} size={size} gap={-overlap}
        render={(i, a) => (
          <div data-mirror-item={animals[i]} data-on={a ? '1' : '0'} style={{ position: 'relative', width: '100%', height: '100%', animation: a ? 'pfbob 4.2s ease-in-out infinite' : undefined }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={bad[animals[i]] ? CLOUD : `/lab/profile/mirror-ears/${animals[i]}.webp`} alt="" draggable={false} className={i === 0 ? 'earin' : undefined} onError={() => setBad((b) => ({ ...b, [animals[i]]: true }))} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
            <Glass glass={bad[animals[i]] ? GLASS_CLOUD : GLASS_EARS} photoUrl={photoUrl} />
          </div>
        )} />
      {/* the photo step's cloud mirror dissolves into the first ear mirror (same size, same place) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={CLOUD} alt="" draggable={false} className="cloudout" aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, zIndex: 30, objectFit: 'contain' }} />
    </div>
  );
}
