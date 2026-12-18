'use client';

import { useMemo, type CSSProperties } from 'react';
import { brushStroke } from '@/lib/meadow/brushPath';
import { FACE_W, type Rect } from '@/lib/meadow/cutinLayout';
import type { Tones } from '@/lib/meadow/cutinPalette';
import { Paint } from './MagicFoil';

/**
 * The meadow cut-in, standalone (client 2026-12-18): ONE big brush stroke sweeping across the screen (five thin strokes of similar tones laid
 * over each other, dry-brush ragged ends, no glow; the colour set comes from lib/meadow/cutinPalette), the friend's BUST-UP large on its
 * left (the head breaks out of the top), the friend's name under the bust on a small ink stroke, and (CutinTitle, drawn over the round
 * thumbnail) the typed title across the thumbnail's lower edge on a dark ink brush line so it reads on any picture.
 * Plain SVG / DOM / CSS: no chat state, no provider, no canvas, no sound.
 */
export const BAND_FACE = '/talk/friend/stand.webp';
export const BAND_FACE_TALK = '/talk/friend/stand-talk.webp';
/** the standing picture: its proportions and where the head top sits (share of its height) */
const ASPECT = 439 / 900;
const HEAD_TOP = 0.095;
/** the picture's height as a bust: head about 56 px tall, shoulders about as wide as the bust window */
const BUST_IMG_H = 450;
const NAME_H = 34;
const INK = '#3a2410';
const FONT = "'Zen Maru Gothic','Hiragino Maru Gothic ProN','Hiragino Kaku Gothic ProN',sans-serif";

export const BAND_CSS = `
@property --tp{syntax:'<percentage>';inherits:false;initial-value:-30%}
@keyframes cb-in{from{clip-path:inset(-80px 100% -80px 0)}to{clip-path:inset(-80px 0 -80px 0)}}
@keyframes cb-out{from{clip-path:inset(-80px 0 -80px 0)}to{clip-path:inset(-80px 0 -80px 100%)}}
@keyframes cb-wipe{from{--tp:-30%}to{--tp:110%}}
@keyframes cb-unroll{from{clip-path:inset(-10px 100% -10px 0);opacity:.2}to{clip-path:inset(-10px 0 -10px 0);opacity:1}}
@keyframes cb-fade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
`;

function Stroke({ seed, w, h, x = 0, y = 0, fill, opacity = 1, bristles = 9, tip = 0.09, wobble = 0.06 }: { seed: number; w: number; h: number; x?: number; y?: number; fill: string; opacity?: number; bristles?: number; tip?: number; wobble?: number }) {
  const s = useMemo(() => brushStroke(seed, w, h, { bristles, tip, wobble }), [seed, w, h, bristles, tip, wobble]);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: 'absolute', left: x, top: y, overflow: 'visible' }} aria-hidden>
      <g fill={fill} opacity={opacity}>
        <path d={s.body} />
        {s.bristles.map((d, i) => <path key={i} d={d} />)}
      </g>
    </svg>
  );
}

export function CutinBand({ band, name, talk, out, seed = 1, tones }: { band: Rect; name: string; talk: boolean; out: boolean; seed?: number; tones: Tones }) {
  const { w, h } = band;
  const imgW = BUST_IMG_H * ASPECT;
  const winH = h + 22 - NAME_H;
  const root: CSSProperties = { position: 'absolute', left: band.x, top: band.y, width: w, height: h, pointerEvents: 'none', animation: out ? 'cb-out .32s ease-in both' : 'cb-in .38s cubic-bezier(.3,.7,.2,1) both' };
  return (
    <div style={root} data-testid="meadow-cutin-band">
      {/* the sweep: a darker base, then lighter strokes with small offsets, the lightest a thin highlight, one dry streak */}
      <Stroke seed={seed * 11 + 1} w={w} h={h} fill={tones[0]} tip={0.06} bristles={11} wobble={0.1} />
      <Stroke seed={seed * 11 + 2} w={w - 14} h={h * 0.88} x={9} y={h * 0.05} fill={tones[1]} tip={0.06} bristles={10} wobble={0.1} />
      <Stroke seed={seed * 11 + 3} w={w - 50} h={h * 0.62} x={30} y={h * 0.15} fill={tones[2]} bristles={7} />
      <Stroke seed={seed * 11 + 4} w={w * 0.74} h={h * 0.2} x={w * 0.2} y={h * 0.2} fill={tones[3]} opacity={0.85} bristles={5} wobble={0.12} />
      <Stroke seed={seed * 11 + 5} w={w * 0.6} h={h * 0.09} x={w * 0.34} y={h * 0.74} fill={tones[4]} opacity={0.55} bristles={4} wobble={0.2} />
      {/* the bust-up: the head may rise over the band's top; cut at the chest, the name sits under it */}
      <div style={{ position: 'absolute', left: 0, top: -22, width: FACE_W, height: winH, overflow: 'hidden' }} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={talk ? BAND_FACE_TALK : BAND_FACE} alt="" draggable={false} style={{ position: 'absolute', maxWidth: 'none', width: imgW, height: BUST_IMG_H, left: FACE_W / 2 - imgW / 2, top: 6 - BUST_IMG_H * HEAD_TOP }} />
      </div>
      <div style={{ position: 'absolute', left: 3, bottom: 4, width: FACE_W - 8, height: NAME_H - 4 }} aria-hidden>
        <Stroke seed={seed * 11 + 6} w={FACE_W - 8} h={NAME_H - 4} fill={INK} opacity={0.92} bristles={5} tip={0.1} wobble={0.1} />
      </div>
      <div style={{ position: 'absolute', left: 3, bottom: 4, width: FACE_W - 8, height: NAME_H - 4, display: 'grid', placeItems: 'center', color: '#fff4d8', fontSize: 17, fontWeight: 800, letterSpacing: '.08em', whiteSpace: 'nowrap', overflow: 'hidden', fontFamily: FONT }} data-testid="meadow-cutin-name">
        {name}
      </div>
    </div>
  );
}

/** the typed title across the lower edge of the round thumbnail, on its dark ink brush line (drawn after the thumbnail) */
export function CutinTitle({ cx, top, title, shown, out, seed = 1, unroll = false, delay = 0.25, brush = false }: { cx: number; top: number; title: string; shown: number; out: boolean; seed?: number; unroll?: boolean; delay?: number; /** the strip behind is a real hand-painted brush sprite (dry bristle ends), not the generated shape */ brush?: boolean }) {
  const chars = [...title];
  const W = 214;
  const H = 68;
  return (
    <div style={{ position: 'absolute', left: cx - W / 2, top, width: W, height: H, pointerEvents: 'none', opacity: out ? 0 : 1, transition: 'opacity .25s ease-in', animation: unroll ? `cb-wipe .6s ${delay}s ease-out both` : 'cb-fade .3s .25s both', ...(unroll ? { WebkitMaskImage: 'linear-gradient(100deg,#000 var(--tp),transparent calc(var(--tp) + 28%))', maskImage: 'linear-gradient(100deg,#000 var(--tp),transparent calc(var(--tp) + 28%))' } : {}) }} data-testid="meadow-cutin-titlebox">
      {brush ? <Paint s={seed % 2 ? 'slab-4' : 'slab-3'} x={W / 2} y={H / 2} w={W + 40} h={H + 10} fill="linear-gradient(180deg,#2d1d10,#150f09)" grain={false} style={{ opacity: 0.96 }} /> : <Stroke seed={seed * 7 + 3} w={W + 20} h={H} x={-10} fill={INK} opacity={0.93} bristles={7} tip={0.08} wobble={0.08} />}
      <div style={{ position: 'absolute', inset: '8px 6px', display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <div style={{ color: '#fff8e6', fontSize: 21, fontWeight: 800, lineHeight: 1.22, WebkitTextStroke: '2.5px #241408', paintOrder: 'stroke fill', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontFamily: FONT }} data-testid="meadow-cutin-title">
          {chars.slice(0, shown).join('')}
          <span style={{ opacity: 0 }}>{chars.slice(shown).join('')}</span>
        </div>
      </div>
    </div>
  );
}
