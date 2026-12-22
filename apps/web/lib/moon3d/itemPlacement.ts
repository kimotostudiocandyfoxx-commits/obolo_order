import { PAD, padColliderR } from './summon';
import { ROCKET, ROCKET_PLACES, rocketColliderR, type RocketPlace, type ScreenClass } from './rocket';

/**
 * PLACING decorative 3D items in the Moon plaza (design/spec/moon-core/PLACEMENT.md). Pure model, no three.js: the fixed placement SPOTS, the catalog item metadata, the placed items,
 * the limits and budgets, the validation, the visibility rules and the (de)serialisation. ?place=1 turns the feature on (off by default until the owner approves).
 * (lib/moon3d/placement.ts is the FRIENDS' placement, unrelated; this file is named itemPlacement to keep the two apart.)
 * Units: avatar heights (+x = the camera's right, +z toward the camera), like lib/moon3d/rocket.ts and summon.ts.
 */
export const placeOn = (q: string | null) => q === '1';
/** ?placedemo=1: the mock server also returns a few of friends' items (to see the "others" rule) */
export const placeDemoOn = (q: string | null) => q === '1';

export type ItemCategory = 'seat' | 'light' | 'plush' | 'plant' | 'sign' | 'decor';
export type ItemAnim = 'none' | 'sway' | 'bob' | 'spin';
export type ItemSource = 'builtin' | 'generated' | 'user';
export type CatalogItem = {
  id: string;
  /** the Japanese name: the only text the UI shows for an item */
  name: string;
  category: ItemCategory;
  /** measured triangles, the bytes of the GLB (or of the procedural buffers), and the single optional texture */
  tris: number;
  bytes: number;
  texture: { size: number; bytes: number } | null;
  /** the footprint radius (avatar heights, at scale 1): 0 = nothing to collide with (a flat mat) */
  footprintR: number;
  height: number;
  scale: number;
  /** where the model's origin is: the centre of its base (the item stands on the floor) or its centre */
  pivot: 'base' | 'center';
  anim: ItemAnim;
  tags: string[];
  source: ItemSource;
  /** the key of the code that builds it (builtin) or the file (generated / user) */
  shape: string;
};

/** the limits (the hard ones are enforced in code; the user-upload ones by scripts/moonassets/validate-item.mjs and, later, the server) */
export const ITEM_LIMITS = {
  /** operators' catalog: at most 3000, the built-in placeholders at most 1500 */
  maxTris: 3000, builtinMaxTris: 1500,
  maxBytes: 200 * 1024,
  maxTexture: 512,
  maxTextures: 1,
  /** the model's bounding box, avatar heights */
  maxHeight: 2.0, minHeight: 0.15, maxFootprintR: 0.5,
  /** per user */
  maxPlacedPerUser: 8,
  /** a user's uploads (future) */
  maxUploadsPerUser: 12,
} as const;
/** what the placement may add to the plaza's frame (the plaza itself is about 33.5k triangles / 21 draws of its 65k / 50 budget) */
export const PLACE_BUDGET = { tris: 20000, draws: 10, textureBytes: 8 * 1024 * 1024 } as const;
/** the draw caps: the user's own items are always drawn; other people's are the nearest few; and a hard total */
/** owner decision 2026-12-22: the first release draws ONLY the viewer's own items (othersMax 0); friends' items (3) come with the real API and the report flow */
export const VISIBLE = { othersMax: 0, totalMax: 12, /** an item further than this from the hero is not drawn (avatar heights) */ cullR: 14 } as const;

export type SpotDef = {
  id: string;
  x: number; z: number;
  /** the ring on the floor: its radius (avatar heights). An item's footprint must fit inside it */
  r: number;
  /** the way the item faces by default (radians about +y): toward the first-view camera */
  yaw: number;
};
const faceCam = (x: number, z: number) => Math.atan2(0.9 - x, 10.8 - z);
const spot = (id: string, x: number, z: number): SpotDef => ({ id, x, z, r: 0.55, yaw: faceCam(x, z) });
/**
 * The 8 fixed spots (avatar heights), laid out EVENLY AROUND THE MOON SOFA (owner, 2026-12-22): equal 45 degree steps on a ring of radius SPOT_RING.r round the sofa's centre (0, 0), starting at SPOT_RING.phase
 * (degrees, measured from +z, the way the sofa faces, toward +x). Ring radius and phase were searched (all 3 rocket places, the summon pad's collider, the hero's start and its two walking lanes, the sofa's cloud
 * ring, the friends' band at 7.7): a perfectly even ring has NO collision-free solution closer than about 5.8 (the pad at 35 degrees, the rocket at -10..-52 degrees and the start crowd the front half out to
 * 4.9..6.4); r = 6.1 with phase 15.5 clears everything by at least 0.35 (the closest is the hero's start -> pad lane at the front spot), and no spot needs a radial offset.
 * s1 is the front-right spot (15.5 degrees, behind the hero's start), then clockwise seen from above (s2 right-front, s3 right-back ... s8 front-left). Friends' anchors start at 7.7 from the centre (they fly,
 * outside the spots). Cleared by tests (itemPlacement.test.ts) for every screen class.
 */
/** the player turns an item in steps of 360 / ROT_STEPS = 45 degrees */
export const ROT_STEPS = 8;
export const SOFA_CENTER = { x: 0, z: 0 } as const;
export const SPOT_RING = { r: 6.1, phase: 15.5, count: 8 } as const;
export const spotAngleDeg = (k: number) => SPOT_RING.phase + (k * 360) / SPOT_RING.count;
const ringSpot = (k: number): SpotDef => {
  const a = (spotAngleDeg(k) * Math.PI) / 180, x = SOFA_CENTER.x + SPOT_RING.r * Math.sin(a), z = SOFA_CENTER.z + SPOT_RING.r * Math.cos(a);
  return spot(`s${k + 1}`, +x.toFixed(3), +z.toFixed(3));
};
export const SPOTS: readonly SpotDef[] = Array.from({ length: SPOT_RING.count }, (_, k) => ringSpot(k));
export const spotById = (id: string) => SPOTS.find((s) => s.id === id) ?? null;

export type Catalog = readonly CatalogItem[];
export const itemById = (cat: Catalog, id: string) => cat.find((c) => c.id === id) ?? null;

/** one placed item. `owner` is the user it belongs to; a spot holds one item per owner */
export type PlacedItem = { spot: string; item: string; owner: string; /** turns of 45 degrees about +y, 0..7 (added to the spot's yaw); stored docs of v1 had quarter turns 0..3 (migrated by x2) */ rot: number; /** ms since the epoch */ at: number };
export type PlacementDoc = { v: 2; owner: string; items: PlacedItem[] };
export const emptyDoc = (owner: string): PlacementDoc => ({ v: 2, owner, items: [] });

export type Reason = 'no-spot' | 'no-item' | 'quota' | 'too-big' | 'budget' | 'bad-item';
export type Check = { ok: true } | { ok: false; reason: Reason };

/** is the item itself within the limits (the catalog's own gate, also the shape of the future upload gate) */
export function itemLimitsOk(it: CatalogItem, maxTris: number = it.source === 'builtin' ? ITEM_LIMITS.builtinMaxTris : ITEM_LIMITS.maxTris): boolean {
  return it.tris > 0 && it.tris <= maxTris && it.bytes <= ITEM_LIMITS.maxBytes && (!it.texture || (it.texture.size <= ITEM_LIMITS.maxTexture && Number.isInteger(Math.log2(it.texture.size)))) &&
    it.height >= ITEM_LIMITS.minHeight && it.height * it.scale <= ITEM_LIMITS.maxHeight && it.footprintR <= ITEM_LIMITS.maxFootprintR && it.scale > 0;
}
/** the totals of a set of items, and whether they fit PLACE_BUDGET (one draw per distinct item, a shared texture counted once) */
export function budgetOf(items: readonly { item: string }[], cat: Catalog): { tris: number; draws: number; textureBytes: number; ok: boolean } {
  let tris = 0, textureBytes = 0;
  const kinds = new Set<string>();
  for (const p of items) {
    const it = itemById(cat, p.item);
    if (!it) continue;
    tris += it.tris;
    if (!kinds.has(it.id)) { kinds.add(it.id); textureBytes += it.texture ? (it.texture.size * it.texture.size * 4 * 4) / 3 : 0; }
  }
  const draws = kinds.size;
  return { tris, draws, textureBytes, ok: tris <= PLACE_BUDGET.tris && draws <= PLACE_BUDGET.draws && textureBytes <= PLACE_BUDGET.textureBytes };
}

/** can `owner` put `itemId` on `spotId` in `doc`? (replacing the owner's own item there is allowed and does not count against the quota) */
export function canPlace(doc: PlacementDoc, spotId: string, itemId: string, cat: Catalog): Check {
  const sp = spotById(spotId);
  if (!sp) return { ok: false, reason: 'no-spot' };
  const it = itemById(cat, itemId);
  if (!it) return { ok: false, reason: 'no-item' };
  if (!itemLimitsOk(it)) return { ok: false, reason: 'bad-item' };
  if (it.footprintR * it.scale > sp.r) return { ok: false, reason: 'too-big' };
  const others = doc.items.filter((p) => p.spot !== spotId);
  if (others.length >= ITEM_LIMITS.maxPlacedPerUser) return { ok: false, reason: 'quota' };
  if (!budgetOf([...others, { item: itemId }], cat).ok) return { ok: false, reason: 'budget' };
  return { ok: true };
}
export function placeItem(doc: PlacementDoc, spotId: string, itemId: string, cat: Catalog, rot = 0, at = Date.now()): { doc: PlacementDoc; check: Check } {
  const check = canPlace(doc, spotId, itemId, cat);
  if (!check.ok) return { doc, check };
  const items = [...doc.items.filter((p) => p.spot !== spotId), { spot: spotId, item: itemId, owner: doc.owner, rot: ((Math.round(rot) % ROT_STEPS) + ROT_STEPS) % ROT_STEPS, at }].sort((a, b) => a.spot.localeCompare(b.spot));
  return { doc: { ...doc, items }, check };
}
export const removeItem = (doc: PlacementDoc, spotId: string): PlacementDoc => (doc.items.some((p) => p.spot === spotId) ? { ...doc, items: doc.items.filter((p) => p.spot !== spotId) } : doc);

/**
 * What is DRAWN: the viewer's own items always (one per spot); then, on the spots still empty, other people's items, the nearest `othersMax` to `from` (a friend's item never hides the viewer's own);
 * nothing further than cullR; the total never above totalMax (own first). Pure, deterministic.
 */
export function visibleItems(all: readonly PlacedItem[], viewer: string, from: { x: number; z: number }, opt: { othersMax?: number; totalMax?: number; cullR?: number } = {}): PlacedItem[] {
  const othersMax = opt.othersMax ?? VISIBLE.othersMax, totalMax = opt.totalMax ?? VISIBLE.totalMax, cullR = opt.cullR ?? VISIBLE.cullR;
  const dist = (p: PlacedItem) => { const s = spotById(p.spot); return s ? Math.hypot(s.x - from.x, s.z - from.z) : Infinity; };
  const mine = all.filter((p) => p.owner === viewer && spotById(p.spot) && dist(p) <= cullR).sort((a, b) => dist(a) - dist(b) || a.spot.localeCompare(b.spot));
  const taken = new Set(mine.map((p) => p.spot));
  const seen = new Set<string>();
  const theirs = all.filter((p) => p.owner !== viewer && spotById(p.spot) && !taken.has(p.spot) && dist(p) <= cullR)
    .sort((a, b) => dist(a) - dist(b) || b.at - a.at || a.owner.localeCompare(b.owner))
    .filter((p) => (seen.has(p.spot) ? false : (seen.add(p.spot), true)))
    .slice(0, othersMax);
  return [...mine, ...theirs].slice(0, totalMax);
}

/** the persisted form: JSON, versioned; parse drops anything unknown or invalid instead of throwing (a hand-edited / old / hostile value can never break the plaza) */
export const serialize = (doc: PlacementDoc): string => JSON.stringify(doc);
export function parseDoc(raw: string | null | undefined, owner: string, cat: Catalog): PlacementDoc {
  const empty = emptyDoc(owner);
  if (!raw) return empty;
  let j: unknown;
  try { j = JSON.parse(raw); } catch { return empty; }
  const o = j as { v?: unknown; items?: unknown };
  if (!o || typeof o !== 'object' || (o.v !== 1 && o.v !== 2) || !Array.isArray(o.items)) return empty;
  let doc = empty;
  for (const r of o.items as Record<string, unknown>[]) {
    if (!r || typeof r.spot !== 'string' || typeof r.item !== 'string') continue;
    const r0 = typeof r.rot === 'number' && Number.isFinite(r.rot) ? r.rot : 0;
    const rot = o.v === 1 ? r0 * 2 : r0; // v1 stored quarter turns: x2 keeps the old direction
    const at = typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : 0;
    doc = placeItem(doc, r.spot, r.item, cat, rot, at).doc;
  }
  return doc;
}

/** where an item stands in the world: the spot's centre, its yaw (the spot's, plus 45 degree turns) and its scale */
export function itemPose(p: Pick<PlacedItem, 'spot' | 'rot'>, it: CatalogItem): { x: number; z: number; yaw: number; s: number } | null {
  const s = spotById(p.spot);
  return s ? { x: s.x, z: s.z, yaw: s.yaw + (p.rot * 2 * Math.PI) / ROT_STEPS, s: it.scale } : null;
}
/** the walk collider (lib/meadow/world.ts Solid, Jupiter units) of an item, or null for a flat one; `walkerR` = the walker's radius in avatar heights, `hero` = HERO_H */
export function itemSolid(p: Pick<PlacedItem, 'spot'>, it: CatalogItem, walkerR: number, hero: number): { x: number; z: number; yaw: number; half: number; r: number } | null {
  const s = spotById(p.spot);
  if (!s || it.footprintR <= 0) return null;
  return { x: s.x * hero, z: s.z * hero, yaw: 0, half: 0, r: (it.footprintR * it.scale + walkerR) * hero };
}

// ---- the fixed things the spots keep clear of ----
export type Circle = { id: string; x: number; z: number; r: number };
export type Lane = { id: string; ax: number; az: number; bx: number; bz: number; w: number };
/** the sofa's cloud ring (visual radius), the summon pad's collider and the rocket's, in avatar heights; `walkerR` pads the colliders like the world does */
export const SOFA_RING_R = 2.3;
export const HERO_START = { x: 0.5, z: 5.17 };
export function landmarks(rocket: RocketPlace, walkerR = 0.25): { circles: Circle[]; lanes: Lane[] } {
  return {
    circles: [
      { id: 'sofa', x: 0, z: 0, r: SOFA_RING_R },
      { id: 'pad', x: PAD.x, z: PAD.z, r: padColliderR(walkerR) },
      { id: 'rocket', x: rocket.x, z: rocket.z, r: rocketColliderR(rocket, walkerR) },
    ],
    // the hero's walks: the start to the sofa's approach (in front of the ring), and the start to the pad's rim
    lanes: [
      { id: 'start-sofa', ax: HERO_START.x, az: HERO_START.z, bx: 0.1, bz: 2.4, w: 0.4 },
      { id: 'start-pad', ax: HERO_START.x, az: HERO_START.z, bx: PAD.x - 0.6, bz: PAD.z + 1.2, w: 0.4 },
    ],
  };
}
const segDist = (px: number, pz: number, l: Lane) => {
  const dx = l.bx - l.ax, dz = l.bz - l.az, L2 = dx * dx + dz * dz;
  const t = L2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((px - l.ax) * dx + (pz - l.az) * dz) / L2));
  return Math.hypot(px - (l.ax + dx * t), pz - (l.az + dz * t));
};
/** the smallest gap (avatar heights, negative = overlapping) between a spot's ring (plus its item footprint) and the landmarks, with the name of the closest */
export function spotClearance(s: SpotDef, rocket: RocketPlace, footprint = s.r, walkerR = 0.25): { gap: number; by: string } {
  const lm = landmarks(rocket, walkerR);
  let gap = Infinity, by = '';
  for (const c of lm.circles) { const g = Math.hypot(s.x - c.x, s.z - c.z) - c.r - footprint; if (g < gap) { gap = g; by = c.id; } }
  for (const l of lm.lanes) { const g = segDist(s.x, s.z, l) - l.w - footprint; if (g < gap) { gap = g; by = l.id; } }
  return { gap, by };
}
/** every rocket place the plaza can show (3 screen classes; the size is fixed at 2 since 12/22), for the clearance tests */
export const ALL_ROCKETS: { cls: ScreenClass; size: number; p: RocketPlace }[] = (['phone', 'tablet', 'wide'] as const).map((cls) => ({ cls, size: 2, p: ROCKET_PLACES[cls] }));
export const ROCKET_FOOT = ROCKET.footR;
/** the friends' anchors start 7.7 from the centre (22.3 Jupiter units / 2.9); the spots stay inside */
export const SPOT_MAX_RADIUS = 6.6;
