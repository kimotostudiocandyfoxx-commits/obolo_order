'use client';

import type { CSSProperties, ReactNode } from 'react';
import { BtnArt } from '@/components/moonchat/ButtonArt';

/**
 * The round buttons of the Bluena shelf and the seated dome browser in the cream BRUSH-RING style of the composer buttons (the painted body of components/moonchat/ButtonArt):
 * a cream blob with a dark brush outline and a broken dry-brush rim, a hand-drawn glyph inside. A real <button> (>= 44 px) around the painting.
 */
export type BrushGlyph = 'pencil' | 'back' | 'down' | 'plus' | 'cross';
const G: Record<BrushGlyph, (c: string) => ReactNode> = {
  pencil: (c) => <path d="M4.5 19.5L5.5 14.5L16 4L20 8L9.5 18.5ZM13.5 6.5L17.5 10.5" fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />,
  back: (c) => <path d="M15 4.5L7.5 12L15 19.5" fill="none" stroke={c} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />,
  down: (c) => <path d="M4.5 8.5L12 16L19.5 8.5" fill="none" stroke={c} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />,
  plus: (c) => <path d="M12 4V20M4 12H20" fill="none" stroke={c} strokeWidth="3.2" strokeLinecap="round" />,
  cross: (c) => <path d="M5 5L19 19M19 5L5 19" fill="none" stroke={c} strokeWidth="3" strokeLinecap="round" />,
};
export function BrushButton({ glyph, size = 48, label, onClick, style, accent, ...rest }: { glyph: BrushGlyph; size?: number; label: string; onClick: (e: React.MouseEvent) => void; style?: CSSProperties; /** a matte gold hairline round the ring (the premium dome themes) */ accent?: string | null } & Record<`data-${string}`, string | number | boolean | undefined>) {
  return (
    <button {...rest} aria-label={label} onClick={onClick} style={{ width: Math.max(44, size), height: Math.max(44, size), border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', display: 'grid', placeItems: 'center', flex: 'none', position: 'relative', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', ...style }}>
      {accent && <svg aria-hidden viewBox="0 0 100 100" style={{ position: 'absolute', left: '50%', top: '50%', width: size * 1.14, height: size * 1.14, transform: 'translate(-50%,-50%)', pointerEvents: 'none' }}><circle cx="50" cy="50" r="48" fill="none" stroke={accent} strokeWidth="2.2" strokeDasharray="58 6 22 7 84 5" strokeLinecap="round" /></svg>}
      <BtnArt kind="cancel" size={size} glyph={({ color }) => <g transform="translate(12 12) scale(1.5) translate(-12 -12)">{G[glyph](color)}</g>} />
    </button>
  );
}
