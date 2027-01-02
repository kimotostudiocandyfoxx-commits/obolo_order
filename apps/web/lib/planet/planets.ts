/**
 * PlanetKit core: every planet as DATA (design/DECISIONS-LATEST.md §1, the owner's table 2026-12-19). The Jupiter meadow is the template;
 * the scenes (meadow, sky, islands, My Tree room, oshi gallery, Showtime) read the current planet's config (lib/planet/current.ts) instead
 * of saying 'jupiter'. Adding a planet = adding an entry here (+ its art later). Pure data, no DOM.
 *
 * Until a planet has its own world art (phase 4/5 of the all-planets plan), it borrows Jupiter's assets with a clear placeholder look:
 * its own frame theme (components/frame/themes.ts, drawn placeholder rings), its own Bati / member form, a ground and sky-disc tint, and
 * its names from the table.
 */
import type { MemberColorId } from './memberColor';
import { REGISTRY } from './registry'; // `available` is the registry's (lib/planet/registry.ts)
import type { GekiLook } from '@/lib/gekioshi/config';
import { JUPITER_GEKI_LOOK } from '@/lib/gekioshi/config';

export const PLANET_IDS = ['jupiter', 'saturn', 'mercury', 'venus', 'pluto', 'mars', 'uranus', 'neptune'] as const;
export type PlanetId = (typeof PLANET_IDS)[number];

/** what a planet's works are (Uranus = 3D data: supersedes 'goods' in packages/shared KIND_HOME_PLANET, owner 2026-12-19) */
export type WorkKind = 'art' | 'voice' | 'song' | 'radio' | 'book' | 'video' | 'model3d' | 'game';

/** the Bati / member form of components/lab/planetmini/scene.ts (createPlanetMini `planet`; the Moon is 'none') */
export type RiderForm = 'jupiter' | 'saturn' | 'mercury' | 'venus' | 'pluto' | 'mars' | 'uranus' | 'neptune' | 'none';
/**
 * the SIMPLIFIED Bati the plaza's friends ride (lib/trip3d/friendKits.ts FRIEND_FORMS; pipeline: design/spec/planet-characters.md):
 * 'winged' = Jupiter's round winged Bati, 'jelly' = Mercury's jellyfish, 'cloudseat' = Venus's cloud puffs (no wings). A planet without its own simplified kit yet borrows 'winged'.
 */
export const FRIEND_KITS = ['winged', 'jelly', 'crescent', 'ring', 'cloudseat'] as const;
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
  style?: 'meadow' | 'reef' | 'library' | 'dunes' | 'dome';
  /** the movement effect behind whoever moves: 'brush' (Jupiter's painted dab trail) or 'sea' (Mercury's foam wake on the water,
   * components/planet/reef/seaWake.ts; 'cloud' = Venus's cream cloud puffs, components/planet/dome/cloudWake.ts). Missing = 'brush' */
  wake?: 'brush' | 'sea' | 'snow' | 'cloud';
  /**
   * the planet floating in this plaza's sky (the tap target that opens the planet carousel, design/spec/planet-warp.md). `planet` = whose painted
   * disc hangs there (Mercury shows Jupiter: the other available planet reads as the way out; Jupiter keeps its own disc, owner 12/18-19
   * "the sky planet paint unchanged"). u / v = the wanted centre as fractions of the viewport (owner 12/19: a bit right, a moderate height,
   * within thumb reach), size = the diameter as a fraction of the reference phone's short side (390 px), times the screen's uiScale.
   * lib/planet/skyDisc.ts skyDiscSpot keeps it clear of the HUD and above the horizon on every screen class.
   */
  skyDisc: SkyDiscSpec;
  /** false = this planet has no exploration scene yet: no gate, no flying off the rim (the plaza is the whole world for now).
   * Missing = true (Jupiter's sky) */
  explore?: boolean;
  /** the exploration scene's look and island pool (design/spec/sea-explore.md): 'clouds' = Jupiter's sky over a cloud sea; 'sea' =
   * Mercury's glide over the open sea with sand islets, shells and sails. `islands` = the identity ids of lib/sky/islands.ts.
   * Missing = Jupiter's (clouds, its 4 categories) */
  sky?: { style: 'clouds' | 'sea'; islands: string[] };
};
export type SkyDiscSpec = { planet: PlanetId; u: number; v: number; size: number };
/**
 * the flat painted look of a planet as a small 2D disc (the warp carousel's icons, components/planet/warp/discPaint.ts) and the Van Gogh wipe
 * colours used when warping TO it. bands = top to bottom stripe colours, spot = an optional storm spot, wipe = 5-6 paint colours
 */
export type PlanetPaint = { bands: readonly string[]; spot?: string; ring?: string; wipe: readonly string[] };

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
  showtime?: { background?: 'meadow' | 'reef' | 'library' | 'dunes'; seat?: 'cloud' | 'shell'; tint?: string | null };
  /** the counts of the template (owner 2026-12-19): 88 works inside the My-○○, 8 oshi-○○, 88 inside each oshi-○○, 88 h outside */
  caps: { display: 88; oshi: 8; perOshi: 88; freshHours: 88 };
  /** the planet's own 8 oshi words (one list for the sails / fans, the oshi rooms, seat Showtime): missing = the shared categories
   * (Jupiter). Placeholders until the owner names them (R-BASE-06) */
  oshiWords?: readonly string[];
  /** how a song (or other timed work) is sampled where it is only collected (owner 12/19): the tap card plays an automatic `tapSec`
   * sample, a work for sale a `saleSec` teaser; the full playback is only in the places of `fullIn`. Read by the song player (later).
   * Missing = the planet's works are pictures (Jupiter) */
  sample?: SongSample;
  /** when the planet's works are enjoyed (owner 2026-12-19, DECISIONS §3 "Enjoy now or later", R-PLAY-12): 'tap' = in full on the tap card
   * (art, voice; collecting means "I like it", no Moon triage); 'later' = the tap is a taste, the work is enjoyed and triaged on the Moon */
  consumedAt: ConsumedAt;
  /** the planet's colour (owner 2026-12-19): one of the 8 member colours, each planet its own (the warp carousel icons and future planet UI
   * tint from it). A member's own colour stays theirs, it is not tied to which planet they like */
  planetColor: MemberColorId;
  /** how many friends fly in the plaza at once (a rotating stream: a collected one leaves, a new one comes): round My-○○ and round each
   * oshi-○○. Missing = PLAZA_CROWD. Lab ?crowd=home,perOshi (the old crowd was 6,3) */
  crowd?: { home: number; perOshi: number };
  /** figures round each tree of a sky island (owner 12/19: 3-4 per tree): `max` where the scene has headroom, `min` on a heavy scene
   * (lib/sky/crowd.ts decides, deterministic per island). Missing = TREE_CROWD. Lab ?treecrowd=N forces N */
  treeCrowd?: { max: number; min: number };
  /** the friends' draw radius round the player (missing = PLAZA_FRIEND_R) */
  friendRadius?: number;
  /**
   * the My-○○ grows with the works displayed inside it (owner 2026-12-19): stage 0 = nothing yet (a sprout / seed), then one stage per
   * threshold reached (8 stages, the last at the 88 cap). Every planet uses the same counting; each planet draws its own stage art
   * (Jupiter: components/meadow/myTreeGrowth.ts; Mercury's shell house + islet, Pluto's shelves ... later).
   */
  growth: GrowthConfig;
  /** 激推しモード (design/spec/gekioshi.md; lab `?gekioshi=1`): the transformed hero's look. Missing = the planet has not got the mode yet (Mercury's jelly follows) */
  gekioshi?: { look: GekiLook };
  /**
   * open for warping (the planet carousel, design/spec/planet-warp.md): true = selectable; false = shown dimmed, not selectable. Only planets with
   * a finished plaza are open now (Jupiter, Mercury). WHEN a planet opens for a user (unlock) is the owner's game design (R-BASE-04): this is a
   * plain build switch, not an unlock rule.
   */
  available: boolean;
  paint: PlanetPaint;
};
export type GrowthConfig = { stages: 8; /** works displayed inside -> the stage reached (ascending, the last = the display cap) */ thresholds: readonly number[] };
/** the owner's thresholds (2026-12-19): 1, 3, 6, 11, 20, 33, 55, 88 works */
export const GROWTH_THRESHOLDS = [1, 3, 6, 11, 20, 33, 55, 88] as const;
/** the plaza crowd: 6 round the My-○○ + 3 per oshi-○○ (owner 12/19: keep 3 round each oshi, cut by distance instead) */
export const PLAZA_CROWD = { home: 6, perOshi: 3 } as const;
/** sky island trees: 4 figures each with headroom, 3 on a heavy scene (owner 12/19) */
export const TREE_CROWD = { max: 4, min: 3 } as const;
/** friends are drawn only within this radius round the player (owner 12/19: far ones are simply not drawn; they rise in with a brush
 * motion as you come near and sink away as you leave); hysteresis 3 units. Lab ?frad= (0 = everyone, the old plaza) */
export const PLAZA_FRIEND_R = 18;
/** tapSec: the tap card's sample; saleSec: a for-sale teaser; showSec: Showtime's chorus per post (owner 12/19: ~15 s, full songs only in
 * the rooms and on the Moon); fullIn: where a whole song plays */
export type SongSample = { tapSec: number; saleSec: number; showSec: number; fullIn: readonly ('room' | 'oshiRoom' | 'moon')[] };
/** the owner's lengths (2026-12-19): tap card 3 s, for-sale teaser 5 s; the whole song only in the rooms, on the Moon and in Showtime */
/** R-PLAY-12: enjoyed on the tap card, or tasted there and enjoyed later (Moon / rooms) */
export type ConsumedAt = 'tap' | 'later';
export const SONG_SAMPLE: SongSample = { tapSec: 3, saleSec: 5, showSec: 15, fullIn: ['room', 'oshiRoom', 'moon'] };
const GROWTH: GrowthConfig = { stages: 8, thresholds: GROWTH_THRESHOLDS };

const JUPITER_TEX = '/lab/trip-jupiter/meadow-tex/';
const JUPITER_GALLERY = '/lab/trip-jupiter/gallery/interior.webp';
const CAPS = { display: 88, oshi: 8, perOshi: 88, freshHours: 88 } as const;
/** a planet still on Jupiter's world art: its own tints */
/** the sky planet's default spot (owner 12/19: right of centre, a moderate height, reachable by the thumb) */
const SKY_DISC = { u: 0.7, v: 0.16, size: 0.17 } as const;
const borrowed = (ground: string, disc: string): WorldLook => ({ groundTexDir: JUPITER_TEX, groundTint: ground, discTint: disc, galleryBg: JUPITER_GALLERY, placeholder: true, skyDisc: { planet: 'jupiter', ...SKY_DISC } });
/** Jupiter's painted bands (components/meadow/look.ts paintJupiter draws the same) */
const JUPITER_BANDS = ['#dcad72', '#bece84', '#d9a96e', '#c9d791', '#faeabc', '#ecdba3', '#d4a86c', '#b7c378', '#c79f62'];

export const PLANETS: Record<PlanetId, PlanetConfig> = {
  jupiter: {
    id: 'jupiter', planetColor: 'wakaba', nameJa: '木星', nameEn: 'Jupiter', kind: 'art', consumedAt: 'tap', kindJa: '絵', magic: 'アート魔法',
    home: { name: 'マイツリー', oshiName: '推しツリー' }, theme: 'jupiter', ui: 'jupiter', rider: { form: 'jupiter', friendKit: 'winged' },
    gekioshi: { look: JUPITER_GEKI_LOOK },
    // the meadow's trees and their ink cost more than the reef: the friends' draw radius a little shorter (the plaza under 65k)
    friendRadius: 14,
    world: { groundTexDir: JUPITER_TEX, groundTint: null, discTint: null, galleryBg: JUPITER_GALLERY, placeholder: false, skyDisc: { planet: 'jupiter', ...SKY_DISC } }, caps: CAPS, growth: GROWTH,
    available: REGISTRY.jupiter.available, paint: { bands: JUPITER_BANDS, spot: '#d58b6a', wipe: ['#bacc80', '#fdefc7', '#c88d55', '#cdaf6e', '#d4de9d', '#afc073'] },
  },
  saturn: {
    id: 'saturn', planetColor: 'tamago', nameJa: '土星', nameEn: 'Saturn', kind: 'voice', consumedAt: 'tap', kindJa: '声', magic: 'ボイス魔法',
    home: { name: 'マイレコード', oshiName: '推しレコード' }, theme: 'saturn', ui: 'saturn', rider: { form: 'saturn', friendKit: 'ring' },
    // a voice is enjoyed in full on the tap card (consumedAt 'tap'); the config carries the for-sale teaser (5 s) and Showtime's chorus
    sample: SONG_SAMPLE,
    // Showtime keeps the meadow backdrop and cloud seats until its dunes backdrop + ring sofa are made (theme.ts: unknown backgrounds draw as the meadow)
    showtime: { background: 'dunes', seat: 'cloud' },
    // the 8 Saturn genre words in their FIXED order (design/spec/moon-core/SATURN-GENRES.md): ids food, pet, vent, retire, fan, game, murmur, voiceplay = packages/core-types/src/genres.ts (apps/core test saturn.test.ts keeps the two lists equal)
    oshiWords: ['たべもの', 'ペット', 'ぐち', 'リタイア', '推し活', 'ゲーム', 'ひとりごと', '声あそび'],
    // R-PLANET-04: the Ring Dunes (sand ground tile, My Record = a giant vinyl record with the gramophone house, 8 oshi records with mic huts);
    // rooms / Showtime still borrow Jupiter's for now; the plaza is the whole world (no explore gate yet)
    world: { groundTexDir: '/lab/planet/saturn/tex/', groundTint: null, discTint: null, galleryBg: JUPITER_GALLERY, placeholder: false, style: 'dunes', explore: false,
      skyDisc: { planet: 'jupiter', ...SKY_DISC } }, caps: CAPS, growth: GROWTH,
    available: REGISTRY.saturn.available, paint: { bands: ['#fde283', '#fddf7f', '#fce082', '#fbdd79', '#f3d893', '#fbde8b'], ring: '#d9c08e', wipe: ['#fcdf7b', '#fbefc7', '#ecbe62', '#fbd361', '#fce99c', '#fbd363'] },
  },
  mercury: {
    id: 'mercury', planetColor: 'mint', nameJa: '水星', nameEn: 'Mercury', kind: 'song', consumedAt: 'later', kindJa: '曲', magic: 'ソング魔法',
    home: { name: 'マイアイランド', oshiName: '推しアイランド' }, theme: 'mercury', ui: 'mercury', rider: { form: 'mercury', friendKit: 'jelly', heroKeep: true },
    sample: SONG_SAMPLE,
    oshiWords: ['弾き語り', 'アニソン', '邦ロック', 'ボカロ', 'ジャズ', 'K-POP', '歌い手', 'クラシック'],
    // R-PLANET-04: the pastel reef (sea ground tile, conch My Island, 8 shell oshi islands); rooms still borrow Jupiter's gallery
    world: { groundTexDir: '/lab/planet/mercury/tex/', groundTint: null, discTint: null, galleryBg: JUPITER_GALLERY, placeholder: false, style: 'reef', wake: 'sea', explore: true, sky: { style: 'sea', islands: ['vocaloid', 'jrock', 'anison', 'hikigatari'] },
      // Mercury's sky shows Jupiter, as painted (no tint): the other open planet, the way there (design/spec/planet-warp.md §3)
      // placed up-left of the conch (owner 12/19): at the template spot the conch's bunting and mast covered it; the far cloud band keeps
      // the sky band short here, so it cannot sit lower, and the HUD column keeps it off the right edge
      skyDisc: { planet: 'jupiter', u: 0.2, v: 0.2, size: 0.15 } }, caps: CAPS, growth: GROWTH,
    // Showtime: the blurred sea and reef behind the posts, a shell sofa / shell seats (components/showtime/shellSeat.ts)
    showtime: { background: 'reef', seat: 'shell' },
    available: REGISTRY.mercury.available, paint: { bands: ['#6fd1cc', '#6ed0cb', '#57c7c4', '#68cec9', '#8bd7cd', '#f0e2bd', '#f8deaf'], spot: '#f2b6c8', wipe: ['#92dbd2', '#f8eac6', '#3db7b7', '#58c8c5', '#f6dfb3', '#50c3c1'] },
  },
  venus: {
    id: 'venus', planetColor: 'coral', nameJa: '金星', nameEn: 'Venus', kind: 'radio', consumedAt: 'later', kindJa: 'ラジオ', magic: 'ラジオ魔法',
    home: { name: 'マイホール', oshiName: '推しホール' }, theme: 'venus', ui: 'venus', rider: { form: 'venus', friendKit: 'cloudseat', heroKeep: true },
    sample: SONG_SAMPLE,
    // placeholder words (design/spec/planet-venus.md §2, owner OK 12/19): the antenna pennants, rooms and seat Showtime read this one list
    oshiWords: ['深夜ラジオ', '恋バナ', 'お悩み相談', '雑談', '推し語り', '怖い話', '勉強ラジオ', 'おやすみ'],
    // world A "Cloud Terrace Radio Town" (design/spec/planet-venus.md §1): apricot cloud-top ground, the tube-radio dome and 8 radio cottages.
    // Exploration stays off (spec §6: later), Showtime / rooms are not built in this slice.
    world: { groundTexDir: '/lab/planet/venus/tex/', groundTint: null, discTint: null, galleryBg: JUPITER_GALLERY, placeholder: false, style: 'dome', wake: 'cloud', explore: false,
      skyDisc: { planet: 'jupiter', u: 0.2, v: 0.2, size: 0.15 } }, caps: CAPS, growth: GROWTH,
    available: REGISTRY.venus.available, paint: { bands: ['#fbdc99', '#f9cc84', '#fad28b', '#fbd896', '#facf88'], wipe: ['#fbd48d', '#fbf5d9', '#faae65', '#fac379', '#fbeccb', '#fabc73'] },
  },
  pluto: {
    id: 'pluto', planetColor: 'fuji', nameJa: '冥王星', nameEn: 'Pluto', kind: 'book', consumedAt: 'later', kindJa: '本', magic: 'ブック魔法',
    home: { name: 'マイ図書館', oshiName: '推し図書館' }, theme: 'pluto', ui: 'pluto', rider: { form: 'pluto', friendKit: 'crescent' },
    oshiWords: ['ファンタジー', '恋愛', 'ミステリー', '詩', 'エッセイ', '絵本', 'ホラー', 'マンガ'],
    // R-PLANET-04: the snowy lilac book land (direction A, owner 12/19): tower of giant books, 8 book cottages, snowfall; rooms still borrow Jupiter's gallery
    world: { groundTexDir: '/lab/planet/pluto/tex/', groundTint: null, discTint: null, galleryBg: JUPITER_GALLERY, placeholder: false, style: 'library', wake: 'snow', explore: false,
      skyDisc: { planet: 'jupiter', ...SKY_DISC } }, caps: CAPS, growth: GROWTH,
    // Showtime for Pluto is a later slice (snow background + book-stack seat): it keeps the template backdrop until then
    showtime: { background: 'library' },
    available: REGISTRY.pluto.available, paint: { bands: ['#e1cdf8', '#dac0fa', '#dbc1fa', '#d4b9f8', '#caacf4'], spot: '#f4eadf', wipe: ['#d8bef9', '#f5ebfb', '#c3a3f0', '#ceb2f6', '#eadbf9', '#cbadf4'] },
  },
  mars: {
    id: 'mars', planetColor: 'sakura', nameJa: '火星', nameEn: 'Mars', kind: 'video', consumedAt: 'later', kindJa: '映像', magic: 'ムービー魔法',
    home: { name: 'マイシアター', oshiName: '推しシアター' }, theme: 'mars', ui: 'mars', rider: { form: 'mars', friendKit: 'winged' },
    world: borrowed('#f2c0cc', '#ffb3c6'), caps: CAPS, growth: GROWTH,
    available: REGISTRY.mars.available, paint: { bands: ['#faaab8', '#f999ab', '#f791a5', '#f4899f', '#f48da2'], spot: '#c97a5a', wipe: ['#f894a8', '#fbd6da', '#ee7690', '#f4869c', '#fab4be', '#f38199'] },
  },
  uranus: {
    id: 'uranus', planetColor: 'sky', nameJa: '天王星', nameEn: 'Uranus', kind: 'model3d', consumedAt: 'later', kindJa: '3Dデータ', magic: 'クラフト魔法',
    home: { name: 'マイアトリエ', oshiName: '推しアトリエ' }, theme: 'uranus', ui: 'uranus', rider: { form: 'uranus', friendKit: 'winged' },
    world: borrowed('#c8e6f5', '#bfe3f8'), caps: CAPS, growth: GROWTH,
    available: REGISTRY.uranus.available, paint: { bands: ['#dfe6f4', '#bee6fb', '#deeaf0', '#e6eaef', '#c3e2f8'], wipe: ['#cce7f9', '#faf8f1', '#addcf7', '#b6e5fb', '#f0ecea', '#b4e4fb'] },
  },
  neptune: {
    id: 'neptune', planetColor: 'ruri', nameJa: '海王星', nameEn: 'Neptune', kind: 'game', consumedAt: 'later', kindJa: 'ゲーム', magic: 'ゲーム魔法',
    home: { name: 'マイシェル', oshiName: '推しシェル' }, theme: 'neptune', ui: 'neptune', rider: { form: 'neptune', friendKit: 'winged' },
    // NEPTUNE-DESIGN-V2 proposal: the 6 game genres of planetWorks + story and slow simulation (lib/neptune/config.ts NEPTUNE_GENRES is the same list, a test keeps them equal); the home names become マイシャボン / 推しシャボン when the area opens
    oshiWords: ['アクション', 'パズル', 'レース', 'リズム', 'シューティング', 'クイズ', 'ものがたり', 'のんびり'],
    world: borrowed('#aebff0', '#9db8ff'), caps: CAPS, growth: GROWTH,
    available: REGISTRY.neptune.available, paint: { bands: ['#99b9f9', '#7ba4f8', '#86acf9', '#83a8f7', '#6892f0'], spot: '#8fa6dc', wipe: ['#7ea6f7', '#f2f7fc', '#436edd', '#5f8cf0', '#c5d7fa', '#5683eb'] },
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
