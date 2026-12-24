'use client';

import type { CSSProperties, ReactNode } from 'react';
import { CREAM, FONT, INK } from '@/components/moon/art';
import type { StationId } from '@/lib/temple/hall';

/** the small plates the hall uses over the 3D view (brush-cream like the front door's navigation; 48 px targets) */
export const plate = (strong = false): CSSProperties => ({ minHeight: 48, padding: '0 18px', borderRadius: 24, border: `2px solid ${INK}${strong ? 'aa' : '66'}`, background: strong ? '#ffe9a8' : `${CREAM}f2`, boxShadow: `0 2px 0 ${INK}33`, color: INK, fontFamily: FONT, fontWeight: 900, fontSize: 17, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap' });

/** 「つきへ もどる」: always visible, top left (the menu of the plaza sits top right) */
export function ExitButton({ onExit }: { onExit: () => void }) {
  return <button type="button" data-temple-exit onClick={onExit} style={{ ...plate(), position: 'fixed', top: 'max(12px, env(safe-area-inset-top))', left: 12, zIndex: 25 }}>つきへ もどる</button>;
}

export const STATION_LABEL: Record<StationId, string> = { invite: 'ともだちを よぶ', mana: 'マナ', rules: 'しつもん・きまり' };

/**
 * No WebGL (or the 3D scene could not start): a calm still of the hall (the concept art) with the same three buttons and the exit. Nothing here needs the GPU.
 */
export function TempleFallback({ onStation, onExit, children }: { onStation: (id: StationId) => void; onExit: () => void; children?: ReactNode }) {
  return (
    <div data-temple-fallback style={{ position: 'fixed', inset: 0, background: '#efe6dc', overflow: 'hidden', fontFamily: FONT }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/temple/hall.webp" alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 30%' }} />
      <ExitButton onExit={onExit} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(22px, env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '0 22px' }}>
        {(['invite', 'mana', 'rules'] as const).map((id) => <button key={id} type="button" data-temple-station={id} onClick={() => onStation(id)} style={{ ...plate(true), width: '100%', maxWidth: 360, minHeight: 54 }}>{STATION_LABEL[id]}</button>)}
      </div>
      {children}
    </div>
  );
}
