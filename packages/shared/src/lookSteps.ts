import { z } from 'zod';
import type { BatiEggKind } from './batiPersona';

/**
 * Client 2026-11-27 (story M-R334): changing a look step by step — {bati}'s 「進化」 and the member's own 「変身」.
 * One rule: say how to change it FROM THE LOOK IT HAS NOW (by voice / words, or with a reference picture). Each step
 * paints one picture from the picture before (LOOK_STEP_MODEL), costs one step's mana (MakeKind 'lookStep') and counts
 * down from LOOK_STEP_MAX; after every step the two choices stay (decide / change again) until the last step, where only
 * deciding is left. Day 2 on the Moon uses it for {bati} (D03-S005b; one's own look there is the planet gacha since 2026-12-01, lookGacha.ts — its
 * pick ends the round at once), and an Obolo Order member's later change of their
 * profile uses the same round (LookStepsService.open starts a new one).
 * Everything here is pure: the counter, the choices, what a step may do — the server (apps/api look/steps.service.ts)
 * and the screen (apps/web components/look/LookSteps.tsx) both follow it.
 */

/** the steps of one round (進化 / 変身 あと◯回). Client 2026-11-29 (M-R364): 8 → 4 */
export const LOOK_STEP_MAX = 4;
/** client 2026-11-27: every evolve / transform step is FLUX.2 klein 4B, an edit of the current picture */
export const LOOK_STEP_MODEL = 'runware:400@4';
/**
 * client 2026-11-27 (confirmed): the one picture a {bati} is born with is Seedream 5.0 Flash — "the food itself as a
 * character", 2D anime (scripts/art-lab/runware_bati_food.py). Every later step is LOOK_STEP_MODEL.
 */
export const BATI_BIRTH_MODEL = 'bytedance:seedream@5.0-flash';
export const LOOK_STEP_WHOS = ['bati', 'self'] as const;
export type LookStepWho = (typeof LOOK_STEP_WHOS)[number];

/** one round's state: the steps used, decided or not, and the picture it has now (none: the look worn) */
export interface LookStepState {
  used: number;
  fixed: boolean;
  url?: string | null;
  /** the pictures before the one it has now, oldest first (null: the look worn when the round began) — 〔↶ ひとつ前の姿にもどす〕 */
  back?: (string | null)[];
}
export const EMPTY_LOOK_STEPS: LookStepState = { used: 0, fixed: false, url: null };

const clampUsed = (used: number, max: number) => Math.max(0, Math.min(max, Math.floor(Number.isFinite(used) ? used : 0)));

/** the steps left (「あと◯回」) */
export function lookStepsLeft(used: number, max: number = LOOK_STEP_MAX): number {
  return max - clampUsed(used, max);
}

/** another step may be made: not decided yet and some are left */
export function canLookStep(s: Pick<LookStepState, 'used' | 'fixed'>, max: number = LOOK_STEP_MAX): boolean {
  return !s.fixed && lookStepsLeft(s.used, max) > 0;
}

/** the round after one step painted `url` (throws when no step is left: the caller refuses before painting) */
export function afterLookStep(s: LookStepState, url: string, max: number = LOOK_STEP_MAX): LookStepState {
  if (!canLookStep(s, max)) throw new Error('LOOK_STEPS_DONE');
  return { used: clampUsed(s.used, max) + 1, fixed: false, url, back: [...(s.back ?? []), s.url ?? null] };
}

/** 〔↶ ひとつ前の姿にもどす〕 (M-R338) may be pressed: something changed in this round and it is not decided */
export const canLookStepBack = (s: Pick<LookStepState, 'fixed' | 'back'>): boolean => !s.fixed && (s.back?.length ?? 0) > 0;

/** one picture back: the look before the last step (the steps used and their mana do not come back) */
export function backLookStep(s: LookStepState): LookStepState {
  if (!canLookStepBack(s)) throw new Error('LOOK_STEPS_NO_BACK');
  const back = s.back ?? [];
  return { ...s, url: back[back.length - 1], back: back.slice(0, -1) };
}

/**
 * the choices under the picture: before the first step none (the first wish is asked at once); after each step
 * 〔decide〕 and 〔again〕; after the last step only 〔decide〕 (and OBOLON's 「、、、今日の魔法は、ここまでだ。」: `last`)
 */
export function lookStepChoices(s: Pick<LookStepState, 'used' | 'fixed'>, max: number = LOOK_STEP_MAX): { decide: boolean; again: boolean; last: boolean } {
  const used = clampUsed(s.used, max);
  if (s.fixed) return { decide: false, again: false, last: false };
  return { decide: used > 0, again: used > 0 && used < max, last: used >= max };
}

/** the mana a round took so far: its steps only (the gacha's re-rolls and the confirmation are their own makings) */
export const lookStepsMana = (used: number, stepMana: number): number => Math.round(clampUsed(used, LOOK_STEP_MAX) * stepMana * 10) / 10;

/** 月のたまご＝♀、太陽のたまご＝♂ (shown only as a small mark beside {bati} once it is born; never drawn into its picture) */
export const eggMark = (egg: BatiEggKind | 'earth' | null | undefined): '♀' | '♂' => (egg === 'sun' ? '♂' : '♀');

/**
 * The favourite food's NAME out of the sentence as it was said (「ゼロ時零分カレーだよ。」 → カレー): the server asks the
 * language model (packages/ai foodNameOf) and falls back on this — the plain rules: the lead-in and the sentence ending
 * are cut, and of what is left the last run of words is taken. Never empty: an answer it cannot cut stays as said.
 */
export function foodNameByRules(said: string): string {
  const raw = said.normalize('NFKC').trim();
  let s = raw.replace(/[。．.!！?？♪〜~…\s]+$/u, '');
  // the lead-in: 「えっと、」「好きな食べ物は」「わたしは」
  s = s.replace(/^(えーっと|えっと|えーと|ええと|あの|うーん|んー|そうだな|そうですね)[、,\s]*/u, '');
  s = s.replace(/^(私|わたし|僕|ぼく|俺|おれ|うち|自分)(の|は|が)?[、,\s]*/u, '');
  s = s.replace(/^(好きな|すきな)?(食べ物|たべもの|食べもの)(は|って|なら)?[、,\s]*/u, '');
  // the ending: 「〜だよ」「〜です」「〜が好き」「〜かな」
  for (let k = 0; k < 3; k++) {
    s = s.replace(/(が|は)?(一番|いちばん|大|だい)?(好き|すき)(です|だ|かな|だよ|だね|なんだ|なの)?$/u, '');
    s = s.replace(/(だよね|だよ|だね|ですね|ですよ|です|でしょう|だと思う|だと思います|かなあ|かなぁ|かな|やで|やな|だな|だ|よ|ね)$/u, '');
    s = s.replace(/[、,。\s]+$/u, '');
  }
  // 「零時零分カレー」 style noise in front: of several parts, the last one
  const parts = s.split(/[、,\s]+/u).filter(Boolean);
  s = parts.length ? parts[parts.length - 1] : s;
  // a clock time heard in front (the phone's own voice-over, 「ゼロ時零分」)
  s = s.replace(/^[0-9０-９零〇ゼロ一二三四五六七八九十]+時([0-9０-９零〇ゼロ一二三四五六七八九十半]+分)?/u, '');
  s = s.trim();
  return (s || raw).slice(0, 40);
}

const Picture = z.object({ mime: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().min(100).max(2_000_000) });

/**
 * one step: whose look, how to change it from the look it has now, and (optional) a reference picture — never stored —
 * with `part`, which part of it to use (client 2026-11-29: 「この髪型」「この服の色」, said after OBOLON's
 * 「、、、この画像の、どの部分を、参照すればいい？」; only with a picture)
 */
export const LookStepBody = z.object({
  who: z.enum(LOOK_STEP_WHOS),
  wish: z.string().trim().max(120).default(''),
  image: Picture.optional(),
  part: z.string().trim().max(60).optional(),
});
export type LookStepBody = z.infer<typeof LookStepBody>;

/** the look chosen out of a pull (the planet's 8, shared lookGacha.ts) becomes the round's picture */
export const LookBaseBody = z.object({ mediaId: z.string().uuid() });
export type LookBaseBody = z.infer<typeof LookBaseBody>;

export const LookWhoBody = z.object({ who: z.enum(LOOK_STEP_WHOS) });
export type LookWhoBody = z.infer<typeof LookWhoBody>;

/** a round as the screen sees it */
export interface LookStepView {
  used: number;
  left: number;
  fixed: boolean;
  /** the picture it has now */
  url: string | null;
  /** 〔↶ ひとつ前の姿にもどす〕 is there */
  canBack?: boolean;
}
/** what the screen is told after anything that moved a round */
export interface LookStepResult {
  who: LookStepWho;
  steps: LookStepView;
  /** the mana this call took from the gem (0: nothing) */
  mana: number;
}
/** both rounds and what each thing costs now (the live prices) */
export interface LookStepsInfo {
  bati: LookStepView;
  self: LookStepView;
  prices: { step: number; fix: number; birth: number };
}

/**
 * the small count at the screen's edge (M-R364): nothing before the first change, then 「あと3回」「あと2回」「あと1回」;
 * nothing once none is left (only deciding remains) or the round is decided
 */
export function lookStepsLeftLabel(s: Pick<LookStepState, 'used' | 'fixed'>, max: number = LOOK_STEP_MAX): string | null {
  const used = clampUsed(s.used, max);
  const left = max - used;
  if (s.fixed || used === 0 || left <= 0) return null;
  return `あと${left}回`;
}

export const lookStepView = (s: LookStepState, worn: string | null, max: number = LOOK_STEP_MAX): LookStepView => ({
  used: clampUsed(s.used, max),
  left: lookStepsLeft(s.used, max),
  fixed: !!s.fixed,
  url: s.url ?? worn,
  canBack: canLookStepBack(s),
});

/**
 * client 2026-12-11 (AC world style): the first {bati}'s and {bati2}'s births in the painterly AC world touch — behind a
 * switch until the client's OK. The server's BATI_LOOK=ac turns it on for everyone; a tester can turn it on for their
 * own account (〔バティを新しい絵で〕, kept as `sys.batiAc` = '1'). Off: the classic births, unchanged.
 * The models (the Bati AC lab, design/style-ac/bati2-lab): see BATI_AC_MODEL / BATI2_AC_MODEL.
 */
export const BATI_AC_KEY = 'sys.batiAc';
/**
 * the AC births' painters (the Bati AC lab 2026-12-11, design/style-ac/bati2-lab/lab.md, the same 8 trait sets each):
 * the first {bati} (a food, round and small) on Seedream 5.0 Flash with the AC references — painterly 8/8, the food
 * right 8/8, ≈¥3 a form (≈¥12 a birth, the same as now); {bati2} (an animal, 3〜4 heads) on GPT-Image-2.5 Sunburst —
 * the animal right 8/8 and the closest to the AC sheets, ≈¥5.3 a form (≈¥21 a birth); the cheaper ones turned 2〜5 of
 * the 8 animals into another one (an elephant into a cat, a shark into a hedgehog, a beetle into the spiky ball)
 */
export const BATI_AC_MODEL = 'bytedance:seedream@5.0-flash';
/**
 * client 2026-12-11 ({bati2} at ≤ ¥12 a birth, design/style-ac/bati2-lab2, 10 whole births × 4 methods): the member's
 * animal word read into an English species + its features, one base of that species painted ONCE on GPT-Image-2.5
 * Sunburst (BATI2_BASE_MODEL, ≈¥5.3, kept and shared by everyone who names that species), then the four forms as
 * Seedream 5.0 Flash edits of the base (BATI2_AC_MODEL, ≈¥3 a form, ≈¥12 a birth): the animal right 40/40, the closest
 * of the ≤ ¥12 methods to the AC sheets (and to the ¥21 Sunburst births). No base (the word not read, the base painter
 * away): the forms on Seedream with the species locked in the prompt.
 */
export const BATI2_AC_MODEL = 'bytedance:seedream@5.0-flash';
export const BATI2_BASE_MODEL = 'openai:gpt-image@2.5-sunburst';
export function batiAcOn(u: { tester?: boolean | null; flag?: string | null } | null | undefined, switchOn: string | undefined): boolean {
  if ((switchOn ?? '').trim().toLowerCase() === 'ac') return true;
  return !!u?.tester && u.flag === '1';
}
/** POST /me/tester/bati-ac — a tester's own switch */
export const TesterBatiAcBody = z.object({ on: z.boolean() });
export type TesterBatiAcBody = z.infer<typeof TesterBatiAcBody>;
