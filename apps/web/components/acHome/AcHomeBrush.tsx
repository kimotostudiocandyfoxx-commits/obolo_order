'use client';

/**
 * Client 2026-12-13 (ホームの動く部分も筆のエフェクトで、ホーム自体にも芸術的なエフェクトをちらほら): the home's moving
 * elements drawn in the brush touch over the painting (one BrushLayer per home, the planet's palette, under the figures and
 * every bar): falling-water strokes and spray down the painted falls, flame licks and embers on the lamps, slow cloud
 * wisps and star sparkles in the sky band, now and then a slow light-stroke arc across the sky, and the drifting motes.
 * Each element repeats on its own rhythm (a little random, never all at once); a hidden tab skips its beats; reduced
 * motion: nothing moves (the brush field draws no emitters and the scheduler does not start).
 *
 * Density (client: 美しく、うるさくない) is a pattern: 'calm' (the chosen default) or 'rich' / 'sparse' for the review
 * (`?acfx=rich|sparse|off`).
 */
import { useEffect } from 'react';
import { BrushLayer, useBrush } from '@/components/brush';
import { brushPalette, type BrushPlanet } from '@/lib/brush/palette';
import type { AcStage } from '@/lib/acHome/stages';
import { onScreen, type AcCover } from '@/lib/acHome/layout';

export type AcFxPattern = 'calm' | 'rich' | 'sparse';
const DENSITY: Record<AcFxPattern, number> = { sparse: 0.5, calm: 1.4, rich: 2 };
/** client 2026-12-13 (多少賑やかでもいい、ただしカタつかない): the density follows the device — the frame time is measured while
 *  the home is shown and the effects thin out on a slow phone (down to 35%) and come back up when it keeps up */
const ADAPT = { min: 0.35, max: 1, slowMs: 24, fastMs: 18 };

export function AcHomeBrush({ stage, cover, W, H, planet }: { stage: AcStage; cover: AcCover; W: number; H: number; planet: BrushPlanet }) {
  const brush = useBrush();
  // client 2026-12-13: a second, front layer for the ink that passes in front of the figures (a stroke dancing round a
  // member goes behind them, then in front) — mounted only on the Moon and Saturn (see `fr` below)
  const front = useBrush();
  const fx = stage.fx;
  const motes = stage.motes;
  const key = `${W}x${H}:${cover.x.toFixed(1)},${cover.y.toFixed(1)},${cover.s.toFixed(4)}`;
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const q = new URLSearchParams(window.location.search).get('acfx');
    if (q === 'off') return;
    const pattern: AcFxPattern = q === 'rich' || q === 'sparse' ? q : 'calm';
    const base = DENSITY[pattern];
    // the live density: base × adapt (adapt 0.35…1 from the measured frame time)
    let adapt = 1;
    let raf = 0;
    let prev = 0;
    let avg = 16.7;
    const watch = (now: number) => {
      // ?acadapt=off keeps the full density (for reviewing recordings on a slow machine)
    if (new URLSearchParams(window.location.search).get('acadapt') !== 'off') raf = requestAnimationFrame(watch);
      if (prev && !document.hidden) {
        const dt = Math.min(100, now - prev);
        avg = avg * 0.95 + dt * 0.05;
        if (avg > ADAPT.slowMs) adapt = Math.max(ADAPT.min, adapt - 0.004);
        else if (avg < ADAPT.fastMs) adapt = Math.min(ADAPT.max, adapt + 0.0015);
      }
      prev = now;
    };
    // ?acadapt=off keeps the full density (for reviewing recordings on a slow machine)
    if (new URLSearchParams(window.location.search).get('acadapt') !== 'off') raf = requestAnimationFrame(watch);
    const kNow = () => base * adapt;
    const adaptNow = () => adapt;
    const k = base;
    const at = (u: number, v: number) => onScreen(cover, stage, [u, v]);
    const timers: number[] = [];
    const unhook: (() => void)[] = [];
    // one element on its own beat: `every` seconds on average (shorter with more density), a little random
    const beat = (every: number, fn: () => void, first = Math.random() * every) => {
      const go = () => {
        if (!document.hidden) fn();
        timers.push(window.setTimeout(go, ((every / kNow()) * (0.7 + Math.random() * 0.6)) * 1000));
      };
      timers.push(window.setTimeout(go, first * 1000));
    };
    const scale = cover.s * stage.ih; // px per one painting height
    if (motes) timers.push(window.setTimeout(() => brush.motes({ dir: motes.dir, rate: motes.rate * k, speed: motes.speed }), 600));
    for (const [u, v0, v1] of fx?.falls ?? []) {
      const [x, y0] = at(u, v0);
      const len = (v1 - v0) * scale;
      beat(0.45, () => brush.preset('water.fall', x, y0, len));
    }
    for (const [u, v] of fx?.flames ?? []) {
      const [x, y] = at(u, v);
      beat(0.6, () => brush.preset('fire.flame', x, y, Math.max(10, scale * 0.02)));
    }
    if (fx?.sky) {
      const [v0, v1] = fx.sky;
      const sky = () => {
        const [x, y] = at(Math.random(), v0 + Math.random() * (v1 - v0));
        return [x, y] as const;
      };
      beat(7, () => {
        const [x, y] = sky();
        brush.preset('sky.cloud', x - W * 0.25, y, W * 0.5);
      }, 1.5);
      beat(1.4, () => {
        const [x, y] = sky();
        brush.preset('star.sparkle', x, y, W * 0.35);
      });
      if (fx.arcs)
        // now and then a slow light stroke arcs across the sky (a brush dragged through the air)
        beat(14, () => {
          const [x1, y1] = at(0.05 + Math.random() * 0.2, v0 + (v1 - v0) * (0.35 + Math.random() * 0.4));
          brush.preset('light.arc', x1, y1, W * (0.45 + Math.random() * 0.25));
        }, 4);
    }
    // client 2026-12-13 (月：人が浮いてる時点で魔法 — もっとキラキラ): sparkles round the members, glitter drifting down,
    // a soft light shaft sweeping down from above now and then (the white and silver temple palette)
    const figures = () => Array.from(document.querySelectorAll<HTMLElement>('[data-testid=ac-figure]')).filter((el) => el.offsetWidth > 0);
    if (fx?.sparkle) {
      // now and then a halo of light sweeps round one of the floating members
      beat(9, () => {
        const fly = figures().filter((el) => el.dataset.role === 'fly');
        const f = fly[Math.floor(Math.random() * fly.length)];
        if (f) brush.preset('divine.halo', f.offsetLeft + f.offsetWidth / 2, f.offsetTop + f.offsetHeight * 0.45, Math.max(50, f.offsetHeight * 0.6));
      }, 2.5);
    }
    if (fx?.sparkle)
      beat(0.38, () => {
        const fs = figures();
        const f = fs[Math.floor(Math.random() * fs.length)];
        if (!f) return;
        const side = Math.random() < 0.5 ? 0.12 : 0.88;
        const x = f.offsetLeft + f.offsetWidth * (side + (Math.random() - 0.5) * 0.25);
        const y = f.offsetTop + f.offsetHeight * (0.15 + Math.random() * 0.7);
        brush.preset('star.sparkle', x, y, Math.max(90, f.offsetHeight * 0.7));
      });
    if (fx?.glitter) beat(0.32, () => brush.preset('glitter.fall', W * (0.05 + Math.random() * 0.9), H * (0.02 + Math.random() * 0.3), W * 0.14));
    if (fx?.snow) beat(0.6, () => brush.preset('weather.snow', W * (0.1 + Math.random() * 0.8), -H * 0.02, W * 0.15));
    if (fx?.pools) {
      const [v0, v1] = fx.pools;
      // now and then a ring of light opens on the wet floor / water
      beat(1.6, () => {
        const [x, y] = at(0.05 + Math.random() * 0.9, v0 + Math.random() * (v1 - v0));
        brush.preset('water.ripple', x, y, W * 0.22);
      });
    }
    if (fx?.shafts) beat(11, () => brush.preset('light.ray', W * (0.2 + Math.random() * 0.6), -H * 0.02, H * 0.75), 3);
    // client 2026-12-13 (ホームの魔法は光ではなく墨と筆で、動きに墨がついてくる): each member's ink magic, following where
    // their figure is drawn now (its idle motion included) — a light tick reads the figures' boxes and paints by planet
    const mode = fx?.ink;
    // the front layer (ink passing in front of the figure) only where it carries the look — the Moon's strokes round the
    // person and Saturn's splats over the floor; elsewhere one layer is cheaper on a phone (a second full-screen canvas
    // cost ~10fps under the 4× throttle)
    const fr = mode === 'aura' || mode === 'splash' ? front : brush;
    // the ink's colour: the member's own (their name-tag dot) when there is one, else the planet's — deep shade ink on the
    // bright homes (it reads as ink on gold), its light and accent on the night ones
    const pal = brushPalette(planet);
    const bright = planet === 'saturn' || planet === 'jupiter' || planet === 'venus' || planet === 'uranus';
    const inkOf = (c?: string) => c ?? (bright ? (Math.random() < 0.6 ? pal.shade : pal.accent) : Math.random() < 0.6 ? pal.accent : pal.light);
    if (mode) {
      const host = () => document.querySelector<HTMLElement>('[data-testid=ac-figure]')?.offsetParent as HTMLElement | null;
      type Seen = { x: number; y: number; t: number; vx: number; vy: number; next: number; circle: number; dance: number };
      const seen = new Map<Element, Seen>();
      const boxOf = (el: HTMLElement, o: DOMRect) => {
        const inner = el.querySelector<HTMLElement>('[data-idle]') ?? el;
        const r = inner.getBoundingClientRect();
        return { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2, w: r.width, h: r.height, bottom: r.bottom - o.top, top: r.top - o.top, left: r.left - o.left, right: r.right - o.left };
      };
      const tick = () => {
        if (document.hidden) return;
        const o = host()?.getBoundingClientRect();
        if (!o) return;
        const now = performance.now() / 1000;
        for (const el of figures()) {
          const b = boxOf(el, o);
          if (b.w < 4) continue;
          const c = inkOf(el.dataset.dot || undefined);
          const s0 = seen.get(el);
          const dt = s0 ? Math.max(0.05, now - s0.t) : 1;
          const vx = s0 ? (b.x - s0.x) / dt : 0;
          const vy = s0 ? (b.y - s0.y) / dt : 0;
          const st: Seen = s0 ?? { x: b.x, y: b.y, t: now, vx: 0, vy: 0, next: now + Math.random() * 0.8, circle: now + Math.random() * 1.5, dance: now + 1 + Math.random() * 3 };
          st.vx = st.vx * 0.6 + vx * 0.4;
          st.vy = st.vy * 0.6 + vy * 0.4;
          st.x = b.x;
          st.y = b.y;
          st.t = now;
          seen.set(el, st);
          const fly = el.dataset.role === 'fly';
          const k = kNow();
          if (mode === 'aura') {
            // the Moon: a brush-painted circle under the feet (redrawn before the last one lifts), ink plumes rising —
            // denser while rising, wisps trailing while drifting — and now and then a stroke dancing round them
            // a figure standing taller than the screen (the near one) has its feet below the edge: the circle waits, and its
            // plumes rise from the bottom edge itself — ink coming up from below
            const feet0 = b.bottom - b.h * (fly ? 0.02 : 0.015);
            const feet = Math.min(feet0, o.height - 18);
            const wq = Math.min(b.w, 170);
            if (now >= st.circle && feet0 <= o.height - 6) {
              brush.preset('ink.circle', b.x, feet, Math.max(26, wq * (fly ? 0.6 : 0.8)), c);
              st.circle = now + 4.2 + Math.random() * 0.6;
            }
            if (now >= st.next) {
              const rising = st.vy < -2;
              // the plumes rise round the silhouette (either side), leaning away from the drift
              const side = Math.random() < 0.5 ? -1 : 1;
              brush.preset('ink.aura', b.x + side * wq * 0.42 + (Math.abs(st.vx) > 1.5 ? -Math.sign(st.vx) * wq * 0.12 : 0), feet, Math.max(22, wq * (rising ? 0.62 : 0.48)), c);
              st.next = now + (rising ? 0.6 : 1) / k;
            }
            if (now >= st.dance) {
              // a stroke round the figure: drawn once behind, once in front (the swirl reads as circling them)
              const yy = b.top + b.h * (0.35 + Math.random() * 0.35);
              (Math.random() < 0.5 ? fr : brush).preset('ink.dance', b.x, yy, Math.max(30, wq * 0.8), c);
              st.dance = now + (2 + Math.random() * 2) / k;
            }
          } else if (now >= st.next) {
            // round 4: every mini keeps a visible ink life of its own planet, sized to the mini (the far ones small)
            const sz = Math.max(18, b.w * 0.95);
            const either = Math.random() < 0.5 ? fr : brush;
            const moving = Math.hypot(st.vx, st.vy) > 2;
            const back = (k2 = 0.3) => ({ x: b.x - Math.sign(st.vx || 1) * b.w * k2, y: b.y - Math.sign(st.vy) * b.h * 0.1 });
            if (mode === 'wing') {
              // dabs flicked off the wingtips with each flap, a trail behind the wander, now and then a stroke round them
              const side = Math.random() < 0.5;
              fr.preset('ink.dab', side ? b.left + b.w * 0.1 : b.right - b.w * 0.1, b.top + b.h * (0.18 + Math.random() * 0.25), Math.max(9, b.w * 0.2), c);
              if (moving) brush.preset('ink.dab', back(0.35).x, back(0.35).y, Math.max(8, b.w * 0.16), c);
              if (Math.random() < 0.3) either.preset('ink.dance', b.x, b.y, sz * 0.9, c);
              st.next = now + (0.4 + Math.random() * 0.25) / k;
            } else if (mode === 'wake') {
              brush.preset('ink.wake', b.x - Math.sign(st.vx || 1) * b.w * 0.1, b.bottom - b.h * 0.06, sz * 1.2, c);
              if (Math.random() < 0.55) fr.preset('ink.swirl', b.x + (Math.random() - 0.5) * b.w * 0.5, b.bottom - b.h * 0.02, sz * 0.45, c);
              st.next = now + (0.7 + Math.random() * 0.4) / k;
            } else if (mode === 'drift') {
              // a cloud or a balloon: a small ink plume curling up off it, a swirl left behind as it sways
              if (Math.random() < 0.6) either.preset('ink.aura', b.x + (Math.random() - 0.5) * b.w * 0.7, b.bottom - b.h * 0.1, sz * 0.6, c);
              else either.preset('ink.swirl', back(0.4).x, b.bottom - b.h * 0.2, sz * 0.6, c);
              if (Math.random() < 0.3) fr.preset('ink.dance', b.x, b.y, sz * 0.85, c);
              st.next = now + (0.65 + Math.random() * 0.45) / k;
            } else if (mode === 'bubble') {
              // strokes swept round the bubble's skin, a swirl and a ring in the water below
              (Math.random() < 0.5 ? fr : brush).preset('ink.dance', b.x, b.y, Math.max(18, b.w * 0.62), c);
              if (Math.random() < 0.55) brush.preset(Math.random() < 0.5 ? 'ink.swirl' : 'water.ripple', b.x + (Math.random() - 0.5) * b.w * 0.6, b.bottom - b.h * 0.05, sz * 0.6, c);
              st.next = now + (0.65 + Math.random() * 0.4) / k;
            } else if (mode === 'ice') {
              // a book: page-arcs of ink flicking over it, frost flecks drifting off
              if (Math.random() < 0.7) either.preset('ink.arc', b.x, b.top + b.h * 0.55, sz * 0.9, c);
              fr.preset('ink.fleck', b.x, b.top + b.h * 0.35, b.w * 0.7, c);
              st.next = now + (0.6 + Math.random() * 0.4) / k;
            } else st.next = now + 9;
            // iPhone budget: the next beat comes later for the small (far) minis, and later again as the frame time slips
            st.next = now + (st.next - now) * (b.w < 44 ? 2.2 : 1.4) / Math.min(1, adaptNow() + 0.25);
          }
        }
      };
      const iv = window.setInterval(tick, 220);
      timers.push(iv);
      // Saturn: each kororin's landing (the hop's loop ends on the ground) — a splat, and an arc over the hop
      if (mode === 'splash') {
        const land = (e: AnimationEvent) => {
          if (e.animationName !== 'ac-idle-hop' || document.hidden) return;
          const el = e.target as HTMLElement;
          const fig = el.closest<HTMLElement>('[data-testid=ac-figure]');
          const o = host()?.getBoundingClientRect();
          if (!fig || !o) return;
          const b = boxOf(fig, o);
          const c = inkOf(fig.dataset.dot || undefined);
          fr.preset('ink.splat', b.x, b.bottom - b.h * 0.04, Math.max(16, b.w * 0.6), c);
          if (Math.random() < 0.75 * kNow()) brush.preset('ink.arc', b.x, b.bottom - b.h * 0.25, Math.max(16, b.w * 0.8), c);
        };
        window.addEventListener('animationiteration', land);
        unhook.push(() => window.removeEventListener('animationiteration', land));
      }
    }
    if (fx?.flecks) beat(0.5, () => brush.preset('ink.fleck', W * (0.05 + Math.random() * 0.9), H * (0.02 + Math.random() * 0.35), W * 0.12, Math.random() < 0.5 ? '#c9b8ff' : '#e9e6ff'));
    (window as unknown as { __acFx?: () => { adapt: number; avg: number } }).__acFx = () => ({ adapt, avg });
    return () => {
      cancelAnimationFrame(raf);
      for (const t of timers) (window.clearTimeout(t), window.clearInterval(t));
      for (const u of unhook) u();
      brush.motes(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brush, front, key, stage.src, planet]);
  return (
    <>
      <BrushLayer ref={brush.ref} planet={planet} max={stage.fx?.ink === 'aura' || stage.fx?.ink === 'splash' ? 80 : stage.fx?.ink ? 100 : 300} zIndex={1} />
      {(stage.fx?.ink === 'aura' || stage.fx?.ink === 'splash') && <BrushLayer ref={front.ref} planet={planet} max={32} zIndex={58} />}
    </>
  );
}
