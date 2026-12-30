// The explore mode of My Saturn is behind the cutover area `saturnExplore` (default off; lib/core/newWorldAreas.ts), or ?explore=1 for QA on the real route (kept for the session) / ?explore=0 to turn it off. It needs My Saturn itself (saturnScene / ?saturn=1) to be on.
import { newWorldArea } from '@/lib/core/newWorldAreas';
const KEY = 'obolo.saturn.explore';
export function saturnExploreOn(o: { search?: string; area?: boolean; store?: { getItem(k: string): string | null; setItem(k: string, v: string): void } | null } = {}): boolean {
  const search = o.search ?? (typeof window === 'undefined' ? '' : window.location.search); let store = o.store; if (store === undefined) { try { store = typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { store = null; } }
  const v = new URLSearchParams(search).get('explore');
  try { if (v === '1') { store?.setItem(KEY, '1'); return true; } if (v === '0') { store?.setItem(KEY, '0'); return false; } const s = store?.getItem(KEY); if (s === '1') return true; if (s === '0') return false; } catch { return v === '1'; }
  return o.area ?? newWorldArea('saturnExplore');
}
