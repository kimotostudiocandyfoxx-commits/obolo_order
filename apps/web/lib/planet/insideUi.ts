import type { CSSProperties } from 'react';

/**
 * The one control that is the same INSIDE every マイ〜 and 推しの〜 (design/spec/moon-core/PLANET-RECIPE-V2.md, "What is the same as Jupiter, and what should differ"): でる, always visible, top left, at least 44 px. Everything else inside is the planet's own.
 *   <button style={{ ...myLook, ...INSIDE_OUT }}>{INSIDE_WORDS.out}</button>
 */
export const INSIDE_WORDS = { out: 'でる' } as const;
/** no hit area is smaller than this (CSS px) */
export const INSIDE_MIN_HIT = 44;
export const INSIDE_OUT: CSSProperties = { position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', boxSizing: 'border-box', minWidth: 76, height: 46, padding: '0 16px', fontSize: 15, lineHeight: 1, whiteSpace: 'nowrap', pointerEvents: 'auto' };
