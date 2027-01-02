'use client';

import { VENUS_GENRES } from '@/lib/venus/config';

/** the colours and the font of Venus's few words */
export const INK = '#6e5a86', LINE = '#d9c6ee', FONT = '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif';
/** one painted record cookie (public/venus/cookies.webp, a genre each); `spin` = its programme plays */
export function Cookie({ genre, size, spin = false }: { genre: string; size: number; spin?: boolean }) {
  const g = Math.max(0, VENUS_GENRES.findIndex((q) => q.id === genre));
  return <span aria-hidden style={{ display: 'inline-block', width: size, height: size, flex: 'none', filter: 'drop-shadow(0 3px 3px rgba(110,70,50,0.35))' }}><style>{'@keyframes vn-spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion: reduce){[data-vn-spin]{animation:none!important}}'}</style><span data-vn-spin style={{ display: 'block', width: '100%', height: '100%', backgroundImage: 'url(/venus/cookies.webp)', backgroundSize: '400% 200%', backgroundPosition: `${(g % 4) * 33.3333}% ${Math.floor(g / 4) * 100}%`, animation: spin ? 'vn-spin 9s linear infinite' : undefined }} /></span>;
}
