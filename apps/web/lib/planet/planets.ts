/**
 * PlanetKit core: every planet as DATA (design/DECISIONS-LATEST.md §1, the owner's table 2026-12-19). The Jupiter meadow is the template;
 * the scenes (meadow, sky, islands, My Tree room, oshi gallery, Showtime) read the current planet's config (lib/planet/current.ts) instead
 * of saying 'jupiter'. Adding a planet = adding an entry here (+ its art later). Pure data, no DOM.
 *
 * Until a planet has its own world art (phase 4/5 of the all-planets plan), it borrows Jupiter's assets with a clear placeholder look:
 * its own frame theme (components/frame/themes.ts, drawn placeholder rings), its own Bati / member form, a ground and sky-disc tint, and
 * its names from the table.
 */
export const PLANET_IDS = ['jupiter', 'saturn', 'mercury', 'venus', 'pluto', 'mars', 'uranus', 'neptune'] as const;
export type PlanetId = (typeof PLANET_IDS)[number];

/** what a planet's works are (Uranus = 3D data: supersedes 'goods' in packages/shared KIND_HOME_PLANET, owner 2026-12-19) */
export type WorkKind = 'art' | 'voice' | 'song' | 'radio' | 'book' | 'video' | 'model3d' | 'game';

/** the Bati / member form of components/lab/planetmini/scene.ts (createPlanetMini `planet`; the Moon is 'none') */
export type RiderForm = 'jupiter' | 'saturn' | 'mercury' | 'venus' | 'pluto' | 'mars' | 'uranus' | 'neptune' | 'none';
/**
 * the SIMPLIFIED Bati the plaza's friends ride (lib/trip3d/friendKits.ts FRIEND_FORMS; pipeline: design/spec/planet-characters.md):
 * 'winged' = Jupiter's round winged Bati, 'jelly' = Mercury's jellyfish. A planet without its own simplified kit yet borrows 'winged'.
 */
export const FRIEND_KITS = ['winged', 'jelly'] as const;
export type FriendKitId = (typeof FRIEND_KITS)[number];

export type WorldLook = {
  /** the painted ground tiles (meadow-tex set dir, with a trailing slash); placeholder planets borrow Jupiter's */
  groundTexDir: string;
  /** multiplied onto the ground and grass colour (null = as painted). Placeholder planets get their own tint */
  groundTint: string | null;
  /** multiplied onto the painted planet disc in the sky (null = as painted) */
  discTint: string | null;
  /** the old gallery background inside the home object (?interior=old) */
  galleryBg: string;
  /** true while the planet still borrows Jupiter's world art */
  placeholder: boolean;
  /** the oshi-○○ entrance painted at each oshi tree's base (components/meadow/oshiDoor.ts DOOR_PAINTERS); missing = 'wood' */
  door?: 'wood' | 'shell';
  /** the plaza's dressing: 'meadow' (Jupiter's grass, trees, tufts) or 'reef' (Mercury: sea ground, the conch My Island and 8 shell oshi
   * islands, components/planet/reef). Missing = 'meadow' */
  style?: 'meadow' | 'reef';
  /** the movement effect behind whoever moves: 'brush' (Jupiter's painted dab trail) or 'sea' (Mercury's foam wake on the water,
   * components/planet/reef/seaWake.ts). Missing = 'brush' */
  wake?: 'brush' | 'sea';
  /** false = this planet has no exploration scene yet: no gate, no flying off the rim (the plaza is the whole world for now).
   * Missing = true (Jupiter's sky) */
  explore?: boolean;
  /** the exploration scene's look and island pool (design/spec/sea-explore.md): 'clouds' = Jupiter's sky over a cloud sea; 'sea' =
   * Mercury's glide over the open sea with sand islets, shells and sails. `islands` = the identity ids of lib/sky/islands.ts.
   * Missing = Jupiter's (clouds, its 4 categories) */
  sky?: { style: 'clouds' | 'sea'; islands: string[] };
};

export type PlanetConfig = {
  id: PlanetId;
  /** 木星 */
  nameJa: string;
  /** Jupiter */
  nameEn: string;
  kind: WorkKind;
  /** 絵 */
  kindJa: string;
  /** the make tool: アート魔法 */
  magic: string;
  /** the My-○○ at the centre (working names, decided later) and the oshi-○○ round it */
  home: { name: string; oshiName: string };
  /** the winged frame theme id (components/frame/themes.ts THEMES; a missing one falls back to Jupiter's) */
  theme: string;
  /** the brush UI palette (lib/brush/palette BrushPlanet) */
  ui: PlanetId;
  /** form = the hero's full Bati / member (createPlanetMini); friendKit = the simplified low-poly kit the friends ride in the plaza */
  rider: { form: RiderForm; friendKit: FriendKitId; /** keep the hero's Bati mesh as built in the plaza (no runtime simplify: it cracks the painted uv seams) */ heroKeep?: boolean };
  world: WorldLook;
  /** Showtime seats (optional; components/showtime/seat.ts seatThemeOf): the seat design and a tint; none = the template's cloud seat, tinted like the world on a placeholder planet */
  seat?: { design: 'cloud' | 'shell'; tint: string | null };
  /**
   * Showtime's look on this planet (optional; lib/showtime/theme.ts showtimeThemeOf): the blurred background behind the posts, the sofa /
   * seat design, and a tint. Left out: the reef planets get the reef + shell seats, every other planet the meadow + cloud seats. The rider
   * always comes from `rider` (form for the rich rig, friendKit for the light kit) and the frames / type from `theme`.
   */
  showtime?: { background?: 'meadow' | 'reef'; seat?: 'cloud' | 'shell'; tint?: string | null };
  /** the counts of the template (owner 2026-12-19): 88 works inside the My-○○, 8 oshi-○○, 88 inside each oshi-○○, 88 h outside */
  caps: { display: 88; oshi: 8; perOshi: 88; freshHours: 88 };
  /** the planet's own 8 oshi words (one list for the sails / fans, the oshi rooms, seat Showtime): missing = the shared categories
   * (Jupiter). Placeholders until the owner names them (R-BASE-06) */
  oshiWords?: readonly string[];
  /** how a song (or other timed work) is sampled where it is only collected (owner 12/19): the tap card plays an automatic `tapSec`
   * sample, a work for sale a `saleSec` teaser; the full playback is only in the places of `fullIn`. Read by the song player (later).
   * Missing = the planet's works are pictures (Jupiter) */
  sample?: SongSample;
  /** how many friends fly in the plaza at once (a rotating stream: a collected one leaves, a new one comes): round My-○○ and round each
   * oshi-○○. Missing = PLAZA_CROWD. Lab ?crowd=home,perOshi (the old crowd was 6,3) */
  crowd?: { home: number; perOshi: number };
  /** the friends' draw radius round the player (missing = PLAZA_FRIEND_R) */
  friendRadius?: number;
  /**
   * the My-○○ grows with the works displayed inside it (owner 2026-12-19): stage 0 = nothing yet (a sprout / seed), then one stage per
   * threshold reached (8 stages, the last at the 88 cap). Every planet uses the same counting; each planet draws its own stage art
   * (Jupiter: components/meadow/myTreeGrowth.ts; Mercury's shell house + islet, Pluto's shelves ... later).
   */
  growth: GrowthConfig;
};
export type GrowthConfig = { stages: 8; /** works displayed inside -> the stage reached (ascending, the last = the display cap) */ thresholds: readonly number[] };
/** the owner's thresholds (2026-12-19): 1, 3, 6, 11, 20, 33, 55, 88 works */
export const GROWTH_THRESHOLDS = [1, 3, 6, 11, 20, 33, 55, 88] as const;
/** the plaza crowd: 6 round the My-○○ + 3 per oshi-○○ (owner 12/19: keep 3 round each oshi, cut by distance instead) */
export const PLAZA_CROWD = { home: 6, perOshi: 3 } as const;
/** friends are drawn only within this radius round the player (owner 12/19: far ones are simply not drawn; they rise in with a brush
 * motion as you come near and sink away as you leave); hysteresis 3 units. Lab ?frad= (0 = everyone, the old plaza) */
export const PLAZA_FRIEND_R = 18;
export type SongSample = { tapSec: number; saleSec: number; fullIn: readonly ('room' | 'oshiRoom' | 'moon' | 'showtime')[] };
/** the owner's lengths (2026-12-19): tap card 3 s, for-sale teaser 5 s; the whole song only in the rooms, on the Moon and in Showtime */
export const SONG_SAMPLE: SongSample = { tapSec: 3, saleSec: 5, fullIn: ['room', 'oshiRoom', 'moon', 'showtime'] };
const GROWTH: GrowthConfig = { stages: 8, thresholds: GROWTH_THRESHOLDS };

const JUPITER_TEX = '/lab/trip-jupiter/meadow-tex/';
const JUPITER_GALLERY = '/lab/trip-jupiter/gallery/interior.webp';
const CAPS = { display: 88, oshi: 8, perOshi: 88, freshHours: 88 } as const;
/** a planet still on Jupiter's world art: its own tints */
const borrowed = (ground: string, disc: string): WorldLook => ({ groundTexDir: JUPITER_TEX, groundTint: ground, discTint: disc, galleryBg: JUPITER_GALLERY, placeholder: true });

export const PLANETS: Record<PlanetId, PlanetConfig> = {
  jupiter: {
    id: 'jupiter', nameJa: '木星', nameEn: 'Jupiter', kind: 'art', kindJa: '絵', magic: 'アート魔法',
    home: { name: 'マイツリー', oshiName: '推しツリー' }, theme: 'jupiter', ui: 'jupiter', rider: { form: 'jupiter', friendKit: 'winged' },
    // the meadow's trees and their ink cost more than the reef: the friends' draw radius a little shorter (the plaza under 65k)
    friendRadius: 16,
    world: { groundTexDir: JUPITER_TEX, groundTint: null, discTint: null, galleryBg: JUPITER_GALLERY, placeholder: false }, caps: CAPS, growth: GROWTH,
  },
  saturn: {
    id: 'saturn', nameJa: '土星', nameEn: 'Saturn', kind: 'voice', kindJa: '声', magic: 'ボイス魔法',
    home: { name: 'マイレコード', oshiName: '推しレコード' }, theme: 'saturn', ui: 'saturn', rider: { form: 'saturn', friendKit: 'winged' },
    world: borrowed('#f1dcae', '#f0d9a0'), caps: CAPS, growth: GROWTH,
  },
  mercury: {
    id: 'mercury', nameJa: '水星', nameEn: 'Mercury', kind: 'song', kindJa: '曲', magic: 'ソング魔法',
    home: { name: 'マイアイランド', oshiName: '推しアイランド' }, theme: 'mercury', ui: 'mercury', rider: { form: 'mercury', friendKit: 'jelly', heroKeep: true },
    sample: SONG_SAMPLE,
    oshiWords: ['弾き語り', 'アニソン', '邦ロック', 'ボカロ', 'ジャズ', 'K-POP', '歌い手', 'クラシック'],
    // R-PLANET-04: the pastel reef (sea ground tile, conch My Island, 8 shell oshi islands); rooms still borrow Jupiter's gallery
    world: { groundTexDir: '/lab/planet/mercury/tex/', groundTint: null, discTint: '#bfe6ff', galleryBg: JUPITER_GALLERY, placeholder: false, style: 'reef', wake: 'sea', explore: false, sky: { style: 'sea', islands: ['vocaloid', 'jrock', 'anison', 'hikigatari'] } }, caps: CAPS, growth: GROWTH,
    // Showtime: the blurred sea and reef behind the posts, a shell sofa / shell seats (components/showtime/shellSeat.ts)
    showtime: { background: 'reef', seat: 'shell' },
  },
  venus: {
    id: 'venus', nameJa: '金星', nameEn: 'Venus', kind: 'radio', kindJa: 'ラジオ', magic: 'ラジオ魔法',
    home: { name: 'マイホール', oshiName: '推しホール' }, theme: 'venus', ui: 'venus', rider: { form: 'venus', friendKit: 'winged' },
    world: borrowed('#f6d2c8', '#ffd9b0'), caps: CAPS, growth: GROWTH,
  },
  pluto: {
    id: 'pluto', nameJa: '冥王星', nameEn: 'Pluto', kind: 'book', kindJa: '本', magic: 'ブック魔法',
    home: { name: 'マイ図書館', oshiName: '推し図書館' }, theme: 'pluto', ui: 'pluto', rider: { form: 'pluto', friendKit: 'winged' },
    world: borrowed('#d9d2ec', '#e0d6f2'), caps: CAPS, growth: GROWTH,
  },
  mars: {
    id: 'mars', nameJa: '火星', nameEn: 'Mars', kind: 'video', kindJa: '映像', magic: 'ムービー魔法',
    home: { name: 'マイシアター', oshiName: '推しシアター' }, theme: 'mars', ui: 'mars', rider: { form: 'mars', friendKit: 'winged' },
    world: borrowed('#f0c2a2', '#ffb89a'), caps: CAPS, growth: GROWTH,
  },
  uranus: {
    id: 'uranus', nameJa: '天王星', nameEn: 'Uranus', kind: 'model3d', kindJa: '3Dデータ', magic: 'クラフト魔法',
    home: { name: 'マイアトリエ', oshiName: '推しアトリエ' }, theme: 'uranus', ui: 'uranus', rider: { form: 'uranus', friendKit: 'winged' },
    world: borrowed('#bfeadf', '#b9f0ec'), caps: CAPS, growth: GROWTH,
  },
  neptune: {
    id: 'neptune', nameJa: '海王星', nameEn: 'Neptune', kind: 'game', kindJa: 'ゲーム', magic: 'ゲーム魔法',
    home: { name: 'マイシェル', oshiName: '推しシェル' }, theme: 'neptune', ui: 'neptune', rider: { form: 'neptune', friendKit: 'winged' },
    world: borrowed('#b8cdf0', '#a9c4ff'), caps: CAPS, growth: GROWTH,
  },
};

export const isPlanetId = (s: unknown): s is PlanetId => typeof s === 'string' && (PLANET_IDS as readonly string[]).includes(s);
/** a planet's config; anything unknown is Jupiter (the template) */
export const planetOf = (id?: string | null): PlanetConfig => (isPlanetId(id) ? PLANETS[id] : PLANETS.jupiter);
/** the My-○○'s growth stage for this many works displayed inside: 0 (none yet) .. 8 (the 88 cap) */
export const growthStage = (planetId: string | null | undefined, worksCount: number): number => {
  const g = planetOf(planetId).growth;
  return Math.min(g.stages, g.thresholds.filter((t) => worksCount >= t).length);
};
