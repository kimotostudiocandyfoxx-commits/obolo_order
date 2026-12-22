import { ROT_STEPS, SPOTS, itemById, visibleItems, type Catalog, type PlacedItem, type PlacementDoc, type Reason } from './itemPlacement';
import type { PlacementStore } from './placementStore';

/**
 * The placement state machine the plaza world and the edit UI share (no DOM, no three): the viewer's doc, the other people's items, the edit mode, and the open sheet (one spot, the item being tried on it).
 * Changes are OPTIMISTIC: the plaza shows them at once and rolls back (with `error`) if the store refuses or fails. Subscribers are told after every change.
 */
export type Sheet = { spot: string; /** the item being tried (null = an empty spot with nothing chosen yet, or "remove" for an occupied one) */ item: string | null; rot: number; /** the viewer's own saved item on this spot, if any */ saved: PlacedItem | null; /** a friend's item shows here (placing yours replaces what the viewer sees) */ friends: boolean };
export type PlaceState = { loaded: boolean; edit: boolean; mine: PlacedItem[]; others: PlacedItem[]; sheet: Sheet | null; error: Reason | 'store' | null };
export type PlacementController = ReturnType<typeof createPlacementController>;

export function createPlacementController(o: { store: PlacementStore; catalog: Catalog; owner: string; /** override VISIBLE.othersMax (tests, the demo) */ othersMax?: number }) {
  let s: PlaceState = { loaded: false, edit: false, mine: [], others: [], sheet: null, error: null };
  const subs = new Set<() => void>();
  const set = (p: Partial<PlaceState>) => { s = { ...s, ...p }; subs.forEach((f) => f()); };
  const sheetFor = (spot: string): Sheet => {
    const saved = s.mine.find((p) => p.spot === spot) ?? null;
    return { spot, item: saved?.item ?? null, rot: saved?.rot ?? 0, saved, friends: !saved && s.others.some((p) => p.spot === spot) };
  };
  const docOf = (items: PlacedItem[]): PlacementDoc => ({ v: 2, owner: o.owner, items });
  const api = {
    state: () => s,
    subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
    async load() {
      try {
        const [d, others] = await Promise.all([o.store.list(o.owner), o.store.others(o.owner)]);
        set({ loaded: true, mine: d.items, others });
      } catch { set({ loaded: true, error: 'store' }); }
    },
    setEdit(on: boolean) { set({ edit: on, sheet: on ? s.sheet : null, error: null }); },
    /** the drawn set for a viewer standing at `from` (own always, the nearest few of the others) */
    drawn(from: { x: number; z: number }) {
      let mine = s.mine;
      const sh = s.sheet; // the item being tried on the open sheet shows on its spot (the saved one hides under it)
      if (sh) { mine = mine.filter((p) => p.spot !== sh.spot); if (sh.item) mine = [...mine, { spot: sh.spot, item: sh.item, owner: o.owner, rot: sh.rot, at: 0 }]; }
      return visibleItems([...mine, ...s.others], o.owner, from, { othersMax: o.othersMax });
    },
    /** a tap on a spot (or on its item) in edit mode: open its sheet (the same spot again keeps what is being tried) */
    openSheet(spot: string) { if (!s.edit || !SPOTS.some((p) => p.id === spot)) return; set({ sheet: s.sheet?.spot === spot ? s.sheet : sheetFor(spot), error: null }); },
    closeSheet() { if (s.sheet) set({ sheet: null }); },
    /** try an item on the open spot: the plaza shows it at once, nothing is saved yet; null = take the saved one off the spot (preview of "removed") */
    choose(item: string | null) { if (s.sheet) set({ sheet: { ...s.sheet, item }, error: null }); },
    rotate() { if (s.sheet) set({ sheet: { ...s.sheet, rot: (s.sheet.rot + 1) % ROT_STEPS } }); },
    async confirm() {
      const sh = s.sheet;
      if (!sh) return;
      const prev = s.mine;
      if (sh.item == null) { if (sh.saved) return api.removeAt(sh.spot); set({ sheet: null }); return; }
      const it = itemById(o.catalog, sh.item);
      if (!it) { set({ error: 'no-item' }); return; }
      const next = [...prev.filter((p) => p.spot !== sh.spot), { spot: sh.spot, item: sh.item, owner: o.owner, rot: sh.rot, at: Date.now() }];
      set({ mine: next, sheet: null, error: null });
      try {
        const r = await o.store.place(o.owner, sh.spot, sh.item, sh.rot);
        if (!r.check.ok) set({ mine: prev, error: r.check.reason }); else set({ mine: r.doc.items });
      } catch { set({ mine: prev, error: 'store' }); }
    },
    async removeAt(spot: string) {
      const prev = s.mine;
      set({ mine: prev.filter((p) => p.spot !== spot), sheet: null, error: null });
      try { set({ mine: (await o.store.remove(o.owner, spot)).items }); } catch { set({ mine: prev, error: 'store' }); }
    },
    owner: o.owner,
    docOf,
  };
  return api;
}
