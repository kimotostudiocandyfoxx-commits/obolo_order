'use client';

/**
 * Jupiter's own ink (client 2026-12-14: 全惑星を本番レベルに — 木星のパーティーがいちばんベクターっぽい): the shows' flat
 * vector parts (the spinning conic sunburst behind a reveal, the gradient light beams, the paper-rectangle confetti, the
 * rounded black pills) redrawn with the painted brush atlas (public/brush) in the forest's colours — gold, leaf green,
 * cream, a little rust — so they belong to the painting.
 * Every stroke is painted ONCE into a canvas (an atlas sprite tinted once per colour and cached by the atlas), then only
 * moved by CSS transforms / opacity: nothing is repainted per frame, no filter, no glow.
 */

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { loadBrushAtlas, type BrushAtlas, type BrushKind } from '@/lib/brush/atlas';
import { InkStroke } from '@/components/brushui';
import { pick } from '@/lib/brushui/sprites';
import { beamPlan, jupiterInk, burstPlan, leafPlan, type BurstDab } from '@/lib/player/jupiter/ink';

/** the shared brush atlas, once loaded (null until then, or when it cannot load: the callers draw nothing / their fallback) */
export function useBrushAtlas(): BrushAtlas | null {
  const [a, setA] = useState<BrushAtlas | null>(null);
  useEffect(() => {
    let on = true;
    loadBrushAtlas()
      .then((x) => on && setA(x))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  return a;
}

/** one atlas sprite of a kind, by index (wraps) */
export const spriteOf = (atlas: BrushAtlas, kind: BrushKind, i: number) => {
  const list = atlas.byKind[kind];
  return list?.length ? list[((i % list.length) + list.length) % list.length] : null;
};

/** draw planned dabs (centre-relative, in px of a `size` square) into a 2D context */
function paintDabs(g: CanvasRenderingContext2D, atlas: BrushAtlas, dabs: readonly BurstDab[], size: number, k: number) {
  for (const d of dabs) {
    const name = spriteOf(atlas, d.kind, d.sprite);
    if (!name) continue;
    const img = atlas.tint(name, d.colour);
    if (!img) continue;
    const w = d.w * k;
    const h = (w * img.height) / img.width;
    g.save();
    g.globalAlpha = d.alpha;
    g.translate((size / 2 + d.x) * k, (size / 2 + d.y) * k);
    g.rotate(d.rot);
    // a ray's sprite is painted along x: its head at the centre's side, its tail out
    g.drawImage(img, d.anchor === 'start' ? 0 : -w / 2, -h / 2, w, h);
    g.restore();
  }
}

/**
 * The reveal's burst (in place of the conic sunburst): painted rays of gold and leaf-green strokes fanning out from the
 * art, leaves (feather strokes) scattered among them; the whole canvas turns slowly (a CSS rotation, compositor only) and
 * the leaves drift out (a second canvas scaling up a little). `colour` is the beat's colour (one of the stroke tints).
 */
export function LeafBurst({ colour, className, style, seed = 7 }: { colour: string; className?: string; style?: CSSProperties; seed?: number }) {
  const atlas = useBrushAtlas();
  const rays = useRef<HTMLCanvasElement>(null);
  const leaves = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!atlas) return;
    const size = 1000;
    // the buffer: enough for a phone's full screen diagonal at 1×, at most 1100 px (painted once)
    const px = Math.min(1100, Math.round(Math.max(window.innerWidth, window.innerHeight) * 1.25));
    const k = px / size;
    const ink = jupiterInk(colour);
    for (const [cv, plan] of [
      [rays.current, burstPlan(seed, ink)],
      [leaves.current, leafPlan(seed + 1, ink)],
    ] as const) {
      if (!cv) continue;
      cv.width = px;
      cv.height = px;
      const g = cv.getContext('2d');
      if (!g) continue;
      g.clearRect(0, 0, px, px);
      paintDabs(g, atlas, plan, size, k);
    }
  }, [atlas, colour, seed]);
  return (
    <div className={`jiBurst ${className ?? ''}`} style={style} aria-hidden data-testid="jupiter-burst" data-ready={atlas ? '1' : '0'}>
      <canvas ref={rays} className="jiRays" />
      <canvas ref={leaves} className="jiLeaves" />
    </div>
  );
}

/** a short line of words on a stroke of ink (the shows' hints and section names, in place of the rounded black pills) */
export function InkLabel({ children, h = 34, colour = '#1d140a', size, font, color = '#fff6e0', testId, seed }: { children: ReactNode; h?: number; colour?: string; size?: string; font?: string; color?: string; testId?: string; seed?: string }) {
  const key = seed ?? (typeof children === 'string' ? children : 'label');
  return (
    <span className="relative inline-flex items-center justify-center px-6" style={{ minHeight: h, color }} data-testid={testId}>
      <InkStroke sprite={pick('band', key)} h={h} colour={colour} opacity={0.88} style={{ left: 0, right: 0, width: '100%' }} />
      <span className="relative font-black leading-tight" style={{ fontSize: size, fontFamily: font, textShadow: '0 1px 2px rgba(0,0,0,.55)' }}>
        {children}
      </span>
    </span>
  );
}

/** the confetti's painted bits: a small set of tinted glitter / mote / leaf sprites, made once per colour list */
export function confettiSprites(atlas: BrushAtlas, colours: readonly string[]): HTMLCanvasElement[] {
  const out: HTMLCanvasElement[] = [];
  colours.forEach((c, i) => {
    for (const [kind, j] of [
      ['glitter', i],
      ['mote', i + 2],
      ['feather', i + 1],
    ] as const) {
      const n = spriteOf(atlas, kind, j);
      const img = n ? atlas.tint(n, c) : null;
      if (img) out.push(img);
    }
  });
  return out;
}

/**
 * One party light as painted strokes (in place of a gradient beam with a screen blend): a fan of long ray strokes from
 * the top, in one warm colour, painted once at the beam's own size (never stretched); the party pulses its opacity.
 */
export function PaintedBeam({ colour, seed }: { colour: string; seed: number }) {
  const atlas = useBrushAtlas();
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current;
    if (!atlas || !c) return;
    const w = Math.max(1, Math.round(c.clientWidth));
    const h = Math.max(1, Math.round(c.clientHeight));
    // a light: soft, so half the CSS pixels is plenty (painted once)
    const k = 0.5;
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    const g = c.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, c.width, c.height);
    const dabs = beamPlan(seed, colour, w, h);
    for (const d of dabs) {
      const name = spriteOf(atlas, d.kind, d.sprite);
      const img = name ? atlas.tint(name, d.colour) : null;
      if (!img) continue;
      const sw = d.w * k;
      const sh = (sw * img.height) / img.width;
      g.save();
      g.globalAlpha = d.alpha;
      g.translate(d.x * k, d.y * k);
      g.rotate(d.rot);
      g.drawImage(img, 0, -sh / 2, sw, sh);
      g.restore();
    }
  }, [atlas, colour, seed]);
  return (
    <i>
      <canvas ref={cv} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
    </i>
  );
}

export const SHOW_INK_CSS = `
.jiBurst{position:absolute;left:50%;top:42%;width:150vmax;height:150vmax;margin:-75vmax 0 0 -75vmax;pointer-events:none;animation:jiIn .45s cubic-bezier(.2,1.2,.35,1) both;
 -webkit-mask:radial-gradient(circle,#000 0%,#000 24%,transparent 58%);mask:radial-gradient(circle,#000 0%,#000 24%,transparent 58%)}
.jiBurst canvas{position:absolute;inset:0;width:100%;height:100%}
.jiRays{animation:jiTurn 36s linear infinite;will-change:transform}
.jiLeaves{animation:jiDrift 5.5s ease-out both;will-change:transform,opacity}
@keyframes jiTurn{to{transform:rotate(360deg)}}
@keyframes jiIn{from{transform:scale(.55) rotate(-6deg);opacity:0}to{transform:none;opacity:1}}
@keyframes jiDrift{0%{transform:scale(.7) rotate(0deg);opacity:0}12%{opacity:1}100%{transform:scale(1.18) rotate(8deg);opacity:.75}}
@media (prefers-reduced-motion: reduce){.jiBurst,.jiRays,.jiLeaves{animation:none}}
`;
