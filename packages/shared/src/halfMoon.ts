import { z } from 'zod';

/**
 * 半月編 (story P06/c01.md, M-R493〜M-R499; client 2026-12-11) — the foundation the scenes HALF-S001〜S010 build on.
 *
 *  - Rank: the first trip's magics are 初級; joining (the eclipse) makes the member 「ニュームーン（新月）」; the eight
 *    中級 magics make 「ハーフムーン（半月）」; 上級 (still to be written) 「フルムーン（満月）」. Shown as the moon's shape in the
 *    mana gem and the profile (art: design/story/out/half-gem-moon-phases-1.jpg, M-R499).
 *  - The eight 中級 magics in a fixed order (each uses the one before): voice → art → song → movie → radio → book → game → craft.
 *    The first (voice) follows {bati2}'s birth at once; each next one opens 88 minutes after the one before was learned,
 *    counted on the SERVER's clock (client decision 7). There is no mana skip (note 2).
 *  - Note 6 (M-R498): the tutorial's 中級 magics never use mana and are never remade — each is made exactly once
 *    (client decision 3); under the circle it says 「お試し（マナは使いません）」. From the second time on, 中級 costs mana.
 *  - {bati2} (the second companion) speaks in the script's middle tone; the winter / summer egg changes it like
 *    {bati}'s personalities do (BATI2_VARIANTS, bati2Line).
 */

export const RANKS = ['new', 'half', 'full'] as const;
export type Rank = (typeof RANKS)[number];
export const RANK_JA: Record<Rank, string> = { new: 'ニュームーン（新月）', half: 'ハーフムーン（半月）', full: 'フルムーン（満月）' };

/** the eight 中級 magics, in the script's fixed order (index + 1 = the step number) */
export const HALF_MAGICS = ['voice', 'art', 'song', 'movie', 'radio', 'book', 'game', 'craft'] as const;
export type HalfMagic = (typeof HALF_MAGICS)[number];
export const HALF_MAGIC_JA: Record<HalfMagic, string> = {
  voice: 'ボイス',
  art: 'アート',
  song: 'ソング',
  movie: 'ムービー',
  radio: 'ラジオ',
  book: 'ブック',
  game: 'ゲーム',
  craft: 'クラフト',
};
/** where each is learned (the script's planet for it) */
export const HALF_MAGIC_PLANET: Record<HalfMagic, string> = {
  voice: 'saturn',
  art: 'jupiter',
  song: 'mercury',
  movie: 'mars',
  radio: 'venus',
  book: 'pluto',
  game: 'neptune',
  craft: 'uranus',
};
export const HALF_STEPS = HALF_MAGICS.length;
/** 88 minutes after one is learned, the next opens */
export const HALF_WAIT_MS = 88 * 60_000;
/** the intermediate song's length in the tutorial (client decision 4) */
export const HALF_SONG_SECONDS = 20;
export const HALF_SONG_BPM = 135;

/** the scenes, in order; HALF-CLOCK is the shared wait between them */
export const HALF_SCENES = ['HALF-S001', 'HALF-S002', 'HALF-S003', 'HALF-S004', 'HALF-S005', 'HALF-S006', 'HALF-S007', 'HALF-S008', 'HALF-S009', 'HALF-S010', 'HALF-CLOCK'] as const;
export type HalfScene = (typeof HALF_SCENES)[number];
/** the scene that teaches step n (1 = voice … 8 = craft); S001 is the birth, S010 becoming ハーフムーン */
export const halfSceneOfStep = (n: number): HalfScene => `HALF-S${String(n + 1).padStart(3, '0')}` as HalfScene;

/** the member's place in the arc, as GET /me/half returns it */
export type HalfState = {
  /** null: not joined yet (no rank). A member who joined before this arc is 'new'. */
  rank: Rank | null;
  /** the 中級 magics learned so far, 0–8 */
  step: number;
  /** {bati2} has been born (HALF-S001 done) */
  born: boolean;
  /** when the next magic opens (ISO) — null when nothing waits (not started, open now, or all eight learned) */
  nextAt: string | null;
  /** the server's now (ISO), so the clock is counted on the server's time (client decision 7) */
  now: string;
  /** the next magic is open to learn now */
  open: boolean;
  /** the scene to resume in, if one was left in the middle */
  resume: HalfScene | null;
};

/** what the server keeps (users.rank / half_step / half_next_at; onboarding_json.half) */
export type HalfRow = { orderedAt: Date | string | null; rank: string | null; halfStep: number; halfNextAt: Date | string | null; born?: boolean; resume?: string | null };

export function effectiveRank(r: Pick<HalfRow, 'orderedAt' | 'rank'>): Rank | null {
  if ((RANKS as readonly string[]).includes(r.rank ?? '')) return r.rank as Rank;
  return r.orderedAt ? 'new' : null;
}

export function halfState(r: HalfRow, now = new Date()): HalfState {
  const rank = effectiveRank(r);
  const step = Math.max(0, Math.min(HALF_STEPS, r.halfStep | 0));
  const born = !!r.born;
  const nextMs = r.halfNextAt ? new Date(r.halfNextAt).getTime() : null;
  const waiting = nextMs != null && step < HALF_STEPS && nextMs > now.getTime();
  const open = !!rank && born && step < HALF_STEPS && !waiting;
  const resume = (HALF_SCENES as readonly string[]).includes(r.resume ?? '') ? (r.resume as HalfScene) : null;
  return { rank, step, born, nextAt: waiting ? new Date(nextMs!).toISOString() : null, now: now.toISOString(), open, resume };
}

/** may step `n` be marked learned now? (the server's check; a reason when not) */
export function canLearnHalf(r: HalfRow, n: number, now = new Date()): { ok: true } | { ok: false; why: 'not_member' | 'not_born' | 'order' | 'wait' | 'done' } {
  const s = halfState(r, now);
  if (!s.rank) return { ok: false, why: 'not_member' };
  if (!s.born) return { ok: false, why: 'not_born' };
  if (s.step >= HALF_STEPS) return { ok: false, why: 'done' };
  if (n !== s.step + 1) return { ok: false, why: 'order' };
  // the first magic (voice) follows the birth at once (HALF-S001's note: no wait)
  if (n > 1 && s.nextAt) return { ok: false, why: 'wait' };
  return { ok: true };
}

/** what learning step n writes: the new step, the next opening, and the rank when all eight are learned */
export function afterLearning(n: number, now = new Date()): { halfStep: number; halfNextAt: Date | null; rank: Rank | null } {
  if (n >= HALF_STEPS) return { halfStep: HALF_STEPS, halfNextAt: null, rank: 'half' };
  return { halfStep: n, halfNextAt: new Date(now.getTime() + HALF_WAIT_MS), rank: null };
}

export const HalfLearnParams = z.object({ n: z.coerce.number().int().min(1).max(HALF_STEPS) });
export const HalfResumeBody = z.object({ scene: z.enum(HALF_SCENES).nullable() });
export type HalfResumeBody = z.infer<typeof HalfResumeBody>;
/** HALF-S001's choice and the bati2's birth (kept in onboarding_json.half; the look itself is H1's) */
export const HalfBornBody = z.object({ egg: z.enum(['winter', 'summer']) });
export type HalfBornBody = z.infer<typeof HalfBornBody>;

// ---------------------------------------------------------------------------------------------------------------------
// {bati2}'s two tones (the script is written in the middle tone; M-R392's mechanism, like {bati}'s personalities)

export type Bati2Tone = 'winter' | 'summer';
export type Bati2VariantSet = Record<Bati2Tone, string>;

/**
 * Keyed by the script line as written (the middle tone). Winter: calm, a little cool, short praise 「……いいね」.
 * Summer: bright and hot, praise 「最高！」. One person, 僕, short and reliable either way; the sentence count never
 * changes. H1〜H6 add the lines of their scenes here (append only).
 */
export const BATI2_VARIANTS: Record<string, Bati2VariantSet> = {
  '……やあ。待たせたね、{name}。': { winter: '……やあ。待たせたね、{name}。', summer: 'やあ！　待たせたね、{name}！' },
  '僕の名前は、{bati2}。これから、よろしく。': { winter: '僕の名前は、{bati2}。……これから、よろしく。', summer: '僕の名前は、{bati2}！　これから、よろしく！' },
  'よろしく、先輩。': { winter: '……よろしく、先輩。', summer: 'よろしく、先輩！' },
  '8つ覚えたら、ハーフムーン。一緒に行こう。': { winter: '8つ覚えたら、ハーフムーン。……一緒に行こう。', summer: '8つ覚えたら、ハーフムーン！　一緒に行こう！' },
  // H2 (HALF-S003 / S005 / S007): the praise and the promises in each tone (the rest: bati2RuleTone)
  'いいね。じゃあ、そこに、僕と{name}を描こう。': { winter: '……いいね。じゃあ、そこに、僕と{name}を描こう。', summer: '最高！　じゃあ、そこに、僕と{name}を描こう！' },
  '……ここ、いつか、本当に行こう。': { winter: '……ここ、いつか、本当に行こう。', summer: 'ここ、いつか、本当に行こう！' },
  '……動いた。ここが、いちばん、いい。': { winter: '……動いた。ここが、いちばん、いい。', summer: '動いた！　ここが、いちばん、最高！' },
  '中級ムービー魔法は、絵を、本当に動かせるんだ。': { winter: '……中級ムービー魔法は、絵を、本当に動かせるんだ。', summer: '中級ムービー魔法は、絵を、本当に動かせるんだ！' },
  'でも、マナをたくさん使う。だから、いちばんの場面を、1つだけ選ぼう。': { winter: 'でも、マナをたくさん使う。……だから、いちばんの場面を、1つだけ選ぼう。', summer: 'でも、マナをたくさん使う！　だから、いちばんの場面を、1つだけ選ぼう！' },
  'よし。中級ムービー魔法で、動かそう。': { winter: '……よし。中級ムービー魔法で、動かそう。', summer: 'よし！　中級ムービー魔法で、動かそう！' },
  '……続きが、読みたくなる本だ。': { winter: '……続きが、読みたくなる本だ。', summer: '続きが、めちゃくちゃ読みたくなる本だ！' },
  '〈スペル〉——ここに、けしきを。': { winter: '〈スペル〉——ここに、けしきを。', summer: '〈スペル〉——ここに、けしきを。' },
  '〈スペル〉——ここに、しゅんかんを。': { winter: '〈スペル〉——ここに、しゅんかんを。', summer: '〈スペル〉——ここに、しゅんかんを。' },
  '〈スペル〉——ここに、時間を。': { winter: '〈スペル〉——ここに、時間を。', summer: '〈スペル〉——ここに、時間を。' },
  '〈スペル〉——ここに、つづきを。': { winter: '〈スペル〉——ここに、つづきを。', summer: '〈スペル〉——ここに、つづきを。' },
  // H3 / H4 (HALF-S002 / S004 / S006): the praise in each tone (the rest: bati2RuleTone)
  '……3つとも、いいたねだ。': { winter: '……3つとも、いいたねだ。', summer: '3つとも、最高のたねだ！' },
  '……いいね。ちゃんと、気持ちが、のってる。': { winter: '……いいね。ちゃんと、気持ちが、のってる。', summer: '最高！　ちゃんと、気持ちが、のってる！' },
  '……最高だ。': { winter: '……いいね。', summer: '最高だ！' },
  '……つなぎ目、わからないくらいだ。': { winter: '……つなぎ目、わからないくらいだ。', summer: 'つなぎ目、わからないくらいだ！' },
  '〈スペル〉——ここに、こころを。': { winter: '〈スペル〉——ここに、こころを。', summer: '〈スペル〉——ここに、こころを。' },
  '〈スペル〉——ここに、しらべを。': { winter: '〈スペル〉——ここに、しらべを。', summer: '〈スペル〉——ここに、しらべを。' },
  // H6: HALF-S010 (ハーフムーンになった, M-R500) and HALF-CLOCK
  '……あのページ、半分だけ、読めそうだ。': { winter: '……あのページ、半分だけ、読めそうだ。', summer: 'あのページ、半分だけ、読めそうだ！' },
  '……ここまで、早かったね。': { winter: '……ここまで、早かったね。', summer: 'ここまで、早かったね！' },
  'その前に……3つ目のたまごが、待ってるみたいだ。': { winter: 'その前に……3つ目のたまごが、待ってるみたいだ。', summer: 'その前に……3つ目のたまごが、待ってるみたいだ！' },
  '水盤の時計が0になったら、教えるよ。それまで、好きな星で遊ぼう。': { winter: '水盤の時計が0になったら、教える。……それまで、好きな星で遊ぼう。', summer: '水盤の時計が0になったら、教えるよ！　それまで、好きな星で遊ぼう！' },
  '次の魔法、覚えられるよ。': { winter: '……次の魔法、覚えられるよ。', summer: '次の魔法、覚えられるよ！' },
  // H5: HALF-S008 (ゲーム) and HALF-S009 (クラフト)
  '{name}の曲で、リズムゲームを作ろう。': { winter: '{name}の曲で、リズムゲームを作ろう。', summer: '{name}の曲で、リズムゲームを作ろう！' },
  '1面は、最初の旅の曲。2面は、この前の曲。': { winter: '1面は、最初の旅の曲。……2面は、この前の曲。', summer: '1面は、最初の旅の曲！　2面は、この前の曲！' },
  'どんな世界で、遊ぶ？': { winter: '……どんな世界で、遊ぶ？', summer: 'どんな世界で、遊ぶ？' },
  '遊び方は？': { winter: '遊び方は？', summer: '遊び方は、どうする？' },
  'いいね。主役は、{name}。僕も、出るよ。': { winter: '……いいね。主役は、{name}。僕も、出るよ。', summer: '最高！　主役は、{name}。僕も、出るよ！' },
  '〈スペル〉——ここに、リズムを。': { winter: '〈スペル〉——ここに、リズムを。', summer: '〈スペル〉——ここに、リズムを！' },
  '……クリア。さすがだ。': { winter: '……クリア。さすがだ。', summer: 'クリア！　さすがだ！' },
  '上級になったら、もっと自由に、どんなゲームでも作れるよ。': { winter: '上級になったら、もっと自由に、どんなゲームでも作れる。', summer: '上級になったら、もっと自由に、どんなゲームでも作れるよ！' },
  '海王星に、飛ばそう。': { winter: '……海王星に、飛ばそう。', summer: '海王星に、飛ばそう！' },
  '{name}のお店に並べる物を、一つ作ろう。': { winter: '{name}のお店に並べる物を、一つ作ろう。', summer: '{name}のお店に並べる物を、一つ作ろう！' },
  '何を作る？　ペン、扇子、帽子、服……なんでもいい。': { winter: '何を作る？　ペン、扇子、帽子、服……なんでもいい。', summer: '何を作る？　ペン、扇子、帽子、服……なんでもいいよ！' },
  '{animal}っぽくする？': { winter: '……{animal}っぽくする？', summer: '{animal}っぽくする？' },
  '〈スペル〉——ここに、かたちを。': { winter: '〈スペル〉——ここに、かたちを。', summer: '〈スペル〉——ここに、かたちを！' },
  '……いい店になってきた。': { winter: '……いい店になってきた。', summer: 'いい店になってきた！' },
  '天王星に、飛ばそう。': { winter: '……天王星に、飛ばそう。', summer: '天王星に、飛ばそう！' },
};

/** HALF-CLOCK: {bati2}'s words when the next magic opens (the notice and the glowing card, H6) */
export const HALF_READY_LINE = '次の魔法、覚えられるよ。';

/** a {bati2} line in its egg's tone (a line without its pair: by the small rule below, never changed in meaning) */
export function bati2Line(text: string, tone: Bati2Tone | null | undefined): string {
  if (!tone) return text;
  const v = BATI2_VARIANTS[text];
  if (v) return v[tone];
  return bati2RuleTone(text, tone);
}

/** the fallback: winter quiets a closing 「！」 to 「。」, summer lifts a closing 「。」 to 「！」 (only the last one) */
export function bati2RuleTone(text: string, tone: Bati2Tone): string {
  if (tone === 'winter') return text.replace(/！(?=[」』]?$)/u, '。');
  return text.replace(/。(?=[」』]?$)/u, '！');
}

/** the praise word each tone uses (the script: winter 「……いいね」, summer 「最高！」) */
export const BATI2_PRAISE: Record<Bati2Tone, string> = { winter: '……いいね', summer: '最高！' };

/** the approved reference art for the arc (M-R499; story design/story/out/) — use only these */
export const HALF_REF_ART = {
  eggs: 'half-eggs-winter-summer-1',
  bati2: ['half-bati2-winter-wolf-2', 'half-bati2-summer-cat-2', 'half-bati2-winter-penguin-2', 'half-bati2-summer-dragon-2'],
  gemPhases: 'half-gem-moon-phases-1',
  voiceSeeds: 'half-voice-seeds-2',
} as const;

// ---------------------------------------------------------------------------------------------------------------------
// H1 (HALF-S001): {bati2}'s birth — the winter / summer egg × the member's favourite animal, four forms to pick from
// (the food gacha's way, M-R373), painted in the approved references' style (HALF_REF_ART.bati2: 3〜4 heads, a little
// grander than {bati}, big eyes). Not charged, like every {bati} after the first.

/** the season of a {bati2} (its egg) */
export type Bati2Season = 'winter' | 'summer';
/** how many forms the egg shows (the food gacha's four) */
export const BATI2_FORMS = 4;
/** POST /me/bati/half — the egg and the animal as said (the animal's name only, M-R334's way) */
export const HalfBati2Body = z.object({ egg: z.enum(['winter', 'summer']), animal: z.string().trim().min(1).max(20) });
export type HalfBati2Body = z.infer<typeof HalfBati2Body>;
/** POST /me/bati/half/pick — the form tapped */
export const HalfBati2PickBody = z.object({ form: z.string().trim().min(1).max(40) });
export type HalfBati2PickBody = z.infer<typeof HalfBati2PickBody>;
/** POST /me/bati/half/name — {bati2}'s name */
export const HalfBati2NameBody = z.object({ name: z.string().trim().min(1).max(20) });
export type HalfBati2NameBody = z.infer<typeof HalfBati2NameBody>;

/**
 * The animal's name out of what was said (「ねこかな」「えっと、おおかみ！」 → ねこ / おおかみ): the words as said are shown
 * in the bubble, {animal} is the name only. Fillers and endings are taken off; what is left is kept as said.
 */
export function animalOf(said: string): string {
  let t = said.normalize('NFKC').trim().replace(/[\s　、。！!？?…・「」『』"]+/gu, '');
  t = t.replace(/^(えっと|えーと|あの|うーん|んー|そうだな|やっぱり?|好きな動物は|すきなどうぶつは|僕は|ぼくは|私は|わたしは|俺は|おれは)+/u, '');
  t = t.replace(/(が好き(です)?|がすき(です)?|かな|です|だよ|だね|がいい|にする|で|！)+$/u, '');
  return t.slice(0, 20) || said.trim().slice(0, 20);
}

/**
 * {bati2}'s voice: the client picks one per season among three candidates (decision 2, 2026-12-11; samples in the
 * scratchpad bati2-voices). Until a pick is filled here, {bati2}'s lines play as text (no voice) — never a guess.
 */
export const BATI2_VOICE: Record<Bati2Season, string | null> = { winter: null, summer: null };
/** the six candidates the client listens to (ElevenLabs shared voices, eleven_multilingual_v2): pick one per season */
export const BATI2_VOICE_CANDIDATES: Record<Bati2Season, { name: string; id: string }[]> = {
  winter: [
    { name: 'Yoru', id: 'JfRHpy2MoZGsfv5QZJWO' },
    { name: 'Sora', id: '4sirbXwrtRlmPV80MJkQ' },
    { name: 'Nayuta', id: 'ZcX76PwFSkrkyI78RBTK' },
  ],
  summer: [
    { name: 'Nagi', id: 'XyteuzpsRwhuNEnFiQlX' },
    { name: 'Minto', id: 'lfG6BR3yQRoBrnUm4Z8N' },
    { name: 'Masaki', id: 'WgK8RclhnOEJ7ks32p7h' },
  ],
};

/**
 * HALF-S001 plays when an Obolo Order first enters the Moon temple on a day after the one he joined (the script:
 * 「入会の次の日、招待状のくだり（SYS-S004）のあと」 — the invitation scene plays when he opens the invitation card, so
 * the day after joining is the gate), until {bati2} is born. Days are the member's own calendar days.
 */
export function halfBirthDue(m: { ordered: boolean; orderedAt: string | Date | null | undefined; born: boolean }, now = new Date()): boolean {
  if (!m.ordered || m.born || !m.orderedAt) return false;
  const at = new Date(m.orderedAt);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return day(now) > day(at);
}

// ---------------------------------------------------------------------------------------------------------------------
// H6: the clock between the magics (HALF-CLOCK) and the moon in the mana gem (the rank)

/** the moon's shape in the mana gem: none (not a member yet), new, half, full (art: half-gem-moon-phases-1, M-R499) */
export type MoonPhase = 'new' | 'half' | 'full';
export const moonPhaseOf = (rank: Rank | null | undefined): MoonPhase | null => (rank === 'half' || rank === 'full' || rank === 'new' ? rank : null);

/**
 * What the clock shows at `now` (ms, already on the server's time — see halfSkew):
 *  - 'none': nothing to wait for (not a member, {bati2} not born, all eight learned)
 *  - 'wait': the next magic opens in `left` ms
 *  - 'ready': the next magic can be learned (the glowing card; the notice once it turns)
 * `next` is the magic that comes next (1-based step), null when all eight are learned.
 */
export type HalfClockFace = { mode: 'none' | 'wait' | 'ready'; left: number; next: number | null; magic: HalfMagic | null };
export function halfClockFace(s: Pick<HalfState, 'rank' | 'born' | 'step' | 'nextAt'> | null | undefined, now: number): HalfClockFace {
  if (!s || !s.rank || !s.born || s.step >= HALF_STEPS) return { mode: 'none', left: 0, next: null, magic: null };
  const next = s.step + 1;
  const magic = HALF_MAGICS[s.step];
  const at = s.nextAt ? Date.parse(s.nextAt) : NaN;
  if (Number.isFinite(at) && at > now) return { mode: 'wait', left: at - now, next, magic };
  return { mode: 'ready', left: 0, next, magic };
}

/** the server's clock minus this phone's, from a state just read (so the count follows the server: client decision 7) */
export const halfSkew = (s: Pick<HalfState, 'now'>, readAt = Date.now()): number => {
  const t = Date.parse(s.now);
  return Number.isFinite(t) ? t - readAt : 0;
};
