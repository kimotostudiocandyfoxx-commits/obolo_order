'use client';

import { useEffect, useRef } from 'react';
import { loadBody, loadDesign, loadRider, type DesignArt, type RiderArt } from '@/lib/jelly/art';
import { bandsOf, makeBody, makeSpring, seatOf, stepBody, stepSpring, type Body, type RiderSpring } from '@/lib/jelly/body';
import { ENERGY, pickRider } from '@/lib/jelly/rider';
import { hash, rng } from '@/lib/jelly/jelly';
import { reducedMotion, subscribe } from '@/lib/jelly/ticker';
import { SEA, dropsStep, ringAlpha, ringRadius, waterY, type Drop, type Splash } from '@/lib/jelly/sea';

/**
 * Client 2026-12-16 (水星: the jelly with the member riding it, v3 "swimming"): one person on the Mercury home. A small
 * canvas, drawn by one shared loop (lib/jelly/ticker): the member's own painted jelly (one of the master designs, turned
 * in colour; lib/jelly/art) in bands (lib/jelly/body.ts) swimming IN the night sea: the surface cuts it, the bell and
 * the rider above, the rim and tentacles under it (cooler, paler, rippling), a painted waterline and a ring round the
 * bell in front, rings of ripple spreading, a few drops when it surges or is tapped. It comes up out of the water when
 * it appears, bobs, and surges now and then. The rider is one whole picture on a lagging spring (hops, sways, in its own
 * pose). Normal blending only (no glow). Reduced motion: the light breathes, nothing moves.
 */
const ASPECT = 1.5; // canvas height / width
const BELL = 0.78; // the bell's width against the box width
const BELL_Y = 0.40; // the bell's centre against the box height
const RIDER = 0.46; // the sitter's body width against the bell's width
const PAD = 0.2; // the canvas reaches this far (x width) past the box on each side, for the rings
const PADT = 0.6; // and this far above it (the rider's head and raised hands)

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
    let art: DesignArt | null = null;
    let ra: RiderArt | null = null;
    let energy = 1;
    let body: Body | null = null;
    let spring: RiderSpring | null = null;
    let W = 0, H = 0, dpr = 1, wantDpr = 1, first = true;
    let visible = true;
    let lastDraw = -1;
    let vyPrev = 0;
    const seed = hash(id) % 100000;
    const rn = rng(seed + 7);
    const surgeGap = 7 + rn() * 6;
    const hopGap = 2.4 + rn() * 2.4;
    let nextSurge = 2.5 + rn() * 4;
    let nextHop = 1 + rn() * 2;
    const splashes: Splash[] = [];
    const drops: Drop[] = [];
    let tapPending = false;
    const ring0 = rn() * 3;

    const layout = () => {
      if (!art) return;
      const r = wrap.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = fill ? Math.max(1, Math.round(r.height)) : Math.round(W * ASPECT);
      wantDpr = Math.min(2, window.devicePixelRatio || 1);
      setDpr(wantDpr);
      const s = (W * BELL) / art.def.bell[2];
      body = makeBody(art.def, seed, W / 2, H * BELL_Y, s);
      if (first && !still) {
        // it comes up out of the water: starts low, the home pull and the pulse bring it up with a little overshoot
        body.y = body.hy + art.def.bell[3] * s * 1.1;
        body.cy.fill(body.y);
        body.vy = -art.def.bell[2] * s * 0.2;
      }
      first = false;
      const st = seatOf(art.def, body);
      spring = makeSpring(st.x, st.y);
    };
    const setDpr = (d: number) => {
      dpr = d;
      const w = Math.round(W * (1 + 2 * PAD) * d), h = Math.round((H + PADT * W) * d);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    };
    const splash = (x: number, t: number, power: number) => {
      splashes.push({ x, t0: t, life: 1.9 + power * 0.6, power });
      if (splashes.length > 5) splashes.shift();
    };
    const burst = (t: number, U: number, y0: number, power: number) => {
      splash(body!.x, t, power);
      const n = Math.round(4 + 4 * power);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (rn() - 0.5) * 1.9;
        const v = (0.5 + rn() * 0.7) * U * (0.9 + power * 0.5);
        drops.push({ x: body!.x + (rn() - 0.5) * U * 0.7, y: y0 - 2, vx: Math.cos(a) * v * 0.5, vy: Math.sin(a) * v, r: 1.1 + rn() * 1.3 });
      }
      if (drops.length > 24) drops.splice(0, drops.length - 24);
    };
    const draw = (t: number, quality: number) => {
      if (!art || !body || !spring) return;
      const U = art.def.bell[2] * body.s;
      const step = quality >= 2 ? 16 : far || quality >= 1 || W < 130 ? 12 : 8;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(dpr, 0, 0, dpr, PAD * W * dpr, PADT * W * dpr);
      const bands = bandsOf(art.def, body, step, dpr);
      const belly = art.def.bell[1] + art.def.bell[3];
      // the sea surface: fixed in the world, a little below the bell's home centre (about 60 % of the bell stays out)
      const y0 = body.hy + art.def.bell[3] * body.s * SEA.level;
      const X0 = -PAD * W, X1 = W * (1 + PAD);
      const line = (x: number) => waterY(y0, x, t, still);
      const rb = U * 0.46 * body.sx * 0.9; // the bell's half width at the water
      const cx = body.x + body.angle * (y0 - body.y) * 0.5;

      // 1. the far half of the rings (behind the bell)
      for (const sp of splashes) ringArc(g, sp.x, y0, ringRadius(sp, t, U), ringAlpha(sp, t), false);
      meniscus(g, cx, y0, rb, 0.55, false);

      // 2. above the water: the bell (+ its light)
      g.save();
      g.beginPath();
      g.moveTo(X0, -PADT * W - 8);
      g.lineTo(X1, -PADT * W - 8);
      for (let x = X1; x >= X0 - 1; x -= 6) g.lineTo(x, line(x));
      g.closePath();
      g.clip();
      for (const b of bands) if (b.dy < y0 + 4) g.drawImage(art.img, 0, b.sy, art.def.w, b.sh, b.dx, b.dy, b.dw, b.dh);
      if (body.light > 0.06) {
        g.globalAlpha = Math.min(1, body.light);
        for (const b of bands) if (b.sy < belly + 6 && b.dy < y0 + 4) g.drawImage(art.lit, 0, b.sy, art.def.w, b.sh, b.dx, b.dy, b.dw, b.dh);
        g.globalAlpha = 1;
      }
      g.restore();

      // 3. under the water: the same jelly seen through it (paler with depth, rippling sideways, tinted by the sea)
      g.save();
      g.beginPath();
      g.moveTo(X0, H + 8);
      g.lineTo(X1, H + 8);
      for (let x = X1; x >= X0 - 1; x -= 6) g.lineTo(x, line(x));
      g.closePath();
      g.clip();
      const dep0 = Math.max(1, H - y0);
      for (const b of bands) {
        if (b.dy + b.dh < y0 - 4) continue;
        const d = Math.min(1, Math.max(0, (b.dy - y0) / dep0));
        g.globalAlpha = SEA.under * (1 - 0.5 * d);
        const wob = still ? 0 : Math.sin(b.dy * 0.09 + t * 1.7 + seed) * SEA.refract * (0.4 + d) * (W / 120);
        g.drawImage(art.img, 0, b.sy, art.def.w, b.sh, b.dx + wob, b.dy, b.dw, b.dh);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-atop';
      const gr = g.createLinearGradient(0, y0, 0, y0 + dep0);
      gr.addColorStop(0, SEA.tint0);
      gr.addColorStop(1, SEA.tint1);
      g.fillStyle = gr;
      g.fillRect(X0, y0 - 6, X1 - X0, H);
      g.globalCompositeOperation = 'source-over';
      g.restore();

      // 5. the water in front: a thin sheet and the waterline across the bell, the ring that wraps it, the near half of the rings, ripples, drops
      g.save();
      const ex0 = cx - rb * 1.15, ex1 = cx + rb * 1.15;
      const sheet = g.createLinearGradient(0, y0 - 2, 0, y0 + 14);
      sheet.addColorStop(0, SEA.sheet0);
      sheet.addColorStop(1, SEA.sheet1);
      g.fillStyle = sheet;
      g.beginPath();
      g.moveTo(ex0, line(ex0));
      for (let x = ex0; x <= ex1; x += 4) g.lineTo(x, line(x));
      for (let x = ex1; x >= ex0; x -= 4) g.lineTo(x, line(x) + 12 + Math.sin(x * 0.12 + t * 1.3) * 1.5);
      g.closePath();
      g.fill();
      const wl = (x0: number, x1: number, dy: number, col: string, lw: number) => {
        g.beginPath();
        for (let x = x0; x <= x1; x += 4) { const yy = line(x) + dy; if (x === x0) g.moveTo(x, yy); else g.lineTo(x, yy); }
        g.strokeStyle = col;
        g.lineWidth = lw;
        g.lineCap = 'round';
        g.stroke();
      };
      wl(ex0, ex1, 0, 'rgba(226,242,255,0.85)', 1.6);
      wl(ex0 + rb * 0.2, ex1 - rb * 0.1, 3.5, 'rgba(120,170,230,0.4)', 1.4);
      meniscus(g, cx, y0, rb, 0.65, true);
      for (const sp of splashes) ringArc(g, sp.x, y0, ringRadius(sp, t, U), ringAlpha(sp, t), true);
      // short ripples drifting out beside it
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.25 + i / 3 + ring0) % 1;
        const side = i % 2 ? 1 : -1;
        const rx = cx + side * rb * (1.35 + 0.5 * ph + 0.15 * i);
        const ry = y0 + 4 + i * 3;
        const len = rb * 0.5;
        g.beginPath();
        for (let q = -len; q <= len; q += 4) { const yy = ry + Math.sin((q / len) * 3 + t * 1.4 + i) * 1.1; if (q === -len) g.moveTo(rx + q, yy); else g.lineTo(rx + q, yy); }
        g.strokeStyle = `rgba(214,236,255,${0.42 * Math.sin(ph * Math.PI)})`;
        g.lineWidth = 1.3;
        g.stroke();
      }
      // the rider (above the water, so the waterline passes behind its boots): one whole picture on its spring (its hips at the spring point)
      if (ra) {
        const k = ((U * RIDER) / ra.bodyW) * (ra.scale ?? 1);
        const sq = 1 + -body.k * 0.03;
        g.save();
        g.translate(spring.x, spring.y);
        g.rotate(spring.a + (still ? 0 : Math.sin(t * 2.3 + seed) * 0.03 * energy));
        g.scale(k * (2 - sq), k * sq);
        g.drawImage(ra.img, -ra.seatX, -ra.seatY);
        g.restore();
      }

      // a few small painted stars drift up round the bell and twinkle out (flat colour, no glow)
      for (let i = 0; i < 6; i++) {
        const p = (t * 0.16 + i / 6 + ring0 * 0.37) % 1;
        const sx = cx + Math.sin(i * 2.3 + seed) * rb * 1.25;
        const sy = y0 - rb * (0.1 + p * 1.9);
        const a = Math.sin(p * Math.PI) * (0.55 + 0.35 * Math.sin(t * 5 + i * 3));
        const r = (1.6 + (i % 3) * 0.9) * (W / 130);
        g.fillStyle = `rgba(255,245,214,${Math.max(0, a)})`;
        g.beginPath();
        g.moveTo(sx, sy - r); g.lineTo(sx + r * 0.28, sy - r * 0.28); g.lineTo(sx + r, sy); g.lineTo(sx + r * 0.28, sy + r * 0.28);
        g.lineTo(sx, sy + r); g.lineTo(sx - r * 0.28, sy + r * 0.28); g.lineTo(sx - r, sy); g.lineTo(sx - r * 0.28, sy - r * 0.28);
        g.closePath();
        g.fill();
      }
      for (const d of drops) {
        g.beginPath();
        g.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        g.fillStyle = 'rgba(226,242,255,0.9)';
        g.fill();
      }
      g.restore();
      g.setTransform(1, 0, 0, 1, 0, 0);
    };
    const tick = (t: number, dt: number, quality: number) => {
      if (!alive || !art || !body || !spring || !visible || W < 24 || H < 24) return;
      if (still && t - lastDraw < 0.12) return;
      lastDraw = t;
      const wd = quality >= 2 ? Math.min(wantDpr, 1.25) : wantDpr;
      if (wd !== dpr) setDpr(wd);
      const U = art.def.bell[2] * body.s;
      const y0 = body.hy + art.def.bell[3] * body.s * SEA.level;
      if (!still) {
        if (tapPending) { body.tapAt = t; tapPending = false; burst(t, U, y0, 1); spring.vy -= 0.75 * U; spring.va += (rn() > 0.5 ? 1 : -1) * 3 * energy; }
        // it surges up out of the water now and then, with a ring and a few drops
        if (t > nextSurge) { body.vy -= 0.9 * U; burst(t, U, y0, 0.7); nextSurge = t + surgeGap * (0.8 + rn() * 0.5); }
        // the rider hops on the bell now and then (its own energy)
        if (t > nextHop) { spring.vy -= 0.5 * U * energy; spring.va += (rn() - 0.5) * 2.4 * energy; nextHop = t + (hopGap / Math.max(0.5, energy)) * (0.7 + rn() * 0.7); }
      } else tapPending = false;
      stepBody(art.def, body, t, dt, { still, roam: W * 0.045, bob: 0.045 });
      const st = seatOf(art.def, body);
      stepSpring(spring, st.x, st.y, U, body.angle, t, dt, still, body.w1);
      // sinking back through the surface leaves a small ring
      if (!still && body.vy > 0 && vyPrev <= 0 && t - (splashes[splashes.length - 1]?.t0 ?? -9) > 1.4 && body.y > body.hy - U * 0.05) splash(body.x, t, 0.4);
      vyPrev = body.vy;
      dropsStep(drops, dt, y0, (x) => { splash(x, t, 0.15); });
      for (let i = splashes.length - 1; i >= 0; i--) if (t - splashes[i].t0 > splashes[i].life) splashes.splice(i, 1);
      draw(t, quality);
    };
    let unsub = () => {};
    const ro = new ResizeObserver(() => { if (art) { layout(); } });
    const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; }, { rootMargin: '80px' });
    io.observe(wrap);
    const target = wrap.closest('[role="button"]') ?? wrap;
    const onDown = () => { tapPending = true; };
    target.addEventListener('pointerdown', onDown);
    const onPoke = (e: Event) => { if ((e as CustomEvent).detail === id) tapPending = true; };
    window.addEventListener('ac-figure-poke', onPoke);
    (async () => {
      const a = await loadBody();
      const pick = pickRider(id, rider, a.samples.length, a.designs.length);
      // a sample member: any of the painted sitters (their own pose), so a home shows many different people
      // (?jellysample=N shows sample rider N on everyone: for looking at one pose)
      const forced = Number(new URLSearchParams(window.location.search).get('jellysample'));
      const sample = a.samples[Number.isFinite(forced) && forced > 0 ? (forced - 1) % a.samples.length : hash(`${id}:s`) % a.samples.length];
      const [d, r] = await Promise.all([
        loadDesign(a.designs[pick.design % a.designs.length], pick.hue),
        (pick.own ? loadRider(pick.own).catch(() => null) : Promise.resolve(null)).then((own) => own ?? loadRider(`/mercury-jelly/${sample.src}`, sample)),
      ]);
      if (!alive) return;
      art = d;
      ra = r;
      energy = ENERGY[(r.pose ?? pick.pose) as keyof typeof ENERGY] ?? 1;
      layout();
      ro.observe(wrap);
      wrap.dataset.ready = '1';
      unsub = subscribe((t, dt, q) => tick(t, dt, q));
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
      <canvas ref={cv} className="absolute" style={{ left: `${-PAD * 100}%`, width: `${(1 + 2 * PAD) * 100}%`, top: `${(-PADT / ASPECT) * 100}%`, height: `${(1 + PADT / ASPECT) * 100}%` }} aria-hidden />
    </div>
  );
}

/** the ring where the bell meets the water: an ellipse of pale paint, far half or near half */
function meniscus(g: CanvasRenderingContext2D, cx: number, y: number, rx: number, a: number, near: boolean) {
  g.beginPath();
  g.ellipse(cx, y, rx * 1.06, rx * 0.17, 0, near ? 0 : Math.PI, near ? Math.PI : Math.PI * 2);
  g.strokeStyle = `rgba(226,242,255,${a})`;
  g.lineWidth = near ? 1.5 : 1.2;
  g.stroke();
}
/** one spreading ring of ripple: its far half or near half (alpha 0 = nothing) */
function ringArc(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, near: boolean) {
  if (a <= 0.01 || r < 2) return;
  const [s, e] = near ? [0, Math.PI] : [Math.PI, Math.PI * 2];
  g.beginPath();
  g.ellipse(x, y + 1, r, r * 0.17, 0, s, e);
  g.strokeStyle = `rgba(214,236,255,${a})`;
  g.lineWidth = near ? 1.8 : 1.2;
  g.stroke();
  g.beginPath();
  g.ellipse(x, y + 3.5, r * 0.96, r * 0.17, 0, s, e);
  g.strokeStyle = `rgba(22,40,110,${a * 0.55})`;
  g.lineWidth = 1.2;
  g.stroke();
}
