'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { stageSize } from '@/lib/planetTemplate/viewport';

/**
 * client 2026-12-06 (パソコンの横長も): a full-page place (theater, island, radio, arcade, library, atelier, shop,
 * マイレコード) on a very wide screen — an ultrawide monitor — stays a centred stage (viewport.ts stageSize, 16:9), its
 * sides a blurred picture of the place. On every phone and ordinary screen nothing changes (`style` is undefined).
 *
 * `style` goes on the place's own fixed root; `back` is drawn just before it (same stacking level, under it).
 */
export function useWideStage(picture?: string | null, z = 999): { style: CSSProperties | undefined; back: ReactNode } {
  const [st, setSt] = useState<{ x: number; W: number } | null>(null);
  useEffect(() => {
    const fit = () => {
      const s = stageSize(window.innerWidth, window.innerHeight);
      setSt(s.x > 0 ? { x: s.x, W: s.W } : null);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  if (!st) return { style: undefined, back: null };
  return {
    style: { left: st.x, right: 'auto', width: st.W },
    back: (
      <div
        aria-hidden
        data-testid="wide-stage-back"
        className="pointer-events-none fixed inset-0 overflow-hidden bg-[#06040f]"
        style={{ zIndex: z }}
      >
        {picture ? (
          <div
            className="absolute inset-0"
            style={{ backgroundImage: `url(${picture})`, backgroundSize: 'cover', backgroundPosition: 'center', filter: 'blur(28px) brightness(0.5)', transform: 'scale(1.1)' }}
          />
        ) : null}
      </div>
    ),
  };
}
