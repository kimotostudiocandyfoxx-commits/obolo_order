/**
 * client 2026-12-09 — the speaker zooms in, the others step aside: in a ダチ talk / a group the one speaking comes forward
 * (larger, toward the middle, in front), everyone else slides a little toward the edges, a little smaller and dimmer.
 * Nobody speaking: everyone at their own place. Pure, so the stage (components/talk/TalkScene.tsx) only applies it.
 */
export type StageSpot = { x: number; bottom: number; h: number; z: number; w: number; chest: boolean; dim?: boolean };

export const ZOOM = {
  /** the speaker's height × */
  grow: 1.16,
  /** the speaker moves this share of the way to the middle */
  centre: 0.32,
  /** the others' height × */
  shrink: 0.88,
  /** the others move this share further from the speaker */
  aside: 0.22,
  /** never past this far from the screen's edge (0..1 of the width) */
  edge: 0.07,
  /** the tallest the speaker gets, as a share of the stage height */
  max: 1.12,
} as const;

/** the spots with `speaker` brought forward; unchanged when nobody speaks, the speaker is not on the stage, or one stands alone */
export function zoomSpots<T extends StageSpot>(spots: Map<string, T>, speaker: string | null | undefined, stageH: number, o: { calm?: boolean } = {}): Map<string, T> {
  if (!speaker || spots.size < 2) return spots;
  const sp = spots.get(speaker);
  if (!sp) return spots;
  // ひかえめ / reduced motion: the same idea, half as far
  const k = o.calm ? 0.5 : 1;
  const out = new Map<string, T>();
  const clamp = (x: number) => Math.min(1 - ZOOM.edge, Math.max(ZOOM.edge, x));
  const nx = clamp(sp.x + (0.5 - sp.x) * ZOOM.centre * k);
  for (const [id, s] of spots) {
    if (id === speaker) {
      out.set(id, { ...s, x: nx, h: Math.min(s.h * (1 + (ZOOM.grow - 1) * k), stageH * ZOOM.max), z: Math.max(s.z, 4), dim: false });
      continue;
    }
    // away from where the speaker now stands (a figure exactly there goes toward the nearer edge)
    const dir = s.x === nx ? (s.x < 0.5 ? -1 : 1) : Math.sign(s.x - nx);
    const room = dir < 0 ? s.x - ZOOM.edge : 1 - ZOOM.edge - s.x;
    out.set(id, { ...s, x: clamp(s.x + dir * Math.min(room, Math.abs(s.x - nx) * ZOOM.aside * k + 0.03 * k)), h: s.h * (1 - (1 - ZOOM.shrink) * k), dim: true });
  }
  return out;
}
