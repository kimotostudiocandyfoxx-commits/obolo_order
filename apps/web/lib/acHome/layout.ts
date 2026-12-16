import type { HomeObjectKind } from '@/lib/planetTemplate/homeObjects';
import { AC_OWN_AT, AC_OWN_WIDE, AC_RIDE_AT, AC_SEAT_AT, type AcForm, type AcStage, type Pt } from './stages';

/**
 * Client 2026-12-11 (design/style-ac/LAYOUT.md, the slot swap): where the members and the planet's things go on an AC
 * home, in rank order.
 *  - Portrait (a phone, an upright iPad): the stage's three floor tiers (very large in front, medium, small — never two
 *    of one size side by side) and its flying slots. The things come first: the seat takes the floor tier the stage
 *    names (it floats there), the vehicle one flying slot (it floats like a flyer), your place glows on its painted
 *    landmark. The members take what is left, then the special one in the planet's portrait form.
 *  - Sideways (an iPad, a computer): a wider set of tiers and slots — up to 8 members; the things keep their own spots.
 * Fractions of the home's box: `cx` the centre, `top` the top, `h` the height. `mirror`: shown flipped so the open palm
 * (the picture's right) faces the centre.
 */
export type AcSlot =
  | { role: 'stand' | 'fly'; tier: number; cx: number; top: number; h: number; mirror: boolean; z: number }
  | { role: 'portrait'; tier: 0; z: number };

/** a thing on the home: the seat and the vehicle float in their slots; `aura`: your place, a glow on the painted landmark */
export type AcThing = { kind: HomeObjectKind; cx: number; cy: number; h: number; z: number; aura?: boolean; ground?: boolean; quiet?: boolean };
/** where your own mini stands (fractions of the home's box; `feet` the foot line, `h` the height) */
export type AcOwnSpot = { cx: number; feet: number; h: number };

/** `portraitAt`: the form where it is painted, or null — sideways, its painted place is off the screen (a light figure in the sky, WIDE_FORM_BOX) */
export type AcPlan = { slots: AcSlot[]; things: AcThing[]; portraitAt: AcForm | null; wide: boolean; /** client 2026-12-16: your own mini's fixed spot (a crowd home, when asked for) */ own?: AcOwnSpot | null };

/** a screen this wide for its height is laid out sideways */
export const isWide = (W: number, H: number) => W > H * 1.05;

/** the most a portrait AC home shows (the Moon's hall: 3 + 3 + 1; a planet with its things: 2 + 2 + 1); sideways 8 */
export const AC_MAX_SHOWN = 7;
export const AC_MAX_WIDE = 8;

/** how the painting covers a W×H box (CSS object-fit: cover at `focus`): its scale and its top-left corner (px) */
export function coverOf(stage: Pick<AcStage, 'iw' | 'ih' | 'focus' | 'focusWide'>, W: number, H: number) {
  const s = Math.max(W / stage.iw, H / stage.ih);
  const f = isWide(W, H) ? stage.focusWide : stage.focus;
  return { s, x: (W - stage.iw * s) * f[0], y: (H - stage.ih * s) * f[1], f };
}
export type AcCover = ReturnType<typeof coverOf>;
/** a point of the painting (fractions) on the screen (px) */
export const onScreen = (c: AcCover, stage: Pick<AcStage, 'iw' | 'ih'>, p: Pt): [number, number] => [c.x + p[0] * stage.iw * c.s, c.y + p[1] * stage.ih * c.s];

/** the portrait form's box on the painting (fractions of the picture); `aspect`: the picture's width / height */
export function formBox(f: AcForm, aspect: number): { x: number; y: number; w: number; h: number } {
  switch (f.form) {
    case 'stained':
    case 'constellation':
    case 'light':
    case 'page':
      return f.box;
    case 'screen': {
      const xs = f.quad.map((q) => q[0]);
      const ys = f.quad.map((q) => q[1]);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
    default: {
      // a circle: r of the picture's width
      const rh = f.r * aspect;
      return { x: f.c[0] - f.r, y: f.c[1] - rh, w: 2 * f.r, h: 2 * rh };
    }
  }
}

/** sideways: the floor tiers (near, mid, far, far) and the flying slots — the seat and the vehicle have their own spots */
const WIDE_FLOOR = [
  { cx: 0.17, feet: 1.07, h: 0.8 },
  { cx: 0.68, feet: 0.93, h: 0.42 },
  { cx: 0.52, feet: 0.74, h: 0.22 },
  { cx: 0.87, feet: 0.72, h: 0.19 },
] as const;
const WIDE_FLY = [
  { cx: 0.76, cy: 0.32, h: 0.24 },
  { cx: 0.48, cy: 0.27, h: 0.17 },
  { cx: 0.93, cy: 0.27, h: 0.14 },
] as const;
/** the seat's and the vehicle's spots, first choice first (the next when the portrait form is painted there) */
const WIDE_SEAT = [
  // client 2026-12-16 (one layout on every planet): the bottom left first
  { cx: 0.17, cy: 0.79, h: 0.24 },
  { cx: 0.38, cy: 0.76, h: 0.24 },
  { cx: 0.5, cy: 0.82, h: 0.22 },
] as const;
const WIDE_RIDE = [
  { cx: 0.21, cy: 0.37, h: 0.2 },
  { cx: 0.3, cy: 0.3, h: 0.2 },
  { cx: 0.42, cy: 0.56, h: 0.18 },
  { cx: 0.62, cy: 0.6, h: 0.18 },
] as const;
/** more flying spots, for the ones in the portrait form's way */
const WIDE_FLY_MORE = [
  { cx: 0.6, cy: 0.56, h: 0.14 },
  { cx: 0.33, cy: 0.58, h: 0.13 },
  { cx: 0.88, cy: 0.56, h: 0.12 },
  { cx: 0.66, cy: 0.16, h: 0.11 },
] as const;
/** sideways, a portrait form whose painted place is off the screen: shown in the sky here (as a light figure) */
export const WIDE_FORM_BOX = { x: 0.57, y: 0.1, w: 0.13, h: 0.42 };

/** the band at the top kept for the bars (no face, no thing), fraction of the height */
const TOP_FREE = 0.1;

/**
 * the plan for `n` members on a W×H home. `portrait`: the one who would be special has an AC persona (a window of a look
 * of before reads badly) — else no portrait, one more flies when there is a slot.
 */
export function acPlan(stage: AcStage, W: number, H: number, n: number, opts: { portrait?: boolean; own?: boolean } = {}): AcPlan {
  const wide = isWide(W, H);
  const cover = coverOf(stage, W, H);
  const things: AcThing[] = [];
  // the portrait form where it is painted; off the screen: a light figure in the sky (WIDE_FORM_BOX)
  // client 2026-12-12: a planet whose portrait form is off keeps no room for it (the members and things take it)
  const formOn = !stage.portraitOff;
  let portraitAt: AcForm | null = formOn ? stage.portrait : null;
  const fb = formBox(stage.portrait, stage.iw / stage.ih);
  const [fx0, fy0] = onScreen(cover, stage, [fb.x, fb.y]);
  const [fx1, fy1] = onScreen(cover, stage, [fb.x + fb.w, fb.y + fb.h]);
  const painted = fx0 >= -W * 0.02 && fx1 <= W * 1.02 && fy0 >= H * 0.06 && fy1 <= H * 0.92;
  if (!painted) portraitAt = null;
  const form = painted ? { l: fx0 / W, r: fx1 / W, t: fy0 / H, b: fy1 / H } : { l: WIDE_FORM_BOX.x, r: WIDE_FORM_BOX.x + WIDE_FORM_BOX.w, t: WIDE_FORM_BOX.y, b: WIDE_FORM_BOX.y + WIDE_FORM_BOX.h };
  /**
   * sideways only: a spot whose middle would sit in the portrait form. Client 2026-12-12 (review): with the form off, its
   * painted landmark (Pluto's open book, Uranus's balloon, Neptune's bubble…) is still kept clear — a sled parked on
   * the book's page read wrong — but only where it is painted on the screen
   */
  const inForm = (cx: number, cy: number) => (formOn || painted) && cx > form.l - 0.04 && cx < form.r + 0.04 && cy > form.t - 0.04 && cy < form.b + 0.04;
  // a thing's spot clear of the portrait form with all of it (its middle and its four sides), not only its middle
  const clearOf = (x: { cx: number; cy: number; h?: number }) => {
    const hh = (x.h ?? 0) / 2;
    const hw = hh * (H / W);
    return [[0, 0], [-hw, 0], [hw, 0], [0, -hh], [0, hh]].every(([dx, dy]) => !inForm(x.cx + dx, x.cy + dy));
  };
  const free = <T extends { cx: number; cy: number; h?: number }>(xs: readonly T[]) => xs.find(clearOf) ?? xs.find((x) => !inForm(x.cx, x.cy)) ?? xs[0];
  type Stand = { cx: number; feet: number; h: number; z: number };
  type Fly = { cx: number; cy: number; h: number; z: number };
  let floor: Stand[];
  let fly: Fly[];
  if (!wide) {
    floor = stage.floor.map((t, i) => ({ ...t, z: 30 - i * 10 }));
    fly = stage.fly.map((f, i) => ({ ...f, z: 15 - i * 3 }));
    if (stage.things && stage.figures && stage.figures !== 'fullsize') {
      // a crowd home (client 2026-12-11, 似たような場所): the seat and the vehicle at the same spots on every planet,
      // nudged where the painting has its landmark there; the crowd keeps off them (crowdPlan)
      const [scx, scy] = stage.things.seatAt ?? [AC_SEAT_AT.cx, AC_SEAT_AT.cy];
      const [rcx, rcy] = stage.things.rideAt ?? [AC_RIDE_AT.cx, AC_RIDE_AT.cy];
      const ground = stage.things.ground ?? [];
      things.push({ kind: 'seat', cx: scx, cy: scy, h: stage.things.seatH ?? AC_SEAT_AT.h, z: 22, ground: ground.includes('seat') });
      things.push({ kind: 'ride', cx: rcx, cy: rcy, h: stage.things.rideH ?? AC_RIDE_AT.h, z: 13, ground: ground.includes('ride') });
    } else if (stage.things) {
      const ti = stage.things.seat === 'mid' ? 1 : 2;
      const t = floor[ti];
      // the seat floats where that tier stood: a little above the floor, about the size of a member there
      const sh = ti === 1 ? t.h * 0.8 : t.h * 1.5;
      things.push({ kind: 'seat', cx: t.cx, cy: t.feet - sh * 0.62, h: sh, z: t.z });
      floor = floor.filter((_, i) => i !== ti);
      const ri = Math.min(stage.things.ride, fly.length - 1);
      const r = fly[ri];
      things.push({ kind: 'ride', cx: r.cx, cy: r.cy, h: Math.max(r.h, 0.1), z: r.z });
      fly = fly.filter((_, i) => i !== ri).slice(0, 2);
    }
  } else {
    floor = WIDE_FLOOR.map((t, i) => ({ ...t, z: 30 - i * 6 }));
    // client 2026-12-16 (one layout): a crowd planet's vehicle takes its spot at the back left whatever is painted there (the
    // balloon, the glow of the sky) — the others keep clear of the portrait form as before
    const ride = stage.things ? (stage.things && stage.figures && stage.figures !== 'fullsize' ? WIDE_RIDE[0] : free(WIDE_RIDE)) : null;
    if (stage.things && ride) {
      things.push({ kind: 'seat', ...free(WIDE_SEAT), z: 22 });
      things.push({ kind: 'ride', ...ride, z: 14 });
    }
    // flyers off the portrait form and off the vehicle
    fly = [...WIDE_FLY, ...WIDE_FLY_MORE]
      .filter((f) => !inForm(f.cx, f.cy) && (!ride || Math.hypot(f.cx - ride.cx, (f.cy - ride.cy) * 0.7) > 0.12))
      .slice(0, WIDE_FLY.length)
      .map((f, i) => ({ ...f, z: 15 - i * 3 }));
  }
  if (stage.things) {
    const [mx, my] = onScreen(cover, stage, stage.things.mine);
    // on the screen, and not behind a member standing there (their figure would take its tap)
    const behind = floor.some((t) => Math.abs(mx / W - t.cx) < t.h * 0.22 && my / H > t.feet - t.h && my / H < t.feet);
    const seen = mx > W * 0.06 && mx < W * 0.94 && my > H * (TOP_FREE + 0.06) && my < H * 0.86 && !behind;
    // client 2026-12-16 (one layout on every planet): the painted landmark is no longer lit — it is a quiet tap area (the
    // same place as your mini); with no landmark on the screen the tap area is your mini's own spot
    if (seen) things.push({ kind: 'mine', cx: mx / W, cy: my / H, h: 0.09, z: 2, aura: true, quiet: true });
    else {
      const o = wide ? AC_OWN_WIDE : AC_OWN_AT;
      things.push({ kind: 'mine', cx: o.cx, cy: o.feet - o.h * 0.5, h: o.h * 0.9, z: 12, aura: true, quiet: true });
    }
  }
  const canPortrait = formOn && (opts.portrait ?? true);
  if (stage.figures && stage.figures !== 'fullsize') return crowdPlan(stage, W, H, n, wide, things, canPortrait, inForm, portraitAt, opts.own ? (wide ? AC_OWN_WIDE : AC_OWN_AT) : null);
  const cap = wide ? AC_MAX_WIDE : AC_MAX_SHOWN;
  const shown = Math.max(0, Math.min(n, floor.length + fly.length + (canPortrait ? 1 : 0), cap));
  const withPortrait = canPortrait && shown > floor.length;
  const out: AcSlot[] = [];
  const nFloor = Math.min(shown, floor.length);
  for (let i = 0; i < nFloor; i++) {
    const t = floor[i];
    out.push({ role: 'stand', tier: i, cx: t.cx, top: t.feet - t.h, h: t.h, mirror: t.cx > 0.5, z: t.z });
  }
  const nFly = Math.min(fly.length, Math.max(0, shown - nFloor - (withPortrait ? 1 : 0)));
  for (let i = 0; i < nFly; i++) {
    const f = fly[i];
    out.push({ role: 'fly', tier: i, cx: f.cx, top: f.cy - f.h / 2, h: f.h, mirror: f.cx > 0.5, z: f.z });
  }
  if (withPortrait) out.push({ role: 'portrait', tier: 0, z: 1 });
  return { slots: out, things, portraitAt, wide };
}

/** a crowd planet (minis, kororins, the dedicated figures) shows this many at most, the special one's portrait included */
export const AC_CROWD_MAX = 9;
export const AC_CROWD_MAX_WIDE = 12;

/**
 * Client 2026-12-11 (who stands on each home): a crowd planet — small figures (the planet's minis, the kororin balls, the
 * Mercury ships, the Mars riders) spread over the floor in rows of depth (near at the sides, clear of the mic; a middle
 * row; a far row) and, for the ones that float, the sky. The things keep their spots (placed first); a spot too close to
 * a thing or to the portrait form is skipped. Rank order: near, sky, middle, far — so the first ones read largest.
 */
type Spot = { role: 'stand' | 'fly'; tier: number; cx: number; feet: number; h: number };
/** a crowd figure's width for its height (minis and kororins about square, the Mars riders 2:3) */
const crowdAspect = (stage: AcStage) => (stage.figures === 'dedicated' ? stage.figAspect ?? 1 : 0.9);
/**
 * Client 2026-12-12 (遠近法をがっつり): a stage with its depth — every crowd figure's size follows where it stands. The
 * floor's horizon is found on the screen (the painting covers the box); a row `t` of the way from the horizon to the
 * front has its feet there and is `near × t` tall (perspective: the size goes with the distance below the horizon). The
 * flyers are small, far up in the air. Rows: the front at the sides (clear of the mic), then middle, far and very far.
 */
const DEPTH_ROWS: readonly { t: number; xs: readonly number[]; wide: readonly number[] }[] = [
  { t: 1, xs: [0.15, 0.85], wide: [0.07, 0.93, 0.2, 0.8] },
  { t: 0.62, xs: [0.5, 0.24, 0.76, 0.37, 0.63, 0.09, 0.91], wide: [0.5, 0.36, 0.64, 0.22, 0.78, 0.1, 0.9] },
  { t: 0.4, xs: [0.44, 0.3, 0.58, 0.72, 0.16, 0.86], wide: [0.44, 0.56, 0.32, 0.68, 0.2, 0.8, 0.1, 0.9] },
  { t: 0.24, xs: [0.5, 0.36, 0.64, 0.24, 0.76, 0.12, 0.88], wide: [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8] },
];
function depthSpots(stage: AcStage, d: NonNullable<AcStage['depth']>, wide: boolean, W: number, H: number): Spot[] {
  const c = coverOf(stage, W, H);
  // sideways the painting is cropped toward its sky: its floor's horizon can fall near the bottom of the screen — kept
  // high enough that the floor still has room for its rows (else everyone would be tiny on a thin strip)
  const hzB = Math.min((c.y + d.hz * stage.ih * c.s) / H, wide ? 0.6 : 0.72);
  const front = wide ? 0.99 : 0.985;
  // a tall figure (the Mars riders) a little taller than the round minis at the same depth
  const tall = stage.figures === 'dedicated' && crowdAspect(stage) < 1 ? 1.3 : 1;
  // a row is not a line of one size: each spot a little nearer or farther
  const STAGGER = [0, 0.05, -0.04, 0.07, -0.05, 0.03, -0.02, 0.04];
  const rows = DEPTH_ROWS.map((r, tier) =>
    (wide ? r.wide : r.xs).map((cx, i): Spot => {
      const t = Math.max(0.12, Math.min(1, r.t + (tier === 0 ? 0 : STAGGER[i % STAGGER.length] * r.t)));
      return { role: 'stand', tier, cx, feet: hzB + t * (front - hzB), h: d.near * t * tall * (wide ? 1.15 : 1) };
    }),
  );
  const sky: Spot[] = stage.floaters
    ? (wide ? [...WIDE_FLY, ...WIDE_FLY_MORE] : stage.fly).map((f, i) => {
        const h = d.sky[Math.min(2, i % 3)] * tall * (wide ? 1.2 : 1);
        return { role: 'fly', tier: Math.min(3, 1 + (i % 3)), cx: f.cx, feet: f.cy + h / 2, h };
      })
    : [];
  // rank order: the front, the sky, then middle, far, very far
  return [...rows[0], ...sky, ...rows[1], ...rows[2], ...rows[3]];
}

/**
 * Client 2026-12-12 (本番：ドラッグで動かせなくなった): the floor's horizon on the screen (px), for a dragged figure's
 * size — higher on the floor is further and smaller (the homes' old rule, now on the stage's own perspective). A stage
 * with no depth (the Moon's hall) keeps the old feel: a horizon a little above the middle.
 */
export function horizonY(stage: AcStage, W: number, H: number): number {
  if (!stage.depth) return H * 0.42;
  const c = coverOf(stage, W, H);
  return Math.min(c.y + stage.depth.hz * stage.ih * c.s, (isWide(W, H) ? 0.6 : 0.72) * H);
}
/** a figure moved by the finger: its slot at the new place, sized by the depth there (stand) or by its height (fly) */
export function movedSlot<S extends { role: 'stand' | 'fly'; cx: number; top: number; h: number; z: number }>(slot: S, dx: number, dy: number, hz: number, W: number, H: number): S {
  if (!dx && !dy) return slot;
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const cx = clamp(slot.cx + dx / W, 0.04, 0.96);
  if (slot.role === 'stand') {
    const feet0 = (slot.top + slot.h) * H;
    const feet1 = clamp(feet0 + dy, hz + 10, H - 2);
    const k = clamp((feet1 - hz) / Math.max(10, feet0 - hz), 0.3, 1.8);
    const h = slot.h * k;
    return { ...slot, cx, h, top: feet1 / H - h, z: Math.max(2, Math.round(slot.z + (feet1 - feet0) / (H * 0.04))) };
  }
  const top0 = slot.top * H;
  const top1 = clamp(top0 + dy, 0.04 * H, H * 0.8);
  const k = clamp(1 + (top1 - top0) / (H * 0.9), 0.55, 1.5);
  const h = slot.h * k;
  return { ...slot, cx, h, top: top1 / H, z: Math.max(2, Math.round(slot.z + (top1 - top0) / (H * 0.06))) };
}

function crowdSpots(stage: AcStage, wide: boolean, W = 390, H = 844): Spot[] {
  if (stage.depth) return depthSpots(stage, stage.depth, wide, W, H);
  const [, mid, far] = stage.floor;
  const fl = !!stage.floaters;
  // the riders are tall figures: a little taller than the round minis at the same depth
  const t = stage.figures === 'dedicated' && crowdAspect(stage) < 1 ? 1.3 : 1;
  // client 2026-12-11 (ホームを整える): a row is not a line of one size — each spot a little nearer or farther (its feet
  // lower or higher, its size to match), so the ones side by side read at different depths
  const STAGGER = [0, 0.032, -0.022, 0.045, -0.03, 0.018, -0.012];
  const row = (tier: number, xs: number[], feet: number, h: number): Spot[] =>
    xs.map((cx, i) => {
      const d = tier === 0 ? 0 : STAGGER[i % STAGGER.length] * (tier === 1 ? 1 : 0.6);
      return { role: 'stand', tier, cx, feet: feet + d, h: h * t * (1 + d * (tier === 1 ? 3.2 : 4)) };
    });
  const sky = (xs: readonly { cx: number; cy: number }[], h: number, tier = 1): Spot[] => (fl ? xs.map((f) => ({ role: 'fly' as const, tier, cx: f.cx, feet: f.cy + (h * t) / 2, h: h * t })) : []);
  if (wide)
    return [
      ...row(0, [0.07, 0.93, 0.21, 0.79], 0.99, 0.3),
      ...sky(WIDE_FLY, 0.17),
      ...row(1, [0.5, 0.64, 0.36, 0.86, 0.14], 0.85, 0.2),
      ...sky(WIDE_FLY_MORE, 0.14, 2),
      ...row(2, [0.45, 0.58, 0.72, 0.3, 0.86, 0.16], 0.73, 0.13),
    ];
  if (stage.crowd) return [...stage.crowd.flatMap((r) => row(r.tier, [...r.xs], r.feet, r.h)), ...sky(stage.fly, 0.12)];
  return [
    ...row(0, [0.14, 0.86], 0.985, 0.19),
    ...sky(stage.fly, 0.12),
    ...row(1, [0.5, 0.2, 0.8, 0.35, 0.65, 0.08, 0.92], Math.min(0.86, mid.feet), 0.13),
    ...row(1, [0.3, 0.7], Math.min(0.86, mid.feet) + 0.06, 0.15),
    ...row(2, [0.5, 0.3, 0.7, 0.14, 0.86, 0.4, 0.6], Math.min(0.76, far.feet), 0.085),
  ];
}

function crowdPlan(stage: AcStage, W: number, H: number, n: number, wide: boolean, things: AcThing[], canPortrait: boolean, inForm: (cx: number, cy: number) => boolean, portraitAt: AcForm | null, own: AcOwnSpot | null = null): AcPlan {
  // boxes in fractions of the home: a spot's width from its height (the screen's shape)
  const k = crowdAspect(stage) * (H / W);
  type Box = { l: number; r: number; t: number; b: number };
  const boxOf = (sp: Spot): Box => ({ l: sp.cx - (sp.h * k) / 2, r: sp.cx + (sp.h * k) / 2, t: sp.feet - sp.h, b: sp.feet });
  const thingBox = (th: AcThing): Box => ({ l: th.cx - (th.h * (H / W)) / 2, r: th.cx + (th.h * (H / W)) / 2, t: th.cy - th.h / 2, b: th.cy + th.h / 2 });
  /** do two boxes overlap by more than `share` of the smaller one */
  const clash = (a: Box, b: Box, share: number) => {
    const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
    const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    if (w <= 0 || h <= 0) return false;
    return w * h > share * Math.min((a.r - a.l) * (a.b - a.t), (b.r - b.l) * (b.b - b.t));
  };
  const taken: Spot[] = [];
  // client 2026-12-16: your own mini's spot is kept clear of the crowd (a quarter of the smaller one at most)
  const ownBox: Box | null = own ? boxOf({ role: 'stand', tier: 0, cx: own.cx, feet: own.feet, h: own.h }) : null;
  for (const sp of crowdSpots(stage, wide, W, H)) {
    const bx = boxOf(sp);
    if (ownBox && clash(bx, ownBox, 0.12)) continue;
    // the near ones may be cut a little at the sides (a quarter at most); none under the top band
    const edge = sp.tier === 0 ? 0.25 * (bx.r - bx.l) : 0.04;
    if (bx.l < -edge || bx.r > 1 + edge || bx.t < 0.11) continue;
    if (things.some((t) => !t.aura && clash(bx, thingBox(t), 0.22))) continue;
    if (inForm(sp.cx, sp.feet - sp.h / 2)) continue;
    // a nearer figure may stand a little in front of a farther one (perspective); two at one depth never overlap much
    // client 2026-12-12 (review): a nearer one may cover a little of a farther one, never half of it (the small ones read)
    if (taken.some((o) => clash(bx, boxOf(o), o.tier === sp.tier || !stage.depth ? 0.22 : stage.figures === 'dedicated' && crowdAspect(stage) < 1 ? 0.33 : 0.36))) continue;
    taken.push(sp);
  }
  const cap = wide ? AC_CROWD_MAX_WIDE : AC_CROWD_MAX;
  const shown = Math.max(0, Math.min(n, taken.length + (canPortrait ? 1 : 0), cap));
  // the special one (the last shown) in the portrait once the floor has company
  const withPortrait = canPortrait && shown > 3;
  const nFig = Math.min(taken.length, shown - (withPortrait ? 1 : 0));
  const slots: AcSlot[] = taken.slice(0, nFig).map((sp) => ({
    role: sp.role,
    tier: sp.tier,
    cx: sp.cx,
    top: sp.feet - sp.h,
    h: sp.h,
    mirror: false,
    // the nearer the higher; the sky under the near floor ones
    z: sp.role === 'fly' ? 12 - sp.tier * 2 : 30 - sp.tier * 8,
  }));
  if (withPortrait) slots.push({ role: 'portrait', tier: 0, z: 1 });
  return { slots, things, portraitAt, wide, own };
}

/** how many of `n` members (in rank order) an AC home of this stage shows on a portrait phone */
export function acShownCount(n: number, lastHasPersona: boolean, stage?: AcStage | null): number {
  if (!stage) return Math.max(0, Math.min(n, lastHasPersona ? AC_MAX_SHOWN : AC_MAX_SHOWN - 1));
  // (a crowd planet's count follows its own spots: acPlan below)
  return acPlan(stage, 390, 844, n, { portrait: lastHasPersona }).slots.length;
}

/** the size of a pose in the box (px): its slot's height, its picture's width for that */
export function poseSize(slot: { h: number }, aspect: number, _W: number, H: number): { w: number; h: number } {
  const h = slot.h * H;
  return { w: h * aspect, h };
}

/**
 * Client 2026-12-11 (ホームを整える): a crowd home's name tags — each sits at its figure's feet; one that would overlap a
 * tag placed before it (two figures side by side in a row) moves up, past it, a step at a time (at most three).
 * `tags`: each figure's foot point (px) and name. Returns each tag's shift up (px).
 */
export function tagShifts(tags: { x: number; y: number; name: string }[]): number[] {
  const width = (n: string) => 24 + [...n].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? 11 : 7), 0);
  const placed: { l: number; r: number; t: number; b: number }[] = [];
  return tags.map((t) => {
    const w = width(t.name);
    let dy = 0;
    for (let k = 0; k < 4; k++) {
      const box = { l: t.x - w / 2, r: t.x + w / 2, t: t.y - dy, b: t.y - dy + 18 };
      if (!placed.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t) || k === 3) {
        placed.push(box);
        return dy;
      }
      dy += 20;
    }
    return dy;
  });
}
