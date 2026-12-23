import type { PlacementItemRule } from './rules';

/**
 * The core's copy of the operators' catalogue, only the fields the rules read (the web's lib/moon3d/placementCatalog.ts is the source: names, shapes, animation and tags stay there).
 * test/webPlacement.contract.test.ts pins every row to the web's DEFAULT_CATALOG, so a new or changed item cannot be forgotten here.
  */
export const PLACEMENT_CATALOG: readonly PlacementItemRule[] = [
  { id: 'cloud-cushion', source: 'generated', tris: 2000, bytes: 71032, texture: { size: 256, bytes: 9717 }, footprintR: 0.3, height: 0.34, scale: 1.3 },
  { id: 'star-plush', source: 'generated', tris: 2000, bytes: 96624, texture: { size: 512, bytes: 24108 }, footprintR: 0.25, height: 0.55, scale: 1.3 },
  { id: 'moon-lamp', source: 'generated', tris: 2500, bytes: 85056, texture: { size: 256, bytes: 6230 }, footprintR: 0.26, height: 0.75, scale: 1.3 },
  { id: 'quilt-table', source: 'generated', tris: 2500, bytes: 90060, texture: { size: 256, bytes: 9650 }, footprintR: 0.34, height: 0.4, scale: 1.3 },
  { id: 'moon-flower', source: 'generated', tris: 2500, bytes: 110184, texture: { size: 512, bytes: 29936 }, footprintR: 0.22, height: 0.7, scale: 1.3 },
  { id: 'moon-mailbox', source: 'generated', tris: 2500, bytes: 91216, texture: { size: 256, bytes: 11288 }, footprintR: 0.24, height: 0.8, scale: 1.3 },
  { id: 'telescope', source: 'generated', tris: 2500, bytes: 112304, texture: { size: 512, bytes: 33364 }, footprintR: 0.32, height: 0.8, scale: 1.3 },
  { id: 'crescent-shelf', source: 'generated', tris: 2500, bytes: 105816, texture: { size: 256, bytes: 15226 }, footprintR: 0.36, height: 0.95, scale: 1.3 },
  { id: 'planet-stand', source: 'generated', tris: 2500, bytes: 110204, texture: { size: 512, bytes: 27682 }, footprintR: 0.3, height: 0.8, scale: 1.3 },
  { id: 'crescent-swing', source: 'generated', tris: 2500, bytes: 110628, texture: { size: 512, bytes: 28144 }, footprintR: 0.38, height: 0.8, scale: 1.3 },
  { id: 'cloud-puff', source: 'builtin', tris: 840, bytes: 90720, texture: null, footprintR: 0.5, height: 0.42, scale: 1.04 },
  { id: 'plush-star', source: 'builtin', tris: 280, bytes: 30240, texture: null, footprintR: 0.22, height: 0.98, scale: 1.04 },
  { id: 'moon-lantern', source: 'builtin', tris: 404, bytes: 43632, texture: null, footprintR: 0.24, height: 1.14, scale: 1.105 },
  { id: 'stitch-pouf', source: 'builtin', tris: 580, bytes: 62640, texture: null, footprintR: 0.42, height: 0.45, scale: 1.3 },
  { id: 'mini-planet', source: 'builtin', tris: 468, bytes: 50544, texture: null, footprintR: 0.3, height: 1.12, scale: 1.04 },
  { id: 'moon-flowers', source: 'builtin', tris: 940, bytes: 101520, texture: null, footprintR: 0.27, height: 1.0, scale: 0.78 },
];
