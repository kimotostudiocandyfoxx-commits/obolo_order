import type { CatalogItem, Catalog } from './itemPlacement';

/**
 * The DEFAULT CATALOG (operators' items). Today: six procedural placeholders built by code (components/moon3d/placementItems.ts), no texture, vertex colours only, to prove the system.
 * Generated items (Tripo, `source: 'generated'`, `shape` = the GLB path under public/lab/moon/items/, loaded by components/moon3d/placementGlb.ts) sit BESIDE the placeholders until the owner approves replacing them (design/concepts/moon/furniture/ITEMS.md).
 * The placeholders are replaced one by one by generated models (design/spec/moon-core/PLACEMENT.md lists the proposed 20 and the order of the first 8); an id keeps its meaning, only `shape`, `source`, `tris` and `bytes` change.
 * `tris` / `bytes` / `height` are MEASURED (placementCatalog.test.ts rebuilds every shape and compares), not typed by hand in good faith.
 */
const base = { texture: null, pivot: 'base', source: 'builtin' } as const;
const gen = { pivot: 'base', source: 'generated' } as const;
export const DEFAULT_CATALOG: Catalog = [
  { ...gen, id: 'cloud-cushion', name: 'くものクッション', category: 'seat', tris: 2000, bytes: 84680, texture: { size: 512, bytes: 23366 }, footprintR: 0.32, height: 0.34, scale: 1.3, anim: 'bob', tags: ['cloud', 'soft', 'seat'], shape: '/lab/moon/items/cloud-cushion.glb' },
  { ...gen, id: 'star-plush', name: 'ほしのぬいぐるみ', category: 'plush', tris: 2000, bytes: 96624, texture: { size: 512, bytes: 24108 }, footprintR: 0.25, height: 0.55, scale: 1.3, anim: 'sway', tags: ['star', 'plush'], shape: '/lab/moon/items/star-plush.glb' },
  { ...gen, id: 'moon-lamp', name: 'つきのランプ', category: 'light', tris: 2000, bytes: 90416, texture: { size: 512, bytes: 28733 }, footprintR: 0.28, height: 0.75, scale: 1.3, anim: 'sway', tags: ['moon', 'lamp'], shape: '/lab/moon/items/moon-lamp.glb' },
  { ...gen, id: 'quilt-table', name: 'まるいローテーブル', category: 'decor', tris: 2500, bytes: 90060, texture: { size: 256, bytes: 9650 }, footprintR: 0.34, height: 0.4, scale: 1.3, anim: 'none', tags: ['table', 'stitch'], shape: '/lab/moon/items/quilt-table.glb' },
  { ...gen, id: 'moon-flower', name: 'つきのはな', category: 'plant', tris: 2500, bytes: 109628, texture: { size: 512, bytes: 31784 }, footprintR: 0.28, height: 0.7, scale: 1.3, anim: 'sway', tags: ['flower', 'plant', 'moon'], shape: '/lab/moon/items/moon-flower.glb' },
  { ...gen, id: 'moon-mailbox', name: 'ポスト', category: 'sign', tris: 2500, bytes: 90940, texture: { size: 256, bytes: 13507 }, footprintR: 0.3, height: 0.8, scale: 1.3, anim: 'none', tags: ['mailbox', 'sign'], shape: '/lab/moon/items/moon-mailbox.glb' },
  { ...gen, id: 'telescope', name: 'ぼうえんきょう', category: 'decor', tris: 2500, bytes: 115268, texture: { size: 512, bytes: 35885 }, footprintR: 0.34, height: 0.8, scale: 1.3, anim: 'none', tags: ['telescope', 'sky'], shape: '/lab/moon/items/telescope.glb' },
  { ...base, id: 'cloud-puff', name: 'くものクッション（かり）', category: 'seat', tris: 840, bytes: 90720, footprintR: 0.5, height: 0.42, scale: 1.04, anim: 'none', tags: ['cloud', 'soft', 'seat'], shape: 'cloudPuff' },
  { ...base, id: 'plush-star', name: 'ほしのぬいぐるみ（かり）', category: 'plush', tris: 280, bytes: 30240, footprintR: 0.22, height: 0.98, scale: 1.04, anim: 'sway', tags: ['star', 'plush'], shape: 'plushStar' },
  { ...base, id: 'moon-lantern', name: 'つきのランタン', category: 'light', tris: 404, bytes: 43632, footprintR: 0.24, height: 1.14, scale: 1.105, anim: 'none', tags: ['moon', 'lamp'], shape: 'moonLantern' },
  { ...base, id: 'stitch-pouf', name: 'ぬいめのプフ', category: 'seat', tris: 580, bytes: 62640, footprintR: 0.42, height: 0.45, scale: 1.3, anim: 'none', tags: ['stitch', 'seat'], shape: 'pouf' },
  { ...base, id: 'mini-planet', name: 'ミニわくせい', category: 'sign', tris: 468, bytes: 50544, footprintR: 0.3, height: 1.12, scale: 1.04, anim: 'spin', tags: ['planet', 'sign'], shape: 'planetSign' },
  { ...base, id: 'moon-flowers', name: 'つきのはな（かり）', category: 'plant', tris: 940, bytes: 101520, footprintR: 0.27, height: 1.0, scale: 0.78, anim: 'sway', tags: ['flower', 'plant'], shape: 'flowerPot' },
];
