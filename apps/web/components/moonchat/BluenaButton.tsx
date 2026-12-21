'use client';

import type { CSSProperties } from 'react';
import { BtnArt } from './ButtonArt';
import { BluenaMark } from '@/components/bluena/BluenaMark';

/**
 * The Bluena button (owner 12/21): a round button just LEFT of the mic in every chat composer (friend chat and Bati chat). Opens the Bluena picker sheet.
 * The icon = the real Bluena mark (components/bluena/BluenaMark), in the cream brush ring of the button family. No glow, no emoji.
 */
/** the one Bluena icon (A) everywhere */
export function BluenaIcon({ size = 34, style }: { size?: number; style?: CSSProperties }) {
  return <span data-bluena-icon style={{ display: 'inline-block', lineHeight: 0, ...style }}><BluenaMark size={size} flat={false} /></span>;
}

/** the Bluena button face: the real Bluena icon A (the moonstone orb in its cloud, the same sprite as the plaza corner button) inside the painted cream ring of the button family.
 *  `pulse`: a counter; each change plays one tiny pulse (a new version arrived in a bundle). Flat scale only, no glow. */
export function BluenaButton({ onClick, size = 56, style, calm, active, pulse }: { onClick: () => void; size?: number; style?: CSSProperties; calm?: boolean; active?: boolean; pulse?: number }) {
  return (
    <button data-bluena-btn data-pulse={pulse ?? 0} aria-label="ブルーナ" onClick={onClick} style={{ position: 'relative', width: size, height: size, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, flex: 'none', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', ...style }}>
      <span key={pulse ?? 0} style={{ display: 'block', width: size, height: size, animation: pulse ? 'bluenaPulse 650ms ease-out 1' : undefined }}>
        <BtnArt kind="bluena" size={size} glyph={() => null} state={active ? 'pressed' : 'idle'} calm={calm} />
        <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', transform: active ? 'scale(.94) translateY(2px)' : undefined, transition: 'transform 90ms' }}>
          <BluenaMark size={Math.round(size * 0.9)} flat={false} />
        </span>
      </span>
      <style>{'@keyframes bluenaPulse{0%{transform:scale(1)}35%{transform:scale(1.18)}70%{transform:scale(.96)}100%{transform:scale(1)}}'}</style>
    </button>
  );
}
