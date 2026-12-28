'use client';

import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { CREAM, FONT, INK } from '@/components/moon/art';

/**
 * The ONE notice for a device that cannot run a 3D screen (no WebGL, a failed start, a lost context, a file that will not load): a moon-themed card, plain Japanese, no 2D way out. Reusable by every 3D screen
 * (lib/gl/support.ts decides, lib/gl/report.ts counts). Text on purpose short: what happened, what to try, one line about the environment, 「もういちど」.
 */
export const UNSUPPORTED_3D = {
  title: 'この たんまつ では うごかないよ',
  body: 'あたらしい たんまつか、ほかの ブラウザで ためしてね。',
  env: 'iPhone は iOS 15 いじょう',
  retry: 'もういちど',
} as const;

export function Unsupported3d({ onRetry, reason }: { onRetry?: () => void; reason?: string }) {
  return (
    <div data-unsupported3d data-reason={reason ?? ''} role="alert" style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', padding: 24, background: 'linear-gradient(#c9b8ec, #f4eefa 60%, #fff6de)', fontFamily: FONT, color: INK, textAlign: 'center' }}>
      <BrushPlate seed={31} fill={`${CREAM}f6`} line="#b9a07a" r={28} style={{ width: 'min(86vw, 340px)', padding: '28px 18px 24px' }}>
        <div style={{ display: 'grid', justifyItems: 'center', gap: 14, textAlign: 'center' }}>
        <svg viewBox="0 0 64 64" width="72" height="72" aria-hidden>
          <path d="M44 8a24 24 0 1 0 12 34A20 20 0 0 1 44 8z" fill="#f3d27a" stroke="#c9a24a" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M50 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f3d27a" stroke="#c9a24a" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
        <div style={{ fontSize: 19, fontWeight: 900, lineHeight: 1.4, textWrap: 'balance' }}>{UNSUPPORTED_3D.title}</div>
        <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.6, textWrap: 'balance' }}>{UNSUPPORTED_3D.body}</div>
        <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.75 }}>{UNSUPPORTED_3D.env}</div>
        {onRetry && <button type="button" data-unsupported3d-retry onClick={onRetry} style={{ minHeight: 48, minWidth: 140, padding: '0 22px', borderRadius: 24, border: `2px solid ${INK}aa`, background: '#ffe9a8', boxShadow: `0 2px 0 ${INK}33`, color: INK, fontFamily: FONT, fontWeight: 900, fontSize: 17, cursor: 'pointer', touchAction: 'manipulation' }}>{UNSUPPORTED_3D.retry}</button>}
        </div>
      </BrushPlate>
    </div>
  );
}
