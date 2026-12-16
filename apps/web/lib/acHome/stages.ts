import type { HomePlanet } from '@obolo/shared';
import { AC_AURAS, AC_GRADES, type AcAura, type AcGrade } from './grade';
import type { Living } from '@/lib/brush/gl/living';
import { LIVING } from './living';

/**
 * Client 2026-12-11 (AC art, design/style-ac/LAYOUT.md): every home is one painted stage looked up at (the homes run,
 * design/style-ac/homes — picks.json), with the members on it by one rule and the planet's things floating in it.
 *
 * Portrait phone (the slot swap, client 2026-12-11): the floor has three depth tiers — the nearest is always a member,
 * the seat (見て楽しむ) takes the mid or the far tier and floats there; the sky has three flying slots — the vehicle
 * (動かして遊ぶ) takes one and floats like a flyer; your own place (マイ〇〇) glows on the painted landmark it is. So a
 * planet shows 2 on the floor, 2 in the sky and the special member in the planet's own portrait form. Wider screens add
 * members back (lib/acHome/layout.ts) — the things stay.
 *
 * Geometry: `floor` / `fly` in fractions of the home's box (portrait, the 390×844 phone the mocks were made on); the
 * portrait forms and the landmark in fractions of the painting (it covers the box, centred on `focus`).
 */
export type AcPlace = 'moon' | HomePlanet;

export type Pt = readonly [number, number];
export type AcBox = { x: number; y: number; w: number; h: number };

/** the special member's form, anchored on the painting (fractions of the picture; `r` of the picture's width) */
export type AcForm =
  /** `quad`: the painted window's glass seen in perspective (TL, TR, BR, BL; fractions of the picture) — the glass is set
   *  into it (client 2026-12-12: as if the window were part of the wall); `box` its bounding box */
  | { form: 'stained'; box: AcBox; quad?: readonly [Pt, Pt, Pt, Pt] }
  | { form: 'label'; c: Pt; r: number }
  | { form: 'constellation'; box: AcBox }
  | { form: 'reflect'; c: Pt; r: number }
  | { form: 'screen'; quad: readonly [Pt, Pt, Pt, Pt] }
  | { form: 'light'; box: AcBox }
  | { form: 'emblem'; c: Pt; r: number }
  | { form: 'page'; box: AcBox }
  | { form: 'bubble'; c: Pt; r: number };
export type AcPortraitForm = AcForm['form'];

/** a floor tier: the figure's centre across, its feet, its height (fractions of the box) */
export type AcTier = { cx: number; feet: number; h: number };
/** a flying slot: centre, height (fractions of the box) */
export type AcFlySlot = { cx: number; cy: number; h: number };

export type AcStage = {
  src: string;
  /** the painting's size (px) */
  iw: number;
  ih: number;
  /** where the painting is centred when it covers the box (CSS object-position, 0–1); `focusWide`: sideways — high enough
   * that the portrait form's painted place is in view (layout.test.ts checks it) */
  focus: Pt;
  focusWide: Pt;
  live: boolean;
  portrait: AcForm;
  /** client 2026-12-12: the special member's portrait form is not shown here (a full-size picture among the minis reads
   * unnaturally) — the form stays in the table so it can come back; only the Moon shows its stained glass now */
  portraitOff?: boolean;
  /**
   * client 2026-12-13 (ホーム第3弾): parts of the painting moved in code at full resolution (AcStageBits) — Pluto's book page
   * turning (the right page's quad, fractions of the painting, corners from the spine's top round), Neptune's bubbles and
   * Uranus's far balloons cut out of the painting (their gaps painted over in `src`, the stage's clean copy) and floating
   * (box: x, y, w, h fractions of the painting; depth 0 near … 1 far)
   */
  bits?: {
    book?: { quad: [number, number][]; every?: number };
    floats?: { src: string; box: [number, number, number, number]; depth?: number; kind: 'bubble' | 'balloon' }[];
  };
  /** the planet's magic over each open palm (a placeholder glyph and glow until the items are designed — step 4) */
  item: { glyph: AcGlyph; glow: string };
  /** near, mid, far */
  floor: readonly [AcTier, AcTier, AcTier];
  /** the flying slots, nearest first */
  fly: readonly AcFlySlot[];
  /** the planet's three things (none: the Moon's great hall) — which floor tier the seat takes (a full-size home: that
   * member's tier goes), which flying slot the vehicle takes (full-size), where your place is painted (fractions of the
   * picture). On a crowd home (client 2026-12-11, 似たような場所) the seat and the vehicle float at the same spots on
   * every planet — AC_SEAT_AT / AC_RIDE_AT (fractions of the portrait box) — nudged per planet by `seatAt` / `rideAt`
   * where the painting has its landmark there. */
  things?: {
    seat: 'mid' | 'far'; ride: number; mine: Pt; seatAt?: Pt; rideAt?: Pt;
    /** client 2026-12-12: this home's own size for the seat / vehicle (fractions of the portrait height; else AC_SEAT_AT.h / AC_RIDE_AT.h) */
    seatH?: number; rideH?: number;
    /** client 2026-12-12: these stand on the painted floor / water (no float, a contact shadow), not hovering in the air */
    ground?: ('seat' | 'ride')[];
  };
  /** Saturn: the record the floor is (fractions of the picture: centre, radii) — it turns, a tap spins it */
  record?: { c: Pt; rx: number; ry: number };
  /** the rim light's colour on the figures */
  rim: string;
  /** client 2026-12-12: how the stage's light falls on its figures (lib/acHome/grade.ts — set below from AC_GRADES) */
  grade?: AcGrade;
  /** the Moon: the temple's magic around each full-size member (AC_AURAS) */
  aura?: AcAura;
  /** who stands here (AcFigureMode) — none: full-size */
  figures?: AcFigureMode;
  /** a crowd planet: its figures float in the sky too */
  floaters?: boolean;
  /** a dedicated figure's box: width / height (Mercury's ship 1, Mars's rider 2:3) */
  figAspect?: number;
  /** a crowd home's own rows (portrait), in place of the usual near / middle / far rows — Mercury: its ships spread over the
   * open sea either side of the pier, none on the pier (client 2026-12-11) */
  crowd?: readonly { tier: number; xs: readonly number[]; feet: number; h: number }[];
  /** client 2026-12-12 (the homes that move — a cinemagraph): the crisp painting stays; a calm seamless loop of it
   *  (camera locked, warped back onto the painting, crossfaded) shows only where motion belongs — through its soft mask
   *  (`mask`: alpha = the painting stays; scripts/home-loop/cinemagraph.py). Several per planet, one picked per visit
   *  (only that one downloads) — components/acHome/AcStageMotion.tsx. The painting is the poster and the fallback. */
  /** client 2026-12-13: tiny brush motes and glints drifting over the painting (components/brush, the planet's palette) — sparse, slow, never over the UI */
  motes?: { planet: 'moon' | 'mars'; dir: number; rate: number; speed: number };
  /** client 2026-12-13 (夜空・雲がゆっくりじわっと動く): the painting's own sky drifting slowly in WebGL — a two-phase flow-map
   *  nudge of the still inside `mask` (white = sky; the planet, spires, Earth stay), `dir` radians (0 = to the right), `amp`
   *  picture pixels per cycle, `period` seconds per cycle, `twinkle` star strength — components/acHome/AcSkyDrift.tsx */
  /** client 2026-12-13 (ホームの動画はやめる): the painting's own motion in one WebGL canvas (AcStageFlow) — the flow mask
   *  (public/ac/flow/<planet>.png: R drift, G falling water, B shimmer), the drift (`dir` radians, `amp` px, `period` s,
   *  stars `twinkle`), the falls (`amp` px, `period` s), the shimmer (`amp` px, `speed`) */
  /** client 2026-12-14 (生きている絵): the painting's elements traced, taken out (the clean `plate`) and painted again with the
   *  WebGL brush, moving; and the life that only adds — lib/brush/gl/living.ts, lib/acHome/living.ts, components/acHome/AcLiving.tsx */
  living?: Living;
  flow?: { mask: string; drift?: { dir: number; amp: number; period: number; twinkle: number; /** the sky's slow swirl, px of the painting (default 10; 0: none) */ swirl?: number }; fall?: { amp: number; period: number }; shimmer?: { amp: number; speed: number } };
  /** client 2026-12-13 (ホームにも芸術的なエフェクトを): the brush scene effects over the painting (AcHomeBrush) — the
   *  moving elements drawn in the brush touch (falling-water strokes at `falls`, flame licks at `flames`, clouds and glints
   *  in the sky band), a slow light-stroke arc now and then, and each standing member's magic circle in their colour */
  fx?: {
    falls?: readonly [number, number, number][];
    flames?: readonly [number, number][];
    sky?: readonly [number, number];
    circles?: boolean;
    arcs?: boolean;
    /** client 2026-12-13 (月はもっとド派手にキラキラ): sparkles round the figures, glitter falling from above, a light shaft sweeping down now and then */
    sparkle?: boolean;
    glitter?: boolean;
    shafts?: boolean;
    /** rings of light opening on the wet floor or water, between these painting heights */
    pools?: readonly [number, number];
    /** snow drifting down (Pluto) */
    snow?: boolean;
    /**
     * client 2026-12-13 (ホームの魔法は光ではなく墨と筆で、ミニキャラも動いて墨がついてくる): each member's ink magic, following
     * their motion (components/acHome/AcHomeBrush.tsx): `aura` the Moon (ink plumes rising, strokes dancing round, a
     * brush-painted circle under each), `splash` Saturn (a splat on each kororin's landing, an arc over the hop), `wing`
     * Jupiter (dabs off the wingtips, a trail behind the drift), `wake` Mercury (a V behind each ship), `drift` Venus and
     * Uranus (small swirls behind), `bubble` Neptune (swirls and rings), `ice` Pluto (dry-brush frost flecks)
     */
    ink?: 'aura' | 'splash' | 'wing' | 'wake' | 'drift' | 'bubble' | 'ice' | 'pastel';
    /** dry-brush flecks drifting down from above (the brush's glitter) */
    flecks?: boolean;
  };
  /**
   * client 2026-12-13 (ミニキャラ自体も動いて): each mini's own idle motion on its spot (CSS, time-based, under the drag) —
   * `hop` a kororin's squash-and-stretch hop, `flutter` a butterfly wandering on gentle curves, `glide` a ship gliding
   * and rocking, `sway` a cloud swaying, `balloon` a balloon rising and settling, `bubble` a bubble wobbling, `page` a book
   * floating and tilting; `hover` a little UFO hovering — a slow bob with a gentle tilt and a small drift (Mars); `moonfloat` the Moon's flyers (a soft rise and fall, small drifts, a slow turn now and then)
   */
  idle?: 'hop' | 'flutter' | 'glide' | 'sway' | 'balloon' | 'bubble' | 'page' | 'hover';
  /** client 2026-12-12 (Mars: the full-size riders, blended for a UFO): under each rider a glowing energy saucer in the
   *  neon palette, a faint tractor-beam light below it, a soft neon rim and its reflection on the wet floor
   *  (components/acHome/AcHomeScene.tsx AcHover) */
  hover?: { neon: string; core: string; beam: string };
  /** client 2026-12-12 (遠近法をがっつり): the painting's depth, so a crowd figure's size follows where it stands —
   *  `hz`: the floor's horizon (where its perspective vanishes; a fraction of the picture's height); `near`: a figure's
   *  height at the very front (a fraction of the box); `sky`: the flyers' heights, nearest first — small, far up in the
   *  air. A figure on the floor is `near × t` tall with its feet at `t` of the way from the horizon to the front
   *  (lib/acHome/layout.ts crowdSpots). */
  depth?: { hz: number; near: number; sky: readonly [number, number, number] };
};

/**
 * Client 2026-12-11 (who stands on each home, after the mini-users mock design/style-ac/mini-users): the Moon shows the
 * full-size AC personas (palm items, the slot rule); Saturn each member's own kororin ball; Mercury and Mars their own
 * dedicated figures (Mercury: their ship with them DJing — the planet hook's mercuryShip; Mars: their rider on the glowing
 * disc — marsRider); every other planet the member's planet mini (the production figure) with the code-only blending
 * (AC_MINI_FX). `floaters`: the figures may float in the sky as well as stand on the floor (butterflies, balloons…).
 */
export type AcFigureMode = 'fullsize' | 'kororin' | 'dedicated' | 'mini';

export type AcGlyph = 'crystal' | 'leaf' | 'note' | 'star' | 'ring' | 'flame' | 'drop' | 'spark';

const P = { iw: 1024, ih: 1536 } as const;

/**
 * Client 2026-12-11 (ソファーと乗り物は、どの星も似たような場所に): portrait, the seat floats low right of the middle (over
 * the floor, clear of the mic), the vehicle in the sky on the left, a little above the middle — on every planet; a planet
 * moves them a little (`things.seatAt` / `rideAt`) where its painting has a landmark or its portrait form there.
 * Centre and height, fractions of the portrait box.
 */
export const AC_SEAT_AT = { cx: 0.21, cy: 0.8, h: 0.17 } as const;
export const AC_RIDE_AT = { cx: 0.24, cy: 0.45, h: 0.13 } as const;
/**
 * Client 2026-12-16 (design/spec/home-layout.md, one layout on every planet): 見て楽しむ at the bottom left, のりもの at the
 * back left, Bati at the bottom right, the sky's planet (a tap opens the planet picker) — and YOUR OWN mini at one fixed,
 * marked spot in the middle front (feet 0.93, 0.17 tall, the middle of the width — clear of Bati's corner). A tap on any
 * mini goes to that person's place, yours included. Fractions of the portrait box (the same on a phone and an upright iPad).
 */
export const AC_OWN_AT = { cx: 0.5, feet: 0.93, h: 0.17 } as const;
/** sideways (an iPad across): the own mini's spot, lower and a little larger (the floor is thin) */
export const AC_OWN_WIDE = { cx: 0.5, feet: 0.95, h: 0.26 } as const;
const T = (near: AcTier, mid: AcTier, far: AcTier) => [near, mid, far] as const;

export const AC_STAGES: Partial<Record<AcPlace, AcStage>> = {
  // the crystal temple (client 2026-12-11: B) — design/style-ac/homes/stage/moon-a.jpg
  moon: {
    // client 2026-12-13: repainted in the Mars trip's key3 touch (B, design/style-ac/homekey, the Earth made round), same layout.
    // A few silver, pale-violet and gold brush motes drift slowly upward over the temple (the client: effects on top, the white
    // temple stays clean). Client 2026-12-13: the cinemagraph remade from this still on the best of Veo 3.1 / Veo 3.1 Fast (Fast:
    // more motion, the strokes kept) — the light shafts, the sky round the Earth and the mirror floor shimmer; the pillars stay
    src: '/ac/stage/moon.webp', ...P, focus: [0, 0.4], focusWide: [0.3, 0.17], live: true,
    flow: { mask: '/ac/flow/moon.png', drift: { dir: 0.15, amp: 18, period: 24, twinkle: 0.55 }, shimmer: { amp: 1.2, speed: 0.45 } },
    fx: { sky: [0.02, 0.4], arcs: true, ink: 'aura', flecks: true },
    motes: { planet: 'moon', dir: -Math.PI / 2 - 0.25, rate: 3, speed: 9 },
    // client 2026-12-12: the glass sits in the lancet window painted on the left wall (its light falls down to the right)
    portrait: { form: 'stained', box: { x: 0.0801, y: 0.1276, w: 0.1465, h: 0.2318 }, quad: [[0.1592, 0.1276], [0.2266, 0.1393], [0.1641, 0.3594], [0.0801, 0.3216]] },
    item: { glyph: 'crystal', glow: '#b9c8ff' }, rim: '#c8d7ff',
    floor: T({ cx: 0.244, feet: 1.089, h: 0.568 }, { cx: 0.718, feet: 0.793, h: 0.189 }, { cx: 0.538, feet: 0.704, h: 0.089 }),
    fly: [{ cx: 0.769, cy: 0.293, h: 0.148 }, { cx: 0.513, cy: 0.429, h: 0.089 }, { cx: 0.62, cy: 0.2, h: 0.07 }],
  },
  saturn: {
    src: '/ac/stage/saturn.webp', ...P, figures: 'kororin', focus: [1, 0.4], focusWide: [0.8, 0.15], live: true,
    depth: { hz: 0.5, near: 0.21, sky: [0.075, 0.055, 0.04] },
    // client 2026-12-12 (a cinemagraph): the pastel sky and the rings drift; the record floor, the arm and the palace stay
    flow: { mask: '/ac/flow/saturn.png', drift: { dir: 0.2, amp: 16, period: 24, twinkle: 0.35 }, shimmer: { amp: 1.6, speed: 0.6 } },
    idle: 'hop',
    fx: { ink: 'splash', falls: [[0.228, 0.264, 0.358], [0.378, 0.313, 0.387], [0.825, 0.364, 0.48], [0.953, 0.431, 0.502]], sky: [0.02, 0.33], arcs: true },
    // client 2026-12-13 (土星の床の光の輪はいらない): no rings of light open on the record floor (no pools)
    portraitOff: true, portrait: { form: 'label', c: [0.84, 0.173], r: 0.062 },
    item: { glyph: 'ring', glow: '#ffc9ea' }, rim: '#ffd7eb',
    floor: T({ cx: 0.756, feet: 1.089, h: 0.568 }, { cx: 0.36, feet: 0.69, h: 0.195 }, { cx: 0.62, feet: 0.575, h: 0.101 }),
    fly: [{ cx: 0.244, cy: 0.215, h: 0.142 }, { cx: 0.5, cy: 0.29, h: 0.11 }, { cx: 0.86, cy: 0.37, h: 0.085 }],
    // client 2026-12-12: the seat is a single bar-counter stool standing on the record floor (no float); the vehicle, a
    // sleek record hover racer, hovers low over the floor on the left — both sized for their depth (design/style-ac/satmer)
    things: { seat: 'mid', ride: 1, mine: [0.74, 0.47], seatH: 0.14, seatAt: [0.2, 0.8], rideAt: [0.24, 0.47], rideH: 0.095, ground: ['seat'] },
    record: { c: [1.02, 1.02], rx: 0.98, ry: 0.5 },
  },
  jupiter: {
    src: '/ac/stage/jupiter.webp', ...P, figures: 'mini', floaters: true, focus: [0.5, 0.4], focusWide: [0.5, 0.12], live: true,
    depth: { hz: 0.7, near: 0.23, sky: [0.085, 0.06, 0.042] },
    // client 2026-12-12 (a cinemagraph): the sky and Jupiter, the far falls move; the great tree and its door stay
    flow: { mask: '/ac/flow/jupiter.png', drift: { dir: 0.2, amp: 16, period: 24, twinkle: 0.35 }, shimmer: { amp: 1.6, speed: 0.6 } },
    idle: 'flutter',
    fx: { ink: 'wing', falls: [[0.538, 0.353, 0.458], [0.475, 0.487, 0.591], [0.583, 0.642, 0.747], [0.85, 0.576, 0.68], [0.942, 0.287, 0.391]], flames: [[0.03, 0.64], [0.958, 0.64]], sky: [0.02, 0.2], pools: [0.85, 0.98] },
    portraitOff: true, portrait: { form: 'constellation', box: { x: 0.44, y: 0.112, w: 0.18, h: 0.178 } },
    item: { glyph: 'leaf', glow: '#ffd889' }, rim: '#ffd696',
    floor: T({ cx: 0.769, feet: 1.101, h: 0.58 }, { cx: 0.33, feet: 0.86, h: 0.195 }, { cx: 0.62, feet: 0.74, h: 0.095 }),
    fly: [{ cx: 0.821, cy: 0.42, h: 0.124 }, { cx: 0.3, cy: 0.4, h: 0.11 }, { cx: 0.2, cy: 0.6, h: 0.08 }],
    things: { seat: 'mid', ride: 1, mine: [0.24, 0.49], seatAt: [0.25, 0.79], rideAt: [0.26, 0.42] },
  },
  // client 2026-12-12: the ORIGINAL Mercury home (the night sea under the aurora, the moon, the castle towns on the far
  // shores) repainted in the AC touch (design/style-ac/stages3/mercury-old-b.jpg → the stronger pass) — client
  // 2026-12-12: WITHOUT the round pier in front (it spoiled the picture; design/style-ac/depth/mercury-nopier-a.jpg): the
  // open sea runs to the bottom, the members' jellyfish boats spread over it in depth; the seat floats over the water,
  // your place floats
  mercury: {
    // client 2026-12-12 (pattern C): the members' chibis on glowing jellyfish boats — the planet's painted mini (Qwen,
    // planetFigurePrompt 'mercury' v2) with the blending, in place of the dedicated DJ ships
    // stage 2 (水星, 2026-12-14): sideways (an iPad across) the aurora is the planet — the view sits higher, the sea under it
    src: '/ac/stage/mercury.webp', ...P, figures: 'dedicated', figAspect: 1 / 1.5, focus: [0.5, 0.4], focusWide: [0.5, 0.3], live: true,
    // client 2026-12-12 (a cinemagraph): the aurora and the stars drift, the lights glitter on the rolling sea; the moon and the castle towns stay
    flow: { mask: '/ac/flow/mercury.png', drift: { dir: 0.2, amp: 16, period: 24, twinkle: 0.35 }, shimmer: { amp: 1.6, speed: 0.6 } },
    idle: 'glide',
    living: LIVING.mercury,
    // client 2026-12-14: the sky is the living painting's now (no canvas sky strokes or arcs over the aurora)
    fx: { ink: 'wake', pools: [0.48, 0.95] },
    depth: { hz: 0.42, near: 0.2, sky: [0.07, 0.05, 0.036] },
    portraitOff: true, portrait: { form: 'reflect', c: [0.62, 0.55], r: 0.1 },
    item: { glyph: 'note', glow: '#aef0ff' }, rim: '#9ff3e6',
    floor: T({ cx: 0.244, feet: 1.089, h: 0.568 }, { cx: 0.7, feet: 0.78, h: 0.189 }, { cx: 0.42, feet: 0.66, h: 0.089 }),
    fly: [{ cx: 0.3, cy: 0.215, h: 0.136 }, { cx: 0.74, cy: 0.3, h: 0.11 }, { cx: 0.52, cy: 0.37, h: 0.075 }],
    // client 2026-12-12: the seat is a small round wooden raft with a deck chair, floating ON the sea (drawn at the sea's
    // low camera, no float animation)
    things: { seat: 'mid', ride: 1, mine: [-1, -1], seatAt: [0.2, 0.8], seatH: 0.16, rideAt: [0.24, 0.42], ground: ['seat'] },
  },
  // client 2026-12-12: the ORIGINAL Mars home (the dark neon plaza under the red ringed planet, the crystal spires, the
  // far neon city, the glowing magenta rings in the floor) repainted in the AC touch (design/style-ac/stages3/mars-old-b.jpg)
  mars: {
    // client 2026-12-13: repainted in the Mars trip's key3 touch (B, design/style-ac/homekey), same layout; the cinemagraph
    // remade from this still on Veo 3.1 (Fast came out nearly frozen): the waterfalls pour down the cliffs, the rest stays
    // client 2026-12-14 (火星も UFO サイズのミニ): the ~2-head minis riding their little UFOs (lib/acHome/marsHome.ts), like
    // the other planets' minis, in place of the full-size riders on glowing discs (before: figures 'dedicated',
    // figAspect 2 / 3, the `hover` saucer under each rider)
    src: '/ac/stage/mars.webp', ...P, figures: 'mini', floaters: true, idle: 'hover', focus: [0.5, 0.4], focusWide: [0.5, 0.55], live: true,
    flow: { mask: '/ac/flow/mars.png', drift: { dir: 0.35, amp: 30, period: 22, twinkle: 0.4 }, fall: { amp: 26, period: 2.2 }, shimmer: { amp: 1.5, speed: 0.6 } },
    fx: { falls: [[0.166, 0.354, 0.58], [0.291, 0.496, 0.635], [0.564, 0.552, 0.669]], flames: [[0.925, 0.785], [0.036, 0.6], [0.83, 0.462], [0.894, 0.452]], sky: [0.02, 0.42], arcs: false /* stage 2 polish: no light arcs over the sky */, pools: [0.7, 0.95] },
    depth: { hz: 0.58, near: 0.19, sky: [0.08, 0.06, 0.045] },
    portraitOff: true, portrait: { form: 'screen', quad: [[0.422, 0.221], [0.83, 0.15], [0.843, 0.439], [0.428, 0.414]] },
    item: { glyph: 'star', glow: '#ff9ed2' }, rim: '#ff9bb8',
    floor: T({ cx: 0.244, feet: 1.089, h: 0.568 }, { cx: 0.72, feet: 0.82, h: 0.189 }, { cx: 0.45, feet: 0.72, h: 0.095 }),
    fly: [{ cx: 0.2, cy: 0.33, h: 0.12 }, { cx: 0.8, cy: 0.5, h: 0.083 }, { cx: 0.6, cy: 0.28, h: 0.08 }],
    things: { seat: 'mid', ride: 0, mine: [-1, -1], seatAt: [0.24, 0.77], rideAt: [0.24, 0.47] },
  },
  venus: {
    src: '/ac/stage/venus.webp', ...P, figures: 'mini', floaters: true, focus: [0.6, 0.4], focusWide: [0.5, 0.13], live: true,
    depth: { hz: 0.64, near: 0.23, sky: [0.085, 0.06, 0.042] },
    // client 2026-12-12 (a cinemagraph): the sunset sky and the sea of clouds drift; the palace stays
    flow: { mask: '/ac/flow/venus.png', drift: { dir: 0.2, amp: 16, period: 24, twinkle: 0.35 }, shimmer: { amp: 1.6, speed: 0.6 } },
    idle: 'sway',
    // stage 2 (金星, 2026-12-14, グローなし): no light arcs over the sunset and no rings of light on the clouds (they are not
    // water) — the sky keeps its wisps and sparkles, gilt flecks of paint drift down like the swirls' leaf, the members
    // leave small swirls of their ink behind
    fx: { ink: 'drift', sky: [0.05, 0.6], flecks: true },
    portraitOff: true, portrait: { form: 'light', box: { x: 0.31, y: 0.118, w: 0.2, h: 0.33 } },
    item: { glyph: 'spark', glow: '#ffd39a' }, rim: '#ffdca0',
    floor: T({ cx: 0.244, feet: 1.101, h: 0.568 }, { cx: 0.76, feet: 0.83, h: 0.178 }, { cx: 0.56, feet: 0.79, h: 0.08 }),
    fly: [{ cx: 0.72, cy: 0.21, h: 0.112 }, { cx: 0.82, cy: 0.55, h: 0.1 }, { cx: 0.6, cy: 0.4, h: 0.08 }],
    things: { seat: 'mid', ride: 1, mine: [0.71, 0.5] },
  },
  uranus: {
    // client 2026-12-13 (ホーム第3弾): the far hot-air balloons float in code (AcStageBits); the painting under them is the clean copy
    // (their gaps painted over by a GPT mask edit, design/style-ac-homes3fix-queue.json)
    src: '/ac/stage/clean/uranus.webp', ...P,
    bits: { floats: [
      { src: '/ac/stage/bits/uranus-0.webp', box: [0.3438, 0.0469, 0.0684, 0.0690], depth: 0.9, kind: 'balloon' },
      { src: '/ac/stage/bits/uranus-1.webp', box: [0.4570, 0.0768, 0.0410, 0.0365], depth: 1, kind: 'balloon' },
      { src: '/ac/stage/bits/uranus-2.webp', box: [0.8965, 0.1120, 0.1035, 0.1107], depth: 0.4, kind: 'balloon' },
      { src: '/ac/stage/bits/uranus-3.webp', box: [0.4473, 0.1810, 0.0605, 0.0560], depth: 0.8, kind: 'balloon' },
      { src: '/ac/stage/bits/uranus-4.webp', box: [0.8418, 0.2005, 0.0527, 0.0534], depth: 0.95, kind: 'balloon' },
      { src: '/ac/stage/bits/uranus-5.webp', box: [0.6738, 0.2435, 0.0898, 0.1029], depth: 0.55, kind: 'balloon' },
      { src: '/ac/stage/bits/uranus-6.webp', box: [0.4551, 0.3125, 0.1113, 0.1159], depth: 0.35, kind: 'balloon' },
      { src: '/ac/stage/bits/uranus-7.webp', box: [0.3828, 0.3659, 0.0625, 0.0586], depth: 0.75, kind: 'balloon' },
    ] }, figures: 'mini', floaters: true, focus: [0.1, 0.4], focusWide: [0.2, 0.18], live: true,
    depth: { hz: 0.62, near: 0.23, sky: [0.085, 0.06, 0.042] },
    // client 2026-12-12 (a cinemagraph): the sky and the far waterfalls move; the big balloon, the shop and the path stay
    flow: { mask: '/ac/flow/uranus.png', drift: { dir: 0.2, amp: 16, period: 24, twinkle: 0.35 }, shimmer: { amp: 1.6, speed: 0.6 } },
    idle: 'balloon',
    fx: { ink: 'pastel', flames: [[0.072, 0.475]], sky: [0.02, 0.4], arcs: false /* stage 2 polish: no light arcs over the sky */, pools: [0.84, 0.98] },
    portraitOff: true, portrait: { form: 'emblem', c: [0.286, 0.201], r: 0.085 },
    item: { glyph: 'ring', glow: '#ffd6e8' }, rim: '#ffecd2',
    floor: T({ cx: 0.244, feet: 1.089, h: 0.568 }, { cx: 0.72, feet: 0.79, h: 0.189 }, { cx: 0.5, feet: 0.69, h: 0.083 }),
    fly: [{ cx: 0.8, cy: 0.39, h: 0.118 }, { cx: 0.6, cy: 0.3, h: 0.077 }, { cx: 0.14, cy: 0.45, h: 0.08 }],
    things: { seat: 'mid', ride: 0, mine: [0.62, 0.62], seatAt: [0.2, 0.8], rideAt: [0.2, 0.5] },
  },
  pluto: {
    src: '/ac/stage/pluto.webp', ...P, figures: 'mini', floaters: true, focus: [0.3, 0.4], focusWide: [0.3, 0.2], live: true,
    depth: { hz: 0.68, near: 0.23, sky: [0.085, 0.06, 0.042] },
    // client 2026-12-12 (a cinemagraph): the aurora and the stars move, the snow mist at the bottom drifts; the giant
    // book, the library and the lanterns stay still
    flow: { mask: '/ac/flow/pluto.png', drift: { dir: 0.2, amp: 16, period: 24, twinkle: 0.35 }, shimmer: { amp: 1.6, speed: 0.6 } },
    idle: 'page',
    fx: { ink: 'ice', falls: [[0.787, 0.5, 0.572]], flames: [[0.075, 0.62], [0.95, 0.66]], sky: [0.02, 0.35], snow: true, pools: [0.88, 0.98] },
    bits: { book: { quad: [[400 / 1024, 283 / 1536], [613 / 1024, 333 / 1536], [649 / 1024, 522 / 1536], [382 / 1024, 482 / 1536]], every: 9 } },
    portraitOff: true, portrait: { form: 'page', box: { x: 0.399, y: 0.16, w: 0.226, h: 0.154 } },
    item: { glyph: 'star', glow: '#c9d8ff' }, rim: '#d2e1ff',
    floor: T({ cx: 0.769, feet: 1.095, h: 0.568 }, { cx: 0.3, feet: 0.8, h: 0.189 }, { cx: 0.6, feet: 0.71, h: 0.089 }),
    fly: [{ cx: 0.18, cy: 0.4, h: 0.12 }, { cx: 0.85, cy: 0.39, h: 0.089 }, { cx: 0.5, cy: 0.43, h: 0.075 }],
    things: { seat: 'mid', ride: 0, mine: [0.45, 0.5], seatAt: [0.25, 0.8] },
  },
  // client 2026-12-12 (B): fully underwater — looking up from the seabed to the shimmering surface, light rays, the
  // arcade hut in a bubble dome (design/style-ac/neptune2/stage/under-a.jpg). The painted submarine IS the vehicle's
  // spot (the floating submarine sits right over it — never two); your place pulses on the painted arcade hut
  neptune: {
    // client 2026-12-13 (ホーム第3弾): the soap bubbles float in code (AcStageBits); the painting under them is the clean copy
    // (their gaps painted over by GPT mask edits, design/style-ac-homes3fix-queue.json and -homes3fix2-)
    src: '/ac/stage/clean/neptune.webp', ...P,
    bits: { floats: [
      { src: '/ac/stage/bits/neptune-0.webp', box: [0.2998, 0.0417, 0.3477, 0.2318], depth: 0.6, kind: 'bubble' },
      { src: '/ac/stage/bits/neptune-1.webp', box: [0.2354, 0.0703, 0.0742, 0.0495], depth: 0.7, kind: 'bubble' },
      { src: '/ac/stage/bits/neptune-2.webp', box: [0.7109, 0.1419, 0.0664, 0.0443], depth: 0.7, kind: 'bubble' },
      { src: '/ac/stage/bits/neptune-3.webp', box: [0.7051, 0.4056, 0.0781, 0.0521], depth: 0.5, kind: 'bubble' },
      { src: '/ac/stage/bits/neptune-4.webp', box: [0.2314, 0.5319, 0.0645, 0.0430], depth: 0.5, kind: 'bubble' },
      { src: '/ac/stage/bits/neptune-5.webp', box: [0.0869, 0.6217, 0.0781, 0.0521], depth: 0.3, kind: 'bubble' },
      { src: '/ac/stage/bits/neptune-6.webp', box: [0.1660, 0.6842, 0.0742, 0.0495], depth: 0.3, kind: 'bubble' },
      { src: '/ac/stage/bits/neptune-7.webp', box: [0.8994, 0.6621, 0.1006, 0.0781], depth: 0.2, kind: 'bubble' },
      { src: '/ac/stage/bits/neptune-8.webp', box: [0.6836, 0.3711, 0.0586, 0.0391], depth: 0.6, kind: 'bubble' },
    ] }, figures: 'mini', floaters: true, focus: [0.5, 0.4], focusWide: [0.5, 0.2], live: true,
    depth: { hz: 0.68, near: 0.23, sky: [0.085, 0.06, 0.042] },
    // client 2026-12-12 (a cinemagraph): the light rays, the water and the bubbles sway, the seabed shimmers; the castle, the arcade hut and the submarine stay
    flow: { mask: '/ac/flow/neptune.png', drift: { dir: 0.2, amp: 16, period: 24, twinkle: 0.35 }, shimmer: { amp: 1.6, speed: 0.6 } },
    idle: 'bubble',
    fx: { ink: 'bubble', falls: [[0.375, 0.664, 0.791], [0.633, 0.72, 0.802]], pools: [0.84, 0.98] },
    portraitOff: true, portrait: { form: 'bubble', c: [0.47, 0.17], r: 0.15 },
    item: { glyph: 'drop', glow: '#8fe6ff' }, rim: '#a8e8ff',
    floor: T({ cx: 0.244, feet: 1.095, h: 0.568 }, { cx: 0.78, feet: 0.86, h: 0.178 }, { cx: 0.36, feet: 0.8, h: 0.089 }),
    fly: [{ cx: 0.16, cy: 0.42, h: 0.118 }, { cx: 0.84, cy: 0.3, h: 0.1 }, { cx: 0.5, cy: 0.5, h: 0.075 }],
    things: { seat: 'mid', ride: 1, mine: [0.71, 0.56], seatAt: [0.2, 0.8], rideAt: [0.245, 0.44] },
  },
};

// client 2026-12-12: each stage's own light on its figures (lib/acHome/grade.ts)
for (const [place, st] of Object.entries(AC_STAGES) as [keyof typeof AC_GRADES, AcStage][]) {
  st.grade = AC_GRADES[place];
  st.aura = AC_AURAS[place];
}

/** the item for a planet without its own yet */
export const DEFAULT_ITEM: AcStage['item'] = { glyph: 'star', glow: '#ffe7a8' };

/**
 * NEXT_PUBLIC_AC_HOMES (read at build): `off` — no AC home anywhere (the homes of before); `all` — every planet with a
 * stage in the table, live or not; unset — the table's `live` ones.
 */
export type AcHomesEnv = string | undefined;
export const AC_HOMES_ENV: AcHomesEnv = process.env.NEXT_PUBLIC_AC_HOMES;

/** the stage this visit shows, or null (the home of before): `sample` — the tester's sample is on */
export function acStageFor(place: AcPlace, sample = false, env: AcHomesEnv = AC_HOMES_ENV): AcStage | null {
  const st = AC_STAGES[place];
  if (!st || env === 'off') return null;
  return st.live || sample || env === 'all' ? st : null;
}
