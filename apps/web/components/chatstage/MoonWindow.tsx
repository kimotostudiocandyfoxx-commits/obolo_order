'use client';
// Chat stage: the window frame. Original moon look: a night-blue plate with a hand-painted cream brush outline (the chat's own BrushPlate, reused) and a tiny crescent on the corner. Flat colours only, no glow.
import type { CSSProperties, ReactNode } from 'react';
import { BrushPlate } from '@/components/moonchat/BrushPlate';

export const C = { night: '#1d1633', plate: 'rgba(29,22,51,.95)', cream: '#fff4d8', lav: '#c9bff0', rose: '#e7a9bd', gold: '#f1d9b8', dim: '#8d84b3', ground: '#cdc4e6', groundDark: '#b1a6d4', sky: '#241c4a' } as const;
export const FONT = "'Kaisei Decol', 'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', system-ui, sans-serif";

const seedOf = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 997; };
export function Crescent({ size = 16, color = C.cream, style }: { size?: number; color?: string; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden style={{ display: 'block', flex: 'none', ...style }}>
      <path d="M11.2 1.6A6.6 6.6 0 1 0 14.4 11 5.3 5.3 0 0 1 11.2 1.6Z" fill={color} />
    </svg>
  );
}

export function MoonWindow({ seed, children, style, label, tone = 'plate', ...rest }: { seed: string; children: ReactNode; style?: CSSProperties; label?: string; tone?: 'plate' | 'soft'; onClick?: () => void; [k: `data-${string}`]: unknown }) {
  return (
    <BrushPlate seed={seedOf(seed)} fill={tone === 'soft' ? 'rgba(45,36,82,.92)' : C.plate} line={C.cream} r={14} style={{ color: C.cream, fontFamily: FONT, ...style }} {...rest}>
      <Crescent size={13} style={{ position: 'absolute', left: 9, top: -6, filter: 'none' }} />
      {label && <div style={{ position: 'absolute', left: 28, top: -11, padding: '0 7px', background: C.night, color: C.lav, fontSize: 13, lineHeight: '18px', borderRadius: 9 }}>{label}</div>}
      {children}
    </BrushPlate>
  );
}

/** one command / item button: a 48 px tall target, a crescent cursor on the chosen one */
export function CmdButton({ text, on, onClick, disabled, wide, ...rest }: { text: string; on?: boolean; onClick: () => void; disabled?: boolean; wide?: boolean } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={on} {...rest}
      style={{ position: 'relative', minHeight: 48, minWidth: 48, padding: wide ? '0 12px' : '0 3px', border: 'none', borderRadius: 12, background: on ? C.cream : 'transparent', color: on ? C.night : C.cream, fontFamily: FONT, fontSize: 'clamp(14px, 4.15vw, 17px)', fontWeight: 700, letterSpacing: '.01em', whiteSpace: 'nowrap', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, opacity: disabled ? 0.45 : 1, WebkitTapHighlightColor: 'transparent', touchAction: 'manipulation', transition: 'background .12s', ...rest.style }}>
      {on && <Crescent size={13} color={C.night} />}
      {text}
    </button>
  );
}

export const Icon = {
  back: (c: string = C.cream) => <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><path d="M13.5 4.5 7 11l6.5 6.5" fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  log: (c: string = C.cream) => <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><path d="M4 6h14M4 11h14M4 16h9" fill="none" stroke={c} strokeWidth="2.2" strokeLinecap="round" /></svg>,
  send: (c: string = C.night) => <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden><path d="M3.5 11.2 20 4l-5.2 16-3.2-6.2z" fill={c} /><path d="m11.6 13.8 4-4.4" stroke={C.cream} strokeWidth="1.6" strokeLinecap="round" /></svg>,
  note: (c: string = C.cream) => <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M7 14.2V3.6l7-1.6v10.2" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><ellipse cx="5.2" cy="14.2" rx="2.2" ry="1.7" fill={c} /><ellipse cx="12.2" cy="12.3" rx="2.2" ry="1.7" fill={c} /></svg>,
  sound: (on: boolean, c: string = C.cream) => <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><path d="M4 8.5h3l4-3.5v12l-4-3.5H4z" fill={c} />{on ? <path d="M14.5 8a4.2 4.2 0 0 1 0 6M16.6 5.6a7.5 7.5 0 0 1 0 10.8" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" /> : <path d="m14.5 8.5 5 5m0-5-5 5" stroke={c} strokeWidth="1.8" strokeLinecap="round" />}</svg>,
};
