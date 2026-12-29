import type { CollectionSource } from '@/lib/moon3d/collectionModel';
import { fromShelf } from './shelfSync';
import { bluenaStore, type BluenaStore } from './store';

/**
 * The Moon SOFA's dome (the seated browser) and the Bluena shelf that follows you are ONE library (owner 2026-12-29: "Bluena is connected to the screen you see when you sit on the sofa").
 * Before this the dome kept its own in-memory mock; now, with the core on, it shows and edits the member's real shelf through the SAME store the shelf uses (lib/bluena/store.ts):
 *   - the shelf is loaded when the dome is built, and again when you sit down (`refresh`) and whenever something was added behind its back ('bluenaChanged': a keep on Jupiter / Mercury / Saturn,
 *     a picture made in the Bati chat), so the sofa never shows an old shelf;
 *   - the dome's own edits (folders, copy / move, delete) are saved one after another (never two at once); a refused or out-of-date change reloads the shelf (what is drawn is what the store holds).
 * Pure of React and of three: it only needs the browser's `setSource` / `library` and the store; tested with a fake of each (sofaLink.test.ts).
 */
export type SofaBrowser = { setSource: (next: CollectionSource) => void; library: () => CollectionSource };
export const emptyShelf = (): CollectionSource => fromShelf({ made: [], collected: [], folders: [], listVersion: 1, bagFull: false, savedCount: 0 });

export function linkSofaToShelf(browser: () => SofaBrowser | null, o: { store?: BluenaStore; win?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null } = {}) {
  const store = o.store ?? bluenaStore();
  const win = o.win === undefined ? (typeof window === 'undefined' ? null : window) : o.win;
  let chain: Promise<void> = Promise.resolve();
  let alive = true, editing = 0;
  const reload = async () => {
    const r = await store.load();
    // an edit of the member is still on its way to the store: its own answer will redraw; never replace the rows under the finger
    if (alive && r.ok && editing === 0) browser()?.setSource(r.value);
  };
  const refresh = () => { chain = chain.then(reload); return chain; };
  const onChanged = () => { void refresh(); };
  win?.addEventListener('bluenaChanged', onChanged);
  return {
    /** the dome's own edit: bring the store to `next` */
    onLibrary(prev: CollectionSource, next: CollectionSource) {
      editing++;
      chain = chain.then(async () => {
        try {
          const r = await store.commit(prev, next);
          if (!alive) return;
          if (r.ok) { if (r.value !== next) browser()?.setSource(r.value); }
          else { const l = await store.load(); if (alive && l.ok) browser()?.setSource(l.value); }
        } finally { editing--; }
      });
    },
    /** load now (the dome was built; the member sat down) */
    refresh,
    /** resolves when everything asked so far has reached the store (tests) */
    settled: () => chain,
    stop() { alive = false; win?.removeEventListener('bluenaChanged', onChanged); },
  };
}
