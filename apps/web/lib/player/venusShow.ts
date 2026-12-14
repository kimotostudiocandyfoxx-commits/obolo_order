/**
 * Venus's ショー (client 2026-12-07): two ways to enjoy everyone's radio shows above the sunset clouds, built only from
 * what each member already has (their Venus figure, their member colour, their shows, your own back view) and shared art
 * (the sunset skies, the retro radio, the cloud sea, the cloud boards, waves and floating islands — public/planets/venus-show).
 * The shows are long talks, so both only play digests (lib/player/venusDigest: ~10 s, lively, from a sentence's start);
 * a tap opens the whole show in its maker's radio station, ON AIR.
 *
 *  - ダイヤルを回す (watch): a gorgeous retro radio floats over the clouds; its big glowing dial turns by itself, the needle
 *    sweeping from station to station through static, each station one maker's digest with their figure on the radio's
 *    screen, a station card and pop-in words. Drag the dial to tune by hand.
 *  - 雲のサーフィン (play): you surf a cloud board over a sunset cloud sea; glowing sound-wave ribbons roll in, each
 *    carrying a station — ride through its bubble to catch it (its digest with the cut-in). Steering CARVES (a surfer's
 *    heading, not a direct slide — Venus's own feel; the others fly on two axes); a tap on the beat is a trick.
 *
 * Everything here is pure (tested in venusShow.test.ts); the screen is components/player/VenusShow.tsx.
 */
import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from '@/lib/planetTemplate/people';
import { brushPhrases } from '@/lib/talk/brushType';

export type VenusShowMode = 'dial' | 'surf';

export const VENUS_SHOW_MODES: readonly { id: VenusShowMode; label: string; sub: string; blurb: string }[] = [
  { id: 'dial', label: 'ダイヤルを回す', sub: '見て楽しむ', blurb: '雲の上のラジオが、ひとりでに局をめぐる。みんなの番組の聴きどころを、つぎつぎに' },
  { id: 'surf', label: '雲のサーフィン', sub: '動かして遊ぶ', blurb: '雲のボードで夕焼けの海をすべろう。光る音の波をつかまえると、その番組が流れる' },
];

export const VENUS_SHOW_DIR = '/planets/venus-show';
const P = (n: string) => `${VENUS_SHOW_DIR}/${n}.webp`;
export const VENUS_SHOW_PIC = {
  dialSky: P('dial-sky'),
  dialSkyWide: P('dial-sky-wide'),
  radio: P('radio'),
  cloudFront: P('cloud-front'),
  cloudMid: P('cloud-mid'),
  surfSky: P('surf-sky'),
  surfSkyWide: P('surf-sky-wide'),
  /** quality pass 2026-12-08: the home's own sunset surfboard, from behind (it was a cloud blob); the old board stays the fallback */
  board: P('board-back'),
  boardOld: P('board'),
  /** things to steer toward, seen from far away: a radio tower and a balloon speaker under each station's bubble */
  beacons: [P('beacon-a'), P('beacon-b')],
  puffs: ['a', 'b', 'c'].map((k) => P(`puff-${k}`)),
  waves: ['a', 'b'].map((k) => P(`wave-${k}`)),
  isles: [P('isle-a'), P('isle-b'), P('balloon')],
  cardDial: P('card-dial'),
  cardSurf: P('card-surf'),
} as const;

/**
 * where the radio picture's screen and dial window are (fractions of the picture): the screen as left, top, width,
 * height; the dial as its centre x, centre y and radius (of the picture's width) — measured from the magenta screen and the
 * green dial when the picture was exported (scripts/show-modes/venus-show-export.py writes venus-show/radio.json)
 */
export interface RadioBox {
  screen: readonly [number, number, number, number];
  dial: readonly [number, number, number];
  /** the picture's own width / height */
  aspect: number;
}
export const RADIO_BOX: RadioBox = { screen: [0.1921, 0.2277, 0.6134, 0.3356], dial: [0.4988, 0.7289, 0.1543], aspect: 0.6804 };

/** a show (any Venus work: its sound plays, else its picture stays up silent for the digest's length) */
export interface Station {
  person: HomePerson;
  work: HomeWork;
  /** where it is on the dial (MHz) */
  freq: number;
}

/** the lowest and highest frequency on the dial (Japan's FM band) */
export const FM_LO = 76;
export const FM_HI = 108;

/** station `i` of `n`, spread evenly over the band (a margin at both ends), rounded to 0.1 MHz */
export function freqOf(i: number, n: number): number {
  if (n <= 1) return 87.6;
  const lo = FM_LO + 2;
  const hi = FM_HI - 2;
  return Math.round((lo + ((hi - lo) * i) / (n - 1)) * 10) / 10;
}

/** each person's shows (newest first, up to `per` each), interleaved person by person in the home's order, at most `max` */
export function showStations(people: readonly HomePerson[], per = 1, max = 16): Station[] {
  const lists: Omit<Station, 'freq'>[][] = [];
  const seen = new Set<string>();
  for (const p of people) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const ws = p.works.slice(0, per);
    if (ws.length) lists.push(ws.map((work) => ({ person: p, work })));
  }
  const out: Omit<Station, 'freq'>[] = [];
  for (let r = 0; r < per; r++) for (const l of lists) if (l[r] && out.length < max) out.push(l[r]);
  return out.map((s, i) => ({ ...s, freq: freqOf(i, out.length) }));
}

/** the next / previous index (wraps) */
export const stepOf = (i: number, d: number, n: number) => (n <= 0 ? 0 : (((i + d) % n) + n) % n);

/** a stable 0..1 from an integer */
export function hash01(i: number): number {
  let x = (i | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// ── ダイヤルを回す ─────────────────────────────────────────────────────────────────────────────────────────────────

/** the needle's sweep on the round dial: −SWEEP … +SWEEP radians from straight up across the band */
export const DIAL_SWEEP = (Math.PI * 2) / 3;

/** the needle's angle (radians from straight up, clockwise) for a frequency */
export const angleOf = (freq: number) => -DIAL_SWEEP + ((Math.max(FM_LO, Math.min(FM_HI, freq)) - FM_LO) / (FM_HI - FM_LO)) * DIAL_SWEEP * 2;

/** the frequency under a needle angle */
export const freqAtAngle = (a: number) => FM_LO + ((Math.max(-DIAL_SWEEP, Math.min(DIAL_SWEEP, a)) + DIAL_SWEEP) / (DIAL_SWEEP * 2)) * (FM_HI - FM_LO);

/** how long the needle takes from one station to the next, and how long it rests on each (seconds) */
export const DIAL = { sweep: 1.7, dwell: 10, catch: 0.55 } as const;

/** how clearly a station is heard at `freq` (1 tuned exactly … 0 beyond ±DIAL.catch MHz) — the rest is static */
export function signalOf(freq: number, station: number): number {
  const d = Math.abs(freq - station);
  if (d >= DIAL.catch) return 0;
  const k = 1 - d / DIAL.catch;
  return k * k * (3 - 2 * k);
}

/** the station nearest a frequency (its index), −1 when there are none */
export function nearestStation(freq: number, freqs: readonly number[]): number {
  let best = -1;
  let bd = Infinity;
  freqs.forEach((f, i) => {
    const d = Math.abs(f - freq);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** the needle on its way between two stations: an ease with a little wobble as it settles (k 0 … 1) */
export function sweepAt(from: number, to: number, k: number): number {
  const c = Math.max(0, Math.min(1, k));
  const e = c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
  // overshoot a touch past the station and settle back (a real dial's spring)
  const wob = c > 0.7 ? Math.sin((c - 0.7) * Math.PI * 3.3) * (1 - c) * 0.9 : 0;
  return from + (to - from) * e + Math.sign(to - from) * wob * Math.min(1.2, Math.abs(to - from) * 0.08);
}

/** a drag on the dial: the angle of the pointer around the dial's centre (radians from straight up, clockwise) */
export const pointerAngle = (px: number, py: number, cx: number, cy: number) => Math.atan2(px - cx, -(py - cy));

/** the words of a show popped in one at a time: its text split into short phrases (else its title) */
export function popWords(text: string | null | undefined, title: string, max = 6): string[] {
  // stage 2 polish (client 2026-12-14: 文が途中で切れない): a long sentence is no longer cut at 13 letters with 「…」 — it is
  // split into whole phrases (文節, BudouX) of at most ~14 letters, so every word that pops is a whole word
  const parts = (text ?? '')
    .split(/[\n。！？!?、,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1)
    .flatMap((s) => (s.length > 14 ? chunkPhrases(s, 14) : [s]));
  const out = parts.length ? parts : title ? [title] : [];
  return out.slice(0, max);
}

/** a sentence cut into runs of whole phrases, each at most `max` letters (a single longer phrase stays whole) */
export function chunkPhrases(s: string, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const ph of brushPhrases(s)) {
    if (cur && [...cur].length + [...ph].length > max) {
      out.push(cur.trim());
      cur = '';
    }
    cur += ph;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// ── 雲のサーフィン ─────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The cloud sea's world: x across (−1 … +1 where you may surf), z ahead. The camera rides behind and above the board,
 * the horizon fixed where the painted sea meets the sky.
 */
export const SURF = {
  /** gliding speed (world units a second) */
  speed: 7.5,
  /** the camera's height above the sea and how far behind the board it is */
  camH: 1.25,
  camBack: 2.2,
  /** the focal length as a share of the screen's shorter side */
  focal: 0.95,
  /** how far ahead things are drawn */
  far: 54,
  /** where the horizon is (share of the screen's height): the painted sea's horizon */
  horizon: 0.41,
  /** the carve: the steepest heading (radians), how fast the heading follows the steer (1/s), across-speed at full carve */
  maxHeading: 0.85,
  turn: 3.4,
  /** a sound-wave ribbon every this much z; how near its bubble you must pass to catch it */
  ribbonGap: 30,
  catchW: 0.36,
  /** a station's beacon (radio tower / balloon speaker) is seen this much further than `far` — something to steer toward */
  beaconBeyond: 46,
  /** a cloud puff every this much z on each side */
  puffGap: 4.2,
} as const;

export interface Surfer {
  x: number;
  /** heading (radians: + to the right) */
  h: number;
  z: number;
}

/**
 * a step of the board: the steer (−1 … 1) sets the heading it carves towards (it turns smoothly, like a surfer leaning),
 * the heading carries it across; the edges of the sea turn it back gently
 */
export function stepSurfer(s: Surfer, steer: number, dt: number, speed: number = SURF.speed): Surfer {
  const want = Math.max(-1, Math.min(1, steer)) * SURF.maxHeading;
  let h = s.h + (want - s.h) * (1 - Math.exp(-SURF.turn * dt));
  let x = s.x + Math.sin(h) * speed * 0.32 * dt;
  if (x > 1) {
    x = 1;
    h = Math.min(h, -0.05);
  } else if (x < -1) {
    x = -1;
    h = Math.max(h, 0.05);
  }
  return { x, h, z: s.z + Math.cos(h) * speed * dt };
}

/** drag steering: where the finger is across the screen, −1 (left edge) … +1 (right edge), a dead middle */
export function dragSteer(px: number, W: number): number {
  const v = Math.max(-1, Math.min(1, ((px / Math.max(1, W)) * 2 - 1) * 1.35));
  return Math.abs(v) < 0.07 ? 0 : v;
}

/** how wide one world unit across is drawn: wider on a wide screen */
export const surfXScale = (W: number, H: number) => 0.85 + 0.4 * Math.max(0, Math.min(1, (W / H - 0.5) / 0.8));

/** world → screen: the point (x, height y above the sea) at depth dz ahead of the camera; null behind it */
export function surfProject(x: number, y: number, dz: number, camX: number, W: number, H: number): { sx: number; sy: number; s: number } | null {
  if (dz <= 0.05) return null;
  const f = Math.min(W, H) * SURF.focal;
  const s = f / dz;
  return { sx: W / 2 + (x - camX) * s * surfXScale(W, H), sy: H * SURF.horizon + (SURF.camH - y) * s, s };
}

export interface Ribbon {
  /** its number (z = n × ribbonGap) */
  n: number;
  z: number;
  /** the bubble carrying the station: where across */
  x: number;
  /** which station */
  station: number;
}

/** the ribbons in [z0, z1): one every ribbonGap, the bubble's place across stable, the stations in turn */
export function ribbonsIn(z0: number, z1: number, stations: number): Ribbon[] {
  if (stations <= 0) return [];
  const out: Ribbon[] = [];
  const g = SURF.ribbonGap;
  for (let n = Math.max(1, Math.ceil(z0 / g)); n * g < z1; n++) out.push({ n, z: n * g, x: (hash01(n * 19 + 7) - 0.5) * 1.5, station: (n - 1) % stations });
  return out;
}

/** did the board pass through this ribbon's bubble (near enough across as it crossed the ribbon's z)? */
export const caught = (prevZ: number, s: Surfer, r: Ribbon) => prevZ < r.z && s.z >= r.z && Math.abs(s.x - r.x) <= SURF.catchW;

/** the ribbon coming up (the nearest ahead within `reach`), else null */
export const ribbonAhead = (z: number, stations: number, reach: number = SURF.far) => ribbonsIn(z, z + reach, stations)[0] ?? null;

export interface PuffSlot {
  side: -1 | 1;
  z: number;
  /** which puff picture */
  pic: number;
  /** how far out beyond the surfable sea (world x beyond 1) and its size */
  out: number;
  size: number;
}

/** the cloud puffs along both sides in [z0, z1), stable for each slot */
export function puffsIn(z0: number, z1: number, kinds = 3): PuffSlot[] {
  const out: PuffSlot[] = [];
  const g = SURF.puffGap;
  for (let i = Math.floor(z0 / g); i * g < z1; i++) {
    for (const side of [-1, 1] as const) {
      const r = hash01(i * 2 + (side > 0 ? 1 : 0) + 101);
      const z = i * g + (side > 0 ? g / 2 : 0) + r * 1.2;
      if (z < z0 || z >= z1) continue;
      out.push({ side, z, pic: Math.floor(r * kinds) % kinds, out: 0.6 + hash01(i * 11 + side) * 2.2, size: 1.1 + hash01(i * 5 + side * 7) * 1.4 });
    }
  }
  return out;
}

/** how close `t` (seconds on the beat's clock from t0) is to a beat: 1 on it … 0 halfway between */
export function onBeat(t: number, t0: number, bpm: number): number {
  const beat = 60 / Math.max(40, bpm);
  const ph = (((t - t0) / beat) % 1 + 1) % 1;
  return 1 - Math.min(ph, 1 - ph) * 2;
}

/** a trick lands well when it is this close to a beat (share of a beat: ±0.12 s at 128 bpm) */
export const TRICK_ON_BEAT = 0.74;
