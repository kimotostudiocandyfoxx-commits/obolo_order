import type { CSSProperties } from 'react';

/**
 * The common controls INSIDE every マイ〜 and 推しの〜 (owner 2027-01-02, design/spec/moon-core/PLANET-RECIPE-V2.md, "Inside rule for every planet"): the same place, size and words on every planet; colours, border and font stay the planet's own.
 * でる = top left, いちらん = its mirror at top right, the ONE main button alone at the bottom centre. Jupiter and Mercury are not touched.
 *   <button style={{ ...myLook, ...INSIDE_OUT }}>{INSIDE_WORDS.out}</button>      <div style={INSIDE_MAIN_ROW}><button style={{ ...myLook, ...INSIDE_MAIN }}>…</button></div>
 */
export const INSIDE_WORDS = { out: 'でる', list: 'いちらん' } as const;
/** no hit area is smaller than this (CSS px) */
export const INSIDE_MIN_HIT = 44;
export const INSIDE_EDGE = 12;
const corner: CSSProperties = { position: 'absolute', top: `max(${INSIDE_EDGE}px, env(safe-area-inset-top))`, boxSizing: 'border-box', minWidth: 76, height: 46, padding: '0 16px', fontSize: 15, lineHeight: 1, whiteSpace: 'nowrap', pointerEvents: 'auto' };
export const INSIDE_OUT: CSSProperties = { ...corner, left: INSIDE_EDGE };
export const INSIDE_LIST: CSSProperties = { ...corner, right: INSIDE_EDGE };
/** the full-width row that centres the main button; it lets touches through */
export const INSIDE_MAIN_ROW: CSSProperties = { position: 'absolute', left: 16, right: 16, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' };
export const INSIDE_MAIN: CSSProperties = { boxSizing: 'border-box', minWidth: 132, height: 52, padding: '0 26px', fontSize: 16, lineHeight: 1, whiteSpace: 'nowrap', pointerEvents: 'auto' };
