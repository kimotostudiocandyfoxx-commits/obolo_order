'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { BRUSH_FONT_HREF, hand, loadStrokes, type StrokeCss } from '@/components/talk/BrushLyric';

/**
 * Client 2026-12-13 (名前タグがキャラと一緒に動くように、この世界に合う見た目に): a member's name on a home, written in the
 * brush font (Yuji Syuku) over a faint ink-brush band (the 筆 chat's backdrop stroke, dark ink with a touch of their
 * colour), a tiny seal in their colour, inked in softly. It follows its figure every frame — the hop, the float, the
 * drift and the finger's drag — read from the figure's own drawn box (`follow`, transforms included): `ax`/`ay` the
 * point of that box it hangs from (fractions), `dy` px below it. `at` is where it stands before the first frame (and
 * with reduced motion). It stays on the screen and never takes a tap.
 */
export function AcNameTag({
  follow,
  at,
  ax = 0.5,
  ay = 1,
  dy = 0,
  name,
  dot,
  size,
  opacity = 1,
  z,
  H,
  children,
}: {
  follow: RefObject<HTMLElement | null>;
  at: { x: number; y: number };
  ax?: number;
  ay?: number;
  dy?: number;
  name: string;
  dot?: string;
  size: number;
  opacity?: number;
  z: number;
  H: number;
  children?: ReactNode;
}) {
  const tag = useRef<HTMLSpanElement>(null);
  const [st, setSt] = useState<StrokeCss | null>(null);
  const colour = dot ?? '#f0d796';
  const h = hand(`${colour}${name}`);
  useEffect(() => {
    let live = true;
    void loadStrokes().then((s) => live && s.length && setSt(s[Math.floor(h * s.length) % s.length]));
    return () => {
      live = false;
    };
  }, [h]);
  // every frame: hang from the figure's drawn box (relative to the scene)
  const pos = useRef({ ax, ay, dy, H });
  pos.current = { ax, ay, dy, H };
  useLayoutEffect(() => {
    const el = tag.current;
    if (!el) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    let last = '';
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const f = follow.current;
      const host = el.offsetParent as HTMLElement | null;
      if (!f || !host) return;
      const r = f.getBoundingClientRect();
      if (!r.width) return;
      const b = host.getBoundingClientRect();
      const p = pos.current;
      const x = r.left - b.left + r.width * p.ax;
      const y = Math.min(r.top - b.top + r.height * p.ay + p.dy, p.H - size * 2.1);
      const v = `${x.toFixed(1)},${y.toFixed(1)}`;
      if (v === last) return;
      last = v;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [follow, size]);
  return (
    <>
      <link rel="stylesheet" href={BRUSH_FONT_HREF} precedence="default" />
      <style href="ac-name-tag" precedence="default">
        {TAG_CSS}
      </style>
      <span
        ref={tag}
        className="acTag"
        style={
          {
            left: at.x,
            top: Math.min(at.y, H - size * 2.1),
            zIndex: z,
            fontSize: size,
            opacity,
            ['--c' as string]: colour,
            ['--tilt' as string]: `${((h - 0.5) * 4).toFixed(2)}deg`,
            ...(st ? { ['--sImg' as string]: st.img, ['--sSize' as string]: st.size, ['--sPos' as string]: st.pos } : {}),
          } as CSSProperties
        }
        data-testid="ac-name"
      >
        <span className="acTagIn">
          <i className="acTagBand" aria-hidden>
            <i className="acTagInk" />
          </i>
          <i className="acTagSeal" aria-hidden />
          <span className="acTagName">{name}</span>
          {children}
        </span>
      </span>
    </>
  );
}

const TAG_CSS = `
.acTag { position: absolute; pointer-events: none; translate: -50% 0; white-space: nowrap; line-height: 1; will-change: left, top; }
.acTagIn { position: relative; display: inline-flex; align-items: center; gap: .32em; padding: .32em .9em .36em .7em;
  animation: acTagIn .9s cubic-bezier(.25,.7,.2,1) both; }
.acTagName { position: relative; font-family: 'Yuji Syuku', 'Shippori Mincho B1', 'Shippori Mincho', serif; font-weight: 400; letter-spacing: .06em;
  color: #fbf6ea; text-shadow: 0 0 2px rgba(10,6,20,.95), 0 1px 3px rgba(10,6,20,.9), 0 0 9px rgba(10,6,20,.55); }
/* the faint ink band under the name: a brush stroke sprite (the 筆 chat's), dark ink with a touch of the member's colour,
   feathered at both ends; brushed in from the left */
.acTagBand { position: absolute; left: -.2em; right: -.35em; top: 50%; height: 1.75em; translate: 0 -50%; rotate: var(--tilt, 0deg); overflow: hidden;
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 12%, #000 84%, transparent 100%); mask-image: linear-gradient(90deg, transparent 0, #000 12%, #000 84%, transparent 100%);
  animation: acTagWipe .7s cubic-bezier(.3,.7,.2,1) both; }
.acTagInk { position: absolute; inset: 0; background: color-mix(in srgb, var(--c) 22%, #0e0820); opacity: .84; border-radius: 40%;
  -webkit-mask-image: var(--sImg, none); mask-image: var(--sImg, none); -webkit-mask-size: var(--sSize, 100% 100%); mask-size: var(--sSize, 100% 100%);
  -webkit-mask-position: var(--sPos, 0 0); mask-position: var(--sPos, 0 0); -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
  animation: acTagWipeBack .7s cubic-bezier(.3,.7,.2,1) both; }
/* the tiny seal in the member's colour */
.acTagSeal { position: relative; display: block; width: .62em; height: .62em; border-radius: .12em; background: var(--c); rotate: -8deg;
  box-shadow: inset 0 0 0 .08em rgba(255,246,234,.5), 0 0 6px color-mix(in srgb, var(--c) 70%, transparent); opacity: .95;
  animation: acTagSeal .5s cubic-bezier(.3,1.6,.4,1) .45s both; }
@keyframes acTagIn { from { opacity: 0; filter: blur(3px); } to { opacity: 1; filter: blur(0); } }
@keyframes acTagWipe { from { transform: translate3d(-100%,0,0); } to { transform: none; } }
@keyframes acTagWipeBack { from { transform: translate3d(100%,0,0); } to { transform: none; } }
@keyframes acTagSeal { from { opacity: 0; transform: scale(2); } to { opacity: .95; transform: none; } }
@media (prefers-reduced-motion: reduce) { .acTagIn, .acTagBand, .acTagInk, .acTagSeal { animation: none; } }
`;
