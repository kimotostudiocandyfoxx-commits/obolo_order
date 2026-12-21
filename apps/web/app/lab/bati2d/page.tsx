'use client';

import { useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * /lab/bati2d?planet=jupiter|mercury&view=q3|front: Bati alone (the member hidden) on a transparent 768 x 768 canvas, the real planet-mini model with its face and wings.
 * It is the source of the 2D pictures of Bati (public/lab/bati/<planet>.webp): scripts/moonassets/render-bati-2d.mjs drives it, waits for [data-ready] and
 * crops the canvas. Rerun the script when a model changes.
 */
export default function Bati2dPage() {
  const ref = useRef<HTMLCanvasElement>(null);
  const q = useSearchParams();
  const planet = q.get('planet') === 'mercury' ? 'mercury' : 'jupiter';
  const view = q.get('view') === 'front' ? 'front' : 'q3';
  useEffect(() => {
    let off = () => {};
    void (async () => {
      const el = ref.current;
      if (!el) return;
      const { createPlanetMini } = await import('@/components/lab/planetmini/scene');
      const a = createPlanetMini(el, { member: 'none', planet, partner: true, solo: true, clip: 'planet', view: view as 'q3', ink: false, nofan: true, speed: 1, transparent: true });
      await a.ready;
      off = () => a.dispose();
      setTimeout(() => el.setAttribute('data-ready', '1'), 2500);
    })();
    return () => off();
  }, [planet, view]);
  return (
    <div style={{ background: 'transparent', margin: 0 }}>
      <canvas ref={ref} width={768} height={768} style={{ width: 768, height: 768, display: 'block' }} />
    </div>
  );
}
