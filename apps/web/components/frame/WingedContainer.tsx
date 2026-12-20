'use client';

import { SALE_CSS, SaleLayer } from './SaleLayer';
import type { SaleVariant } from '@/lib/work/sale';
import { BrushRing, FrameBevel, LayeredWing, artBoxOf, cardFxOf, wingStyleOf, type CardFx, type WingStyle } from './FrameDeco';
import { FRAME_FONT_CSS, titleFamily, titleWeight } from './fonts';
import { useId, type CSSProperties } from 'react';
import { FRAME_GEO, frameBox } from './frameGeometry';
import { themeOf, type FrameTheme } from './themes';
import type { FrameShape } from '@/lib/frame/shape';

/**
 * WingedContainer: the shared 'content in a round container with small wings on both sides' of every planet (design/spec/winged-frame.md).
 * DOM / SVG / CSS. `d` = ring diameter in px; the box is frameBox(d) (wings reach out to the sides, the plate hangs over the lower edge).
 *   theme   planet theme (components/frame/themes.ts): ring kind + palette (wood for Jupiter), wing tint, plate style, hole radius, optional art
 *   shape   'round' (default) or 'square' (the user's view setting, lib/frame/shape): the same picture, a rounded-square hole and ring
 *   locked  a small painted padlock on the ring's lower-left corner (private / unpublished works; icon only, no wing rule)
 *   small   no plate, no soft shadows (the many idle frames); wings flap by CSS and are still in reduced motion; the frame bobs a little
 * Use: <WingedContainer d={200} src="/…" title="星のうみ" theme="jupiter" />
 */
export const FRAME_CSS = FRAME_FONT_CSS + SALE_CSS + `
@keyframes wf-flapL{from{transform:rotate(calc(var(--ang) * -1 - 16deg))}to{transform:rotate(calc(var(--ang) * -1 + 7deg))}}
@keyframes wf-flapR{from{transform:rotate(calc(var(--ang) + 16deg))}to{transform:rotate(calc(var(--ang) - 7deg))}}
@keyframes wf-inL{0%{transform:rotate(calc(var(--ang) * -1 + 40deg)) scale(.7);opacity:0}55%{opacity:1;transform:rotate(calc(var(--ang) * -1 - 24deg)) scale(1.03)}100%{transform:rotate(calc(var(--ang) * -1 - 16deg))}}
@keyframes wf-inR{0%{transform:rotate(calc(var(--ang) - 40deg)) scale(.7);opacity:0}55%{opacity:1;transform:rotate(calc(var(--ang) + 24deg)) scale(1.03)}100%{transform:rotate(calc(var(--ang) + 16deg))}}
@keyframes wf-bob{from{transform:translateY(-2px)}to{transform:translateY(2px)}}
@media (prefers-reduced-motion: reduce){.wf,.wf *{animation:none!important}}
`;

/** `fit` re-anchors the wings: the root at `dx` (diameters) from the centre line, on the row `cy` (diameters from the top) and scaled by `k` (the for-sale figure-8: the wings sit on the upper ring's sides) */
function Wing({ side, d, speed, delay, soft, theme, fit, wv = 'old' }: { side: 'l' | 'r'; d: number; speed: number; delay: number; soft: boolean; theme: FrameTheme; fit?: { dx: number; cy: number; k: number }; /** the redrawn layered wing (big frames; 'old' = the theme's art wing) */ wv?: WingStyle }) {
  const g = FRAME_GEO.wing;
  const K = (fit?.k ?? 1) * (wv === 'old' ? 1 : 0.9);
  const w = d * g.w * K, h = d * g.h * K;
  const id = useId().replace(/:/g, '');
  const left = side === 'l';
  const box = frameBox(d);
  const rx = box.w / 2 + (left ? -1 : 1) * d * (fit?.dx ?? g.rootX);
  const ry = d * (fit?.cy ?? FRAME_GEO.ring.cy) + d * g.rootY * K;
  const style: CSSProperties = {
    position: 'absolute', left: left ? rx - w : rx, top: ry - h * 0.66, width: w, height: h, overflow: 'visible',
    transformOrigin: left ? '98% 66%' : '2% 66%', ['--ang' as string]: `${g.angle}deg`,
    animation: wv === 'old' ? `${left ? 'wf-flapL' : 'wf-flapR'} ${speed}s ${delay}s ease-in-out infinite alternate` : `${left ? 'wf-inL' : 'wf-inR'} .6s ${delay}s cubic-bezier(.2,1.35,.4,1) both, ${left ? 'wf-flapL' : 'wf-flapR'} ${speed}s ${delay + 0.6}s ease-in-out infinite alternate`,
    ...(soft ? {} : { filter: 'drop-shadow(0 2px 2px rgba(80,50,20,.22))' }),
  };
  if (wv !== 'old') return <LayeredWing variant={wv} tint={theme.wing.tint} edge={theme.wing.edge} left={left} style={{ ...style, ['--ang' as string]: '24deg' }} />;
  const art = theme.art.wing;
  if (art) {
    // generated art: sized by its aspect, its root (wingRoot) pinned on the ring's side; the right wing is the mirror
    const [ra, rb] = theme.art.wingRoot ?? [0.9, 0.8];
    const ah = h * 0.84; // the painted wing is fuller than the drawn one
    const aw = ah * (theme.art.wingAspect ?? 0.8);
    const fx = ra; // the root is the pivot of the mirror and of the flap, for both wings
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={art} alt="" draggable={false} style={{ ...style, width: aw, height: ah, left: rx - aw * fx, top: ry - ah * rb, transformOrigin: `${fx * 100}% ${rb * 100}%`, ['--ang' as string]: `${theme.art.wingAng ?? g.angle}deg`, ...(left ? {} : { scale: '-1 1' }) }} />;
  }
  const R = [98, 66] as const;
  const feather = (rot: number, len: number, wd: number, o: number) => (
    <g transform={`rotate(${rot} ${R[0]} ${R[1]})`} opacity={o}>
      <path d={`M${R[0]} ${R[1]}C${R[0] - wd} ${R[1] - len * 0.18} ${R[0] - wd * 1.2} ${R[1] - len * 0.82} ${R[0] - wd * 0.15} ${R[1] - len}C${R[0] + wd * 0.9} ${R[1] - len * 0.96} ${R[0] + wd * 0.8} ${R[1] - len * 0.3} ${R[0]} ${R[1]}Z`} fill={`url(#${id}f)`} stroke={theme.wing.edge} strokeWidth="1" strokeLinejoin="round" />
      <path d={`M${R[0]} ${R[1] - 4}Q${R[0] - wd * 0.35} ${R[1] - len * 0.5} ${R[0] - wd * 0.1} ${R[1] - len * 0.88}`} fill="none" stroke={theme.wing.tint[0]} strokeWidth="1.3" strokeLinecap="round" opacity=".85" />
    </g>
  );
  return (
    <svg viewBox="0 0 100 100" style={style} aria-hidden>
      <defs>
        <radialGradient id={`${id}f`} cx="1" cy=".9" r="1.1"><stop offset="0" stopColor={theme.wing.tint[0]} /><stop offset=".4" stopColor="#f8f5fc" /><stop offset="1" stopColor={theme.wing.tint[1]} /></radialGradient>
      </defs>
      <g transform={left ? undefined : 'translate(100 0) scale(-1 1)'}>
        {feather(-84, 62, 17, 0.94)}
        {feather(-60, 84, 22, 0.98)}
        {feather(-34, 90, 23, 1)}
        {feather(-10, 70, 20, 0.97)}
      </g>
    </svg>
  );
}

/** the ring, drawn: a circle or a rounded square; wood grain + bevel for the wood kind, a flat painted disc with a small decoration for the others */
function Ring({ theme, shape, small, id }: { theme: FrameTheme; shape: FrameShape; small: boolean; id: string }) {
  const { kind, palette, edge, width } = theme.ring;
  const sq = shape === 'square';
  const half = 93;
  const draw = (r: number, props: Record<string, unknown>) => (sq ? <rect x={100 - r} y={100 - r} width={r * 2} height={r * 2} rx={r * 0.3} {...props} /> : <circle cx="100" cy="100" r={r} {...props} />);
  const spokes = (n: number, r: number, len: number, w: number, col: string) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return <line key={i} x1={100 + Math.cos(a) * (r - len / 2)} y1={100 + Math.sin(a) * (r - len / 2)} x2={100 + Math.cos(a) * (r + len / 2)} y2={100 + Math.sin(a) * (r + len / 2)} stroke={col} strokeWidth={w} strokeLinecap="round" />; });
  return (
    <svg viewBox="0 0 200 200" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }} aria-hidden>
      <defs>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={palette[0]} /><stop offset=".35" stopColor={palette[1]} /><stop offset=".7" stopColor={palette[2]} /><stop offset="1" stopColor={palette[3]} /></linearGradient>
        <filter id={`${id}g`} x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".012 .55" numOctaves="2" seed="7" result="t" /><feColorMatrix in="t" values="0 0 0 0 .28 0 0 0 0 .15 0 0 0 0 .04 0 0 0 1.1 -.35" result="c" /><feComposite in="c" in2="SourceGraphic" operator="in" /></filter>
      </defs>
      {!small && draw(97, { fill: 'none', stroke: 'rgba(60,35,10,.22)', strokeWidth: 16, style: { filter: 'blur(3px)' }, transform: 'translate(0 4)' })}
      {draw(half, { fill: 'none', stroke: `url(#${id}w)`, strokeWidth: width })}
      {kind === 'wood' && draw(half, { fill: 'none', stroke: '#fff', strokeWidth: width, filter: `url(#${id}g)`, opacity: 0.55 })}
      {kind === 'wood' && !sq && <circle cx="100" cy="100" r="99.5" fill="none" stroke="#ffe9bd" strokeWidth="2" opacity=".6" strokeDasharray="190 436" strokeDashoffset="-300" strokeLinecap="round" />}
      {kind === 'wood' && !sq && <circle cx="100" cy="100" r="86.5" fill="none" stroke="#fff3d2" strokeWidth="1.6" opacity=".5" strokeDasharray="150 400" strokeDashoffset="-330" strokeLinecap="round" />}
      {kind === 'vinyl' && [90, 94, 97].map((r) => <g key={r}>{draw(r, { fill: 'none', stroke: '#555a70', strokeWidth: 0.7, opacity: 0.6 })}</g>)}
      {kind === 'film' && !sq && spokes(20, 93, 7, 3.6, '#e8d9c4')}
      {kind === 'sign' && !sq && spokes(16, 93, 3, 4, '#f7fcff')}
      {kind === 'record' && draw(100, { fill: 'none', stroke: '#fff3c8', strokeWidth: 1.4, opacity: 0.7 })}
      {kind === 'book' && draw(100, { fill: 'none', stroke: '#f0dfc0', strokeWidth: 2.4, opacity: 0.8, strokeDasharray: '3 2' })}
      {kind === 'shell' && !sq && spokes(30, 93, 12, 1.4, '#b98aa8')}
      {kind === 'dial' && !sq && spokes(36, 93, 5, 1.3, '#fff1e4')}
      {kind === 'dial' && !sq && [14, 22, 30].map((r) => <path key={r} d={`M ${100 - r * 0.7} ${7 + 30 - r * 0.5} A ${r} ${r} 0 0 1 ${100 + r * 0.7} ${7 + 30 - r * 0.5}`} fill="none" stroke="#fff1e4" strokeWidth="2.2" strokeLinecap="round" opacity=".85" />)}
      {draw(86, { fill: 'none', stroke: edge, strokeWidth: 2.4, opacity: 0.55 })}
      {draw(100, { fill: 'none', stroke: edge, strokeWidth: 1.2, opacity: 0.55 })}
    </svg>
  );
}

/** a tiny painted padlock for private / unpublished works */
function Lock({ d }: { d: number }) {
  const s = d * 0.2;
  const ring = FRAME_GEO.ring;
  return (
    <svg viewBox="0 0 24 28" width={s} height={s * 1.17} style={{ position: 'absolute', left: frameBox(d).w / 2 - d * 0.5 + d * 0.02, top: d * ring.cy + d * 0.3, filter: 'drop-shadow(0 1px 1.5px rgba(60,35,10,.4))' }} data-testid="frame-lock" aria-label="非公開">
      <path d="M7 12V8.5a5 5 0 0 1 10 0V12" fill="none" stroke="#7a5a2a" strokeWidth="2.6" strokeLinecap="round" />
      <rect x="3.5" y="11.5" width="17" height="13.5" rx="3.4" fill="#f1d48a" stroke="#4a3220" strokeWidth="1.5" />
      <circle cx="12" cy="17.6" r="1.9" fill="#4a3220" />
      <rect x="11.2" y="18" width="1.6" height="4" rx=".8" fill="#4a3220" />
    </svg>
  );
}

export function WingedContainer({ d, src, title, theme, shape = 'round', locked = false, sale = false, unwrap = false, small = false, speed = 0.9, delay = 0, bob = true, style, className, titleSize, deco: decoProp, wing: wingProp }: { /** the wing redraw variant (default ?wing / the recommended one) */ wing?: WingStyle; /** the card craft variant (default: ?cardfx / the recommended one) */ deco?: CardFx; d: number; src: string; title?: string; theme?: string | FrameTheme; shape?: FrameShape; locked?: boolean; /** FOR SALE (flat 8 yen): the wrapped teaser form 'a' | 'b' (figure-8) | 'c', see SaleLayer; false / undefined = a normal work */ sale?: SaleVariant | false; /** the wrap opens (the mock purchase): the normal frame shows */ unwrap?: boolean; small?: boolean; speed?: number; delay?: number; bob?: boolean; style?: CSSProperties; className?: string; titleSize?: number }) {
  const id = useId().replace(/:/g, '');
  const th = themeOf(theme);
  // R131: the big (card) frame gets bevel / brush-ring craft (?cardfx=old|a|b|c); the small idle frames and tiny uses stay as they were
  const deco: CardFx = small || d < 160 ? 'old' : decoProp ?? cardFxOf();
  const wv: WingStyle = deco === 'old' ? 'old' : wingProp ?? wingStyleOf();
  const box = frameBox(d);
  const { ring, plate } = FRAME_GEO;
  const cx = box.w / 2, cy = d * ring.cy;
  const hole = d * th.hole;
  const sq = shape === 'square';
  const side = sq ? d * 0.858 : hole * 2;
  // a 'contain' theme (Mercury's jackets): the whole picture inside the circle (a square fits at 1/sqrt 2 of it), the label colour round it
  const contain = th.fit === 'contain' && !sq;
  const wrapped = !!sale && !unwrap; // still wrapped
  const eight = sale === 'b'; // the figure-8 replaces the ring + picture
  const showNormal = !eight || unwrap;
  // the figure-8's wings sit on the UPPER ring's sides (slightly bigger, root just inside the ring edge), not at the old ring height
  const wingFit = eight && !unwrap ? { dx: 0.3, cy: 0.38, k: 1.12 } : undefined;
  const reveal = !!sale && unwrap ? { animation: 'sf-in .5s .12s ease-out both' } : undefined;
  return (
    <div className={`wf ${className ?? ''}`} style={{ position: 'relative', width: box.w, height: box.h, animation: bob ? `wf-bob ${3 + (delay % 1)}s ${delay}s ease-in-out infinite alternate` : undefined, ...style }} data-testid="winged-frame" data-theme={th.id} data-shape={shape}>
      {deco !== 'old' && deco !== 'a' && <div style={{ position: 'absolute', left: cx + (artBoxOf(th.id).cx - 0.5) * d, top: cy + (artBoxOf(th.id).cy - 0.5) * d, width: 0, height: 0 }}><BrushRing r={d * artBoxOf(th.id).r} paper={deco === 'c'} /></div>}
      <Wing side="l" d={d} speed={speed} delay={delay} soft={small} theme={th} fit={wingFit} wv={wv} />
      <Wing side="r" d={d} speed={speed} delay={delay + 0.05} soft={small} theme={th} fit={wingFit} wv={wv} />
      {showNormal && (
        <div style={{ position: 'absolute', inset: 0, ...(eight ? reveal : undefined) }}>
      <div style={{ position: 'absolute', left: cx - side / 2, top: cy - side / 2, width: side, height: side, borderRadius: sq ? side * 0.2 : '50%', overflow: 'hidden', background: contain ? th.holeBg ?? '#fff0e6' : '#3a2a1a', display: contain ? 'grid' : undefined, placeItems: contain ? 'center' : undefined }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} style={contain ? { width: '70.7%', height: '70.7%', objectFit: 'contain', display: 'block', maxWidth: 'none' } : { width: '100%', height: '100%', objectFit: 'cover', display: 'block', maxWidth: 'none' }} />
        <span style={{ position: 'absolute', inset: 0, borderRadius: 'inherit', boxShadow: 'inset 0 0 12px 2px rgba(50,25,5,.42)' }} />
      </div>
          {sale && !eight && <SaleLayer d={d} th={th} src={src} variant={sale} unwrap={unwrap} />}
      <div style={{ position: 'absolute', left: cx - d / 2, top: cy - d / 2, width: d, height: d }}>
        {th.art.frame && !sq ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={th.art.frame} alt="" draggable={false} style={{ width: '100%', height: '100%', ...(small ? {} : { filter: 'drop-shadow(0 3px 3px rgba(60,35,10,.3))' }) }} />
        ) : (
          <Ring theme={th} shape={shape} small={small} id={id} />
        )}
        {deco !== 'old' && !sq && <FrameBevel d={d} hole={hole} outer={d * artBoxOf(th.id).r} art={artBoxOf(th.id)} />}
      </div>
        </div>
      )}
      {sale && eight && <SaleLayer d={d} th={th} src={src} variant="b" unwrap={unwrap} />}
      {locked && <Lock d={d} />}
      {!small && title && (() => {
        // the title plate (client 2026-12-18, picture chosen by the client): a cream pill with a thin soft-brown outline and a subtle inner edge, centred under the
        // ring and overlapping its lower rim a little. It is as wide as its text needs (1 line up to 8 characters, else 2 balanced lines: the pill grows taller,
        // still pill-like), so nothing is clipped or ellipsed.
        const n = [...title].length;
        const one = n <= 8;
        const fs = titleSize ?? Math.max(9, d * 0.085);
        return (
          <div style={{ position: 'absolute', left: 0, top: d * (eight ? 1.08 : plate.y), width: box.w, display: 'flex', justifyContent: 'center', pointerEvents: 'none', ...(sale ? { animation: 'sf-in .45s .3s ease-out both' } : null) }}>
            <div
              data-testid="winged-frame-plate"
              style={{
                boxSizing: 'border-box', minWidth: d * 0.46, maxWidth: box.w, padding: `${fs * 0.26}px ${fs * 0.95}px ${fs * 0.3}px`, borderRadius: one ? 999 : fs * 1.25,
                background: `linear-gradient(180deg,${th.plate.bg[0]},${th.plate.bg[1]})`, border: `${Math.max(1, fs * 0.075)}px solid ${th.plate.border}`,
                boxShadow: `0 ${fs * 0.12}px ${fs * 0.2}px rgba(90,58,26,.26), inset 0 0 0 ${Math.max(1.5, fs * 0.1)}px rgba(255,255,255,.55), inset 0 -${fs * 0.14}px ${fs * 0.22}px rgba(190,150,98,.22)`,
              }}
            >
              <span style={{ display: 'block', fontWeight: titleWeight(th), fontSize: fs, fontFamily: titleFamily(th), color: th.plate.ink, lineHeight: 1.22, textAlign: 'center', letterSpacing: '.04em', ...(one ? { whiteSpace: 'nowrap' } : { maxWidth: `${Math.ceil(n / 2) + 1.2}em`, margin: '0 auto', textWrap: 'balance' as CSSProperties['textWrap'], overflowWrap: 'anywhere' }) }} data-testid="winged-frame-title">{title}</span>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
