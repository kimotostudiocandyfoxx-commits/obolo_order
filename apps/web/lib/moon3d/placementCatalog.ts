import type { CatalogItem, Catalog } from './itemPlacement';

/**
 * The DEFAULT CATALOG (operators' items). Today: six procedural placeholders built by code (components/moon3d/placementItems.ts), no texture, vertex colours only, to prove the system.
 * They are replaced one by one by generated models (design/spec/moon-core/PLACEMENT.md lists the proposed 20 and the order of the first 8); an id keeps its meaning, only `shape`, `source`, `tris` and `bytes` change.
 * `tris` / `bytes` / `height` are MEASURED (placementCatalog.test.ts rebuilds every shape and compares), not typed by hand in good faith.
 */
const base = { texture: null, pivot: 'base', source: 'builtin' } as const;
export const DEFAULT_CATALOG: Catalog = [
  { ...base, id: 'cloud-puff', name: 'くものクッション', category: 'seat', tris: 840, bytes: 90720, footprintR: 0.5, height: 0.42, scale: 0.8, anim: 'none', tags: ['cloud', 'soft', 'seat'], shape: 'cloudPuff' },
  { ...base, id: 'plush-star', name: 'ほしのぬいぐるみ', category: 'plush', tris: 280, bytes: 30240, footprintR: 0.22, height: 0.98, scale: 0.8, anim: 'sway', tags: ['star', 'plush'], shape: 'plushStar' },
  { ...base, id: 'moon-lantern', name: 'つきのランタン', category: 'light', tris: 404, bytes: 43632, footprintR: 0.24, height: 1.14, scale: 0.85, anim: 'none', tags: ['moon', 'lamp'], shape: 'moonLantern' },
  { ...base, id: 'stitch-pouf', name: 'ぬいめのプフ', category: 'seat', tris: 580, bytes: 62640, footprintR: 0.42, height: 0.45, scale: 1, anim: 'none', tags: ['stitch', 'seat'], shape: 'pouf' },
  { ...base, id: 'mini-planet', name: 'ミニわくせい', category: 'sign', tris: 468, bytes: 50544, footprintR: 0.3, height: 1.12, scale: 0.8, anim: 'spin', tags: ['planet', 'sign'], shape: 'planetSign' },
  { ...base, id: 'moon-flowers', name: 'つきのはな', category: 'plant', tris: 940, bytes: 101520, footprintR: 0.27, height: 1.0, scale: 0.6, anim: 'sway', tags: ['flower', 'plant'], shape: 'flowerPot' },
];
