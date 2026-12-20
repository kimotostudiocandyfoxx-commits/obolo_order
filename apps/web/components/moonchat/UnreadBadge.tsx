'use client';

import { FONT } from './TypeLine';

/**
 * The count of new lines, in the Moon's brush look (flat, no glow): three ideas to choose from (?badge=dab|moon|ribbon in /lab/moon-chat).
 *   dab    a warm gold brush dab (an irregular flat blob) with the number in dark ink brush lettering
 *   moon   a cream moon disc with a little crescent bite and one tiny white dab, the number in ink
 *   ribbon a small lavender paper ribbon tag with a notched tail, the number in cream with a dark brush edge
 */
export type BadgeKind = 'dab' | 'moon' | 'ribbon';
export const parseBadge = (v: string | null | undefined): BadgeKind => (v === 'moon' || v === 'ribbon' ? v : 'dab');
const INK = '#2a1a3a';
const CREAM = '#fff6de';

export function UnreadBadge({ n, kind = 'dab', size = 30 }: { n: number; kind?: BadgeKind; size?: number }) {
  if (n <= 0) return null;
  const t = n > 99 ? '99+' : String(n);
  const wide = t.length > 2 ? 1.5 : t.length > 1 ? 1.2 : 1;
  const w = size * wide;
  const num = (x: number, color: string, stroke?: string) => (
    <text x={x} y={size * 0.69} textAnchor="middle" fontSize={size * 0.58} fontWeight={900} fontFamily={FONT} fill={color} stroke={stroke} strokeWidth={stroke ? size * 0.12 : 0} paintOrder="stroke fill" strokeLinejoin="round">{t}</text>
  );
  if (kind === 'moon') {
    return (
      <svg data-unread-badge="moon" data-n={n} width={w + 6} height={size + 6} viewBox={`-3 -3 ${w + 6} ${size + 6}`} style={{ display: 'block', overflow: 'visible' }} aria-label={`あたらしい ${n}`}>
        <rect x="0" y="0" width={w} height={size} rx={size / 2} fill={CREAM} stroke={INK} strokeWidth="2.2" />
        <path d={`M${w * 0.18} ${size * 0.34} A${size * 0.22} ${size * 0.22} 0 1 0 ${w * 0.18} ${size * 0.66} A${size * 0.16} ${size * 0.16} 0 1 1 ${w * 0.18} ${size * 0.34} Z`} fill="#d9c9f2" />
        <path d={`M${w - 5} 3 l1.4 3.2 3.2 1.4 -3.2 1.4 -1.4 3.2 -1.4 -3.2 -3.2 -1.4 3.2 -1.4 Z`} fill="#fff" />
        {num(w * 0.6, INK)}
      </svg>
    );
  }
  if (kind === 'ribbon') {
    return (
      <svg data-unread-badge="ribbon" data-n={n} width={w + 14} height={size} viewBox={`0 0 ${w + 14} ${size}`} style={{ display: 'block', overflow: 'visible' }} aria-label={`あたらしい ${n}`}>
        <path d={`M2 2 L${w + 12} 2 L${w + 5} ${size / 2} L${w + 12} ${size - 2} L2 ${size - 2} Z`} fill="#b9a9f0" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        <path d={`M2 ${size * 0.3} L${w * 0.9} ${size * 0.3}`} stroke="#fff6de88" strokeWidth="1.6" strokeLinecap="round" />
        {num(w / 2 + 6, CREAM, INK)}
      </svg>
    );
  }
  // a brush dab: an irregular flat blob, slightly different edge each side
  return (
    <svg data-unread-badge="dab" data-n={n} width={w + 8} height={size + 6} viewBox={`-4 -3 ${w + 8} ${size + 6}`} style={{ display: 'block', overflow: 'visible' }} aria-label={`あたらしい ${n}`}>
      <path d={`M${w * 0.1} ${size * 0.45} C${w * 0.02} ${size * 0.1} ${w * 0.35} ${-size * 0.06} ${w * 0.55} ${size * 0.02} C${w * 0.8} ${-size * 0.08} ${w * 1.04} ${size * 0.2} ${w * 0.98} ${size * 0.55} C${w * 1.05} ${size * 0.88} ${w * 0.75} ${size * 1.08} ${w * 0.5} ${size * 0.98} C${w * 0.22} ${size * 1.08} ${-w * 0.04} ${size * 0.82} ${w * 0.1} ${size * 0.45} Z`} fill="#f2c14e" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d={`M${w * 0.2} ${size * 0.2} C${w * 0.35} ${size * 0.08} ${w * 0.5} ${size * 0.1} ${w * 0.62} ${size * 0.14}`} stroke="#fff3c8" strokeWidth="2" strokeLinecap="round" fill="none" />
      {num(w / 2, INK)}
    </svg>
  );
}
