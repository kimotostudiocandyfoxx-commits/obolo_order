'use client';

import type { CSSProperties, ReactNode } from 'react';
import { titleFamily } from '@/components/frame/fonts';
import { planetTheme } from '@/lib/planet/current';
import { MEMBER_COLORS, memberColorFromSearch, memberColorOf } from '@/lib/planet/memberColor';

/**
 * The sky / island UI in the world's own look (owner 12/19: the 「ラーメンの島」 pill, the 「…に降りる」 button, the edge chips and the compass felt cheap):
 * cream paper with a soft grain, a thin soft-brown outline, a flat inner edge (no blur shadow, no glow), the title face of the frames, a tiny painted icon,
 * and the member colour only as one small detail. Flags `?ui=old|a|b|c` (default a): a = paper pill, b = swallow-tail ribbon, c = honey-wood plank with a paper label.
 */
export type UiVariant = 'old' | 'a' | 'b' | 'c';
export const uiVariant = (): UiVariant => {
  if (typeof window === 'undefined') return 'a';
  const v = new URLSearchParams(window.location.search).get('ui');
  return v === 'old' || v === 'a' || v === 'b' || v === 'c' ? v : 'a';
};

const BROWN = '#7a4e2a', INKD = '#4a2c18';
const GRAIN = 'repeating-linear-gradient(35deg, rgba(150,110,60,.05) 0 2px, rgba(255,255,255,0) 2px 6px), radial-gradient(ellipse at 30% 20%, rgba(255,255,255,.55), rgba(255,255,255,0) 60%)';
const PAPER_BG = `${GRAIN}, linear-gradient(180deg,#fffaf0,#f6e9cb)`;
const WOOD = 'linear-gradient(135deg,#f3c983,#d49a4a 45%,#9a5f2a)';
const SWALLOW = 'polygon(0 0, 100% 0, calc(100% - 10px) 50%, 100% 100%, 0 100%, 10px 50%)';

export type PlateSize = 's' | 'm' | 'l';
const DIM: Record<PlateSize, { h: number; fs: number; px: number; icon: number }> = { s: { h: 30, fs: 13, px: 12, icon: 16 }, m: { h: 40, fs: 16, px: 16, icon: 20 }, l: { h: 56, fs: 19, px: 22, icon: 26 } };

/** tiny painted icons (soft fills, brown line) */
export function PaintIcon({ k, size = 20 }: { k: 'cloudDown' | 'treeHome' | 'island' | 'home' | 'sky'; size?: number }) {
  const p = { stroke: BROWN, strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ flex: 'none' }}>
      {k === 'cloudDown' && (<><path {...p} fill="#e8e6f7" d="M6 14c-2 0-3.2-1.4-3.2-3s1.3-3 3-3c.5-2.3 2.4-3.7 4.8-3.7 2 0 3.7 1.2 4.4 3C15.4 7.2 15.8 7.2 16.2 7.2c2.2 0 3.6 1.6 3.6 3.4S18.4 14 16.6 14z" /><path {...p} fill="none" d="M12 15.5v5m-2.4-2.4L12 20.5l2.4-2.4" /></>)}
      {k === 'treeHome' && (<><path {...p} fill="#b98a55" d="M10.6 20v-6h2.8v6z" /><circle {...p} cx="12" cy="9" r="6.2" fill="#a9d18e" /><path {...p} fill="#fff6de" d="M10.4 12.4a1.6 1.6 0 013.2 0v1.6h-3.2z" /></>)}
      {k === 'island' && (<><path {...p} fill="#f0dcae" d="M2.5 16.5c2.5 3.8 16.5 3.8 19 0z" /><path {...p} fill="#a9d18e" d="M4.5 16.5c.4-2 2.3-3 4-3 1 0 1.6.2 2.2.6.8-.7 2-1 3-1 2 0 3.5 1.4 3.8 3.4" /><path {...p} fill="none" d="M15.5 12.5V6.5M15.5 7c2-1.4 3.6-.9 4.4.4-1.8.4-3.4.2-4.4-.4z" /></>)}
      {k === 'home' && (<><path {...p} fill="none" d="M4 11l8-6 8 6" /><path {...p} fill="#f6e9cb" d="M6 10v9h12v-9" /><path {...p} fill="#b98a55" d="M10 19v-5h4v5z" /></>)}
      {k === 'sky' && (<><path {...p} fill="#e8e6f7" d="M5 16c-2 0-3-1.5-3-3s1.4-3 3-3c.4-2.5 2.5-4 5-4 2.2 0 4 1.3 4.7 3.2.5-.2.9-.2 1.3-.2 2.5 0 4 1.8 4 3.6S18.6 16 16.5 16z" /></>)}
    </svg>
  );
}

/** the paper plate itself; `accent` (the member colour) is a small underline dot, nothing more */
export function PaperPlate({ v = uiVariant(), size = 'm', accent, icon, children, style, hit = false, className, ...rest }: { v?: UiVariant; size?: PlateSize; accent?: string; icon?: ReactNode; children: ReactNode; style?: CSSProperties; /** a tap target: at least 56 px tall */ hit?: boolean; className?: string } & Record<string, unknown>) {
  const d = DIM[size], h = hit ? Math.max(56, d.h) : d.h;
  const label = (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontFamily: `${titleFamily(planetTheme())}, "Kaisei Decol", serif`, fontWeight: 700, fontSize: d.fs, color: INKD, lineHeight: 1, letterSpacing: '.02em', whiteSpace: 'nowrap' }}>
      {icon}
      {children}
      {accent && <i style={{ width: 7, height: 7, borderRadius: '50%', background: accent, border: `1.5px solid ${BROWN}`, boxSizing: 'border-box', marginLeft: 1 }} />}
    </span>
  );
  const base: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: h, boxSizing: 'border-box', ...style };
  if (v === 'b') {
    // swallow-tail ribbon: a brown layer clipped to the tail shape, the paper layer inset 2 px, clipped the same way (a true outline on a non-rectangular shape)
    return (
      <div className={className} {...rest} style={{ ...base, display: 'inline-flex', alignItems: 'stretch', clipPath: SWALLOW, background: BROWN, padding: 2, minWidth: 44 }}>
        <div style={{ clipPath: SWALLOW, background: PAPER_BG, flex: 1, padding: `0 ${d.px + 12}px`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>{label}</div>
      </div>
    );
  }
  if (v === 'c') {
    return (
      <div className={className} {...rest} style={{ ...base, borderRadius: Math.round(h * 0.34), background: WOOD, padding: 3, boxShadow: '0 2px 0 rgba(90,55,25,.4), inset 0 0 0 1.5px rgba(90,55,25,.65)' }}>
        <div style={{ borderRadius: Math.round(h * 0.26), background: PAPER_BG, minHeight: h - 6, padding: `0 ${d.px}px`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxShadow: `inset 0 0 0 1.5px ${BROWN}66`, boxSizing: 'border-box' }}>{label}</div>
      </div>
    );
  }
  return (
    <div className={className} {...rest} style={{ ...base, borderRadius: 999, background: PAPER_BG, border: `2.5px solid ${BROWN}cc`, padding: `0 ${d.px}px`, boxShadow: '0 2px 0 rgba(140,100,50,.38), inset 0 0 0 2px rgba(255,255,255,.6)' }}>{label}</div>
  );
}

/** the compass in the same paper look (north up) */
export function PaperCompass({ size = 56, accent = '#e58a97' }: { size?: number; accent?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" aria-label="方角">
      <circle cx="28" cy="28" r="26" fill="#fff6de" stroke={`${BROWN}cc`} strokeWidth="2.5" />
      <circle cx="28" cy="28" r="22" fill="none" stroke="#fff" strokeWidth="1.6" opacity=".7" />
      <circle cx="28" cy="28" r="19" fill="none" stroke={`${BROWN}33`} strokeWidth="1.2" strokeDasharray="2 3" />
      <path d="M28 8l4.6 20h-9.2z" fill={accent} stroke={BROWN} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M28 48l4.6-20h-9.2z" fill="#efe0bd" stroke={BROWN} strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="28" cy="28" r="2.2" fill="#fff6de" stroke={BROWN} strokeWidth="1.2" />
      <text x="28" y="19" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#fffaf0" fontFamily={`${titleFamily(planetTheme())}, serif`}>北</text>
    </svg>
  );
}

/** the member colour of the player (a small detail on the plates) */
export const accentOf = (member: string): string => MEMBER_COLORS[(typeof window !== 'undefined' ? memberColorFromSearch(window.location.search) : null) ?? memberColorOf(member)].hex;
/** the side tokens (おうち / ちず / そらへ): 56 px tap targets in the new look */
export const tokenSize = (oldPx: number) => (uiVariant() === 'old' ? oldPx : 56);
