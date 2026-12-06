import type { CSSProperties } from 'react';

/** client 2026-12-06 (H10): a scrolling row of people fades softly at both edges, so the last name never looks cut */
export const STRIP_FADE: CSSProperties = {
  WebkitMaskImage: 'linear-gradient(90deg, transparent 0, #000 12px, #000 calc(100% - 22px), transparent 100%)',
  maskImage: 'linear-gradient(90deg, transparent 0, #000 12px, #000 calc(100% - 22px), transparent 100%)',
};
