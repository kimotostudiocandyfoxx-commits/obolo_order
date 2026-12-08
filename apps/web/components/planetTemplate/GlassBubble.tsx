'use client';

import { useEffect, useState } from 'react';
import { glassOf } from '@/lib/planetTemplate/glassBubble';

/**
 * Client 2026-12-08 (クオリティの提案): a Neptune resident in a see-through glass bubble instead of the painted milky one —
 * the painted picture first, swapped for its glass version once made (glassBubble.ts), with a soft sheen on top.
 */
export function GlassBubble({ src, className }: { src: string; className?: string }) {
  const [glass, setGlass] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setGlass(null);
    void glassOf(src).then((g) => live && setGlass(g));
    return () => void (live = false);
  }, [src]);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={className} src={glass ?? src} alt="" draggable={false} data-glass={glass ? '1' : undefined} />
  );
}
