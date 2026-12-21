/**
 * Where Bati floats while it follows the hero in the plaza (owner, real device: Bati was often far away or off screen, so hard to tap).
 * Pure maths; moonWorld.ts supplies the camera projection. All distances are in hero heights (HK).
 */
export const BATI_FOLLOW = {
  /** the preferred spot, in the hero's own frame: beside (right) and a little behind = lower on screen, about 1.2 hero heights away */
  side: 1.15, back: 0.45,
  /** the allowed range of the distance to the hero (the offset is shrunk toward the hero when it would leave the frame) */
  minScale: 0.35,
  /** the safe frame as fractions of the screen: at least this far from the left / right / top edge */
  margin: 0.12,
  /** px kept free above the bottom of the screen (the chat / mic buttons): phone, then tablet */
  bottomPhonePx: 90, bottomTabletPx: 110,
  /** beyond this distance (hero heights) Bati is pulled back at once; off screen beyond the safe frame it jumps to its spot */
  maxLag: 2.5,
  /** the follow rate (1/s) standing and at a full run */
  rateIdle: 4, rateRun: 10,
} as const;

export type Pt = { x: number; z: number };
/** world ground point -> screen px (and false when it is behind the camera) */
export type Project = (x: number, z: number) => { x: number; y: number; ok: boolean };
export type View = { W: number; H: number };

/** the safe screen rectangle for Bati's centre */
export function safeRect(v: View, cfg: typeof BATI_FOLLOW = BATI_FOLLOW): { l: number; r: number; t: number; b: number } {
  const bottom = v.W < 600 ? cfg.bottomPhonePx : cfg.bottomTabletPx;
  return { l: v.W * cfg.margin, r: v.W * (1 - cfg.margin), t: v.H * cfg.margin, b: Math.max(v.H * 0.5, v.H - Math.max(bottom, v.H * cfg.margin)) };
}
export function inSafe(p: { x: number; y: number; ok: boolean }, v: View, cfg: typeof BATI_FOLLOW = BATI_FOLLOW): boolean {
  const r = safeRect(v, cfg);
  return p.ok && p.x >= r.l && p.x <= r.r && p.y >= r.t && p.y <= r.b;
}

/** the offset (x, z) from the hero for a side (+1 right, -1 left) at a scale 0..1 of the preferred spot, in the hero's frame turned by its yaw */
export function offsetAt(yaw: number, hk: number, side: 1 | -1, scale: number, cfg: typeof BATI_FOLLOW = BATI_FOLLOW): Pt {
  const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw); // right and forward on the ground
  const s = cfg.side * side * scale * hk, b = cfg.back * scale * hk;
  return { x: rx * s - fx * b, z: rz * s - fz * b };
}

/** the target: the preferred spot (right first, then left), shrunk toward the hero until it is inside the safe frame; the hero's own spot as the last resort */
export function followTarget(hero: Pt, yaw: number, hk: number, project: Project, view: View, cfg: typeof BATI_FOLLOW = BATI_FOLLOW): Pt {
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    const scale = 1 - (i / steps) * (1 - cfg.minScale);
    for (const side of [1, -1] as const) {
      const o = offsetAt(yaw, hk, side, scale, cfg), p = { x: hero.x + o.x, z: hero.z + o.z };
      if (inSafe(project(p.x, p.z), view, cfg)) return p;
    }
  }
  const o = offsetAt(yaw, hk, 1, cfg.minScale, cfg);
  return { x: hero.x + o.x, z: hero.z + o.z };
}

/** one follow step: smooth with a small lag, faster when the hero runs; never farther than maxLag hero heights from the hero; is pulled toward the target just enough to stay inside the safe frame */
export function stepFollow(cur: Pt, target: Pt, hero: Pt, hk: number, dt: number, heroSpeedNorm: number, project: Project, view: View, cfg: typeof BATI_FOLLOW = BATI_FOLLOW): { pos: Pt; snapped: boolean } {
  const run = Math.max(0, Math.min(1, heroSpeedNorm));
  const k = 1 - Math.exp(-(cfg.rateIdle + (cfg.rateRun - cfg.rateIdle) * run) * dt);
  let x = cur.x + (target.x - cur.x) * k, z = cur.z + (target.z - cur.z) * k, snapped = false;
  const dx = x - hero.x, dz = z - hero.z, d = Math.hypot(dx, dz), lim = cfg.maxLag * hk;
  if (d > lim) { x = hero.x + (dx / d) * lim; z = hero.z + (dz / d) * lim; snapped = true; }
  if (!inSafe(project(x, z), view, cfg)) {
    // the lag would leave the safe frame: advance just far enough toward the target to be inside it again (continuous, no pop); the target itself is always inside
    let t = k;
    while (t < 1) { t = Math.min(1, t + 0.1); x = cur.x + (target.x - cur.x) * t; z = cur.z + (target.z - cur.z) * t; if (inSafe(project(x, z), view, cfg)) break; }
    if (t >= 1) snapped = !inSafe(project(cur.x, cur.z), view, cfg);
  }
  return { pos: { x, z }, snapped };
}
