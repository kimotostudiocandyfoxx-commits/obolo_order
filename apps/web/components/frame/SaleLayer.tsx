'use client';

import type { CSSProperties } from 'react';
import { FRAME_GEO, frameBox } from './frameGeometry';
import { useEffect, useRef, useState } from 'react';
import { loadTitleFont, titleFamily } from './fonts';
import { fillInkCentred } from '@/lib/frame/eightMark';
import type { FrameTheme } from './themes';
import type { SaleVariant } from '@/lib/work/sale';

/**
 * The FOR-SALE look of the winged frame (owner 2026-12-19; flat 8 yen per work). Shape plus the numeral 8, never colour alone; the picture is mostly wrapped
 * and only a small round teaser window shows it:
 *   a  the normal round frame, its picture wrapped in cream paper with two round peepholes (upper = teaser crop, lower = a coin with 8)
 *   b  (default) a FIGURE-8 frame: two honey-wood rings stacked (upper = teaser window, lower = a smaller coin ring with 8), wings as usual, no plate
 *   c  the normal round frame, wrapped, with a band across and a wax seal with 8; one small round teaser window above the band
 * `unwrap`: the wrap opens (a / c: it swells and fades; b: the two rings drift apart and fade) while the normal frame underneath is shown (WingedContainer).
 * Cheap: DOM only, no new images (the ring art is the kit's own), one small crop of the picture.
 */
export const saleSeed = (s: string) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
/**
 * where the teaser peeks (0..1 of the picture, the centre of a 2.1x crop): always in the picture's middle band (owner 12/19: a peek near
 * the top showed a dark strip: a night sky band of the art, or, on the flying frames, the empty fill past the picture's edge). The 2.1x
 * window spans +-0.238 of the picture, so a centre in 0.38..0.62 keeps it well inside on every side, on the subject.
 */
export const salePeek = (seed: number) => ({ ox: 0.38 + ((seed % 25) / 100), oy: 0.4 + (((seed >> 4) % 21) / 100) });
const PAPER = 'radial-gradient(circle at 35% 28%, #fffaf0 0%, #f7ecd2 62%, #ecdcb8 100%)';
const WOOD = 'linear-gradient(135deg,#f3c983,#d49a4a 45%,#9a5f2a)';

export const SALE_CSS = `
@keyframes sf-open{0%{opacity:1;transform:scale(1) rotate(0)}100%{opacity:0;transform:scale(1.4) rotate(var(--sr,5deg))}}
@keyframes sf-up{0%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(-34%) scale(1.1)}}
@keyframes sf-down{0%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(38%) scale(1.1)}}
@keyframes sf-in{0%{opacity:0;transform:scale(.78)}100%{opacity:1;transform:none}}
@keyframes sf-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.045)}}
@media (prefers-reduced-motion: reduce){.sf,.sf *{animation-duration:.01s!important}}
`;

function Ring({ size, th, style }: { size: number; th: FrameTheme; style: CSSProperties }) {
  const s: CSSProperties = { position: 'absolute', width: size, height: size, ...style };
  // eslint-disable-next-line @next/next/no-img-element
  if (th.art.frame) return <img src={th.art.frame} alt="" draggable={false} style={{ ...s, filter: 'drop-shadow(0 2px 2px rgba(60,35,10,.3))' }} />;
  return <div style={{ ...s, borderRadius: '50%', boxSizing: 'border-box', border: `${size * 0.11}px solid transparent`, background: `${WOOD} border-box`, WebkitMask: 'linear-gradient(#000 0 0) padding-box, linear-gradient(#000 0 0)', WebkitMaskComposite: 'xor', filter: 'drop-shadow(0 2px 2px rgba(60,35,10,.3))' } as CSSProperties} />;
}

function Teaser({ src, size, seed, style }: { src: string; size: number; seed: number; style: CSSProperties }) {
  // a small crop of the picture (not the whole): zoomed 2.1x about a point that depends on the work
  const pk = salePeek(seed), ox = pk.ox * 100, oy = pk.oy * 100;
  return (
    <div style={{ position: 'absolute', width: size, height: size, borderRadius: '50%', overflow: 'hidden', background: '#f3e6cf', ...style }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scale(2.1)', transformOrigin: `${ox}% ${oy}%`, display: 'block', maxWidth: 'none' }} />
      <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', boxShadow: 'inset 0 0 8px 1px rgba(50,25,5,.45)' }} />
    </div>
  );
}

/** the numeral 8, painted on a canvas and centred by its INK bounding box (lib/frame/eightMark.ts), so it sits in the middle of the coin at any size / DPR / face */
function EightGlyph({ size, th, wax }: { size: number; th: FrameTheme; wax: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let on = true;
    void loadTitleFont(th, '8').then(() => on && setTick((t) => t + 1));
    return () => { on = false; };
  }, [th]);
  const dpr = typeof window === 'undefined' ? 1 : Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.scale(dpr, dpr);
    g.font = `900 ${size * 0.66}px ${titleFamily(th)}`;
    g.fillStyle = wax ? '#ffe9d6' : '#4a3220';
    fillInkCentred(g, '8', size / 2, size / 2);
  }, [size, th, wax, dpr, tick]);
  return <canvas ref={ref} width={Math.ceil(size * dpr)} height={Math.ceil(size * dpr)} data-testid="sale-eight-glyph" style={{ position: 'absolute', left: '50%', top: '50%', width: size, height: size, transform: 'translate(-50%,-50%)', pointerEvents: 'none' }} />;
}

function Coin({ size, th, style, wax = false }: { size: number; th: FrameTheme; style: CSSProperties; wax?: boolean }) {
  return (
    <div
      style={{ position: 'absolute', width: size, height: size, borderRadius: '50%', display: 'grid', placeItems: 'center', boxSizing: 'border-box', ...(wax ? { background: 'radial-gradient(circle at 35% 30%, #d8715a, #b5523a 55%, #8f3a28)', border: `${Math.max(1.5, size * 0.05)}px solid #7a2e20`, boxShadow: 'inset 0 -2px 3px rgba(60,15,5,.4), 0 2px 3px rgba(60,35,10,.4)' } : { background: PAPER, border: `${Math.max(1.5, size * 0.045)}px solid #c8a06a`, boxShadow: 'inset 0 0 0 2px rgba(255,255,255,.6), inset 0 -2px 3px rgba(190,150,98,.3)' }), ...style }}
      data-testid="sale-eight"
    >
      <EightGlyph size={size} th={th} wax={wax} />
    </div>
  );
}

export function SaleLayer({ d, th, src, variant, unwrap }: { d: number; th: FrameTheme; src: string; variant: SaleVariant; unwrap: boolean }) {
  const box = frameBox(d), cx = box.w / 2, cy = d * FRAME_GEO.ring.cy;
  const seed = saleSeed(src);
  const hr = d * th.hole;
  const out = unwrap ? { animation: 'sf-open .5s ease-in both' } : { animation: 'sf-pulse 3.2s ease-in-out infinite' };
  if (variant === 'b') {
    // two stacked rings, the figure 8
    const du = d * 0.68, dl = d * 0.48, uy = d * 0.38, ly = d * 0.88;
    const hu = du * th.hole * 1.0, hl = dl * th.hole * 1.0;
    return (
      <div className="sf" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} data-testid="sale-layer" data-variant="b" data-unwrap={unwrap ? 1 : 0}>
        <div style={{ position: 'absolute', inset: 0, ...(unwrap ? { animation: 'sf-up .5s ease-in both' } : { animation: 'sf-pulse 3.2s ease-in-out infinite' }), transformOrigin: `${cx}px ${uy}px` }}>
          <Teaser src={src} size={hu * 2} seed={seed} style={{ left: cx - hu, top: uy - hu }} />
          <Ring size={du} th={th} style={{ left: cx - du / 2, top: uy - du / 2 }} />
        </div>
        <div style={{ position: 'absolute', inset: 0, ...(unwrap ? { animation: 'sf-down .5s ease-in both' } : { animation: 'sf-pulse 3.2s .4s ease-in-out infinite' }), transformOrigin: `${cx}px ${ly}px` }}>
          <Coin size={hl * 2} th={th} style={{ left: cx - hl, top: ly - hl }} />
          <Ring size={dl} th={th} style={{ left: cx - dl / 2, top: ly - dl / 2 }} />
        </div>
      </div>
    );
  }
  // a / c: the wrap sits inside the normal ring (the picture is under it)
  const wrap = (
    <div style={{ position: 'absolute', left: cx - hr, top: cy - hr, width: hr * 2, height: hr * 2, borderRadius: '50%', background: PAPER, boxShadow: 'inset 0 0 10px 2px rgba(120,80,30,.28)', overflow: 'hidden' }}>
      <svg width="100%" height="100%" viewBox="0 0 100 100" aria-hidden style={{ position: 'absolute', inset: 0 }}>
        <path d="M6 30 L94 70 M12 78 L88 22 M50 2 L50 98" stroke="rgba(150,110,60,.22)" strokeWidth="1.1" fill="none" />
        <path d="M50 2 C 44 10, 56 14, 50 22" stroke="rgba(150,110,60,.4)" strokeWidth="1.4" fill="none" />
      </svg>
    </div>
  );
  if (variant === 'a') {
    const wu = d * 0.31, wl = d * 0.27;
    return (
      <div className="sf" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', ['--sr' as string]: '5deg', ...out, transformOrigin: `${cx}px ${cy}px` }} data-testid="sale-layer" data-variant="a" data-unwrap={unwrap ? 1 : 0}>
        {wrap}
        <Teaser src={src} size={wu} seed={seed} style={{ left: cx - wu / 2, top: cy - d * 0.16 - wu / 2 }} />
        <div style={{ position: 'absolute', left: cx - wu / 2 - 2, top: cy - d * 0.16 - wu / 2 - 2, width: wu + 4, height: wu + 4, borderRadius: '50%', border: `${Math.max(2, d * 0.022)}px solid #c98b42`, boxSizing: 'border-box' }} />
        <Coin size={wl} th={th} style={{ left: cx - wl / 2, top: cy + d * 0.2 - wl / 2 }} />
        <div style={{ position: 'absolute', left: cx - wl / 2 - 2, top: cy + d * 0.2 - wl / 2 - 2, width: wl + 4, height: wl + 4, borderRadius: '50%', border: `${Math.max(2, d * 0.022)}px solid #c98b42`, boxSizing: 'border-box' }} />
      </div>
    );
  }
  // c: a band across with a wax seal, one teaser window above
  const wu = d * 0.28, ws = d * 0.26;
  return (
    <div className="sf" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', ['--sr' as string]: '-5deg', ...out, transformOrigin: `${cx}px ${cy}px` }} data-testid="sale-layer" data-variant="c" data-unwrap={unwrap ? 1 : 0}>
      {wrap}
      <Teaser src={src} size={wu} seed={seed} style={{ left: cx - wu / 2, top: cy - d * 0.2 - wu / 2 }} />
      <div style={{ position: 'absolute', left: cx - wu / 2 - 2, top: cy - d * 0.2 - wu / 2 - 2, width: wu + 4, height: wu + 4, borderRadius: '50%', border: `${Math.max(2, d * 0.022)}px solid #c98b42`, boxSizing: 'border-box' }} />
      <div style={{ position: 'absolute', left: cx - hr, top: cy + d * 0.01, width: hr * 2, height: d * 0.17, background: 'linear-gradient(180deg,#e9d4a6,#d9bd88)', borderTop: '2px solid #b99358', borderBottom: '2px solid #b99358', boxShadow: '0 2px 3px rgba(80,50,20,.3)'}} />
      <Coin wax size={ws} th={th} style={{ left: cx - ws / 2, top: cy + d * 0.095 - ws / 2 }} />
    </div>
  );
}
