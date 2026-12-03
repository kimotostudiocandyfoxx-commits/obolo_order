/**
 * Still-based cuts (client 2026-11-28, design/refs/2026-11-28-rocket/storyboard.md): day 2 from 「待ちなさい。」 to the
 * rocket is told with painted stills and background plates instead of generated video. A `still` step may name a shot
 * here; the stage (components/story/Shot.tsx) then moves the picture like a film camera:
 *   cam     Ken Burns from → to over `dur` seconds (scale; x / y = the point of the picture at the centre of the screen,
 *           % of the picture). The next still step on the SAME picture with another shot reframes smoothly from where
 *           the camera is (`reframe` seconds) — the over-the-shoulder shot moving to whoever speaks.
 *   layers  cut-outs (onboarding/<src>.webp) standing on the plate: x = their centre, y = their feet, h = their height,
 *           all % of the picture; `drift` moves a layer a little more than the plate (parallax, % of its own size);
 *           `reflect` mirrors it faintly on a polished floor; `anim` a move of its own.
 *   fx      light effects in picture coordinates (they move with the camera); `at` / `dur` in seconds from the cut.
 *   enter   how the cut comes in when it is not a plain cross-fade.
 *   grade   a colour laid over the whole picture (a night grade), with its blend
 *   cast    who is in the picture: the cinema brings no close-up of them while they speak (OBOLON and MONBAN in the
 *           over-the-shoulder shot are filmed there, KIMORIN from behind speaks from behind).
 * Everything moves with transform / opacity only; with prefers-reduced-motion the camera rests on `to`, layers stand
 * at their last place and the particles are not drawn.
 */
export interface ShotCam {
  s: number;
  x: number;
  y: number;
}

export type ShotLayerAnim =
  /** walks away from us into the picture: smaller and higher, a small bob each step */
  | 'walk-away'
  /** fades in */
  | 'in'
  /** dissolves into rising light (OBOLON leaving for the Moon) */
  | 'vanish';

/** a layer whose picture is the member's own cut-out look (resolved by the stage at play time, ShotView `resolve`) */
export const ME_LAYER = '@me';

export interface ShotLayer {
  /** onboarding/<src>.webp, or a dynamic picture resolved by the player: '@me' (the member's own look), '@me-back', '@bati' */
  src: string;
  x: number;
  y: number;
  h: number;
  /** parallax: how far it moves beyond the plate over the shot, [dx, dy] in % of its own size */
  drift?: [number, number];
  flip?: boolean;
  /** soft focus (px), e.g. the foreground shoulder of an over-the-shoulder shot */
  blur?: number;
  /** a faint mirror image on the polished floor under the feet */
  reflect?: boolean;
  /** darken / tint to sit in the plate's light (CSS filter after the blur) */
  tone?: string;
  /** the plate's key light on the figure: a warm gradient laid over the cut-out only (soft-light), e.g. from the ring */
  key?: string;
  /** a thin warm rim of light around the silhouette (the light behind it) */
  rim?: string;
  /** the halo layer behind MONBAN's head, as on the stage */
  halo?: boolean;
  anim?: ShotLayerAnim;
  /** seconds the anim takes (walk-away 3.2, vanish 2.2) */
  animDur?: number;
  /** OBOLON's slow float */
  float?: boolean;
}

export type ShotFx =
  /** a pillar of light drops from the top to (x, y) */
  | { k: 'beam'; x: number; y: number; w: number; at?: number }
  /** a star glint at (x, y) */
  | { k: 'glint'; x: number; y: number; at?: number; size?: number }
  /** a soft band of light running up a region (the rocket's lines): x, y = top left, w, h in % of the picture */
  | { k: 'sweep'; x: number; y: number; w: number; h: number; period?: number }
  /** a ring of light breathing and flaring at (x, y), r = radius % of the picture's width */
  | { k: 'ring'; x: number; y: number; r: number }
  /** a warm glow breathing at (x, y) (the mana gem) */
  | { k: 'glow'; x: number; y: number; r: number; color?: string }
  /** a steady pillar of light standing from the top to the floor at (x, y), w wide (OBOLON's, day 3's morning) */
  | { k: 'pillar'; x: number; y: number; w: number }
  /** dust motes drifting in the light */
  | { k: 'dust'; n?: number }
  /** stars twinkling in the upper part */
  | { k: 'stars'; n?: number; top?: number; bottom?: number }
  /** warm light spilling over the floor from (x, y) */
  | { k: 'spill'; x: number; y: number; at?: number }
  /** a point of light flying from (x, y) to (x2, y2) */
  | { k: 'streak'; x: number; y: number; x2: number; y2: number; at?: number; dur?: number; grow?: boolean };

export interface Shot {
  from: ShotCam;
  to: ShotCam;
  /** seconds from `from` to `to` */
  dur: number;
  /** seconds to reframe from the shot before on the same picture (default 0.9) */
  reframe?: number;
  layers?: ShotLayer[];
  fx?: ShotFx[];
  /** whip: a fast sideways slide with motion blur; bloom: out of a white-gold glow; flash: a white flash; settle: a quick
   * push that settles (someone turning to us) */
  enter?: 'whip' | 'bloom' | 'flash' | 'settle';
  /** ends in a white-gold glow (pushing through a door into light) at this second */
  bloomOut?: number;
  /** who is in the picture (speaker names) */
  cast?: string[];
  /** a grade over the whole picture (moonlight): a CSS background and how it blends */
  grade?: { bg: string; blend?: 'multiply' | 'soft-light' | 'screen' | 'overlay' | 'color' };
}

const C = (s: number, x = 50, y = 50): ShotCam => ({ s, x, y });

/** OBOLON (the client's own picture) and MONBAN standing small before the rocket's steps */
const OBOLON_FAR: ShotLayer = { src: 'obolon', x: 43, y: 69, h: 5.5, float: true };
const MONBAN_FAR: ShotLayer = { src: 'monban', x: 58, y: 75.5, h: 11, reflect: true, tone: 'brightness(0.85)', halo: true };
/** KIMORIN from behind on the plaza, warmed to the dusk light */
// graded to the plate (client 2026-11-28: it read darker and greyer than the evening light): warmer, a touch of
// contrast, the ring's and lanterns' warm key from his right, a thin gold rim
// client 2026-11-30: kb-back read roughly cut and wore the goggles over his eyes (they are up from 「実は…」 on) —
// repainted on green with the goggles up, cut model-first (kb-back-plaza, M-R370); the rim softer
const KIMORIN_BACK: ShotLayer = {
  src: 'kb-back-plaza',
  // a little further left and smaller than kb-back was: the new picture is wider at the head, and OBOLON and MONBAN stand
  // small before the steps just right of it
  x: 18,
  y: 108,
  h: 38,
  drift: [-4, -2],
  tone: 'brightness(1.0) contrast(1.08) sepia(0.32) saturate(1.3)',
  key: 'linear-gradient(255deg, rgba(255,190,110,.85) 0%, rgba(255,170,100,.35) 40%, rgba(40,50,110,.35) 100%)',
  rim: 'rgba(255,205,140,.45)',
};
/** the over-the-shoulder shot on s/gh-ots-base-kb: KIMORIN's shoulder is painted into the plate (client 2026-11-30: the
 * cut-out read roughly cut; goggles up), OBOLON before the rocket's door clear of his ear, MONBAN before the steps */
const OTS = (obolon?: ShotLayer['anim']): ShotLayer[] => [
  { src: 'obolon', x: 55, y: 40, h: 8, float: !obolon, anim: obolon, animDur: 2.2 },
  { src: 'monban', x: 68, y: 72, h: 30, reflect: true, tone: 'brightness(0.88)', halo: true },
];

/**
 * Foregrounds laid over a background motion ('fore' steps): KIMORIN's back, large, soft and low in the frame, so the
 * film reads as KIMORIN watching (client playtest 2026-11-28: day 2's universe in the Earth temple is the day-1 film).
 */
export const FOREGROUNDS: Record<string, ShotLayer[]> = {
  // day 2, through the gate into the Earth temple on day 1's film (client 2026-11-29): KIMORIN (lab coat) walks with us,
  // his back soft in the near corner, lit warm by the temple's gold — seen straight from behind, looking ahead
  // (kb-back-straight, client 2026-11-29; painted 2026-11-30). Client 2026-11-30: it still read roughly cut and turned
  // a little diagonally — repainted perfectly from behind, walking away toward the temple, the goggles pushed up (after
  // 「実は…」), on green and cut model-first (kb-back-straight-2, M-R370); a little nearer the middle, the rim softer
  // Client 2026-12-01 (playing production): the walk and OBOLON's first line use the same back view as the over-the-
  // shoulder plate that follows (s/d2-hall-noorb-kb): goggles up, low left, big and nearly sharp (kb-ots-up)
  'kimorin-walk': [
    {
      src: 'kb-ots-up',
      x: 17,
      y: 103,
      h: 50,
      blur: 1,
      drift: [0, -1],
      tone: 'brightness(0.8) contrast(1.05) saturate(0.95)',
      key: 'linear-gradient(200deg, rgba(255,205,130,.6) 0%, rgba(255,175,100,.3) 45%, rgba(20,14,10,.6) 100%)',
      rim: 'rgba(255,215,150,.35)',
    },
  ],
  // client 2026-12-01: the same back view, in the same place, as the walk and the over-the-shoulder plate before it
  // (the plaza's back view sat further right when the Earth came up)
  'kimorin-watch': [],
};
FOREGROUNDS['kimorin-watch'] = FOREGROUNDS['kimorin-walk'];

/** KIMORIN alone at the Moon temple's bowl (s/moon-bowl), in the lab coat, the given pose: shot id `bowl-kimorin-<pose>` */
function bowlKimorin(pose: 'talk' | 'think' | 'shock' | 'joy' | 'smug'): Record<string, Shot> {
  return {
    [`bowl-kimorin-${pose}`]: {
      // client 2026-11-30: the Moon talk holds still (no slow zoom)
      from: C(1.62, 50, 63.5),
      to: C(1.62, 50, 63.5),
      dur: 7,
      reframe: 0.05,
      layers: [
        {
          src: `kimorin-iu-${pose}`,
          x: 50,
          y: 76,
          h: 23,
          tone: 'brightness(0.9) saturate(0.92)',
          key: 'linear-gradient(135deg, rgba(170,195,255,.65) 0%, rgba(120,150,230,.25) 50%, rgba(10,14,40,.45) 100%)',
          rim: 'rgba(190,215,255,.7)',
          reflect: true,
        },
      ],
      cast: ['KIMORIN'],
    },
  };
}

/**
 * The member answering on the Moon (client playtest 2026-11-29: not their look pasted big over whatever was behind):
 * the water-bowl terrace of day 2 (s/moon-bowl) at night, the member's own cut-out look (`@me`, its own proportions)
 * standing on the lapis floor beyond the bowl, under the gate's arch, the moonlight from the upper left as on KIMORIN's solo framing there, a
 * faint reflection on the polished floor; a slow night-time push in with a slight drift, a cool grade, stars and dust.
 * The stage plays it over the picture behind while a voice answer is open (StoryPlayer), and lifts it off when the
 * answer is sent — the picture behind was never touched, so it is exactly as it was.
 */
export const ANSWER_MOON_PLATE = 's/moon-bowl';
export const ANSWER_MOON: Shot = {
  from: C(1.5, 49.5, 62.5),
  to: C(1.64, 50.8, 61.6),
  dur: 22,
  layers: [
    {
      // on the floor between the bowl's far rim and the gate, framed by the arch: high enough on the screen to stand
      // clear above the answer's words and mic
      src: ME_LAYER,
      x: 50,
      y: 58.2,
      h: 18,
      drift: [1.2, -0.6],
      tone: 'brightness(0.92) saturate(0.9)',
      key: 'linear-gradient(135deg, rgba(185,205,255,.7) 0%, rgba(130,160,235,.25) 50%, rgba(10,14,40,.5) 100%)',
      rim: 'rgba(195,218,255,.75)',
      reflect: true,
    },
  ],
  fx: [
    { k: 'stars', n: 34, top: 2, bottom: 30 },
    { k: 'dust', n: 16 },
  ],
  grade: { bg: 'linear-gradient(180deg, rgba(70,95,190,.32) 0%, rgba(40,60,150,.18) 45%, rgba(8,12,40,.42) 100%)', blend: 'multiply' },
};

/**
 * Day 3's morning in the Moon temple's great hall (D04-S002, client 2026-11-29, story M-R362 addendum): the hall where
 * the ダチ and the oshi stroll in the Moon's home (talk/moon/temple-hall.webp, as the still s/moon-hall). OBOLON in his
 * pillar of light at the centre of the floor's star; {neo}'s own back (`@me-back`: their look's back view, else the
 * talk's stand-in back) big and soft in the right foreground, KIMORIN's back in the robe (kimorin-sun-back: the wingless
 * painted back view, 2026-11-30) big and soft on the left, うんちピンポンくん and {bati} small between them. KIMORIN's own lines cut to him
 * alone in the same hall, facing us (OBOLON out of the frame, where the camera is): `d3m-kimorin-<pose>`, his robe
 * cut-out with the sunglasses (kimorin-xs-<pose>, repainted without the wing 2026-11-30;
 * no wing, as on day 2's change, M-R350). Clean cuts (reframe 0.05), the moonlight cool from the upper left.
 */
const D3M_MOON_KEY = 'linear-gradient(135deg, rgba(170,195,255,.7) 0%, rgba(120,150,230,.25) 50%, rgba(8,12,40,.55) 100%)';
const D3M_THREE: Shot = {
  from: C(1.1, 50, 60),
  to: C(1.16, 50, 59),
  dur: 8,
  reframe: 0.05,
  layers: [
    { src: 'obolon', x: 50, y: 63.5, h: 8.5, float: true },
    // M-R386: {inviter} stands beside OBOLON in the morning (no lines)
    { src: '@inviter', x: 66, y: 74, h: 17, tone: 'brightness(0.92)', key: D3M_MOON_KEY, rim: 'rgba(190,215,255,.5)', reflect: true },
    { src: 'unchi-pinpon', x: 51, y: 88.5, h: 7.5, blur: 0.8, tone: 'brightness(0.85) saturate(0.95)', key: D3M_MOON_KEY, rim: 'rgba(190,215,255,.6)', reflect: true },
    { src: '@bati', x: 60.5, y: 89, h: 7, blur: 0.8, tone: 'brightness(0.9)', key: D3M_MOON_KEY, rim: 'rgba(190,215,255,.6)', reflect: true },
    {
      src: 'kimorin-sun-back',
      x: 19,
      y: 128,
      h: 64,
      blur: 4,
      drift: [-2, 0],
      tone: 'brightness(0.72) contrast(1.05) saturate(0.95)',
      key: 'linear-gradient(110deg, rgba(150,180,255,.75) 0%, rgba(120,150,230,.3) 45%, rgba(8,12,40,.6) 100%)',
      rim: 'rgba(190,215,255,.6)',
    },
    {
      src: '@me-back',
      x: 82,
      y: 133,
      h: 74,
      blur: 4,
      drift: [2, 0],
      tone: 'brightness(0.85) contrast(1.05) saturate(0.95)',
      key: 'linear-gradient(250deg, rgba(170,195,255,.75) 0%, rgba(120,150,230,.3) 45%, rgba(8,12,40,.5) 100%)',
      rim: 'rgba(200,220,255,.75)',
    },
  ],
  // his pillar of light stands on the floor's star; dust in the moonlight
  fx: [{ k: 'pillar', x: 50, y: 66, w: 9 }, { k: 'dust', n: 18 }],
  cast: ['OBOLON'],
};
export const D3M_POSES = ['talk', 'think', 'shock', 'smug', 'joy'] as const;
function d3mKimorin(pose: (typeof D3M_POSES)[number]): Record<string, Shot> {
  return {
    [`d3m-kimorin-${pose}`]: {
      from: C(1.55, 50, 66),
      to: C(1.62, 50, 65.5),
      dur: 7,
      reframe: 0.05,
      layers: [{ src: `kimorin-xs-${pose}`, x: 50, y: 84, h: 27, tone: 'brightness(0.92) saturate(0.95)', key: D3M_MOON_KEY, rim: 'rgba(190,215,255,.7)', reflect: true }],
      fx: [{ k: 'dust', n: 14 }],
      cast: ['KIMORIN'],
    },
  };
}

export const SHOTS: Record<string, Shot> = {
  'answer-moon': ANSWER_MOON,
  // day 3's morning in the Moon temple's great hall (D04-S002): the three-shot for OBOLON, KIMORIN's solo for his lines
  'd3m-three': D3M_THREE,
  ...Object.assign({}, ...D3M_POSES.map(d3mKimorin)),
  // A — the gate
  // heading through the open gate toward the Earth temple (playtest 2026-11-28): a steady push past MONBAN; it is cut
  // off by the black of 「待ちなさい。」 before it arrives anywhere
  'gate-go': { from: C(1.0, 50, 52), to: C(1.32, 50, 47), dur: 3.2, cast: ['MONBAN'] },
  'reveal-whip': { from: C(1.0), to: C(1.06, 50, 46), dur: 5, enter: 'whip', fx: [{ k: 'glint', x: 47, y: 37, at: 0.55, size: 7 }], cast: ['KIMORIN'] },
  // the gate exchange as shot / reverse shot (client playtest 2026-11-28, story M-R347): MONBAN over KIMORIN's shoulder —
  // KIMORIN's back big and soft in the foreground, MONBAN before the open gate in focus; a slow push on MONBAN
  // client 2026-11-30: the cut-out shoulder looked roughly cut — KIMORIN's back (goggles over his eyes, as at the gate
  // before 「実は…」) is painted into the picture now (s/d2-gate-near-ots, design/playtest-art-queue.json); MONBAN stands in
  // the gate's opening to the right of him
  'gate-ots-monban': {
    from: C(1.08, 54, 62),
    to: C(1.17, 57, 60),
    dur: 7,
    reframe: 0.9,
    layers: [{ src: 'monban', x: 64, y: 86, h: 34, reflect: true, tone: 'brightness(0.86)', halo: true }],
    cast: ['MONBAN'],
  },
  // …and the reverse: KIMORIN at the gate facing us (painted, his mouth moving with the voice), MONBAN's back big and
  // soft on the left; a slow push on KIMORIN
  'gate-rv-kimorin': {
    from: C(1.05, 58, 46),
    to: C(1.13, 59, 43),
    dur: 7,
    layers: [{ src: 'monban-back', x: -8, y: 135, h: 110, blur: 6, drift: [-2, 0], tone: 'brightness(0.5) contrast(1.05)' }],
    cast: ['KIMORIN'],
  },
  'gate-two': { from: C(1.05, 50, 50), to: C(1.0), dur: 6, cast: ['KIMORIN', 'MONBAN'] },
  'invite-hand': { from: C(1.0), to: C(1.12, 50, 52), dur: 4, cast: ['KIMORIN', 'MONBAN'] },
  'kimorin-turn': { from: C(1.1, 50, 42), to: C(1.0), dur: 0.6, enter: 'settle', cast: ['KIMORIN'] },
  'gate-through': { from: C(1.0, 50, 55), to: C(1.38, 50, 52), dur: 2.4, bloomOut: 1.6 },

  // B — the Earth temple
  // KIMORIN alone in the Earth temple for his lines (client 2026-11-29: not beside OBOLON): the painted solo pictures
  // (s/tk-kimorin, s/tk-kimorin-sky under the opened ceiling; design/playtest-art-queue.json, 2026-11-30), his mouth
  // moving with the voice, a slow push in
  'tk-solo': { from: C(1.04, 50, 46), to: C(1.1, 50, 42), dur: 7, cast: ['KIMORIN'] },
  // 「うわ！なんやこの喋る黒い玉は！」: his jump back (s/tk-kimorin-shock), hit hard and pulled back from
  'tk-shock': { from: C(1.12, 50, 42), to: C(1.02, 50, 46), dur: 0.8, enter: 'settle', cast: ['KIMORIN'] },
  'temple-dark': { from: C(1.0, 50, 55), to: C(1.05, 50, 55), dur: 4, fx: [{ k: 'beam', x: 50, y: 84, w: 8, at: 0.9 }] },
  // the Earth temple exchange as shot / reverse shot (playtest 2026-11-28, story M-R347 addendum): OBOLON over KIMORIN's
  // shoulder — OBOLON (the client's picture, laid over the painted orb in its place) floating in the hall, KIMORIN's back
  // big and soft in the gold-lit foreground; a slow push on OBOLON
  // Client 2026-11-30: (1) OBOLON's corona looked doubled — the hall had its own orb painted in the pillar of light under
  // the client's floating OBOLON, its ring peeking out as he bobbed; (2) KIMORIN's cut-out shoulder read roughly cut. Now
  // one painted plate with no orb and KIMORIN's back in it (s/d2-hall-noorb-kb, design/playtest-art-queue.json; goggles
  // up), the client's OBOLON the only orb, floating in the beam above KIMORIN's ear
  'tr-obolon': {
    from: C(1.1, 52, 52),
    to: C(1.2, 51, 50),
    dur: 7,
    layers: [{ src: 'obolon', x: 50.5, y: 52, h: 10, float: true }],
    cast: ['OBOLON'],
  },
  // the ping-pong press (playtest 2026-11-28): the paw on the button, the ○ on the box on his head, KIMORIN in the Moon
  // temple with the ○ while OBOLON watches — his back (the client's picture, its face hidden), soft in front
  'pp-hand': { from: C(1.0, 50, 50), to: C(1.08, 46, 47), dur: 1.4, enter: 'settle', fx: [{ k: 'glow', x: 38, y: 44, r: 12, color: 'rgba(255,210,130,.75)' }] },
  'pp-head': { from: C(1.14, 52, 46), to: C(1.02, 52, 46), dur: 1.4, enter: 'settle', fx: [{ k: 'glow', x: 52, y: 46, r: 18, color: 'rgba(255,220,150,.7)' }] },
  // 「気になりますか？　これが。」: the button held out, a slow push onto it
  'pp-show': { from: C(1.0, 50, 50), to: C(1.1, 42, 46), dur: 5, fx: [{ k: 'glow', x: 38, y: 44, r: 10, color: 'rgba(255,210,130,.55)' }] },
  // client 2026-12-02: 「気になりますか？　これが。」 — the device held out in both paws, a slow push in on its ○
  'pp-show-coat': { from: C(1.0, 50, 46), to: C(1.12, 50, 43), dur: 5, fx: [{ k: 'glow', x: 50, y: 42, r: 13, color: 'rgba(255,210,130,.5)' }] },
  // the Moon temple's talk at the water bowl (the Bati chat's terrace, s/moon-bowl): OBOLON floating over the bowl, KIMORIN's
  // back big and soft in front (right), a slow push on OBOLON. A clean cut to and from KIMORIN's solo framing on the same
  // plate (bowl-kimorin-*), not a pan
  'bowl-obolon': {
    from: C(1.1, 42, 50),
    to: C(1.1, 42, 50), // client 2026-11-30: no slow zoom on the Moon talk
    dur: 7,
    reframe: 0.05,
    layers: [
      { src: 'obolon', x: 43, y: 56, h: 10, float: true },
      {
        src: 'kb-ots-up', // goggles up, cut model-first (client 2026-11-30)
        x: 86,
        y: 118,
        h: 60,
        flip: true,
        blur: 4.5,
        tone: 'brightness(0.6) contrast(1.05) saturate(0.9)',
        key: 'linear-gradient(120deg, rgba(150,180,255,.7) 0%, rgba(120,150,230,.3) 45%, rgba(8,12,40,.6) 100%)',
        rim: 'rgba(190,215,255,.6)',
      },
    ],
    cast: ['OBOLON'],
  },
  // …and the reverse (client 2026-11-29: KIMORIN's own lines on a solo shot, never beside OBOLON; the whole talk at this
  // one bowl): KIMORIN in the lab coat standing before the bowl, facing us, OBOLON out of the frame (he is where the
  // camera is); the moonlight from the upper left. One framing, his pose per line — until a painted solo plate exists
  ...bowlKimorin('talk'),
  ...bowlKimorin('think'),
  ...bowlKimorin('shock'),
  ...bowlKimorin('joy'),
  ...bowlKimorin('smug'),
  // the painted reverse shot (s/bw-kimorin, design/playtest-art-queue.json 2026-11-30): KIMORIN at the bowl seen from its
  // far side, the temple's arches behind him; OBOLON — where the camera is — his back big and soft in the upper right,
  // over the dark shape left for him in the painting
  'bw-kimorin': {
    from: C(1.02, 44, 46),
    to: C(1.02, 44, 46), // client 2026-11-30: no slow zoom on the Moon talk
    dur: 7,
    layers: [{ src: 'obolon-back', x: 94, y: 62, h: 50, blur: 8, tone: 'brightness(0.8)' }],
    cast: ['KIMORIN'],
  },
  // …in the robe after the look (s/bw-kimorin-robe): he stands further back, so no orb in the frame
  'bw-kimorin-robe': { from: C(1.12, 30, 50), to: C(1.12, 30, 50), dur: 7, cast: ['KIMORIN'] },
  // client 2026-12-02: OBOLON over the bowl, past KIMORIN's back (left) and {neo}'s own back (right), both big and soft in
  // front — after the persona is made, for OBOLON's lines while the two stand together (the day-3 morning's three-shot)
  'bowl-three': {
    from: C(1.08, 50, 52),
    to: C(1.13, 50, 51),
    dur: 8,
    reframe: 0.05,
    layers: [
      { src: 'obolon', x: 50.5, y: 52, h: 10, float: true },
      // high enough that their heads and shoulders show above the dialogue box
      { src: 'kimorin-sun-back', x: 17, y: 108, h: 60, blur: 3.5, drift: [-2, 0], tone: 'brightness(0.85) contrast(1.05)', rim: 'rgba(190,215,255,.6)' },
      { src: '@me-back', x: 83, y: 110, h: 64, blur: 3.5, drift: [2, 0], tone: 'brightness(0.92) contrast(1.05)', rim: 'rgba(200,220,255,.75)' },
    ],
    cast: ['OBOLON'],
  },
  // OBOLON over KIMORIN's robed shoulder (kb-ots-robe: hood, sunglasses' earpiece, no wing) — as bowl-obolon
  'bowl-obolon-robe': {
    from: C(1.1, 42, 50),
    to: C(1.1, 42, 50),
    dur: 7,
    reframe: 0.05,
    layers: [
      { src: 'obolon', x: 43, y: 56, h: 10, float: true },
      {
        src: 'kb-ots-robe',
        x: 86,
        y: 118,
        h: 60,
        flip: true,
        blur: 4.5,
        tone: 'brightness(0.6) contrast(1.05) saturate(0.9)',
        key: 'linear-gradient(120deg, rgba(150,180,255,.7) 0%, rgba(120,150,230,.3) 45%, rgba(8,12,40,.6) 100%)',
        rim: 'rgba(190,215,255,.6)',
      },
    ],
    cast: ['OBOLON'],
  },
  'pp-moon': {
    from: C(1.0, 50, 50),
    to: C(1.08, 50, 44),
    dur: 7,
    layers: [{ src: 'obolon-back', x: 20, y: 126, h: 48, blur: 9, drift: [-3, 0] }],
    fx: [{ k: 'glow', x: 50, y: 32.5, r: 3, color: 'rgba(255,225,160,.8)' }],
    cast: ['KIMORIN', 'OBOLON'],
  },
  // うんちピンポンくん hatches (playtest 2026-11-28): the cracked egg's burst, then him popping out
  'egg-crack': { from: C(1.0, 50, 52), to: C(1.06, 50, 50), dur: 1.4, enter: 'flash' },
  // the eggs come out of the water bowl (s/egg-bowl-stir → -rise → -float): a slow drift in on the bowl
  'egg-bowl': { from: C(1.0, 50, 55), to: C(1.06, 50, 52), dur: 5, fx: [{ k: 'dust', n: 14 }] },
  // 「こ、、、これが、、私の、、相方？」: KIMORIN crying, holding うんちピンポンくん (s/kimorin-holds-pinpon), a slow push on the two
  // the bed in the Moon temple (s/d2-moon-bed-nowing): KIMORIN asleep with うんちピンポンくん — his sleep talk stays on it
  'moon-bed': { from: C(1.0, 50, 50), to: C(1.06, 46, 48), dur: 8, cast: ['KIMORIN', 'うんちピンポンくん'] },
  'holds-pinpon': { from: C(1.0, 45, 45), to: C(1.08, 40, 42), dur: 6, cast: ['KIMORIN', 'うんちピンポンくん'] },
  'hatch-pinpon': { from: C(1.1, 50, 46), to: C(1.0, 50, 44), dur: 3.4, enter: 'flash', fx: [{ k: 'glow', x: 50, y: 36, r: 20, color: 'rgba(255,214,140,.6)' }, { k: 'dust', n: 22 }], cast: ['うんちピンポンくん'] },
  'temple-sky': { from: C(1.24, 50, 72), to: C(1.0, 50, 45), dur: 6.5, fx: [{ k: 'stars', n: 40, top: 0, bottom: 45 }] },
  // client 2026-12-03: day 3, 〔ロケットに乗る〕 → the three walk to the Saturn rocket on the Moon, seen from behind ({neo}, the
  // inviter, KIMORIN at the right) over the painted plate of the surface and the rocket alone (s/moon-rocket-walk); footsteps;
  // about 3 s, then black and the rocket MV. Their backs: their own (lib/talk/ownBack.ts), KIMORIN's robe from behind
  'rocket-walk': {
    from: C(1.0, 50, 56),
    to: C(1.05, 52, 52),
    dur: 4,
    layers: [
      { src: '@me-back', x: 27, y: 104, h: 40, anim: 'walk-away', animDur: 4.2, tone: 'brightness(0.95) contrast(1.05)', rim: 'rgba(190,215,255,.7)' },
      { src: '@inviter-back', x: 51, y: 102, h: 38, anim: 'walk-away', animDur: 4.4, tone: 'brightness(0.95) contrast(1.05)', rim: 'rgba(190,215,255,.7)' },
      { src: 'kimorin-sun-back', x: 76, y: 104, h: 41, anim: 'walk-away', animDur: 4.1, tone: 'brightness(0.92) contrast(1.05)', rim: 'rgba(190,215,255,.7)' },
    ],
    cast: [],
  },
  'leave-gate': {
    from: C(1.0, 50, 55),
    to: C(1.04, 50, 50),
    dur: 6,
    layers: [{ src: 'kb-walk', x: 50, y: 98, h: 46, anim: 'walk-away', animDur: 3.2, tone: 'contrast(1.05) sepia(0.3) saturate(1.2)', rim: 'rgba(255,214,150,.8)' }],
    fx: [{ k: 'streak', x: 50, y: 73, x2: 55, y2: 2, at: 3.0, dur: 1.1 }],
    cast: ['KIMORIN'],
  },
  'back-gate': { from: C(1.04, 50, 50), to: C(1.04, 50, 50), dur: 1, fx: [{ k: 'streak', x: 47, y: 6, x2: 50, y2: 55, at: 0.2, dur: 0.7, grow: true }] },
  'wall-push': { from: C(1.0, 50, 50), to: C(1.08, 50, 46), dur: 2.2 },
  'wall-open': {
    from: C(1.08, 50, 46),
    to: C(1.12, 50, 46),
    dur: 3,
    layers: [{ src: 'obolon', x: 50.1, y: 62.5, h: 11.3, float: true }],
    fx: [{ k: 'spill', x: 50, y: 52, at: 0.2 }, { k: 'dust', n: 26 }],
    cast: ['OBOLON'],
  },
  'wall-through': { from: C(1.12, 50, 46), to: C(1.55, 50, 44), dur: 2.4, bloomOut: 1.7, layers: [{ src: 'obolon', x: 50.1, y: 62.5, h: 11.3, float: true }] },

  // C — the rocket plaza
  'plaza-wide': {
    from: C(1.35, 50, 80),
    to: C(1.0, 50, 50),
    dur: 5.5,
    enter: 'bloom',
    layers: [OBOLON_FAR, MONBAN_FAR, KIMORIN_BACK],
    // no light running up the rocket and no glowing ring on it (client 2026-11-29: it looked cheap); the dust stays
    fx: [{ k: 'dust', n: 30 }],
    cast: ['KIMORIN', 'OBOLON', 'MONBAN'],
  },
  'plaza-low': {
    from: C(1.25, 50, 78),
    to: C(1.0, 50, 50),
    dur: 5,
    // (no light running up the rocket: client 2026-11-29)
    cast: ['OBOLON'],
  },
  'ots-monban': {
    from: C(1.06, 60, 52),
    to: C(1.14, 64, 52),
    dur: 7,
    reframe: 0.9,
    layers: OTS(),
    fx: [{ k: 'dust', n: 18 }],
    cast: ['OBOLON', 'MONBAN'],
  },
  'ots-obolon': {
    from: C(1.08, 54, 42),
    to: C(1.18, 55, 40),
    dur: 7,
    reframe: 0.9,
    layers: OTS(),
    fx: [{ k: 'dust', n: 18 }],
    cast: ['OBOLON', 'MONBAN'],
  },
  'ots-vanish': {
    from: C(1.18, 55, 40),
    to: C(1.12, 57, 45),
    dur: 3,
    reframe: 0.6,
    layers: OTS('vanish'),
    fx: [{ k: 'dust', n: 30 }],
    cast: ['OBOLON', 'MONBAN'],
  },
  // after OBOLON has gone to the Moon: MONBAN alone over KIMORIN's shoulder (his send-off, client 2026-11-29)
  'ots-monban-alone': {
    from: C(1.08, 62, 52),
    to: C(1.16, 65, 52),
    dur: 7,
    reframe: 0.9,
    layers: OTS().filter((l) => l.src !== 'obolon'),
    fx: [{ k: 'dust', n: 18 }],
    cast: ['MONBAN'],
  },
  // うんちピンポンくん big on the screen for KIMORIN's 「やっと、会えましたね。」 (client 2026-11-29): at the water bowl, a slow
  // push in on him
  'pinpon-big': {
    from: C(1.0, 50, 52),
    to: C(1.08, 50, 50),
    dur: 6,
    layers: [{ src: 'unchi-pinpon-x-joy', x: 50, y: 90, h: 50, rim: 'rgba(255,230,180,0.8)', key: 'linear-gradient(200deg, rgba(255,236,190,0.5), transparent 60%)', reflect: true }],
    fx: [{ k: 'dust', n: 22 }],
    cast: ['うんちピンポンくん'],
  },
  reverse: { from: C(1.04, 50, 50), to: C(1.0, 50, 50), dur: 6 },
  'gem-monban': { from: C(1.0, 50, 60), to: C(1.1, 50, 62), dur: 6, fx: [{ k: 'glow', x: 50, y: 62, r: 16 }, { k: 'dust', n: 20 }], cast: ['MONBAN'] },
  'gem-kimorin': { from: C(1.08, 50, 55), to: C(1.0, 50, 52), dur: 1.2, enter: 'settle', fx: [{ k: 'glow', x: 50, y: 66, r: 14 }], cast: ['KIMORIN'] },
  'plaza-after': {
    from: C(1.0, 50, 50),
    to: C(1.08, 50, 52),
    dur: 7,
    layers: [MONBAN_FAR, KIMORIN_BACK],
    // no light running up the rocket and no glowing ring on it (client 2026-11-29: it looked cheap); the dust stays
    fx: [{ k: 'dust', n: 30 }],
    cast: ['KIMORIN', 'MONBAN'],
  },
};
