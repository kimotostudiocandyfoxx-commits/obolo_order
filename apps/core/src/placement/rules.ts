/**
 * The placement rules (design/spec/moon-core/PLACEMENT.md), the core's copy of apps/web/lib/moon3d/itemPlacement.ts: the 8 fixed spots, rotation steps 0..7 (schema v2),
 * the item limits, the per-member quota and the draw budget. The web does not depend on this package and the core does not depend on the web, so the rules exist twice;
 * test/webPlacement.contract.test.ts runs both over the same inputs and fails on any difference (the drift pin, like webProfile.contract.test.ts).
 */
export type PlacementItemRule = {
  id: string;
  source: 'builtin' | 'generated' | 'user';
  tris: number;
  bytes: number;
  texture: { size: number; bytes: number } | null;
  footprintR: number;
  height: number;
  scale: number;
};
export const ROT_STEPS = 8;
export const SPOT_COUNT = 8;
export const SPOT_IDS: readonly string[] = Array.from({ length: SPOT_COUNT }, (_, k) => `s${k + 1}`);
/** every spot's ring radius (avatar heights): an item's footprint must fit inside it */
export const SPOT_R = 0.55;
export const ITEM_LIMITS = { maxTris: 3000, builtinMaxTris: 1500, maxBytes: 200 * 1024, maxTexture: 512, maxHeight: 2.0, minHeight: 0.15, maxFootprintR: 0.5, maxPlacedPerUser: 8 } as const;
export const PLACE_BUDGET = { tris: 20000, draws: 10, textureBytes: 8 * 1024 * 1024 } as const;
export type Reason = 'no-spot' | 'no-item' | 'quota' | 'too-big' | 'budget' | 'bad-item';
export type Check = { ok: true } | { ok: false; reason: Reason };

export const itemLimitsOk = (it: PlacementItemRule, maxTris: number = it.source === 'builtin' ? ITEM_LIMITS.builtinMaxTris : ITEM_LIMITS.maxTris): boolean =>
  it.tris > 0 && it.tris <= maxTris && it.bytes <= ITEM_LIMITS.maxBytes && (!it.texture || (it.texture.size <= ITEM_LIMITS.maxTexture && Number.isInteger(Math.log2(it.texture.size)))) &&
  it.height >= ITEM_LIMITS.minHeight && it.height * it.scale <= ITEM_LIMITS.maxHeight && it.footprintR <= ITEM_LIMITS.maxFootprintR && it.scale > 0;

export function budgetOf(items: readonly { item: string }[], cat: readonly PlacementItemRule[]): { tris: number; draws: number; textureBytes: number; ok: boolean } {
  let tris = 0, textureBytes = 0;
  const kinds = new Set<string>();
  for (const p of items) {
    const it = cat.find((c) => c.id === p.item);
    if (!it) continue;
    tris += it.tris;
    if (!kinds.has(it.id)) { kinds.add(it.id); textureBytes += it.texture ? (it.texture.size * it.texture.size * 4 * 4) / 3 : 0; }
  }
  const draws = kinds.size;
  return { tris, draws, textureBytes, ok: tris <= PLACE_BUDGET.tris && draws <= PLACE_BUDGET.draws && textureBytes <= PLACE_BUDGET.textureBytes };
}

/** can the member put `itemId` on `spotId` when `placed` is what they have now? (replacing their own item on that spot does not count against the quota) */
export function canPlace(placed: readonly { spot: string; item: string }[], spotId: string, itemId: string, cat: readonly PlacementItemRule[]): Check {
  if (!SPOT_IDS.includes(spotId)) return { ok: false, reason: 'no-spot' };
  const it = cat.find((c) => c.id === itemId);
  if (!it) return { ok: false, reason: 'no-item' };
  if (!itemLimitsOk(it)) return { ok: false, reason: 'bad-item' };
  if (it.footprintR * it.scale > SPOT_R) return { ok: false, reason: 'too-big' };
  const others = placed.filter((p) => p.spot !== spotId);
  if (others.length >= ITEM_LIMITS.maxPlacedPerUser) return { ok: false, reason: 'quota' };
  if (!budgetOf([...others, { item: itemId }], cat).ok) return { ok: false, reason: 'budget' };
  return { ok: true };
}
/** a rotation as the store keeps it: a whole number of 45-degree turns, 0..7 */
export const normRot = (rot: number): number => ((Math.round(rot) % ROT_STEPS) + ROT_STEPS) % ROT_STEPS;
