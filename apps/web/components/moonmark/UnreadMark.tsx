'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { lightMode } from '@/lib/perf/lightMode';
import { blit, CELLS, getAtlas } from './markAtlas';
import { hasUnread, MARK_H, MARK_LABEL, MARK_W } from './unreadMark';

/**
 * The unread mark: ONE thick dry-brush crescent, shown while something new is waiting. It never shows a number (`n` only decides whether it shows and when a NEW message arrives).
 * Plain DOM + one small 2D canvas painted from the shared atlas (no 3D material, no draw call). Idle: a gentle bob / tilt. A NEW message (n goes up, or `arrive` changes):
 * a pop and ~1 s of six tiny white brush dabs. Static in light mode, with prefers-reduced-motion, or with `still`.
 * Taps: the mark ignores the pointer by default (it sits on a friend / a row); with `onTap` it is a button with a 44 px hit area.
 */
export type UnreadMarkProps = {
  /** the unread count: the mark shows when it is above 0; the value itself is never displayed */
  n: number;
  /** size factor; 1 = 64 px (the plaza at a friend height of 150 px) */
  scale?: number;
  still?: boolean;
  /** change this number to play the arrival again (the lab's button) */
  arrive?: number;
  onTap?: () => void;
  style?: CSSProperties;
  /** per-instance phase of the idle motion */
  seed?: number;
};

const DUR = 3.2, DY = 3, R0 = -4, R1 = 3;
const CSS = `
.mkm{position:relative;display:inline-block;line-height:0;pointer-events:none;-webkit-tap-highlight-color:transparent}
.mkm canvas{display:block;position:absolute;left:0;top:0}
.mkm-i .mkm-b{animation:mkmBob ${DUR}s ease-in-out var(--del) infinite alternate;transform-origin:50% 90%}
.mkm-pa{animation:mkmPopA .46s cubic-bezier(.3,1.5,.5,1) both}
.mkm-pb{animation:mkmPopB .46s cubic-bezier(.3,1.5,.5,1) both}
.mkm-sp{animation:mkmSpark .95s ease-out both;pointer-events:none}
@keyframes mkmBob{from{transform:translateY(0) rotate(${R0}deg)}to{transform:translateY(calc(var(--dy) * -1)) rotate(${R1}deg)}}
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
const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const DPR = 2;

function paintMark(cv: HTMLCanvasElement, scale: number) {
  const atlas = getAtlas(), g = cv.getContext('2d');
  if (!atlas || !g) return;
  cv.width = Math.round(MARK_W * scale * DPR); cv.height = Math.round(MARK_H * scale * DPR);
  g.setTransform(DPR * scale, 0, 0, DPR * scale, 0, 0);
  g.imageSmoothingQuality = 'high';
  blit(g, atlas, CELLS.crescent, 0, 0, MARK_W, MARK_H);
}

/** six tiny white brush dabs around the mark, positions seeded by the arrival number */
function paintSpark(cv: HTMLCanvasElement, w: number, h: number, pad: number, seed: number) {
  const atlas = getAtlas(), g = cv.getContext('2d');
  if (!atlas || !g) return;
  cv.width = Math.round((w + pad * 2) * DPR); cv.height = Math.round((h + pad * 2) * DPR);
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  let s = (seed * 9301 + 49297) % 233280;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + r() * 0.8, k = 0.62 + r() * 0.2, size = 11 + r() * 8;
    blit(g, atlas, CELLS.spark[i % 4], pad + w / 2 + Math.cos(a) * (w / 2 + pad * 0.1) * k * 1.15 - size / 2, pad + h / 2 + Math.sin(a) * (h / 2 + pad * 0.2) * k * 1.2 - size / 2, size, size);
  }
}

export function UnreadMark({ n, scale = 1, still, arrive = 0, onTap, style, seed = 0 }: UnreadMarkProps) {
  const [calm, setCalm] = useState(true); // static until we know (also on the server)
  const [pulse, setPulse] = useState(0);
  const prevN = useRef(n);
  const prevArrive = useRef(arrive);
  const cv = useRef<HTMLCanvasElement | null>(null);
  const spark = useRef<HTMLCanvasElement | null>(null);
  const shown = hasUnread(n);
  useLayoutEffect(() => { ensureStyle(); }, []);
  useEffect(() => { setCalm(!!still || lightMode() || reducedMotion()); }, [still]);
  // a NEW message: the count went up (not on the first render) or the lab asked for it
  useEffect(() => {
    const up = n > prevN.current, ask = arrive !== prevArrive.current;
    prevN.current = n; prevArrive.current = arrive;
    if ((up || ask) && !calm) setPulse((p) => p + 1);
  }, [n, arrive, calm]);
  useLayoutEffect(() => { if (shown && cv.current) paintMark(cv.current, scale); }, [shown, scale]);
  useLayoutEffect(() => { if (pulse && spark.current) paintSpark(spark.current, MARK_W * scale, MARK_H * scale, 12 * scale, pulse + seed); }, [pulse, scale, seed]);
  const del = useMemo(() => `${-((seed % 13) / 13) * DUR}s`, [seed]);
  if (!shown) return null;
  const W = MARK_W * scale, H = MARK_H * scale, sp = 12 * scale;
  const body = (
    <span className={pulse ? (pulse % 2 ? 'mkm-pa' : 'mkm-pb') : undefined} style={{ display: 'inline-block', transformOrigin: '50% 85%' }}>
      <span className={calm ? undefined : 'mkm-i'} style={{ display: 'inline-block', ['--del' as string]: del, ['--dy' as string]: `${DY * scale}px` }}>
        <span className="mkm-b" style={{ width: W, height: H, display: 'inline-block', position: 'relative', ...(calm ? { transform: `rotate(${(R0 + R1) / 2}deg)` } : null) }}>
          <canvas ref={cv} style={{ width: '100%', height: '100%' }} />
        </span>
      </span>
    </span>
  );
  const sparkEl = pulse > 0 && !calm ? <canvas key={`s${pulse}`} ref={spark} className="mkm-sp" aria-hidden style={{ position: 'absolute', left: -sp, top: -sp, width: W + sp * 2, height: H + sp * 2 }} /> : null;
  const common = { 'data-unread': 'mark', role: 'img' as const, 'aria-label': MARK_LABEL };
  if (onTap) {
    return (
      <button type="button" {...common} onClick={onTap} className="mkm" style={{ pointerEvents: 'auto', border: 'none', background: 'none', padding: 0, cursor: 'pointer', width: W, height: H, minWidth: 44, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', position: 'relative', ...style }}>
        <span style={{ position: 'relative', width: W, height: H, display: 'inline-block' }}>{body}{sparkEl}</span>
      </button>
    );
  }
  return <span {...common} className="mkm" style={{ width: W, height: H, ...style }}>{body}{sparkEl}</span>;
}
