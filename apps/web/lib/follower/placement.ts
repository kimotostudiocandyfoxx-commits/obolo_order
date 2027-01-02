/**
 * The follower pair on every planet (owner 2026-12-29): Bati and Bluena always float BEHIND the user and follow (like the Moon plaza); tap Bluena = Bluena opens, tap Bati = the Bati talk.
 * There is NO separate Bluena button anywhere: the Bluena that follows you IS the entry.
 *
 * The Moon draws its pair in 3D (components/moon3d, lib/moon3d/bluena.ts + batiFollow.ts). Every other scene (Jupiter / Mercury meadow, the planet rooms, the temple hall, Saturn)
 * has its own renderer, so the pair there is one small DOM layer (components/follower/PlanetFollowers.tsx) driven by THIS pure module: same offsets in hero heights, same smooth lag
 * (`followStep` of the Moon). Everything is in CSS px; tested.
 */

export type Pt = { x: number; y: number };
export type View = { w: number; h: number };
/** the scenes that carry the pair. 'moon' is listed for completeness (it draws its own 3D pair); 'saturn' = the user rides the Bati trike (Bati is the ride). */
export type FollowerScene = 'moon' | 'jupiter' | 'mercury' | 'saturn' | 'venus' | 'pluto' | 'neptune' | 'uranus' | 'mars' | 'temple' | 'room';
/** follow = Bati is its own little companion beside the user; mount = the user rides Bati (Jupiter / Mercury meadow, Saturn trike): the Bati chip rides at the mount's flank, a little smaller */
export type BatiMode = 'follow' | 'mount';
export const SCENE_BATI: Record<FollowerScene, BatiMode> = { moon: 'follow', jupiter: 'mount', mercury: 'mount', saturn: 'mount', venus: 'mount', pluto: 'mount', neptune: 'mount', uranus: 'mount', mars: 'mount', temple: 'follow', room: 'follow' };
/** the picture of the Bati chip: the planet's own 2D Bati where there is one, else the standing Bati of the talk screen */
export const batiArtOf = (s: FollowerScene): string => (s === 'jupiter' || s === 'mercury' ? `/lab/bati/${s}.webp` : '/talk/bati/stand.webp');

/** the pair's tuning (hero heights = the user's figure height on screen) */
export const PAIR = {
  /** Bati: to the user's right, a little lower (behind, in the fixed camera); mount: right at the flank */
  bati: { follow: { x: 1.0, y: 0.3 }, mount: { x: 0.85, y: 0.55 } },
  /** Bluena: above Bati toward the user, floating over the shoulder (the Moon: beside Bati toward the hero, a little higher) */
  bluena: { x: 0.45, y: -0.55 },
  /** the follow rate (1/s): the Moon's Bluena uses 3.2; a little livelier here, it is a flat sprite */
  rate: 4,
  /** a jump farther than this (hero heights) snaps (a teleport / a scene cut) */
  snap: 5,
  /** px kept free at the bottom of the screen (chat / mic buttons) and the top (the back button row) */
  bottomPhone: 96, bottomTablet: 116, top: 64,
  /** the sprite sizes (px) = the touch target: phone, tablet; Bati a bit larger (it is the one you talk to) */
  size: { phone: { bluena: 56, bati: 64 }, tablet: { bluena: 72, bati: 84 } },
  /** the screen margin kept at the sides */
  side: 10,
} as const;

export const isTablet = (v: View) => Math.min(v.w, v.h) >= 600;
export const sizesFor = (v: View, mode: BatiMode = 'follow'): { bluena: number; bati: number } => {
  const s = PAIR.size[isTablet(v) ? 'tablet' : 'phone'];
  return { bluena: s.bluena, bati: mode === 'mount' ? Math.round(s.bati * 0.85) : s.bati };
};

/** the user's anchor and figure height on screen; no anchor (a room with no figure) = the user is the viewer: the pair rests low, near the thumb */
export function anchorOrRest(a: (Pt & { h?: number }) | null | undefined, v: View): Pt & { h: number } {
  const h = Math.max(70, Math.min(v.w, v.h) * 0.2);
  if (a && Number.isFinite(a.x) && Number.isFinite(a.y)) return { x: a.x, y: a.y, h: a.h && a.h > 20 ? a.h : h };
  return { x: v.w * 0.5, y: v.h - Math.max(PAIR.bottomPhone, v.h * 0.2) - h * 0.3, h };
}

export function clampSafe(p: Pt, size: number, v: View): Pt {
  const bottom = isTablet(v) ? PAIR.bottomTablet : PAIR.bottomPhone, r = size / 2;
  const x = Math.min(Math.max(p.x, PAIR.side + r), Math.max(PAIR.side + r, v.w - PAIR.side - r));
  const y = Math.min(Math.max(p.y, PAIR.top + r), Math.max(PAIR.top + r, v.h - bottom - r));
  return { x, y };
}

/** where each companion wants to be (centres, px), kept on screen and apart from each other */
export function spots(a: (Pt & { h?: number }) | null | undefined, v: View, mode: BatiMode = 'follow'): { bluena: Pt; bati: Pt } {
  const A = anchorOrRest(a, v), sz = sizesFor(v, mode);
  const bo = PAIR.bati[mode], lo = PAIR.bluena;
  // the pair swaps to the user's left when the right side has no room (the figure is at the right edge)
  const room = v.w - PAIR.side - sz.bati / 2 - (A.x + bo.x * A.h);
  const dir = room >= 0 ? 1 : -1;
  const bati = clampSafe({ x: A.x + dir * bo.x * A.h, y: A.y + bo.y * A.h }, sz.bati, v);
  let bluena = clampSafe({ x: A.x + dir * lo.x * A.h, y: A.y + lo.y * A.h }, sz.bluena, v);
  // never on top of Bati (a tap on Bati must stay possible): if clamping squeezed them together, lift Bluena above it
  const need = (sz.bluena + sz.bati) * 0.5;
  if (Math.hypot(bluena.x - bati.x, bluena.y - bati.y) < need * 0.9) bluena = clampSafe({ x: bluena.x, y: bati.y - need }, sz.bluena, v);
  return { bluena, bati };
}

/** one smoothing step (exponential lag, frame-rate independent); a far jump snaps */
export function stepSpot(cur: Pt | null, tgt: Pt, dt: number, heroH: number, rate: number = PAIR.rate): Pt {
  if (!cur) return { ...tgt };
  const d = Math.hypot(tgt.x - cur.x, tgt.y - cur.y);
  const k = d > PAIR.snap * heroH ? 1 : 1 - Math.exp(-rate * Math.max(0, dt));
  return { x: cur.x + (tgt.x - cur.x) * k, y: cur.y + (tgt.y - cur.y) * k };
}

/** the gentle bob (px), Bluena only; none with reduced motion */
export const bob = (t: number, calm: boolean, amp = 4): number => (calm ? 0 : Math.sin(t * 2.3) * amp);

/** shown only in the new world: the core is on and the member is signed in (the same gate the old icon had), or the lab's ?followers=1 */
export const followersOn = (o: { core: boolean; signedIn: boolean; query?: string | null }): boolean => o.query === '1' || (o.core && o.signedIn);
