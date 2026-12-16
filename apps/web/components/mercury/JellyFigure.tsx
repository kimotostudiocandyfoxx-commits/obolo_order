'use client';

import { useEffect, useRef } from 'react';
import { loadBody, loadRider, type BodyArt, type RiderArt } from '@/lib/jelly/art';
import { bandsOf, makeBody, makeSpring, seatOf, stepBody, stepSpring, type Body, type RiderSpring } from '@/lib/jelly/body';
import { pickRider } from '@/lib/jelly/rider';
import { hash } from '@/lib/jelly/jelly';
import { reducedMotion, subscribe } from '@/lib/jelly/ticker';

/**
 * Client 2026-12-16 (水星: the jelly with the member riding it, production): one person on the Mercury home. A small
 * canvas, drawn by one shared loop (lib/jelly/ticker): the painted jelly in bands (lib/jelly/body.ts), the member's
 * seated mini on its back on a soft spring. Normal blending only (no glow). Reduced motion: the light breathes, nothing
 * moves. Tap: the bell squeezes and rings, the rider hops (the tap itself still opens the person, as before).
 */
const ASPECT = 1.5; // canvas height / width
const BELL = 0.74; // the bell's width against the canvas width
const BELL_Y = 0.47; // the bell's centre against the canvas height
const RIDER = 0.46; // the sitter's body width against the bell's width

export const JELLY_ASPECT = 1 / ASPECT;

/** `fill`: the box is the caller's (the AC home's figure slot, width / height = JELLY_ASPECT); else it is as wide as its parent */
export function JellyFigure({ id, rider, far = false, fill = false, testid = 'home-jelly' }: { id: string; rider?: string | null; far?: boolean; fill?: boolean; testid?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = cv.current!;
    const wrap = box.current!;
    const g = canvas.getContext('2d');
    if (!g) return;
    const still = reducedMotion();
    let alive = true;
    let art: BodyArt | null = null;
    let ra: RiderArt | null = null;
    let body: Body | null = null;
    let spring: RiderSpring | null = null;
    let W = 0, H = 0, dpr = 1, wantDpr = 1;
    let visible = true;
    let lastDraw = -1;
    const seed = hash(id) % 100000;
    const pick = pickRider(id, rider, 4);

    const layout = () => {
      if (!art) return;
      const r = wrap.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = fill ? Math.max(1, Math.round(r.height)) : Math.round(W * ASPECT);
      wantDpr = Math.min(2, window.devicePixelRatio || 1);
      setDpr(wantDpr);
      const s = (W * BELL) / art.def.bell[2];
      body = makeBody(art.def, seed, W / 2, H * BELL_Y, s);
      const st = seatOf(art.def, body);
      spring = makeSpring(st.x, st.y);
    };
    const setDpr = (d: number) => {
      dpr = d;
      const w = Math.round(W * d), h = Math.round(H * d);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    };
    const draw = (t: number, quality: number) => {
      if (!art || !body || !spring) return;
      // small (far) jellies need fewer bands; a weak phone gets coarser ones before it drops a frame
      const step = quality >= 2 ? 16 : far || quality >= 1 || W < 130 ? 12 : 8;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bands = bandsOf(art.def, body, step, dpr);
      const belly = art.def.bell[1] + art.def.bell[3];
      for (const b of bands) g.drawImage(art.img, 0, b.sy, art.def.w, b.sh, b.dx, b.dy, b.dw, b.dh);
      if (body.light > 0.06) {
        g.globalAlpha = Math.min(1, body.light);
        for (const b of bands) if (b.sy < belly + 6) g.drawImage(art.lit, 0, b.sy, art.def.w, b.sh, b.dx, b.dy, b.dw, b.dh);
        g.globalAlpha = 1;
      }
      // one flat wash of the night sea's blue over the jelly only (not the rider): it sits in the painting instead of
      // lying on it like a sticker (painted colour, source-atop: no glow, no blend modes that cost on a phone)
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(24,34,96,0.13)';
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
      if (ra) {
        // the rider: one whole picture on the spring; its hips are at the spring point (measured on the picture)
        const k = (art.def.bell[2] * body.s * RIDER) / ra.bodyW;
        const sq = 1 + -body.k * 0.03;
        g.translate(spring.x, spring.y);
        g.rotate(spring.a);
        g.scale(k * (2 - sq), k * sq);
        g.drawImage(ra.img, -ra.seatX, -ra.seatY);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      void t;
    };
    const tick = (t: number, dt: number, quality: number) => {
      if (!alive || !art || !body || !spring || !visible || W < 24 || H < 24) return;
      if (still && t - lastDraw < 0.12) return;
      lastDraw = t;
      const wd = quality >= 2 ? Math.min(wantDpr, 1.25) : wantDpr;
      if (wd !== dpr) setDpr(wd);
      stepBody(art.def, body, t, dt, { still, roam: W * 0.04 });
      const st = seatOf(art.def, body);
      stepSpring(spring, st.x, st.y, art.def.bell[2] * body.s, body.angle, t, dt, still, body.w1);
      draw(t, quality);
    };
    let unsub = () => {};
    const ro = new ResizeObserver(() => { if (art) { layout(); } });
    const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; }, { rootMargin: '80px' });
    io.observe(wrap);
    const target = wrap.closest('[role="button"]') ?? wrap;
    let tapPending = false;
    const onDown = () => { tapPending = true; };
    target.addEventListener('pointerdown', onDown);
    const onPoke = (e: Event) => { if ((e as CustomEvent).detail === id) tapPending = true; };
    window.addEventListener('ac-figure-poke', onPoke);
    const own = pick.own;
    (async () => {
      const a = await loadBody();
      const sample = a.samples[pick.sample % a.samples.length];
      const r = await (own ? loadRider(own).catch(() => null) : Promise.resolve(null)) ?? await loadRider(`/mercury-jelly/${sample.src}`, sample);
      if (!alive) return;
      art = a;
      ra = r;
      layout();
      ro.observe(wrap);
      wrap.dataset.ready = '1';
      unsub = subscribe((t, dt, q) => {
        if (tapPending && body) { body.tapAt = t; tapPending = false; }
        tick(t, dt, q);
      });
    })().catch(() => { /* no picture: the home simply has no jelly here */ });
    return () => {
      alive = false;
      unsub();
      ro.disconnect();
      io.disconnect();
      target.removeEventListener('pointerdown', onDown);
      window.removeEventListener('ac-figure-poke', onPoke);
    };
  }, [id, rider, far, fill]);
  return (
    <div ref={box} className={fill ? 'pointer-events-none absolute inset-0' : 'pointer-events-none relative w-full'} style={fill ? undefined : { aspectRatio: `1 / ${ASPECT}`, transform: 'translateY(8%)' }} data-testid={testid} data-ready="0">
      <canvas ref={cv} className="absolute inset-0 h-full w-full" aria-hidden />
    </div>
  );
}
