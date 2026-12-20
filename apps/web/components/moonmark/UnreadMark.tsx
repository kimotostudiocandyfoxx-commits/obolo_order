'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { lightMode } from '@/lib/perf/lightMode';
import { layoutFor, paintPart, paintSpark } from './markCompose';
import { countGlyphs, markLabel, variantFromUrl, variantInfo, type UnreadVariant } from './unreadMark';

/**
 * The unread-message mark: a hand-painted marker that sits on a friend / a list row (variants in unreadMark.ts, art in markAtlas.ts).
 * Plain DOM + small 2D canvases painted from ONE shared atlas, so it costs the 3D scene nothing (no material, no draw call).
 * Idle: a gentle bob / tilt. A NEW message (n goes up, or `arrive` changes) pops it and shimmers a few white brush dabs for ~0.9 s.
 * Static (no motion at all) in light mode, with prefers-reduced-motion, or with `still`.
 * Taps: by default the mark ignores the pointer (it sits on a friend; tapping the friend shows the latest line). With `onTap` it is a button with a 44 px hit area.
 */
export type UnreadMarkProps = {
  n: number;
  variant?: UnreadVariant;
  /** size factor; 1 = the plaza size on an iPad */
  scale?: number;
  still?: boolean;
  /** change this number to play the arrival once more (the lab's button) */
  arrive?: number;
  onTap?: () => void;
  style?: CSSProperties;
  /** per-instance phase of the idle motion (default from n) */
  seed?: number;
};

const CSS = `
.mkm{position:relative;display:inline-block;line-height:0;pointer-events:none;-webkit-tap-highlight-color:transparent}
.mkm-b{display:inline-block;position:relative}
.mkm canvas{display:block;position:absolute;left:0;top:0}
.mkm-i:not(.mkm-m) .mkm-b{animation:mkmBob var(--dur) ease-in-out var(--del) infinite alternate;transform-origin:50% 90%}
.mkm-i.mkm-m .mkm-p{animation:mkmBob var(--dur) ease-in-out var(--del) infinite alternate;transform-origin:50% 60%}
.mkm-pa{animation:mkmPopA .46s cubic-bezier(.3,1.5,.5,1) both}
.mkm-pb{animation:mkmPopB .46s cubic-bezier(.3,1.5,.5,1) both}
.mkm-sp{animation:mkmSpark .95s ease-out both;pointer-events:none}
@keyframes mkmBob{from{transform:translateY(0) rotate(var(--r0))}to{transform:translateY(calc(var(--dy) * -1)) rotate(var(--r1))}}
@keyframes mkmPopA{0%{transform:scale(.5) rotate(-10deg);opacity:0}55%{transform:scale(1.15) rotate(3deg);opacity:1}100%{transform:scale(1) rotate(0);opacity:1}}
@keyframes mkmPopB{0%{transform:scale(.5) rotate(-10deg);opacity:0}55%{transform:scale(1.15) rotate(3deg);opacity:1}100%{transform:scale(1) rotate(0);opacity:1}}
@keyframes mkmSpark{0%{opacity:0;transform:scale(.7)}22%{opacity:1}100%{opacity:0;transform:scale(1.18)}}
`;
let styled = false;
function ensureStyle() {
  if (styled || typeof document === 'undefined') return;
  styled = true;
  const el = document.createElement('style');
  el.setAttribute('data-mkm', '');
  el.textContent = CSS;
  document.head.appendChild(el);
}

function reducedMotion(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

export function UnreadMark({ n, variant, scale = 1, still, arrive = 0, onTap, style, seed }: UnreadMarkProps) {
  const v = useMemo(() => variant ?? variantFromUrl(), [variant]);
  const info = variantInfo(v);
  const [calm, setCalm] = useState(true); // static until we know (also on the server)
  const [pulse, setPulse] = useState(0);
  const prevN = useRef(n);
  const prevArrive = useRef(arrive);
  const layout = useMemo(() => layoutFor(v, n), [v, n]);
  useLayoutEffect(() => { ensureStyle(); }, []);
  useEffect(() => { setCalm(!!still || lightMode() || reducedMotion()); }, [still]);
  // a new message: the count went up (not on the first render) or the lab asked for it
  useEffect(() => {
    const up = n > prevN.current, ask = arrive !== prevArrive.current;
    prevN.current = n; prevArrive.current = arrive;
    if ((up || ask) && !calm) setPulse((p) => p + 1);
  }, [n, arrive, calm]);
  const dpr = 2;
  const canv = useRef<(HTMLCanvasElement | null)[]>([]);
  const spark = useRef<HTMLCanvasElement | null>(null);
  useLayoutEffect(() => { layout.parts.forEach((p, i) => { const cv = canv.current[i]; if (cv) paintPart(cv, p, scale, dpr); }); }, [layout, scale]);
  useLayoutEffect(() => { if (pulse && spark.current) paintSpark(spark.current, layout.w * scale, layout.h * scale, 12 * scale, pulse + (seed ?? n), dpr); }, [pulse, layout, scale, seed, n]);
  if (countGlyphs(n).length === 0) return null;
  const W = layout.w * scale, H = layout.h * scale;
  const del = -(((seed ?? n * 7) % 13) / 13) * info.idle.dur;
  const rot = info.idle;
  const multi = layout.parts.length > 1;
  const cssVars = { '--dur': `${rot.dur}s`, '--dy': `${rot.dy * scale}px`, '--r0': `${rot.r0}deg`, '--r1': `${rot.r1}deg`, '--del': `${del}s` } as CSSProperties;
  const body = (
    <span className={pulse ? (pulse % 2 ? 'mkm-pa' : 'mkm-pb') : undefined} style={{ display: 'inline-block', transformOrigin: '50% 85%' }}>
      <span className={`${calm ? '' : 'mkm-i'}${multi ? ' mkm-m' : ''}`} style={{ display: 'inline-block', ...cssVars }}>
        <span className="mkm-b" style={{ width: W, height: H, display: 'inline-block', position: 'relative', ...(calm && !multi ? { transform: `rotate(${(rot.r0 + rot.r1) / 2}deg)` } : null) }}>
          {layout.parts.map((p, i) => (
            <span key={i} className="mkm-p" style={{ position: 'absolute', left: p.x * scale, top: p.y * scale, width: p.w * scale, height: p.h * scale, ...(multi ? ({ '--del': `${-p.bob.delay}s`, '--dy': `${rot.dy * scale * p.bob.amp}px`, '--r0': '0deg', '--r1': '0deg' } as CSSProperties) : null) }}>
              <canvas ref={(el) => { canv.current[i] = el; }} style={{ width: '100%', height: '100%' }} />
            </span>
          ))}
        </span>
      </span>
    </span>
  );
  const sp = 12 * scale;
  const sparkEl = pulse > 0 && !calm ? (
    <canvas key={`s${pulse}`} ref={spark} className="mkm-sp" aria-hidden style={{ position: 'absolute', left: -sp, top: -sp, width: W + sp * 2, height: H + sp * 2 }} />
  ) : null;
  const common = { 'data-unread': n, 'data-unread-variant': v, role: 'img' as const, 'aria-label': markLabel(n) };
  if (onTap) {
    return (
      <button type="button" {...common} onClick={onTap} className="mkm" style={{ pointerEvents: 'auto', border: 'none', background: 'none', padding: 0, cursor: 'pointer', width: W, height: H, minWidth: 44, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', position: 'relative', ...style }}>
        <span style={{ position: 'relative', width: W, height: H, display: 'inline-block' }}>{body}{sparkEl}</span>
      </button>
    );
  }
  return (
    <span {...common} className="mkm" style={{ width: W, height: H, ...style }}>
      {body}
      {sparkEl}
    </span>
  );
}
