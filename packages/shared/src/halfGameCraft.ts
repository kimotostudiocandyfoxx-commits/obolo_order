import { z } from 'zod';
import { MakeConfirm } from './makeConfirm';

/**
 * 半月編 H5 (story P06/c01.md HALF-S008 / HALF-S009, M-R494 / M-R496 / M-R502): the 中級 game and craft.
 *
 *  - Game: OUR rhythm game (never written by a model each time). It plays the member's own songs — stage 1 the first
 *    trip's song (about 30 s), stage 2 the 中級 song (20 s, BPM 135; a member with one song gets one stage) — and its
 *    notes come from each song's BPM (halfRhythmChart: no model, no mana). The model only fills the looks (title, how to
 *    play, colours / words: the 'rhythm' template's values on the trial chain) for the copy kept in Bluena, and the world
 *    and the way to play are the member's two answers. Easy: a miss never stops it; it always plays to the end.
 *  - Craft: one item for the member's shop, painted on FLUX.2 klein and cut out (the existing cut-out), turning on its
 *    own with no background; 〔マイショップに並べる〕 puts it on the Uranus shelf. Selling is explained later (上級).
 *  - Mana (M-R502): both DO use mana — the script's estimates (game ≈ 2, craft ≈ 1), the server's own quote — but there
 *    is no remake: each is made exactly once in the tutorial (a second request answers HALF_MADE). The spell card shows
 *    〔使う〕〔やめる〕 with no numbers; no mana left → M-R401's way (the choice's `short`).
 */

/** the server's quote for each (mana, whole or tenths) — the script's 1回の目安 */
export const HALF_MAKE_MANA = { game: 2, craft: 1 } as const;
export type HalfMakeWhat = keyof typeof HALF_MAKE_MANA;
/** the step number of each in the eight (HALF_MAGICS: game is the 7th, craft the 8th) */
export const HALF_MAKE_STEP: Record<HalfMakeWhat, number> = { game: 7, craft: 8 };

// --- the game -----------------------------------------------------------------------------------------------------

/** 〔森〕〔海の中〕〔空〕〔宇宙〕〔おまかせ〕 — the world it is played in */
export const HALF_GAME_WORLDS = ['forest', 'sea', 'sky', 'space'] as const;
export type HalfGameWorld = (typeof HALF_GAME_WORLDS)[number];
export const HALF_GAME_WORLD_JA: Record<HalfGameWorld, string> = { forest: '森', sea: '海の中', sky: '空', space: '宇宙' };
/** 〔星を集める〕〔タイミングよくタップ〕〔ジャンプでよける〕 — the way to play */
export const HALF_GAME_MODES = ['collect', 'tap', 'jump'] as const;
export type HalfGameMode = (typeof HALF_GAME_MODES)[number];
export const HALF_GAME_MODE_JA: Record<HalfGameMode, string> = { collect: '星を集める', tap: 'タイミングよくタップ', jump: 'ジャンプでよける' };

/** a member's answer (a card's label, or what was said) → the world; おまかせ / unknown → a pick by the seed */
export function halfGameWorldOf(said: string | undefined, seed = 0): HalfGameWorld {
  const t = (said ?? '').normalize('NFKC');
  if (/森|もり|木|林/.test(t)) return 'forest';
  if (/海|うみ|水|さかな|魚/.test(t)) return 'sea';
  if (/宇宙|うちゅう|星空|ほし|惑星/.test(t)) return 'space';
  if (/空|そら|雲|くも/.test(t)) return 'sky';
  return HALF_GAME_WORLDS[Math.abs(seed) % HALF_GAME_WORLDS.length];
}
export function halfGameModeOf(said: string | undefined): HalfGameMode {
  const t = (said ?? '').normalize('NFKC');
  if (/ジャンプ|よけ|避け/.test(t)) return 'jump';
  if (/タップ|タイミング/.test(t)) return 'tap';
  return 'collect';
}

/** the stages' lengths in seconds: stage 1 the first trip's song (about 30 s), stage 2 the 中級 song (20 s) */
export const HALF_GAME_STAGE_SECONDS = [30, 20] as const;

export interface HalfRhythmNote {
  /** seconds from the stage's start when it reaches the line */
  t: number;
  /** 0..2 (jump: always 1, the runner's lane) */
  lane: number;
}

/** a small deterministic random (the chart is the same each time the same song is played) */
function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/**
 * The notes of one stage from its song's BPM (M-R496: no model, no mana). Easy on purpose: a note every other beat
 * (every beat above 150 BPM is too dense, so every second beat; below 80 BPM every beat), a lead-in of 2 s, nothing in
 * the last 1.5 s, never the same lane three times running; jump = one lane (things to jump over).
 */
export function halfRhythmChart(o: { bpm: number; seconds: number; mode: HalfGameMode; seed?: number }): HalfRhythmNote[] {
  const bpm = Math.min(200, Math.max(60, Number.isFinite(o.bpm) && o.bpm > 0 ? o.bpm : 120));
  const beat = 60 / bpm;
  const every = bpm < 80 ? 1 : 2;
  const gap = beat * every;
  const r = rand((o.seed ?? 0) + Math.round(bpm * 7));
  const notes: HalfRhythmNote[] = [];
  let last = -1;
  let same = 0;
  for (let t = 2; t <= Math.max(2, o.seconds - 1.5); t += gap) {
    let lane = o.mode === 'jump' ? 1 : Math.floor(r() * 3);
    if (o.mode !== 'jump') {
      if (lane === last) same += 1;
      else same = 0;
      if (same >= 2) {
        lane = (lane + 1 + Math.floor(r() * 2)) % 3;
        same = 0;
      }
    }
    last = lane;
    notes.push({ t: Math.round(t * 1000) / 1000, lane });
  }
  return notes;
}

/** how a tap is judged: within this many seconds of the note it is a hit (generous: the game is easy) */
export const HALF_RHYTHM_WINDOW = 0.28;

/** the two stages from the member's saved songs: the oldest (the first trip's) and the newest (the 中級 one) */
export function halfGameStages<T extends { id: string; savedAt: string | null; bpm: number; seconds: number; url: string }>(songs: T[]): { song: T; seconds: number }[] {
  const saved = songs.filter((s) => s.url).slice().sort((a, b) => (a.savedAt ?? '').localeCompare(b.savedAt ?? ''));
  if (!saved.length) return [];
  const first = saved[0];
  const last = saved[saved.length - 1];
  const out = [{ song: first, seconds: Math.min(HALF_GAME_STAGE_SECONDS[0], Math.max(10, first.seconds || HALF_GAME_STAGE_SECONDS[0])) }];
  if (last.id !== first.id) out.push({ song: last, seconds: Math.min(HALF_GAME_STAGE_SECONDS[1], Math.max(10, last.seconds || HALF_GAME_STAGE_SECONDS[1])) });
  return out;
}

export const HalfGameMakeBody = z.object({
  world: z.enum(HALF_GAME_WORLDS),
  mode: z.enum(HALF_GAME_MODES),
  confirm: MakeConfirm,
});
export type HalfGameMakeBody = z.infer<typeof HalfGameMakeBody>;

export interface HalfGameView {
  /** the game kept in Bluena (the rhythm template's copy) */
  gameId: string;
  title: string;
  howTo: string;
  world: HalfGameWorld;
  mode: HalfGameMode;
  /** the looks the model filled (the template's own when it gave none) */
  colors: { bg: string; accent: string; good: string };
  /** made before (a replay of the scene): the same game, nothing charged */
  again: boolean;
}

// --- the craft ----------------------------------------------------------------------------------------------------

export const HalfCraftMakeBody = z.object({
  /** what the member said (「ペン」「扇子」…); empty = おまかせ */
  said: z.string().max(120).default(''),
  /** 「{animal}っぽくする？」〔する〕: {bati2}'s animal as the member knows it (H1 keeps it); empty / absent = 〔しない〕 */
  animal: z.string().max(20).optional(),
  confirm: MakeConfirm,
});
export type HalfCraftMakeBody = z.infer<typeof HalfCraftMakeBody>;

export interface HalfCraftView {
  /** the goods kept in Bluena (HALF_CRAFT_GOODS_KIND: the cut-out item itself) */
  goodsId: string;
  title: string;
  /** the cut-out picture (a PNG with no background) */
  url: string;
  again: boolean;
}

/**
 * the goods kind a 中級 craft is kept as: the shop's die-cut sticker — the cut-out item shown as it is, with no
 * background (the six kinds stay six; a kind of its own for 「品物そのもの」 waits for 上級, when selling is explained)
 */
export const HALF_CRAFT_GOODS_KIND = 'ステッカー' as const;

const OMAKASE_ITEMS = ['ペン', '扇子', '帽子', 'マグカップ', 'ランプ', 'ブローチ', 'リュック', 'スニーカー'];

/** what to paint: the member's words (the words check passed them), else a pick by the seed */
export function halfCraftWhat(said: string, seed = 0): string {
  const t = said.normalize('NFKC').trim();
  if (!t || /おまかせ|なんでも|何でも|まかせ/.test(t)) return OMAKASE_ITEMS[Math.abs(seed) % OMAKASE_ITEMS.length];
  return t.slice(0, 40);
}

/**
 * The picture's prompt on FLUX.2 klein: one product, alone, centred, on a plain light background (the cut-out takes it
 * off), in the app's soft illustrated style; the animal's motif when 〔する〕. No text, no logos, no people.
 */
export function halfCraftPrompt(o: { what: string; animal?: string | null }): string {
  const motif = o.animal ? `, designed with a cute ${o.animal} motif (shape, ears or pattern), still clearly the object` : '';
  return [
    `A single shop product: ${o.what}${motif}.`,
    'One object only, centred, whole and fully visible, three-quarter view, soft studio light, gentle shadow under it,',
    'plain light grey background, cute polished illustration style with clean edges, rich but soft colours.',
    'No text, no letters, no logos, no people, no hands, no packaging, no other objects.',
  ].join(' ');
}

/** the item's title as kept (the words as said, else the pick), with the animal when asked */
export function halfCraftTitle(what: string, animal?: string | null): string {
  return (animal ? `${animal}の${what}` : what).slice(0, 24);
}
