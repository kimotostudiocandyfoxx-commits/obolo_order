import type { TalkBeat, TalkCam, TalkSfx } from '@obolo/shared';
import { familyOf, peakOf } from './lyricWays';
import { moodOf, type ChatMood } from './chatFx';
import { toneOf, type CineTone } from './cine';

/**
 * client 2026-12-09 — the 演出ディレクター (phase 1 of the chat quality push): every line of a ダチ / group / {bati}
 * talk is planned as ONE cut — the camera's extra move, the text's typeface and physics, a sky event, a sound, the
 * listeners' acting — together, so the parts tell the same beat instead of each picking at random. A small memory per
 * talk keeps the rhythm: never the same camera move or sky event twice in a row, a big moment is followed by a calm one,
 * a stinger at most every few lines, sky events now and then (not on every line).
 *
 * The line's beats may carry the beats call's own staging (TalkBeat.punch / cam / sfx — same Haiku call, no extra cost);
 * the rules below fill in when they don't. Pure (the tests: director.test.ts).
 */

export type FxDial = 'calm' | 'normal' | 'strong';
export type CamExtra = 'none' | 'tilt' | 'whip' | 'slow' | 'shake' | 'punch';
export type SkyEvent = 'shooting' | 'aurora' | 'drizzle' | 'confetti' | 'sparkle';
export type Physics = 'none' | 'bounce' | 'squash' | 'wobble';
export type ListenerAct = 'nod' | 'laugh' | 'startle' | 'lean' | 'sway';
/** the art pack's manga lettering (apps/web/public/talk/sfx/{ink|magic}-<id>.webp; art-pack.json) */
export const LETTERS = ['don', 'dodon', 'gogogo', 'babaan', 'kiraan', 'zukoo', 'gaan', 'doki', 'wakuwaku', 'shiin', 'zawazawa', 'pachipachi', 'do', 'hyuu', 'pikaan', 'jaan', 'mogumogu', 'suyaa', 'muki', 'zowa'] as const;
export type Letter = (typeof LETTERS)[number];
export type LetterStyle = 'ink' | 'magic';
/** the art pack's poses for the story's own characters (apps/web/public/talk/poses/<who>/<pose>.webp) */
export const PACK_POSES = ['laugh', 'shock', 'facepalm', 'thumbsup', 'shy', 'point'] as const;
export type PackPose = (typeof PACK_POSES)[number];
/** the gag letters (the ギャグ dial off: none of these) */
const GAG_LETTERS: readonly Letter[] = ['zukoo', 'do', 'muki', 'babaan'];
/** words that call a letter of their own, whatever the line's family */
const LETTER_WORDS: readonly [RegExp, Letter][] = [
  [/拍手|パチパチ|ぱちぱち|おめでと/, 'pachipachi'],
  [/ズコー|ずこー|ずっこけ/, 'zukoo'],
  [/もぐもぐ|食べ|うまっ|おいし/, 'mogumogu'],
  [/眠い|ねむい|寝る|おやすみ|スヤ/, 'suyaa'],
  [/筋肉|プロテイン|ムキ|筋トレ/, 'muki'],
  [/ゾッ|ぞっ|こわい|怖い|ゾワ/, 'zowa'],
  [/ドキ|どきっ|ドキドキ/, 'doki'],
  [/ワクワク|わくわく|楽しみ/, 'wakuwaku'],
  [/ガーン|がーん|ショック/, 'gaan'],
  [/ジャーン|じゃーん/, 'jaan'],
];
const LETTER_OF_FAMILY: Record<string, readonly Letter[]> = {
  comic: ['zukoo', 'do', 'babaan'],
  bright: ['kiraan', 'jaan', 'pikaan'],
  punch: ['don', 'dodon'],
  angry: ['gogogo', 'dodon'],
  electric: ['gaan', 'zawazawa'],
  tender: ['doki'],
  blue: ['hyuu', 'shiin'],
  mystic: ['pikaan', 'kiraan'],
};
/** the mood's own letter first (a fail is ズコー, a laugh ドッ, a shock ガーン — never the other way) */
const LETTER_OF_MOOD: Partial<Record<ChatMood, readonly Letter[]>> = {
  fail: ['zukoo'],
  laugh: ['do'],
  shock: ['gaan'],
  surprise: ['babaan', 'doki'],
  celebrate: ['jaan', 'pachipachi'],
  praise: ['kiraan', 'pikaan'],
  angry: ['gogogo'],
  moved: ['doki'],
};
export const letterFile = (l: Letter, style: LetterStyle) => `/talk/sfx/${style}-${l}.webp`;
/** a story character's pose picture (null: not one of the pack's characters) */
export function packPoseFile(look: { of?: string; stand?: string | null } | null | undefined, pose: PackPose): string | null {
  const who = /^(kimorin|mikie|misako)$/.test(look?.of ?? '') ? look!.of : /\/talk\/(kimorin|mikie|misako)\//.exec(look?.stand ?? '')?.[1];
  return who ? `/talk/poses/${who}/${pose}.webp` : null;
}

export interface Cut {
  /** an extra move over the shot the stage already takes (lib/talk/chatCamera.ts) */
  cam: CamExtra;
  /** the tilt in degrees (a dutch angle on shock; 0 otherwise) */
  tilt: number;
  /** a whip pan's direction (a new speaker on the other side) */
  whip: -1 | 0 | 1;
  /** the others go soft (rack focus) */
  rack: boolean;
  /** a beat of stillness before the punch lands (ms) */
  holdMs: number;
  /** two replies landing together: a split screen of both faces */
  split: boolean;
  /** the line's typeface (null: the skin's own) */
  font: string | null;
  physics: Physics;
  /** peak words get a lit 3D extrusion */
  extrude: boolean;
  /** the words cast a soft shadow on the floor (always), or a reflection in water (the hall's bowl) */
  reflect: boolean;
  sky: SkyEvent | null;
  sfx: TalkSfx | null;
  /** a short musical stinger (a peak, now and then) */
  stinger: boolean;
  /** how the listeners react (null: they just keep their idle life) */
  act: ListenerAct | null;
  /** the speaker steps closer (+1) or away (-1) by mood */
  step: -1 | 0 | 1;
  /** the word the staging hits (null: the line's own hit words) */
  punch: string | null;
  /** a peak line (the big moments feel earned) */
  peak: boolean;
  /** the art pack's manga lettering slammed over the stage (a peak, or a word that calls one) */
  letter: { id: Letter; style: LetterStyle } | null;
  /** the speaker's painted pose for the beat (story characters only — the stage checks) */
  pose: PackPose | null;
  /** the listeners' pose (a laugh, a shock) */
  listenPose: PackPose | null;
  /** the words' family and the line's mood (the cinematic pass grades the cut by them — lib/talk/cine.ts) */
  family: string;
  mood: ChatMood;
  /** the film grade's own read (love / loneliness), see cine.ts */
  tone: CineTone | null;
  /** the viewer's 演出 dial when the cut was planned */
  level: FxDial;
}

export interface DirectorMemory {
  cams: CamExtra[];
  skies: (SkyEvent | null)[];
  sfx: (TalkSfx | null)[];
  /** lines since the last stinger */
  sinceStinger: number;
  /** lines since the last sky event */
  sinceSky: number;
  /** the last line was a peak (the next one breathes) */
  lastPeak: boolean;
  /** the fonts used lately (no same face three times running) */
  fonts: string[];
  /** the lettering used lately (none twice within four) and lines since the last */
  letters: Letter[];
  sinceLetter: number;
  poses: (PackPose | null)[];
}

export const freshMemory = (): DirectorMemory => ({ cams: [], skies: [], sfx: [], sinceStinger: 99, sinceSky: 99, lastPeak: false, fonts: [], letters: [], sinceLetter: 99, poses: [] });

export interface LineIn {
  text: string;
  beats?: readonly TalkBeat[];
  who: string;
  /** the previous line's speaker and when it landed (ms) */
  prevWho?: string | null;
  prevAt?: number | null;
  at: number;
  /** the previous speaker stood on the other side of the stage (a whip turns that way) */
  side?: -1 | 1;
  shout?: boolean;
  level: FxDial;
  gag: boolean;
  reduced?: boolean;
  /** a talk of three or more */
  group?: boolean;
  /** the stage has water (the hall's bowl): words reflect */
  water?: boolean;
  /** your own line (your figure is the back view: quieter staging) */
  self?: boolean;
}

/** the display faces (Google Fonts, all SIL OFL), by the line's family — loaded in app/layout.tsx */
export const DIRECTOR_FONTS: Record<string, readonly string[]> = {
  punch: ["'Dela Gothic One'", "'RocknRoll One'", "'Reggae One'"],
  angry: ["'Dela Gothic One'", "'Reggae One'"],
  bright: ["'Mochiy Pop One'", "'Hachi Maru Pop'", "'RocknRoll One'"],
  electric: ["'RocknRoll One'", "'Reggae One'", "'Dela Gothic One'"],
  tender: ["'Kaisei Decol'", "'Zen Antique'", "'Shippori Mincho'"],
  blue: ["'Klee One'", "'Yusei Magic'", "'Kaisei Decol'"],
  comic: ["'Mochiy Pop One'", "'Hachi Maru Pop'", "'Yusei Magic'"],
  mystic: ["'Zen Antique'", "'Kaisei Decol'", "'Shippori Mincho'"],
};
const FONT_TAIL = ", 'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', sans-serif";

const CAM_OF: Record<TalkCam, CamExtra> = { wide: 'none', push: 'slow', punch: 'punch', tilt: 'tilt', whip: 'whip', slow: 'slow', hold: 'punch' };

function lastIs<T>(arr: readonly T[], v: T, n = 1): boolean {
  for (let k = 1; k <= n; k++) if (arr[arr.length - k] !== v) return false;
  return arr.length >= n;
}

/** the punch word of the line: the beats call's, else the last loud run or the last word before ！/？ */
export function punchOf(text: string, beats: readonly TalkBeat[] = []): string | null {
  const p = beats.find((b) => b.punch && text.includes(b.punch))?.punch;
  if (p) return p;
  const loud = /(?:\*\*|\^\^|!!)([^*^!]{1,12})(?:\*\*|\^\^|!!)/.exec(text);
  if (loud) return loud[1];
  return null;
}

/**
 * Plan one line's cut and update the memory (returns the next memory — the caller keeps it per talk). `rand` makes the
 * small choices (a font among a family's, which sky event of two); seeded by the caller so a line keeps its cut on a
 * re-render.
 */
export function planCut(l: LineIn, mem: DirectorMemory, rand: () => number = Math.random): { cut: Cut; mem: DirectorMemory } {
  const beats = l.beats ?? [];
  const text = l.text;
  const fam = familyOf(text, beats, !!l.shout);
  const peak = peakOf(text, beats, !!l.shout);
  const ai = beats.find((b) => b.cam || b.sfx);
  const strong = l.level === 'strong';
  const quiet = l.level === 'calm' || !!l.reduced;
  const newSpeaker = !!l.prevWho && l.prevWho !== l.who;

  // --- the camera's extra move ----------------------------------------------------------------------------------
  let cam: CamExtra = 'none';
  if (!quiet) {
    if (ai?.cam) cam = CAM_OF[ai.cam];
    else if (peak && /[!！]{2,}/.test(text) && fam.id !== 'tender' && fam.id !== 'blue') cam = 'punch';
    else if (fam.id === 'electric') cam = 'tilt';
    else if (fam.id === 'punch' || fam.id === 'angry') cam = peak ? 'punch' : 'shake';
    else if (fam.id === 'tender' || fam.id === 'blue') cam = 'slow';
    else if (newSpeaker && l.side && strong && rand() < 0.45) cam = 'whip';
    // rhythm: a peak is followed by a breath; never the same move twice running; ふつう keeps only the gentle ones
    if (mem.lastPeak && (cam === 'punch' || cam === 'shake' || cam === 'whip') && !peak) cam = 'none';
    if (cam !== 'none' && lastIs(mem.cams, cam)) cam = cam === 'slow' ? 'none' : cam === 'tilt' ? 'shake' : 'none';
    if (!strong && (cam === 'whip' || cam === 'shake' || cam === 'punch')) cam = cam === 'punch' && peak ? 'slow' : 'none';
    if (l.self && cam !== 'none' && cam !== 'slow') cam = 'none';
  }
  const tilt = cam === 'tilt' ? (rand() < 0.5 ? -1 : 1) * (strong ? 7 : 4) : 0;
  const whip: -1 | 0 | 1 = cam === 'whip' ? (l.side ?? 1) : 0;
  // the others go soft when the camera closes in on a feeling or a punch
  const rack = !quiet && (cam === 'slow' || cam === 'punch' || cam === 'tilt');
  // a beat of stillness before the punchline: the beats call asked for it, or a comic peak at つよめ
  const holdMs = !quiet && strong && (ai?.cam === 'hold' || (fam.id === 'comic' && peak && !mem.lastPeak)) ? 380 : 0;
  // two replies landing together (another speaker within 3.6 s, in a group): a split screen — round 1 (2026-12-09): the
  // window was 1.8 s, but a group's second voice comes 1.6–3.4 s after the first (pickGroupRepliers), so it almost never split
  const split = !quiet && strong && !!l.group && newSpeaker && l.prevAt != null && l.at - l.prevAt < 3600;

  // --- the text ----------------------------------------------------------------------------------------------------
  let font: string | null = null;
  let face: string | null = null;
  const faces = DIRECTOR_FONTS[fam.id];
  if (faces && l.level !== 'calm') {
    const fresh = faces.filter((f) => !(mem.fonts[mem.fonts.length - 1] === f && mem.fonts[mem.fonts.length - 2] === f));
    const from = fresh.length ? fresh : faces;
    face = from[Math.floor(rand() * from.length) % from.length];
    font = face + FONT_TAIL;
  }
  let physics: Physics = 'none';
  if (!quiet) {
    if (fam.id === 'comic' || fam.id === 'bright') physics = 'bounce';
    else if (fam.id === 'punch' || fam.id === 'angry') physics = 'squash';
    else if (fam.id === 'electric' || (fam.id === 'blue' && peak)) physics = 'wobble';
  }
  const extrude = !quiet && peak && strong;
  const reflect = !!l.water && !quiet;

  // --- the sky -------------------------------------------------------------------------------------------------------
  let sky: SkyEvent | null = null;
  if (!quiet && (peak || fam.id === 'tender' || fam.id === 'blue') && mem.sinceSky >= 2) {
    if (fam.id === 'bright') sky = rand() < 0.55 ? 'shooting' : 'confetti';
    else if (fam.id === 'tender') sky = 'aurora';
    else if (fam.id === 'blue') sky = 'drizzle';
    else if (fam.id === 'mystic') sky = 'sparkle';
    else if (fam.id === 'comic' && strong) sky = 'confetti';
    if (sky && lastIs(mem.skies.filter(Boolean), sky)) sky = sky === 'shooting' ? 'sparkle' : sky === 'confetti' ? 'shooting' : null;
    if (sky === 'confetti' && !l.gag) sky = 'sparkle';
  }

  // --- the sound -----------------------------------------------------------------------------------------------------
  let sfx: TalkSfx | null = null;
  if (l.level !== 'calm') {
    if (ai?.sfx) sfx = ai.sfx;
    else if (fam.id === 'punch' || fam.id === 'angry') sfx = peak ? 'slam' : 'thud';
    else if (fam.id === 'electric') sfx = 'glitch';
    else if (fam.id === 'bright' || fam.id === 'mystic') sfx = 'sparkle';
    else if (fam.id === 'comic') sfx = l.gag ? 'boing' : 'pop';
    else if (fam.id === 'tender') sfx = 'chime';
    else if (cam === 'whip') sfx = 'whoosh';
    else sfx = 'pop';
    if (!l.gag && (sfx === 'boing' || sfx === 'thud')) sfx = 'pop';
  }
  const stinger = !quiet && peak && strong && mem.sinceStinger >= 4;

  // --- the acting ----------------------------------------------------------------------------------------------------
  let act: ListenerAct | null = null;
  if (!quiet) {
    if (fam.id === 'comic') act = 'laugh';
    else if (fam.id === 'electric') act = 'startle';
    else if (fam.id === 'punch' || fam.id === 'angry') act = peak ? 'startle' : 'lean';
    else if (fam.id === 'tender' || fam.id === 'blue') act = 'nod';
    else if (/[？?]\s*$/.test(text)) act = 'lean';
    else if (fam.id === 'bright') act = 'sway';
  }
  const step: -1 | 0 | 1 = quiet || l.self ? 0 : fam.id === 'tender' ? 1 : fam.id === 'angry' || fam.id === 'electric' ? -1 : 0;

  // --- the lettering (the art pack) -----------------------------------------------------------------------------------
  let letter: Cut['letter'] = null;
  if (l.level !== 'calm') {
    const word = LETTER_WORDS.find(([re]) => re.test(text))?.[1];
    const loud = /[!！]{2,}/.test(text) || !!l.shout;
    const wants = word ? mem.sinceLetter >= (strong ? 1 : 2) : peak && (strong ? mem.sinceLetter >= 2 : loud && mem.sinceLetter >= 3);
    if (wants) {
      const pool = (word ? [word] : (LETTER_OF_MOOD[moodOf(text)] ?? LETTER_OF_FAMILY[fam.id] ?? [])).filter((x) => (l.gag || !GAG_LETTERS.includes(x)) && !mem.letters.slice(-4).includes(x));
      if (pool.length) {
        const id = pool[Math.floor(rand() * pool.length) % pool.length];
        const style: LetterStyle = l.water || fam.id === 'tender' || fam.id === 'mystic' || (fam.id === 'bright' && rand() < 0.5) ? 'magic' : 'ink';
        letter = { id, style };
      }
    }
  }
  // --- the painted poses (story characters) --------------------------------------------------------------------------
  let pose: PackPose | null = null;
  let listenPose: PackPose | null = null;
  if (!quiet && !l.self) {
    if (/ほら|見て|あれ|これ見|そこ/.test(text)) pose = 'point';
    else if (fam.id === 'comic') pose = l.gag && /ズコー|やれやれ|はぁ|なんで/.test(text) ? 'facepalm' : 'laugh';
    else if (fam.id === 'electric') pose = 'shock';
    else if (fam.id === 'tender') pose = 'shy';
    else if (fam.id === 'bright' && peak) pose = 'thumbsup';
    if (pose && lastIs(mem.poses, pose, 2)) pose = null;
  }
  if (!quiet) listenPose = act === 'laugh' ? 'laugh' : act === 'startle' ? 'shock' : null;

  const cut: Cut = { cam, tilt, whip, rack, holdMs, split, font, physics, extrude, reflect, sky, sfx, stinger, act, step, punch: punchOf(text, beats), peak, letter, pose, listenPose, family: fam.id, mood: moodOf(text), tone: toneOf(text), level: l.level };
  const next: DirectorMemory = {
    cams: [...mem.cams, cam].slice(-6),
    skies: [...mem.skies, sky].slice(-6),
    sfx: [...mem.sfx, sfx].slice(-6),
    sinceStinger: stinger ? 0 : mem.sinceStinger + 1,
    sinceSky: sky ? 0 : mem.sinceSky + 1,
    lastPeak: peak,
    fonts: face ? [...mem.fonts, face].slice(-4) : mem.fonts,
    letters: letter ? [...mem.letters, letter.id].slice(-6) : mem.letters,
    sinceLetter: letter ? 0 : mem.sinceLetter + 1,
    poses: [...mem.poses, pose].slice(-4),
  };
  return { cut, mem: next };
}

/** plan a whole talk in order (the stage keeps cuts by line id; a line keeps its cut while the talk grows) */
export function planTalk(lines: readonly (Omit<LineIn, 'prevWho' | 'prevAt'> & { id: string })[], seed: (id: string) => () => number): Map<string, Cut> {
  const out = new Map<string, Cut>();
  let mem = freshMemory();
  let prev: { who: string; at: number } | null = null;
  for (const l of lines) {
    const r = planCut({ ...l, prevWho: prev?.who ?? null, prevAt: prev?.at ?? null }, mem, seed(l.id));
    out.set(l.id, r.cut);
    mem = r.mem;
    prev = { who: l.who, at: l.at };
  }
  return out;
}

/** the time of day's sky on the Moon (the viewer's own clock): a tint and how many stars twinkle */
export type SkyTime = 'dawn' | 'day' | 'dusk' | 'night' | 'midnight';
export function skyTimeOf(d: Date = new Date()): SkyTime {
  const h = d.getHours();
  if (h >= 4 && h < 7) return 'dawn';
  if (h >= 7 && h < 16) return 'day';
  if (h >= 16 && h < 19) return 'dusk';
  if (h >= 19 || h < 1) return 'night';
  return 'midnight';
}
export const SKY_TINT: Record<SkyTime, { top: string; bottom: string; stars: number }> = {
  dawn: { top: 'rgba(255,170,140,.16)', bottom: 'rgba(120,90,200,.08)', stars: 0.5 },
  day: { top: 'rgba(160,200,255,.06)', bottom: 'rgba(0,0,0,0)', stars: 0.35 },
  dusk: { top: 'rgba(255,140,90,.14)', bottom: 'rgba(90,40,120,.10)', stars: 0.6 },
  night: { top: 'rgba(20,30,90,.10)', bottom: 'rgba(0,0,0,0)', stars: 0.85 },
  midnight: { top: 'rgba(10,12,50,.22)', bottom: 'rgba(0,0,20,.12)', stars: 1 },
};
