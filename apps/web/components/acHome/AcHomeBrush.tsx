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
import { screenCovered } from '@/lib/brush/covered';
import { useEffect } from 'react';
import { BrushLayer, useBrush, type BrushPreset, type InkColour, type InkOpts } from '@/components/brush';
import { INK_BOXES, INK_RATE } from './AcInkLayers';
import { INK_PALETTES, inkSet, mixHex } from '@/lib/acHome/inkPalette';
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
        // the members' ink layers redraw less often as the device slows (30 a second down to 15)
        INK_RATE.fps = Math.round(15 + 15 * Math.max(0, Math.min(1, (adapt - ADAPT.min) / (0.8 - ADAPT.min))));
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
        // (not under a full-screen screen: a member's player or a show hides the home, so nothing is spawned there)
        if (!document.hidden && !screenCovered(document.querySelector('[data-testid=ac-figure]'))) fn();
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
      // client 2026-12-13 (ホーム第3弾：空も動いて): the cloud wisps come more often, drifting slowly across
      beat(3.6, () => {
        const [x, y] = sky();
        brush.preset('sky.cloud', x - W * 0.25, y, W * 0.5);
      }, 0.8);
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
    // client 2026-12-13 (ホーム第3弾): every member's ink is drawn in their own depth — on the layer just behind them or just
    // in front of them (AcInkLayers) — in the planet's colours with only a hint of the member's (inkSet)
    if (mode) {
      const host = () => document.querySelector<HTMLElement>('[data-testid=ac-figure]')?.offsetParent as HTMLElement | null;
      type Seen = { x: number; y: number; t: number; vx: number; vy: number; next: number; ring: number; swirl: number; orbit: number; orbit2: number; dir: 1 | -1; set: string[] };
      const seen = new Map<string, Seen>();
      const boxOf = (el: HTMLElement, o: DOMRect) => {
        const inner = el.querySelector<HTMLElement>('[data-idle]') ?? el;
        const r = inner.getBoundingClientRect();
        return { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2, w: r.width, h: r.height, bottom: r.bottom - o.top, top: r.top - o.top, left: r.left - o.left, right: r.right - o.left };
      };
      type Layer = 'back' | 'front';
      // one mark into a member's own layer (behind or in front of them), in the home's px
      const put = (fid: string, layer: Layer, name: BrushPreset, x: number, y: number, size: number, colours: InkColour, opts?: InkOpts) => {
        const b = INK_BOXES.get(fid);
        if (!b) return;
        // the farthest band's back is the scene's own layer, under everything
        const l = layer === 'front' ? b.front : b.back;
        if (l) l.brush.preset(name, x - l.x, y - l.y, size, colours, opts);
        else brush.preset(name, x, y, size, colours, opts);
      };
      // an elliptical run of dabs from a to a + sweep, split where it crosses behind / in front of the member: the far
      // half (above the centre on screen, sin < 0) behind, the near half in front — so it reads as going round them
      const orbit = (fid: string, x: number, y: number, rx: number, ry: number, a: number, sweep: number, colours: InkColour, o: InkOpts) => {
        const steps: [number, number][] = [];
        let from = a;
        const end = a + sweep;
        const dir = Math.sign(sweep) || 1;
        while (dir > 0 ? from < end - 1e-4 : from > end + 1e-4) {
          // the next crossing of sin = 0 (a multiple of π) in the direction of travel
          const k = dir > 0 ? Math.floor(from / Math.PI + 1e-6) + 1 : Math.ceil(from / Math.PI - 1e-6) - 1;
          const cross = k * Math.PI;
          const to = dir > 0 ? Math.min(end, cross) : Math.max(end, cross);
          steps.push([from, to]);
          from = to;
        }
        const total = Math.abs(sweep) || 1;
        let done = 0;
        for (const [f, t] of steps) {
          const mid = (f + t) / 2;
          const part = Math.abs(t - f);
          put(fid, Math.sin(mid) > 0 ? 'front' : 'back', 'ink.dabs', x, y, rx, colours, { ...o, a0: f, sweep: t - f, ry, dur: (o.dur ?? 0.3) * (part / total), delay: (o.delay ?? 0) + (o.dur ?? 0.3) * (done / total), n: Math.max(1, Math.round(((o.n ?? 12) * part) / total)) });
          done += part;
        }
      };
      const tick = () => {
        if (document.hidden || screenCovered(host())) return;
        const o = host()?.getBoundingClientRect();
        if (!o) return;
        const now = performance.now() / 1000;
        const k = kNow();
        for (const el of figures()) {
          const fid = el.dataset.fid;
          if (!fid || !INK_BOXES.has(fid)) continue;
          const b = boxOf(el, o);
          if (b.w < 4) continue;
          const s0 = seen.get(fid);
          const dt = s0 ? Math.max(0.05, Math.min(0.5, now - s0.t)) : 0.22;
          const vx = s0 ? (b.x - s0.x) / dt : 0;
          const vy = s0 ? (b.y - s0.y) / dt : 0;
          const st: Seen = s0 ?? { x: b.x, y: b.y, t: now, vx: 0, vy: 0, next: now + Math.random() * 0.8, ring: now + 0.4 + Math.random() * 1.5, swirl: now + 1 + Math.random() * 2, orbit: Math.random() * Math.PI * 2, orbit2: Math.random() * Math.PI * 2, dir: Math.random() < 0.5 ? 1 : -1, set: inkSet(planet, el.dataset.dot) };
          st.vx = st.vx * 0.6 + vx * 0.4;
          st.vy = st.vy * 0.6 + vy * 0.4;
          st.x = b.x;
          st.y = b.y;
          st.t = now;
          seen.set(fid, st);
          const cs = st.set;
          const fly = el.dataset.role === 'fly';
          const small = b.w < 44;
          // the far minis' beats come slower, and slower again as the frame time slips
          const slow = (small ? 2 : 1.25) / Math.min(1, adaptNow() + 0.25);
          if (mode === 'aura') {
            // the Moon: dabs orbiting the member (two orbits: one rising round them as a slow spiral, one at the waist),
            // a ring of dabs tapped round the feet, glittering motes drifting up round the silhouette
            const wq = Math.min(b.w, 170);
            const feet0 = b.bottom - b.h * (fly ? 0.02 : 0.015);
            const feet = Math.min(feet0, o.height - 18);
            const om = 2.3 * st.dir;
            const sweep = om * dt;
            // the spiral's height runs feet → head over 7 s, then starts again from the feet
            const ph = ((now / 7 + (fid.length % 7) / 7) % 1);
            const yTop = Math.max(b.top + b.h * 0.12, 30);
            const y1 = feet - (feet - yTop) * ph;
            const dab = Math.max(12, Math.min(18, wq * 0.12));
            orbit(fid, b.x, y1, wq * (0.62 - ph * 0.12), wq * 0.15, st.orbit, sweep, cs, { dab, dur: dt, n: Math.max(3, Math.round(Math.abs(sweep) * 8)), vy: -6, hold: 0.9, glow: true });
            st.orbit += sweep;
            if (k > 1.2 && !small) {
              const sw2 = -om * 0.8 * dt;
              orbit(fid, b.x, b.top + b.h * (fly ? 0.55 : 0.48), wq * 0.72, wq * 0.13, st.orbit2, sw2, cs, { dab: dab * 0.85, dur: dt, hold: 0.35, n: Math.max(2, Math.round(Math.abs(sw2) * 4)) });
              st.orbit2 += sw2;
            }
            if (now >= st.ring && feet0 <= o.height - 6) {
              // the ring round the feet: tapped round from the front, the far half behind them, the near half in front
              orbit(fid, b.x, feet, Math.max(24, wq * (fly ? 0.5 : 0.62)), Math.max(7, wq * (fly ? 0.13 : 0.17)), Math.PI / 2, st.dir * Math.PI * 2, cs, { dab: dab * 1.1, dur: 1.3, hold: 2, n: 30, glow: true });
              st.ring = now + 5 + Math.random();
            }
            if (now >= st.next) {
              // motes of ink glittering up round the silhouette (mostly behind, some in front)
              const side = Math.random() < 0.5 ? -1 : 1;
              const gy = b.top + b.h * (0.25 + Math.random() * 0.7);
              put(fid, Math.random() < 0.35 ? 'front' : 'back', 'ink.glint', b.x + side * wq * (0.3 + Math.random() * 0.25), Math.min(gy, o.height - 10), wq * 0.18, cs, { n: 4, dab: 13, vy: -18 });
              st.next = now + (0.75 / k) * slow;
            }
            if (now >= st.swirl) {
              // a small swirl of motes curling up off them
              const sx = b.x + (Math.random() - 0.5) * wq * 0.9;
              const sy = Math.min(b.top + b.h * (0.3 + Math.random() * 0.5), o.height - 20);
              put(fid, Math.random() < 0.5 ? 'front' : 'back', 'ink.dabs', sx, sy, wq * 0.14, cs, { a0: Math.random() * 6.28, sweep: st.dir * Math.PI * 1.6, ry: wq * 0.1, dab: dab * 0.8, dur: 0.7, hold: 0.6, spread: 10, vy: -22 });
              st.swirl = now + ((2.4 + Math.random() * 1.6) / k) * slow;
            }
            continue;
          }
          if (now < st.next) continue;
          const moving = Math.hypot(st.vx, st.vy) > 2;
          const ld = Math.random() < 0.5 ? 'front' : 'back';
          if (mode === 'wing') {
            // Jupiter: on a flap, dabs burst out from both wing edges with a breath of wind curling away; calm browns
            const wy = b.top + b.h * (0.28 + Math.random() * 0.15);
            const sz = Math.max(16, b.w * 0.45);
            put(fid, ld, 'ink.burst', b.left + b.w * 0.08, wy, sz, cs, { dir: -Math.PI * 0.82, cone: 0.9, dab: Math.max(7, b.w * 0.09), n: small ? 4 : 6 });
            put(fid, ld === 'front' ? 'back' : 'front', 'ink.burst', b.right - b.w * 0.08, wy, sz, cs, { dir: -Math.PI * 0.18, cone: 0.9, dab: Math.max(7, b.w * 0.09), n: small ? 4 : 6 });
            if (moving) put(fid, 'back', 'ink.glint', b.x - Math.sign(st.vx || 1) * b.w * 0.35, b.y, b.w * 0.15, cs, { n: 3, dab: 6, vy: 6 });
            st.next = now + ((0.8 + Math.random() * 0.4) / k) * slow;
          } else if (mode === 'wake') {
            // Mercury: rings of dabs opening from the jellyfish ship in layered watery colours (each ring its own blue or
            // teal), the far half of each ring behind it, the near half in front; the member only a small glow
            const water = ['#3a78b8', '#5aa7d6', '#4fc1b9', '#94dfd9', '#d6f0ff', '#9fd0ff'];
            const fx0 = b.x;
            const fy = b.bottom - b.h * 0.08;
            const rx = Math.max(14, b.w * 0.42);
            for (let r = 0; r < (small ? 1 : 2); r++) {
              const c = water[Math.floor(Math.random() * water.length)]!;
              const c2 = water[Math.floor(Math.random() * water.length)]!;
              orbit(fid, fx0 + (Math.random() - 0.5) * 4, fy, rx * (0.7 + r * 0.22), rx * (0.7 + r * 0.22) * 0.3, Math.PI / 2, Math.PI * 2, [c, c, c2], { dab: Math.max(8, b.w * 0.09), dur: 0.9, hold: 1.2, n: small ? 10 : 14, glow: true, delay: r * 0.45, spread: Math.max(10, b.w * 0.28) });
            }
            // a Van Gogh curl in the water beside it
            const side = Math.random() < 0.5 ? -1 : 1;
            put(fid, 'back', 'ink.dabs', fx0 + side * rx * 1.1, fy + 2, rx * 0.35, water, { a0: Math.random() * 6.28, sweep: side * Math.PI * 1.7, ry: rx * 0.16, dab: Math.max(7, b.w * 0.08), dur: 0.8, hold: 1, spread: 6, glow: true });
            const dot = el.dataset.dot;
            if (dot && Math.random() < 0.6) put(fid, 'front', 'ink.glint', b.x, b.top + b.h * 0.45, b.w * 0.2, [mixHex(dot, '#ffffff', 0.35)], { n: 2, dab: 6, vy: -8 });
            st.next = now + ((2.3 + Math.random() * 1) / k) * slow;
          } else if (mode === 'drift') {
            // Venus: small cloud puffs brushed off the cloud, carrying the painting's clouds on — white and greys,
            // the member only a tiny glint
            const side = Math.random() < 0.5 ? -1 : 1;
            const sky = INK_PALETTES[planet] ?? cs;
            put(fid, Math.random() < 0.7 ? 'back' : 'front', 'ink.puff', b.x + side * b.w * 0.45, b.y + b.h * (Math.random() * 0.3), Math.max(28, b.w * 0.75), sky, { vx: side * Math.max(5, b.w * 0.08), dab: Math.max(5, b.w * 0.06) });
            const dot = el.dataset.dot;
            if (dot && Math.random() < 0.5) put(fid, 'front', 'ink.glint', b.x + side * b.w * 0.2, b.y, b.w * 0.18, [mixHex(dot, '#ffffff', 0.4), '#ffffff'], { n: 2, dab: 6, vy: -6 });
            st.next = now + ((2.6 + Math.random() * 1.2) / k) * slow;
          } else if (mode === 'pastel') {
            // Uranus: thick round pastel dots floating up off the basket, and now and then a circle drawn round the
            // balloon in round pastel dots (the far half behind it, the near half in front)
            put(fid, ld, 'ink.dot', b.x + (Math.random() - 0.5) * b.w * 0.6, b.bottom - b.h * 0.1, Math.max(10, b.w * 0.17), cs, { vy: -Math.max(10, b.w * 0.25) });
            if (now >= st.ring) {
              orbit(fid, b.x, b.top + b.h * 0.42, b.w * 0.68, b.w * 0.24, Math.PI / 2, st.dir * Math.PI * 2, cs, { dab: Math.max(7, b.w * 0.1), dur: 1.1, hold: 1.2, n: small ? 10 : 16 });
              st.ring = now + (3.5 + Math.random() * 2) / k;
            }
            st.next = now + ((0.8 + Math.random() * 0.5) / k) * slow;
          } else if (mode === 'bubble') {
            // Neptune: soft rings of painted dabs opening round the bubble (ink, no added light), a few glints drifting up
            orbit(fid, b.x, b.y, b.w * 0.5, b.w * 0.5, Math.random() * 6.28, st.dir * Math.PI * 2, cs, { dab: Math.max(7, b.w * 0.085), dur: 1, hold: 0.9, n: small ? 10 : 16, spread: Math.max(8, b.w * 0.2) });
            put(fid, 'back', 'ink.glint', b.x, b.top, b.w * 0.3, cs, { n: 3, dab: 6, vy: -14 });
            st.next = now + ((1.4 + Math.random() * 0.7) / k) * slow;
          } else if (mode === 'ice') {
            // Pluto: a page-arc of dabs flicking over the book, frost glints drifting off
            put(fid, ld, 'ink.dabs', b.x, b.top + b.h * 0.6, Math.max(12, b.w * 0.45), cs, { a0: Math.PI, sweep: Math.PI, ry: b.h * 0.35, dab: Math.max(5, b.w * 0.07), dur: 0.45, hold: 0.5, n: 14 });
            put(fid, 'back', 'ink.glint', b.x, b.top + b.h * 0.3, b.w * 0.35, cs, { n: 3, dab: 6, vy: 10 });
            st.next = now + ((0.9 + Math.random() * 0.5) / k) * slow;
          } else if (mode === 'splash') {
            // Saturn: between the hops, a few glints round the kororin (the landings are below)
            put(fid, 'back', 'ink.glint', b.x, b.y, b.w * 0.45, cs, { n: 3, dab: 6, vy: -8 });
            st.next = now + ((1.2 + Math.random() * 0.6) / k) * slow;
          } else st.next = now + 9;
        }
      };
      const iv = window.setInterval(tick, 220);
      timers.push(iv);
      // Saturn: each kororin's landing (the hop's loop ends on the ground) — a splat round the feet (the far half behind
      // it, the near half in front), an arc over the hop; gold and violet with a hint of the member
      if (mode === 'splash') {
        const land = (e: AnimationEvent) => {
          if (e.animationName !== 'ac-idle-hop' || document.hidden) return;
          const el = e.target as HTMLElement;
          const fig = el.closest<HTMLElement>('[data-testid=ac-figure]');
          const o = host()?.getBoundingClientRect();
          const fid = fig?.dataset.fid;
          if (!fig || !o || !fid) return;
          const b = boxOf(fig, o);
          const cs = seen.get(fid)?.set ?? inkSet(planet, fig.dataset.dot);
          const fy = b.bottom - b.h * 0.04;
          put(fid, 'front', 'ink.splat', b.x, fy, Math.max(16, b.w * 0.55), cs);
          orbit(fid, b.x, fy, Math.max(12, b.w * 0.5), Math.max(4, b.w * 0.13), Math.PI / 2, Math.PI * 2, cs, { dab: Math.max(5, b.w * 0.075), dur: 0.35, hold: 0.35, n: 18, spread: Math.max(14, b.w * 0.5) });
          if (Math.random() < 0.75 * kNow()) put(fid, 'back', 'ink.arc', b.x, b.bottom - b.h * 0.25, Math.max(16, b.w * 0.8), cs);
        };
        window.addEventListener('animationiteration', land);
        unhook.push(() => window.removeEventListener('animationiteration', land));
      }
    }
    // client 2026-12-13 (ホーム第3弾：海王星の泡のまわりにやわらかい波紋): soft rings of dabs opening round the floating bubbles
    const bubbles = stage.bits?.floats?.filter((f) => f.kind === 'bubble') ?? [];
    if (bubbles.length)
      beat(1.3, () => {
        const f = bubbles[Math.floor(Math.random() * bubbles.length)]!;
        const [x, y] = at(f.box[0] + f.box[2] / 2, f.box[1] + f.box[3] / 2);
        const r = f.box[2] * stage.iw * cover.s * 0.42;
        brush.preset('ink.dabs', x, y, r, INK_PALETTES.neptune, { ry: r * 0.95, dab: Math.max(3, r * 0.12), n: 22, dur: 0.8, hold: 1.1, spread: r * 0.5, a0: Math.random() * 6.28 });
      });
    // Pluto: as the book's page turns (AcStageBits), glints trail off its edge
    const book = stage.bits?.book;
    if (book) {
      const turn = (e: AnimationEvent) => {
        if (e.animationName !== 'ac-book-page' || document.hidden) return;
        const [ex, ey] = at((book.quad[1]![0] + book.quad[2]![0]) / 2, (book.quad[1]![1] + book.quad[2]![1]) / 2);
        const [sx, sy] = at((book.quad[0]![0] + book.quad[3]![0]) / 2, (book.quad[0]![1] + book.quad[3]![1]) / 2);
        const every = book.every ?? 9;
        for (let i = 0; i < 7; i++) {
          const u = i / 6;
          // the edge swings over the spine: out to the left as far as it was to the right, lifting on the way
          const x = ex + (2 * sx - ex - ex) * u;
          const y = ey + (sy - ey) * u * 0.3 - Math.sin(u * Math.PI) * (ex - sx) * 0.55;
          timers.push(window.setTimeout(() => brush.preset('ink.glint', x, y, 14, INK_PALETTES.pluto, { n: 4, dab: 5, vy: 8 }), (every * (0.16 + u * 0.44)) * 1000));
        }
      };
      window.addEventListener('animationiteration', turn);
      window.addEventListener('animationstart', turn);
      unhook.push(() => (window.removeEventListener('animationiteration', turn), window.removeEventListener('animationstart', turn)));
    }
    if (fx?.flecks) beat(0.5, () => brush.preset('ink.glint', W * (0.05 + Math.random() * 0.9), H * (0.02 + Math.random() * 0.35), W * 0.08, INK_PALETTES[planet] ?? INK_PALETTES.moon, { n: 3, dab: 5, vy: 12 }));
    (window as unknown as { __acFx?: () => { adapt: number; avg: number } }).__acFx = () => ({ adapt, avg });
    return () => {
      cancelAnimationFrame(raf);
      for (const t of timers) (window.clearTimeout(t), window.clearInterval(t));
      for (const u of unhook) u();
      brush.motes(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brush, key, stage.src, planet]);
  // the scene's own layer (sky, falls, flames…) under everything; each member's ink is on the depth-band layers (AcInkLayers)
  return <BrushLayer ref={brush.ref} planet={planet} max={stage.fx?.ink ? 110 : 300} zIndex={1} />;
}
