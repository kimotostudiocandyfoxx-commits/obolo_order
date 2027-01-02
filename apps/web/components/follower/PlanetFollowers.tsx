'use client';

import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BluenaButton } from '@/components/moon/Bluena';
import { BluenaMark } from '@/components/bluena/BluenaMark';
import { coreActive, coreDevUser } from '@/lib/core/flag';
import { coreSession } from '@/lib/core/session';
import { openBluena } from '@/lib/bluena/api';
import { PAIR, SCENE_BATI, batiArtOf, bob, followersOn, sizesFor, spots, stepSpot, type FollowerScene, type Pt } from '@/lib/follower/placement';

const BatiTalkLazy = lazy(() => import('@/app/lab/bati-talk/BatiTalk').then((m) => ({ default: m.default })));

/** the scene's own Bati was tapped (Saturn: the trike itself): the mounted <PlanetFollowers> opens the talk, also while `hidden` */
const TALK_EVENT = 'follower:batiTalk';
export const openBatiTalk = () => window.dispatchEvent(new Event(TALK_EVENT));

/**
 * Bati and Bluena FOLLOW the user on every planet (owner 2026-12-29; the Moon draws its own 3D pair, this is the same pair for the other scenes). Two small floating sprites that trail the user
 * with a smooth lag (lib/follower/placement.ts). Tap Bluena = the Bluena shelf opens (the old, existing one: components/moon/Bluena.tsx); tap Bati = the Bati talk opens (the Moon's chat: app/lab/bati-talk).
 * There is no Bluena button anywhere else; the pair is the entry. It mounts the shelf itself, so one line in a scene is all it takes:
 *   <PlanetFollowers scene="jupiter" anchor={() => view.current?.anchor() ?? null} />
 * `anchor` = where the user's figure is on screen now (CSS px; `h` = its height, optional); none = a scene with no visible figure (a room): the pair rests low near the thumb.
 * Saturn: the user rides the Bati trike, so Bati is the ride (`mount`) and its chip rides at the trike's flank; Bluena floats over the rider's shoulder.
 * Shown only in the new world (core on + signed in) or with ?followers=1 (the lab); never over a scene's own full-screen cover (`hidden`).
 */
export function PlanetFollowers({ scene, anchor, hidden = false, force }: { scene: FollowerScene; anchor?: () => (Pt & { h?: number }) | null; hidden?: boolean; /** lab / tests: show without the core */ force?: boolean }) {
  const [on, setOn] = useState(false);
  const [talk, setTalk] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('followers');
    setOn(force || followersOn({ core: coreActive(), signedIn: !!coreSession.get() || !!coreDevUser(), query: q }));
  }, [force]);
  useEffect(() => { const f = () => setTalk(true); window.addEventListener(TALK_EVENT, f); return () => window.removeEventListener(TALK_EVENT, f); }, []);
  const bluenaEl = useRef<HTMLButtonElement>(null), batiEl = useRef<HTMLButtonElement>(null);
  const mode = SCENE_BATI[scene];
  const markPx = typeof window !== 'undefined' ? sizesFor({ w: window.innerWidth, h: window.innerHeight }, mode).bluena : 56;
  // the follow loop writes transforms straight to the two buttons (no React render per frame)
  useEffect(() => {
    if (!on || hidden) return;
    let raf = 0, last = performance.now(), t = 0;
    let cb: Pt | null = null, cl: Pt | null = null;
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      const v = { w: window.innerWidth, h: window.innerHeight };
      const a = anchor?.() ?? null;
      const tg = spots(a, v, mode), sz = sizesFor(v, mode), hh = a?.h && a.h > 20 ? a.h : Math.max(70, Math.min(v.w, v.h) * 0.2);
      cb = stepSpot(cb, tg.bati, dt, hh); cl = stepSpot(cl, tg.bluena, dt, hh, PAIR.rate * 0.8);
      const eb = batiEl.current, el = bluenaEl.current;
      if (eb) { eb.style.width = eb.style.height = `${sz.bati}px`; eb.style.transform = `translate3d(${cb.x - sz.bati / 2}px,${cb.y - sz.bati / 2}px,0)`; }
      if (el) { el.style.width = el.style.height = `${sz.bluena}px`; el.style.transform = `translate3d(${cl.x - sz.bluena / 2}px,${cl.y - sz.bluena / 2 + bob(t, calm)}px,0)`; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, hidden, anchor, mode]);
  if (!on) return null;
  const btn = { position: 'fixed' as const, left: 0, top: 0, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', touchAction: 'manipulation' as const, WebkitTapHighlightColor: 'transparent', pointerEvents: 'auto' as const, willChange: 'transform' as const };
  // the scene must not take the tap as "walk here" / "close the card": stop it at the sprite
  const own = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation(), onPointerUp: (e: React.PointerEvent) => e.stopPropagation() };
  return (
    <>
      <BluenaButton shared hideButton />
      {!hidden && !talk && (
        <div data-follower-pair data-scene={scene} data-mode={mode} style={{ position: 'fixed', inset: 0, zIndex: 26, pointerEvents: 'none' }}>
          <button ref={batiEl} data-follower="bati" data-keep aria-label="バティ" {...own} onClick={(e) => { e.stopPropagation(); setTalk(true); }} style={{ ...btn, zIndex: 1, borderRadius: '50%', transform: 'translate3d(-200px,-200px,0)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={batiArtOf(scene)} alt="" aria-hidden draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block', filter: 'drop-shadow(0 3px 4px rgba(20,16,50,0.35))' }} />
          </button>
          <button ref={bluenaEl} data-follower="bluena" data-keep aria-label="ブルーナ" {...own} onClick={(e) => { e.stopPropagation(); openBluena(); }} style={{ ...btn, zIndex: 2, borderRadius: '50%', transform: 'translate3d(-200px,-200px,0)' }}>
            <BluenaMark size={markPx} flat={false} />
          </button>
        </div>
      )}
      {talk && (
        <div data-bati-chat-host data-scene={scene} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'linear-gradient(#2a2f6e, #1d1633)' }}>
          <Suspense fallback={null}><BatiTalkLazy overlay={{ onBack: () => setTalk(false) }} /></Suspense>
        </div>
      )}
    </>
  );
}
