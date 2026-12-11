import type { HomeObjectKind } from '@/lib/planetTemplate/homeObjects';
import type { AcForm, AcStage, Pt } from './stages';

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
export type AcThing = { kind: HomeObjectKind; cx: number; cy: number; h: number; z: number; aura?: boolean };

/** `portraitAt`: the form where it is painted, or null — sideways, its painted place is off the screen (a light figure in the sky, WIDE_FORM_BOX) */
export type AcPlan = { slots: AcSlot[]; things: AcThing[]; portraitAt: AcForm | null; wide: boolean };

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
  { cx: 0.38, cy: 0.76, h: 0.24 },
  { cx: 0.5, cy: 0.82, h: 0.22 },
] as const;
const WIDE_RIDE = [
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
/** sideways, your place's landmark off the screen: its thing floats here */
const WIDE_MINE = { cx: 0.93, cy: 0.56, h: 0.15 };

/** the band at the top kept for the bars (no face, no thing), fraction of the height */
const TOP_FREE = 0.1;

/**
 * the plan for `n` members on a W×H home. `portrait`: the one who would be special has an AC persona (a window of a look
 * of before reads badly) — else no portrait, one more flies when there is a slot.
 */
export function acPlan(stage: AcStage, W: number, H: number, n: number, opts: { portrait?: boolean } = {}): AcPlan {
  const wide = isWide(W, H);
  const cover = coverOf(stage, W, H);
  const things: AcThing[] = [];
  // the portrait form where it is painted; off the screen: a light figure in the sky (WIDE_FORM_BOX)
  let portraitAt: AcForm | null = stage.portrait;
  const fb = formBox(stage.portrait, stage.iw / stage.ih);
  const [fx0, fy0] = onScreen(cover, stage, [fb.x, fb.y]);
  const [fx1, fy1] = onScreen(cover, stage, [fb.x + fb.w, fb.y + fb.h]);
  if (!(fx0 >= -W * 0.02 && fx1 <= W * 1.02 && fy0 >= H * 0.06 && fy1 <= H * 0.92)) portraitAt = null;
  const form = portraitAt ? { l: fx0 / W, r: fx1 / W, t: fy0 / H, b: fy1 / H } : { l: WIDE_FORM_BOX.x, r: WIDE_FORM_BOX.x + WIDE_FORM_BOX.w, t: WIDE_FORM_BOX.y, b: WIDE_FORM_BOX.y + WIDE_FORM_BOX.h };
  /** sideways only: a spot whose middle would sit in the portrait form */
  const inForm = (cx: number, cy: number) => cx > form.l - 0.04 && cx < form.r + 0.04 && cy > form.t - 0.04 && cy < form.b + 0.04;
  const free = <T extends { cx: number; cy: number }>(xs: readonly T[]) => xs.find((x) => !inForm(x.cx, x.cy)) ?? xs[0];
  type Stand = { cx: number; feet: number; h: number; z: number };
  type Fly = { cx: number; cy: number; h: number; z: number };
  let floor: Stand[];
  let fly: Fly[];
  if (!wide) {
    floor = stage.floor.map((t, i) => ({ ...t, z: 30 - i * 10 }));
    fly = stage.fly.map((f, i) => ({ ...f, z: 15 - i * 3 }));
    if (stage.things) {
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
    const ride = stage.things ? free(WIDE_RIDE) : null;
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
    if (seen) things.push({ kind: 'mine', cx: mx / W, cy: my / H, h: 0.09, z: 2, aura: true });
    else things.push({ kind: 'mine', ...WIDE_MINE, z: 12 });
  }
  const canPortrait = opts.portrait ?? true;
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

/** how many of `n` members (in rank order) an AC home of this stage shows on a portrait phone */
export function acShownCount(n: number, lastHasPersona: boolean, stage?: AcStage | null): number {
  if (!stage) return Math.max(0, Math.min(n, lastHasPersona ? AC_MAX_SHOWN : AC_MAX_SHOWN - 1));
  return acPlan(stage, 390, 844, n, { portrait: lastHasPersona }).slots.length;
}

/** the size of a pose in the box (px): its slot's height, its picture's width for that */
export function poseSize(slot: { h: number }, aspect: number, _W: number, H: number): { w: number; h: number } {
  const h = slot.h * H;
  return { w: h * aspect, h };
}
