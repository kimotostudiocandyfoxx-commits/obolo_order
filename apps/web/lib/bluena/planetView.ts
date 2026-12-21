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

/** the generated epic backdrops per planet: a landscape 3:2 picture (iPad / wide) and portrait 2:3 pictures (phones; `?bg=2` picks the second). Cover-fit, never mapped on the sphere. */
export const PLANET_IMAGES: Record<string, { land: string; port?: string[] }> = {
  // the first portrait of each is the recommended one (?bg=2 = the other): Moon 1 (the horizon the owner chose as C), Jupiter 2 (the ring), Mercury 2 (the big sunrise limb)
  moon: { land: '/lab/moon/epic/C_moon_horizon_dusk.webp', port: ['/lab/moon/epic/portrait/MOON_1.webp', '/lab/moon/epic/portrait/MOON_2.webp'] },
  jupiter: { land: '/lab/moon/epic/J2_jupiter_limb.webp', port: ['/lab/moon/epic/portrait/JUPITER_2.webp', '/lab/moon/epic/portrait/JUPITER_1.webp'] },
  mercury: { land: '/lab/moon/epic/M2_mercury_orbit.webp', port: ['/lab/moon/epic/portrait/MERCURY_2.webp', '/lab/moon/epic/portrait/MERCURY_1.webp'] },
};
/** the picture for a planet and a viewport: portrait pictures for aspect < 0.8 (phones, iPad portrait), the landscape one otherwise */
export const backdropUrl = (id: string, aspect: number, variant = 1, images = PLANET_IMAGES): string | null => { const e = images[id]; if (!e) return null; return aspect < 0.8 && e.port?.length ? e.port[Math.min(e.port.length, Math.max(1, variant)) - 1] : e.land; };
/** where the hero subject sits (0 = left / top, 1 = right / bottom): the cover-fit crop keeps it visible */
export const COVER_ANCHOR = { x: 0.5, y: 0 } as const;
/** cover-fit of a picture (aspect ia) on a screen (aspect sa): the uv scale and offset (v up; the anchor y = 0 keeps the TOP of the picture) */
export function coverUv(ia: number, sa: number, ax = COVER_ANCHOR.x, ay = COVER_ANCHOR.y): { sx: number; sy: number; ox: number; oy: number } {
  if (sa < ia) { const sx = sa / ia; return { sx, sy: 1, ox: (1 - sx) * ax, oy: 0 }; }
  const sy = ia / sa; return { sx: 1, sy, ox: 0, oy: (1 - sy) * (1 - ay) };
}
