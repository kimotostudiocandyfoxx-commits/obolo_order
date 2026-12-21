'use client';

import { useId, type CSSProperties } from 'react';
import { bagFill, fillColor, type BagVariant } from '@/lib/bluena/bag';

/**
 * The fluffy BAG (ふくろ) that shows how full the user's storage is (owner 2026-12-21). Hand-painted, flat, no glow, from the same soft pink-cream cloud family as Bluena's cloud.
 * Three silhouettes (?bag=1|2|3): 1 round cloud pouch with a knotted ribbon, 2 drawstring cloud sack, 3 plump cloth bundle with a crescent patch.
 * The inside FILLS from the bottom (a flat colour with a soft wavy top edge; pale when low, richer pink when high). `freed` (0..1 of the bag) is drawn as a lighter dashed band
 * above the fill (what a delete would free). `over`: the bag bulges (squash / stretch) and the knot / drawstring is pulled tight with a small tremble; static when `reduced`.
 * Legible from 36 px.
 */
const INK = '#7a5e44', BODY = '#fff3ea', CREAM = '#fff6de';
const BODIES: Record<BagVariant, string> = {
  1: 'M13 40C9 31 15 24 23 26C25 19 39 19 41 26C49 24 55 31 51 40C54 50 44 58 32 58C20 58 10 50 13 40Z',
  2: 'M21 26C13 34 8 44 13 52C17 58 25 60 32 59C39 60 47 58 51 52C56 44 51 34 43 26C38 28 26 28 21 26Z',
  3: 'M32 19C19 21 8 33 10 46C12 58 52 58 54 46C56 33 45 21 32 19Z',
};
const wave = (y: number) => `M-2 ${y}Q7 ${y - 3} 16 ${y}T32 ${y}T48 ${y}T66 ${y}V70H-2Z`;
const BOT = 60, TOP = 19; // the fillable height of the body

export function BagMeter({ variant = 2, fill, freed = 0, over = false, reduced = false, size = 40, style }: { variant?: BagVariant; fill: number; freed?: number; over?: boolean; reduced?: boolean; size?: number; style?: CSSProperties }) {
  const id = useId().replace(/:/g, '');
  const f = bagFill(over ? 1 : fill), yAt = (v: number) => BOT - (BOT - TOP) * v;
  const col = fillColor(over ? 1 : fill);
  const tight = over;
  const knot = (
    <g data-bag-knot style={tight && !reduced ? { animation: 'bagTremble .24s linear infinite', transformOrigin: '32px 22px' } : undefined}>
      {variant === 1 && (<>
        <path d={tight ? 'M32 21C28 15 22 17 26 20Z' : 'M32 21C25 10 17 15 24 20Z'} fill="#ffd9e4" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d={tight ? 'M32 21C36 15 42 17 38 20Z' : 'M32 21C39 10 47 15 40 20Z'} fill="#ffd9e4" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d={tight ? 'M31 22C30 25 29 26 28 27M33 22C34 25 35 26 36 27' : 'M31 22C29 27 27 29 24 31M33 22C35 27 37 29 40 31'} stroke={INK} strokeWidth="2" strokeLinecap="round" fill="none" />
        <circle cx="32" cy="21" r={tight ? 2.6 : 3.2} fill="#ffc2d4" stroke={INK} strokeWidth="2" />
      </>)}
      {variant === 2 && (<>
        <path d="M20 26C24 20 28 24 32 20C36 24 40 20 44 26" fill="#ffe8ef" stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <path d={tight ? 'M24 26C22 25 21 27 22 29M40 26C42 25 43 27 42 29' : 'M24 26C18 22 13 25 15 31M40 26C46 22 51 25 49 31'} stroke={INK} strokeWidth="2" strokeLinecap="round" fill="none" />
        <circle cx={tight ? 22 : 15} cy={tight ? 30 : 32} r="2.2" fill="#ffc2d4" stroke={INK} strokeWidth="1.6" /><circle cx={tight ? 42 : 49} cy={tight ? 30 : 32} r="2.2" fill="#ffc2d4" stroke={INK} strokeWidth="1.6" />
      </>)}
      {variant === 3 && (<>
        <path d={tight ? 'M27 20C28 14 36 14 37 20' : 'M25 20C27 8 37 8 39 20'} fill="#ffe8ef" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d={tight ? 'M27 19L23 15M37 19L41 15' : 'M25 19L18 12M39 19L46 12'} stroke={INK} strokeWidth="2" strokeLinecap="round" />
      </>)}
    </g>
  );
  return (
    <svg data-bag data-variant={variant} data-fill={Math.round(f * 100)} data-over={over ? 1 : 0} width={size} height={size} viewBox="0 0 64 64" aria-hidden style={{ display: 'block', flex: 'none', overflow: 'visible', ...style }}>
      <style>{'@keyframes bagTremble{0%{transform:translate(0,0) rotate(0)}25%{transform:translate(.7px,-.3px) rotate(1.4deg)}50%{transform:translate(-.6px,.3px) rotate(-1.2deg)}75%{transform:translate(.5px,.4px) rotate(1deg)}100%{transform:translate(0,0) rotate(0)}}@keyframes bagBulge{0%,100%{transform:scale(1.06,.95)}50%{transform:scale(1.11,.91)}}'}</style>
      <g style={over ? { transformOrigin: '32px 60px', transform: 'scale(1.08,.94)', animation: reduced ? undefined : 'bagBulge 1.5s ease-in-out infinite' } : undefined}>
        <clipPath id={`bag-${id}`}><path d={BODIES[variant]} /></clipPath>
        <path d={BODIES[variant]} fill={BODY} />
        <g clipPath={`url(#bag-${id})`}>
          {freed > 0 && <path d={wave(yAt(Math.min(1, fill + freed)))} fill={`${col}55`} stroke={col} strokeWidth="1.6" strokeDasharray="3 3" />}
          {f > 0 && <path d={wave(yAt(f))} fill={col} />}
        </g>
        <path d={BODIES[variant]} fill="none" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
        <path d={BODIES[variant]} fill="none" stroke={CREAM} strokeOpacity=".55" strokeWidth="1.2" strokeDasharray="7 6 2 5" transform="translate(32 40) scale(.93) translate(-32 -40)" />
        {variant === 3 && <path d="M36 35A8 8 0 1 0 36 51A6.4 6.4 0 1 1 36 35Z" fill="#ffe9a8" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />}
        {knot}
      </g>
    </svg>
  );
}
