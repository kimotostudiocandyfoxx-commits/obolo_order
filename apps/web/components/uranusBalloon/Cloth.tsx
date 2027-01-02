'use client';
/** Going through a door on My Uranus: two halves of the painted patchwork cloth close, and open again on the other side (reduced motion = a short fade). */
export const CLOTH_MS = 420;
export function Cloth({ closed, reduced }: { closed: boolean; reduced: boolean }) {
  const half = (s: 1 | -1): React.CSSProperties => ({ position: 'absolute', top: 0, bottom: 0, width: '52%', [s < 0 ? 'left' : 'right']: 0, background: reduced ? '#fff6ea' : `#fbeedb url(/uranus-balloon/cloth.webp) ${s < 0 ? '30%' : '62%'} 50% / auto 104%`, [s < 0 ? 'borderRight' : 'borderLeft']: '6px dashed #fffaf0', boxSizing: 'border-box', opacity: reduced && !closed ? 0 : 1, transform: reduced || closed ? 'none' : `translateX(${s * 104}%)`, transition: reduced ? 'opacity 200ms ease' : `transform ${CLOTH_MS}ms cubic-bezier(.5,.05,.3,1)` });
  return <div aria-hidden data-testid="cloth" data-closed={closed ? '1' : '0'} style={{ position: 'absolute', inset: 0, overflow: 'hidden', zIndex: 20, pointerEvents: closed ? 'auto' : 'none' }}><div style={half(-1)} /><div style={half(1)} /></div>;
}
