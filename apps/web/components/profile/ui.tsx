'use client';

import { createContext, useContext, useId, type CSSProperties, type ReactNode } from 'react';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { useRecoloured } from '@/lib/memberColor/useRecoloured';
import type { McSpec } from '@/lib/memberColor/previewFlag';
import { FONT, StandInCtx, type Tokens } from './theme';
export { StandInCtx };
import { ART } from '@/lib/moonchat/faceBoxes';
import { Accessories, type Acc } from './Glasses';
import { isFigureToken, useFigureTokenUrl } from '@/lib/profile/figureToken';

export const TAP = 44;

/** a brush-outlined button (min 56 high) */
export function PlateButton({ t, seed, children, onClick, disabled, primary = true, style, label, ...rest }: { t: Tokens; seed: number; children: ReactNode; onClick?: () => void; disabled?: boolean; primary?: boolean; style?: CSSProperties; label?: string } & Record<string, unknown>) {
  return (
    <BrushPlate as="button" seed={seed} fill={primary ? t.ring : t.plate} line={t.plateLine} r={26} onClick={disabled ? undefined : onClick} aria-label={label} aria-disabled={disabled || undefined} disabled={disabled} {...rest}
      style={{ width: '100%', minHeight: 56, minWidth: TAP, padding: '0 22px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontWeight: 900, fontSize: 19, color: t.plateInk, background: 'none', border: 0, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.4 : 1, WebkitTapHighlightColor: 'transparent', ...style }}>
      {children}
    </BrushPlate>
  );
}

/** a round brush-outlined cell (animal / planet disc); `on` adds the selection ring (a solid ring, no glow) */
export function Disc({ t, seed, size, on, children, onClick, label, fill }: { t: Tokens; seed: number; size: number; on?: boolean; children: ReactNode; onClick?: () => void; label: string; fill?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-pressed={on} style={{ position: 'relative', width: size, height: size, minWidth: TAP, minHeight: TAP, padding: 0, border: 0, background: 'none', cursor: 'pointer', WebkitTapHighlightColor: 'transparent', flex: 'none' }}>
      {on && <span aria-hidden style={{ position: 'absolute', inset: -5, borderRadius: '50%', border: `4px solid ${t.ring}`, outline: `2px solid ${t.ringLine}`, pointerEvents: 'none' }} />}
      <BrushPlate seed={seed} fill={fill ?? t.plate} line={t.plateLine} r={size / 2} style={{ width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {children}
      </BrushPlate>
    </button>
  );
}

/** progress as moon phases: done = full, now = a big half-lit moon, next = an outline (a pure shape, no number) */
export function MoonDots({ t, step, total }: { t: Tokens; step: number; total: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <div role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step + 1} aria-label="すすみぐあい" data-dots={total} style={{ display: 'flex', gap: total > 8 ? 3 : 10, alignItems: 'center', justifyContent: 'center' }}>
      {Array.from({ length: total }, (_, i) => {
        const r = i === step ? 9 : 7, c = 11;
        const lit = i < step ? 1 : i === step ? 0.5 : 0;
        const dx = (1 - lit) * 2 * r;
        return (
          <svg key={i} width={total > 8 ? 17 : 22} height={total > 8 ? 17 : 22} viewBox="0 0 22 22" aria-hidden data-dot={i < step ? 'done' : i === step ? 'now' : 'next'}>
            <defs><clipPath id={`${id}c${i}`}><circle cx={c} cy={c} r={r} /></clipPath></defs>
            <circle cx={c} cy={c} r={r} fill="none" stroke={i > step ? t.dotOff : t.dotOn} strokeWidth={1.8} />
            {lit > 0 && <g clipPath={`url(#${id}c${i})`}><circle cx={c + dx} cy={c} r={r} fill={t.dotOn} /></g>}
          </svg>
        );
      })}
    </div>
  );
}

/** the member's own generated figure (stage 2B), when it exists: ProfileFlow provides it, `Figure` below draws it instead of the stand-in (and without the SVG overlay: the glasses and ears are painted in) */
export const GeneratedFigureCtx = createContext<string | null>(null);

/** the chibi (a stand-in body until the member's own figure exists), robe recoloured live; `spec` null = the original robe */
export function Figure({ t, spec, h, id: idProp, shadow = true, style, acc = null }: { t: Tokens; spec: McSpec | null; h: number | string; id?: string; shadow?: boolean; style?: CSSProperties; acc?: Acc | null }) {
  const generated = useContext(GeneratedFigureCtx);
  const ctxId = useContext(StandInCtx);
  const id = idProp ?? ctxId;
  // a default animal profile (`dp:` token) is already in the member's colour and look: composed once, drawn as is (never recoloured again); nothing is drawn until it is ready
  const dp = isFigureToken(generated);
  const dpUrl = useFigureTokenUrl(generated);
  const url = dp ? (dpUrl ?? '') : generated ?? `/lab/chibi2d/${id}.webp`;
  const map = useRecoloured(spec && !dp ? [url] : [], spec && !dp ? spec : null);
  const src = dp ? dpUrl : spec ? map[url] : url;
  return (
    <div style={{ position: 'relative', height: h, aspectRatio: '2 / 3', flex: 'none', ...style }}>
      {shadow && <span aria-hidden style={{ position: 'absolute', left: '14%', right: '14%', bottom: '1%', height: '5%', borderRadius: '50%', background: t.ground }} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src ?? undefined} crossOrigin={generated && /^https?:/i.test(generated) ? 'anonymous' : undefined} alt="" draggable={false} data-figure={spec ? `${spec.color}-${spec.style}` : 'plain'} data-ready={src ? '1' : '0'} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', opacity: src ? 1 : 0, transition: 'opacity .18s' }} />
      {!generated && acc && (acc.glasses || acc.ears || acc.mask) && (
        <svg viewBox={`0 0 ${ART.w} ${ART.h}`} width="100%" height="100%" style={{ position: 'absolute', inset: 0 }} aria-hidden data-figure-acc={`${acc.mask ?? ''}${acc.glasses ?? ''}${acc.ears ?? ''}`}><Accessories acc={acc} figure={id} /></svg>
      )}
    </div>
  );
}

/** a tiny crescent + stars on the night page; nothing on paper */
export function Backdrop({ t, floor = true }: { t: Tokens; floor?: boolean }) {
  if (t.deco === 'paper') return <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', backgroundImage: 'radial-gradient(rgba(120,90,30,.08) 1px, transparent 1.4px)', backgroundSize: '14px 14px' }} />;
  const stars: [number, number, number][] = [[12, 10, 2], [78, 6, 1.6], [90, 22, 2.2], [30, 30, 1.4], [60, 40, 1.8], [8, 52, 1.5], [88, 60, 2], [44, 20, 1.4], [70, 74, 1.4], [20, 70, 1.6], [52, 8, 1.2], [96, 44, 1.4]];
  return (
    <>
      {/* outer space, and the Moon's own quilted floor (a strip of the plaza still: public/lab/moonchat/sky) under it */}
      <svg aria-hidden width="100%" height="100%" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        {stars.map(([x, y, r], i) => <circle key={i} cx={`${x}%`} cy={`${y}%`} r={r} fill="#fff6de" opacity={0.6} />)}
      </svg>
      {floor && <div aria-hidden data-floor style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 'min(14vh, 124px)', backgroundImage: 'url(/lab/profile/moon-floor.webp)', backgroundSize: 'cover', backgroundPosition: 'center top', pointerEvents: 'none', WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 22%)', maskImage: 'linear-gradient(to bottom, transparent 0, #000 22%)' }} />}
    </>
  );
}
