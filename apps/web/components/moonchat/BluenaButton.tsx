'use client';

import type { CSSProperties } from 'react';
import { BtnArt } from './ButtonArt';

/**
 * The Bluena button (owner 12/21): a round button just LEFT of the mic in every chat composer (friend chat and Bati chat). Opens the Bluena picker sheet.
 * The icon = the Bluena set in flat paint: a small round orb over a soft cloud. No glow, no emoji.
 */
const NIGHT = '#1d1633';
export function BluenaIcon({ size = 34, style }: { size?: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden style={style} data-bluena-icon>
      <path d="M9 31c-4.2 0-6.6-2.8-6.6-6 0-3 2.3-5.3 5.2-5.6 1-3.6 4.1-5.8 7.6-5.8 3 0 5.4 1.5 6.7 3.8 0.6-0.2 1.3-0.3 2-0.3 3.6 0 6.2 2.6 6.2 5.9 0 3.2-2.4 6-6 6z" fill="#cfe3ff" stroke={NIGHT} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M8 27.5c3 1.2 8 1.4 13 .6" stroke="#8fb0e8" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <circle cx="26" cy="11" r="6.2" fill="#7fd3ff" stroke={NIGHT} strokeWidth="1.8" />
      <path d="M22.6 9.6c1-1.7 2.6-2.4 4.2-2.2" stroke="#e9f8ff" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** the same Bluena (orb over a cloud) as a 24-box glyph for the painted button shell */
export const bluenaGlyph = () => (
  <g transform="scale(.6)">
    <path d="M9 31c-4.2 0-6.6-2.8-6.6-6 0-3 2.3-5.3 5.2-5.6 1-3.6 4.1-5.8 7.6-5.8 3 0 5.4 1.5 6.7 3.8 0.6-0.2 1.3-0.3 2-0.3 3.6 0 6.2 2.6 6.2 5.9 0 3.2-2.4 6-6 6z" fill="#cfe3ff" stroke={NIGHT} strokeWidth="2.6" strokeLinejoin="round" />
    <path d="M8 27.5c3 1.2 8 1.4 13 .6" stroke="#8fb0e8" strokeWidth="2" strokeLinecap="round" fill="none" />
    <circle cx="26" cy="11" r="6.2" fill="#7fd3ff" stroke={NIGHT} strokeWidth="2.6" />
    <path d="M22.6 9.6c1-1.7 2.6-2.4 4.2-2.2" stroke="#e9f8ff" strokeWidth="2" strokeLinecap="round" fill="none" />
  </g>
);

/** `pulse`: a counter; each change plays one tiny pulse (a new version arrived in a bundle). Flat scale only, no glow. */
export function BluenaButton({ onClick, size = 56, style, calm, active, pulse }: { onClick: () => void; size?: number; style?: CSSProperties; calm?: boolean; active?: boolean; pulse?: number }) {
  return (
    <button data-bluena-btn data-pulse={pulse ?? 0} aria-label="ブルーナ" onClick={onClick} style={{ width: size, height: size, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, flex: 'none', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', ...style }}>
      <span key={pulse ?? 0} style={{ display: 'block', width: size, height: size, animation: pulse ? 'bluenaPulse 650ms ease-out 1' : undefined }}>
        <BtnArt kind="bluena" size={size} glyph={bluenaGlyph} state={active ? 'pressed' : 'idle'} calm={calm} />
      </span>
      <style>{'@keyframes bluenaPulse{0%{transform:scale(1)}35%{transform:scale(1.18)}70%{transform:scale(.96)}100%{transform:scale(1)}}'}</style>
    </button>
  );
}
