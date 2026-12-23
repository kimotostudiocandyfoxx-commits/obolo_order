'use client';

import { ROUTES } from '@/lib/core/newWorld';
import { CREAM, FONT, INK } from '@/components/moon/art';

/**
 * The real plaza's quiet notes (stage 5A): what the member sees when the ring is empty or the core does not answer. Words are few, no emoji, one door each.
 *   - 'ok' + no friends yet: a guide to the friend codes (/lab/dachi: 「コードを だす」 / 「コードを いれる」)
 *   - 'error' (the first ring never came, or it failed twice in a row): 「つながらないよ」 and a retry; the plaza itself stays (own figure, the sofa, the placed things)
 * Shown only while the plaza is the plain view (the host passes nothing otherwise).
 */
export type RingState = 'loading' | 'ok' | 'error';
export function notesFor(ring: RingState, friends: number): 'none' | 'empty' | 'offline' {
  if (ring === 'error') return 'offline';
  if (ring === 'ok' && friends === 0) return 'empty';
  return 'none';
}

const plate = { background: CREAM, border: `2px solid ${INK}44`, borderRadius: 18, boxShadow: `0 2px 0 ${INK}22`, color: INK, fontFamily: FONT } as const;
const button = { minHeight: 48, minWidth: 148, padding: '0 22px', borderRadius: 24, border: `3px solid #1d1633`, background: '#ffd67a', color: '#1d1633', fontWeight: 900, fontSize: 17, textDecoration: 'none', display: 'inline-grid', placeItems: 'center', cursor: 'pointer', fontFamily: FONT } as const;

export function PlazaNotes({ ring, friends, onRetry }: { ring: RingState; friends: number; onRetry: () => void }) {
  const k = notesFor(ring, friends);
  if (k === 'none') return null;
  return (
    <div data-plaza-note={k} role="status" style={{ position: 'absolute', left: 16, right: 16, bottom: 'max(22px, env(safe-area-inset-bottom))', zIndex: 12, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{ ...plate, pointerEvents: 'auto', maxWidth: 340, width: '100%', padding: '14px 16px 16px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
        {k === 'empty' ? (
          <>
            <b style={{ fontSize: 18 }}>まだ ダチが いないよ</b>
            <span style={{ fontSize: 14, lineHeight: 1.5, opacity: 0.85 }}>コードを だして、ともだちに いれてもらおう</span>
            <a data-cta="to-dachi" href={ROUTES.friends} style={button}>ダチを ふやす</a>
          </>
        ) : (
          <>
            <b style={{ fontSize: 18 }}>つながらないよ</b>
            <span style={{ fontSize: 14, lineHeight: 1.5, opacity: 0.85 }}>すこし まってから もういちど</span>
            <button type="button" data-cta="retry" onClick={onRetry} style={button}>もういちど</button>
          </>
        )}
      </div>
    </div>
  );
}
