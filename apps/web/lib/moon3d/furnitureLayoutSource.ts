import { FURN_LAYOUT_EVENT, LAYOUT_KEY, browserKv, defaultLayout, loadLayout, type FurnLayout, type KV } from './furnitureLayout';

/**
 * Where the member's furniture layout is READ from, for every scene that is not the Moon (the planets' My-<planet> entrances). Pluggable like `furnitureSource.ts`: today the browser's
 * localStorage (the Moon's key `moon3d.furn.layout.v1`); the core-side per-member save (a later step, next to the placement doc) only has to provide another `FurnLayoutSource`
 * and call `setFurnLayoutSource`. `subscribe` fires when the layout may have changed: a save in this page (`furnLayoutChanged`), another tab (`storage`), and when the page comes back
 * to the front (`visibilitychange` to visible, `pageshow`), so a member who swapped a design on the Moon and returns to the planet sees it at once.
 */
export type FurnLayoutSource = { read: () => FurnLayout; subscribe: (cb: () => void) => () => void };

export function localLayoutSource(kv: KV | null = browserKv(), key = LAYOUT_KEY): FurnLayoutSource {
  return {
    read: () => (kv ? loadLayout(kv, key) : defaultLayout()),
    subscribe(cb) {
      if (typeof window === 'undefined') return () => undefined;
      const onStorage = (e: StorageEvent) => { if (!e.key || e.key === key) cb(); };
      const onVis = () => { if (document.visibilityState === 'visible') cb(); };
      window.addEventListener(FURN_LAYOUT_EVENT, cb);
      window.addEventListener('storage', onStorage);
      window.addEventListener('pageshow', cb);
      document.addEventListener('visibilitychange', onVis);
      return () => { window.removeEventListener(FURN_LAYOUT_EVENT, cb); window.removeEventListener('storage', onStorage); window.removeEventListener('pageshow', cb); document.removeEventListener('visibilitychange', onVis); };
    },
  };
}
let current: FurnLayoutSource | null = null;
/** the source the planet scenes use: the plug-in one if set, else localStorage */
export const furnLayoutSource = (): FurnLayoutSource => (current ??= localLayoutSource());
export const setFurnLayoutSource = (s: FurnLayoutSource | null) => { current = s; };
