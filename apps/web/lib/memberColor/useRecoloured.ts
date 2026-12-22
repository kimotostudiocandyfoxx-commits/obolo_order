'use client';
import { useEffect, useState } from 'react';
import type { McSpec } from './previewFlag';

/** url -> recoloured object url for the art urls that have masks (empty until ready; `mc` null = nothing happens and nothing is imported) */
export function useRecoloured(urls: readonly string[], mc: McSpec | null): Record<string, string> {
  const [map, setMap] = useState<Record<string, string>>({});
  const key = mc ? `${mc.color}|${mc.style}|${urls.join(',')}` : '';
  useEffect(() => {
    if (!mc) { setMap({}); return; }
    let off = false;
    void import('./robeRecolourLoad').then(async (m) => {
      for (const u of urls) {
        const r = await m.recolouredUrl(u, mc.color, mc.style);
        if (!off && r) setMap((prev) => ({ ...prev, [u]: r }));
      }
    });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return mc ? map : {};
}
/** the sheet a motion sticker plays from: the recoloured canvas when the flag is on and the sheet has masks, else null (the caller loads the plain sheet) */
export async function tintedSheet(url: string, mc: McSpec): Promise<CanvasImageSource | null> {
  const m = await import('./robeRecolourLoad');
  return m.recolouredCanvas(url, mc.color, mc.style);
}
