import { viewOf, type BrowseFolder, type CollectionSource, type Entry, type ItemRef, type LibFolder } from '@/lib/moon3d/collectionModel';

/**
 * The per-PLANET views of the seated dome (owner 2026-12-21): a strip of 8 planet icons at the bottom; the Moon icon (first, selected on open) is the 'all' view (the standard arrangement:
 * 「つくった もの」, 「あつめた もの」, then the user's rows going up); choosing another planet shows only THAT planet's works in the same arrangement. Pure and tested.
 * Folders: in a planet view only the user folders that CONTAIN works of that planet are shown (no empty / dim folders: cleaner), except in EDIT mode (all folders, the empty ones dimmed, so they can be
 * managed) and a folder created just now (it stays until the view changes). The Moon view shows every folder as before. Chat pickers keep the Moon view.
 */
export type PlanetSlot = { id: string; nameJa: string; released: boolean; color: string };
/** the eight slots: the Moon (the 'all' view), Jupiter and Mercury (released) and five locked ones (names hidden: the strip shows '？') */
export const PLANET_SLOTS: readonly PlanetSlot[] = [
  { id: 'moon', nameJa: 'つき', released: true, color: '#e3d9f0' },
  { id: 'jupiter', nameJa: 'ジュピター', released: true, color: '#e9bd8a' },
  { id: 'mercury', nameJa: 'マーキュリー', released: true, color: '#b6c0d8' },
  { id: 'venus', nameJa: '？', released: false, color: '#f0d58c' },
  { id: 'mars', nameJa: '？', released: false, color: '#dd7a5c' },
  { id: 'saturn', nameJa: '？', released: false, color: '#e6cf9a' },
  { id: 'uranus', nameJa: '？', released: false, color: '#a9dcd8' },
  { id: 'neptune', nameJa: '？', released: false, color: '#7f9be0' },
];
export const MOON = 'moon';
export const LOCKED_TOAST = 'まだ いけないよ';
export const planetSlot = (id: string): PlanetSlot | undefined => PLANET_SLOTS.find((p) => p.id === id);
/** can this slot be chosen? */
export const selectable = (id: string) => !!planetSlot(id)?.released;
/** the slot the strip settles on: a locked one is not chosen, the last released choice stays */
export const settle = (centered: string, current: string): { id: string; locked: boolean } => (selectable(centered) ? { id: centered, locked: false } : { id: current, locked: true });
/** the neighbours kept loaded (the current and the adjacent released planets' backgrounds) */
export function adjacentIds(id: string): string[] {
  const i = PLANET_SLOTS.findIndex((p) => p.id === id); if (i < 0) return [MOON];
  return [PLANET_SLOTS[i - 1], PLANET_SLOTS[i], PLANET_SLOTS[i + 1]].filter((p): p is PlanetSlot => !!p && p.released).map((p) => p.id);
}

/** the library as seen on one planet: only that planet's works (in the collected list, every folder and bundle); the fixed rows then derive from it as usual */
export function filterLibrary(lib: CollectionSource, planetId: string): CollectionSource {
  if (planetId === MOON) return lib;
  const keep = new Set(lib.works.filter((w) => w.planet === planetId).map((w) => w.id));
  const ref = (r: ItemRef) => keep.has(r.workId);
  const folders: LibFolder[] = lib.folders.map((f) => ({
    ...f,
    items: f.items.flatMap((e): Entry[] => {
      if (e.t === 'item') return ref(e) ? [e] : [];
      const items = e.items.filter(ref);
      return items.length === 0 ? [] : items.length === 1 ? [items[0]] : [{ ...e, items }];
    }),
  }));
  return { ...lib, works: lib.works.filter((w) => keep.has(w.id)), collected: lib.collected.filter(ref), folders };
}
export type ViewOpts = { /** edit mode: every folder is shown (the empty ones dimmed) */ edit?: boolean; /** a folder created just now stays visible */ fresh?: string | null; open?: { folder: string; bundle: string } | null };
/** the rows (stored bottom first) of a planet's view */
export function viewForPlanet(lib: CollectionSource, planetId: string, o: ViewOpts = {}): BrowseFolder[] {
  if (planetId === MOON) return viewOf(lib, o.open ?? null);
  const rows = viewOf(filterLibrary(lib, planetId), o.open ?? null);
  return rows.flatMap((r) => {
    if (r.kind === 'smart' || r.items.length > 0 || r.id === o.fresh) return [r];
    return o.edit ? [{ ...r, dim: true }] : []; // an empty user folder: only in edit mode, dimmed
  });
}

/** the title of the chosen planet (a cinematic English title; the Japanese name is tiny and quiet under it). Locked slots have no title ('· · · · ·'). */
export const PLANET_TITLES: Record<string, { en: string; ja: string }> = {
  moon: { en: 'MOON', ja: '月' }, jupiter: { en: 'JUPITER', ja: '木星' }, mercury: { en: 'MERCURY', ja: '水星' },
  venus: { en: 'VENUS', ja: '金星' }, mars: { en: 'MARS', ja: '火星' }, saturn: { en: 'SATURN', ja: '土星' }, uranus: { en: 'URANUS', ja: '天王星' }, neptune: { en: 'NEPTUNE', ja: '海王星' },
};
export const LOCKED_TITLE = '· · · · ·';
/** what the title area shows for a slot: the name when it is released, the dotted mark when it is locked */
export const titleFor = (id: string): { en: string; ja: string } => (selectable(id) ? PLANET_TITLES[id] ?? { en: id.toUpperCase(), ja: '' } : { en: LOCKED_TITLE, ja: '' });
