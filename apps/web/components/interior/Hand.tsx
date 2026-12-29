'use client';

/**
 * First-run gesture hints (shown once per viewer): a small painted hand that swipes sideways (turn the ring), then up and down (floors),
 * and a soft chevron at the bottom of floor 1 (`up`: push up past the lowest floor = out by the door). No words.
 * The up / down hint starts with the downward stroke (swipe down = the floor above).
 */
export const HAND_CSS = `
@keyframes hh-side{0%,100%{transform:translate(-46px,0) rotate(-8deg)}50%{transform:translate(46px,0) rotate(8deg)}}
@keyframes hh-up{0%,100%{transform:translate(0,-40px)}50%{transform:translate(0,40px)}}
@keyframes hh-trail{0%,100%{opacity:.15}50%{opacity:.55}}
@keyframes hh-down{0%,100%{transform:translateY(0);opacity:.35}50%{transform:translateY(9px);opacity:.85}}
@keyframes hh-upc{0%,100%{transform:translateY(0);opacity:.35}50%{transform:translateY(9px);opacity:.85}}@keyframes hh-in{from{opacity:0}to{opacity:1}}
`;
/** REMOVED 2026-12-29 (owner: the finger / hint buttons are gone from every flow; add them back only if needed at the very end): the hint pieces render nothing, so no caller shows a hand, a swipe trail or a chevron. */
export function HandIcon({ size = 54 }: { size?: number }) {
  if (size >= 0) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path d="M18 26V11a3 3 0 0 1 6 0v11l1-1a3 3 0 0 1 5 1l.5 1a3 3 0 0 1 5 1l.5 1.5a3 3 0 0 1 5 1.5V33c0 6-4 10-10 10h-3c-4 0-6.5-1.5-8.5-4.5L12 31a3 3 0 0 1 4.5-4z" fill="#fff6de" stroke="#6b4a2e" strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="21" cy="9" r="5" fill="none" stroke="#fff6de" strokeWidth="2" opacity=".8" />
    </svg>
  );
}
export function SwipeHint({ kind, x, y }: { kind: 'side' | 'updown'; x: number; y: number }) {
  if (x > -1e9) return null;
  return (
    <div style={{ position: 'absolute', left: x - 27, top: y - 27, pointerEvents: 'none', animation: 'hh-in .4s both' }} data-testid={`hint-${kind}`}>
      <div style={{ position: 'absolute', left: kind === 'side' ? -40 : 22, top: kind === 'side' ? 30 : -34, width: kind === 'side' ? 134 : 6, height: kind === 'side' ? 6 : 122, borderRadius: 9, background: '#fff6de', animation: 'hh-trail 1.6s ease-in-out infinite' }} />
      <div style={{ animation: `${kind === 'side' ? 'hh-side' : 'hh-up'} 1.6s ease-in-out infinite` }}>
        <HandIcon />
      </div>
    </div>
  );
}
export function DownChevron({ bottom, up = false }: { bottom: string; up?: boolean }) {
  if (bottom) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }} data-testid="hint-exit">
      <svg width="44" height="26" viewBox="0 0 44 26" style={{ animation: `${up ? 'hh-upc' : 'hh-down'} 1.8s ease-in-out infinite`, rotate: up ? '180deg' : undefined }} aria-hidden>
        <path d="M6 6l16 13L38 6" fill="none" stroke="#fff6de" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6 6l16 13L38 6" fill="none" stroke="#6b4a2e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity=".6" />
      </svg>
    </div>
  );
}
