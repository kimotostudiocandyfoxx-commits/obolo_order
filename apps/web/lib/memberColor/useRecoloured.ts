'use client';
import { useEffect, useState } from 'react';
import type { McSpec } from './previewFlag';

/** url -> recoloured object url for the art urls that have masks (empty until ready; `mc` null = nothing happens and nothing is imported) */
export function useRecoloured(urls: readonly string[], mc: McSpec | null): Record<string, string> {
  return useRecolouredState(urls, mc).map;
}
/**
 * Same as useRecoloured plus `settled`: the FIRST url (the picture shown at rest) has been tried (recoloured, or has no masks / failed to load). A caller that must not show the art's own red robe for even one frame
 * holds the figure hidden until `settled` (stage 5D); `mc` null = nothing to wait for (settled).
 */
export function useRecolouredState(urls: readonly string[], mc: McSpec | null): { map: Record<string, string>; settled: boolean } {
  const [map, setMap] = useState<Record<string, string>>({});
  const [doneKey, setDoneKey] = useState('');
  const key = mc ? `${mc.color}|${mc.style}|${urls.join(',')}` : '';
  useEffect(() => {
    if (!mc) { setMap({}); setDoneKey(''); return; }
    let off = false;
    void import('./robeRecolourLoad').then(async (m) => {
      let first = true;
      for (const u of urls) {
        const r = await m.recolouredUrl(u, mc.color, mc.style).catch(() => null);
        if (!off && r) setMap((prev) => ({ ...prev, [u]: r }));
        if (first) { first = false; if (!off) setDoneKey(key); } // the first url is the one shown at rest: from here the figure can be shown
      }
    }).catch(() => { if (!off) setDoneKey(key); });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { map: mc ? map : {}, settled: !mc || doneKey === key };
}
/** the sheet a motion sticker plays from: the recoloured canvas when the flag is on and the sheet has masks, else null (the caller loads the plain sheet) */
export async function tintedSheet(url: string, mc: McSpec): Promise<CanvasImageSource | null> {
  const m = await import('./robeRecolourLoad');
  return m.recolouredCanvas(url, mc.color, mc.style);
}
