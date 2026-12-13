import { HALF_STEPS } from './halfMoon';
import { JOURNEY_DONE, JOURNEY_PAYMENT } from './journey';

/**
 * The journey in 24 chapters (章) — client 2026-12-11: the ONE table that says what each part of the story is, what it
 * opens, which of the app's latest parts it plays on, how long the member waits before it, and how far it is built.
 * The tester panel (components/TesterBar.tsx), the review page (/kakunin-5798f28713), the screenshot runs
 * (apps/web/scripts/chapter-shots.mjs) and docs/journey/chapters.md read it; change a chapter here, never in those.
 *
 * A chapter is not a day. The real waits stay their own rules: 24 hours between the first trip's chapters (journey.ts,
 * JOURNEY_WAIT_MS), none inside chapter 8 (JOURNEY_STRAIGHT_ON), 88 minutes between the 半月編's magics (HALF_WAIT_MS).
 *
 * Where an account is (chapterOf) — no migration, read from what is stored already:
 *   journeyDay 1–7 → chapter 1–7 · journeyDay 8–11 (the fast-forward, the old 9 / 10, the Sun day) → chapter 8 ·
 *   journey done + Obolo Order → chapter 9 + half_step (0 … 7) · half_step 8 (ハーフムーン) → chapter 16's end, then 17 (not
 *   written yet) · journey done without the Eclipse (a resident) → chapter 8 (the Eclipse can be taken any time).
 */

export type ChapterArc = 'first' | 'half' | 'full';
export type ChapterStatus = 'built' | 'partly' | 'not_yet';

export interface Chapter {
  n: number;
  arc: ChapterArc;
  /** the button's name: 「3章 土星」 */
  title: string;
  /** what happens, in the client's words */
  summary: string;
  /** the script's scenes it plays (ids or prefixes, as in public/story/index.json) */
  scenes: string[];
  /** what opens for the member in this chapter */
  opens: string[];
  /** the app's latest parts it is played on (never a copy of them: the story is a thin layer over these) */
  parts: string[];
  /** the wait before it starts */
  wait: string;
  status: ChapterStatus;
  /** what is not done yet, when partly built */
  todo?: string;
}

const W24 = '前の章のあと、24時間（〔明日まで待てない〕で飛ばせる）';
const W88 = '前の魔法を覚えてから88分（サーバーの時刻）';

export const CHAPTERS: readonly Chapter[] = [
  {
    n: 1,
    arc: 'first',
    title: '地球',
    summary: '招待状が届く。本部の門でMONBAN、地球の神殿でOBOLON。8つの謎の札と、招待者からの手紙とマナジェム。',
    scenes: ['D01-'],
    opens: ['名前', 'マナジェム'],
    parts: ['物語の会話（TalkScene：話す人のズーム・カメラ）', 'チェック画面とオープニング映像'],
    wait: '最初（待ちなし）',
    status: 'built',
  },
  {
    n: 2,
    arc: 'first',
    title: '地球・月',
    summary: '宇宙行きの切符。KIMORINとロケットで月へ。ペルソナ（姿）を作り、好きな食べ物からバティが生まれる。',
    scenes: ['D02-', 'D03-'],
    opens: ['ペルソナ（姿：v1plus）', 'バティ（1体目）', 'バティとのチャット', 'ダチ（チャット：招待した人・KIMORIN）'],
    parts: ['姿のガチャ（v1plus）', 'バティのたまご・ガチャ', '月の神殿', 'ロケットの映像'],
    wait: W24,
    status: 'built',
  },
  {
    n: 3,
    arc: 'first',
    title: '土星',
    summary: 'Bluenaの投影。土星でたこ焼きブラザー・シスター。サイファー、レース、上空と広場。はじめてのコロリン。',
    scenes: ['D04-'],
    opens: ['土星', 'コロリン', 'ボイス魔法'],
    parts: ['土星のホーム（最新：DJソファ・レコードカート）', 'サイファー（DJソファ）', 'レース（RaceView）', '上空（SkyJump）', 'ロケットの映像（音つき）'],
    wait: W24,
    status: 'built',
  },
  {
    n: 4,
    arc: 'first',
    title: '木星・スペルブック',
    summary: '木星で大根カイザー。ショータイムとプロペラ機。アート魔法。OBOLONからスペルブックを受け取る。',
    scenes: ['D05-'],
    opens: ['木星', 'アート魔法', 'スペルブック（〔書きこむ〕で保存）', '錬成陣', 'Oboloカード'],
    parts: ['木星のホーム（最新）', 'JupiterShow（ショー・森の旅）', 'アトリエ（錬成陣・スペルの札）', 'スペルブック'],
    wait: W24,
    status: 'built',
  },
  {
    n: 5,
    arc: 'first',
    title: '水星・ブルーナ',
    summary: '水星でフリージー。船のパレードと島めぐり。ソング魔法（BPM 135）。Bluenaを受け取る。',
    scenes: ['D06-'],
    opens: ['水星', 'ソング魔法', 'Bluena'],
    parts: ['水星のホーム（最新）', 'MercuryShow（パレード・島めぐり）', 'アトリエ', 'Bluena'],
    wait: W24,
    status: 'built',
  },
  {
    n: 6,
    arc: 'first',
    title: '火星',
    summary: '火星でヒポキン。空のドライブインシアターとUFOチェイス。ムービー魔法（アート魔法でカットを描いてから、ムービー魔法で動かす：M-D001）。夜、スペルブックの金色のページ。',
    scenes: ['D07-'],
    opens: ['火星', 'ムービー魔法', '金色のページ'],
    parts: ['火星のホーム（最新）', 'MarsShow（シアター・UFOチェイス）', 'アトリエ', 'スペルブック（金色のページ）'],
    wait: W24,
    status: 'built',
  },
  {
    n: 7,
    arc: 'first',
    title: '金星',
    summary: '金星でボスGたち。ダイヤルと雲のサーフィン。ラジオ魔法：コロリンを流し、1周目の水星の曲をかけて、録音を止める。',
    scenes: ['D07V-'],
    opens: ['金星', 'ラジオ魔法', 'DJブース'],
    parts: ['金星のホーム（最新）', 'VenusShow（ダイヤル・雲のサーフィン）', 'DJブース（MoonDjBooth の物語モード）'],
    wait: W24,
    status: 'built',
  },
  {
    n: 8,
    arc: 'first',
    title: '早送り・地球・太陽・エクリプス',
    summary:
      '冥王星・海王星・天王星を早送り。10日目の夜（月：壁のMONBAN）。地球の神殿でマナの表、88円、支払い。黒い玉（OBOLON）で太陽へ。光の大樹とエクリプス。本部の門で1周目のエンディング。',
    scenes: ['M-FAST-', 'D08-', 'M-END-'],
    opens: ['冥王星・海王星・天王星', 'マナの表', 'Obolo Order（エクリプス）', '入会後の最初の訪問（3つの星）'],
    parts: ['早送り（FastForward：各星の最新のホーム）', 'マナの表（ManaTable）', '支払い（EclipsePay）', '依頼主の88円の曲'],
    wait: `${W24}。章の中は待ちなし（早送りから太陽まで続けて）`,
    status: 'built',
  },
  {
    n: 9,
    arc: 'half',
    title: '月・2つ目のたまご・中級ボイス',
    summary: '入会の次の日、月の神殿で冬／夏のたまご×好きな動物から、2体目の相方（バティ2）。半月編のはじまり。中級ボイス魔法（声のたね3つ）。',
    scenes: ['HALF-S001', 'HALF-S002', 'HALF-CLOCK'],
    opens: ['バティ2（2体目の相方）', '〔相方を入れかえる〕', '声のたね（3つ）', '中級ボイス魔法'],
    parts: ['バティのガチャ（BatiGacha）', '右下のバティ（相方の入れかえ）', '声のたねの録音', '銀の錬成陣'],
    wait: '入会（エクリプス）の次の日',
    status: 'partly',
    todo: 'バティ2の声（依頼主が選ぶ）。画面での確認',
  },
  {
    n: 10,
    arc: 'half',
    title: '中級アート',
    summary: '木星で中級アート魔法（アングルの札・GPT-Image-2.5 Sunburst）。OBOLONがバティ2にコンパスを渡す。',
    scenes: ['HALF-S003'],
    opens: ['中級アート魔法', 'コンパス'],
    parts: ['作品カード（WorkCard）', 'コンパス（BatiCompass）', '銀の錬成陣'],
    wait: W88,
    status: 'partly',
    todo: 'コンパスの移動（M-R503）。スペルの札をアトリエ経由に',
  },
  { n: 11, arc: 'half', title: '中級ソング', summary: '水星で中級ソング魔法（20秒・BPM 135、木星でもらったコンパス）。', scenes: ['HALF-S004'], opens: ['中級ソング魔法'], parts: ['作品カード', 'コンパス', 'ElevenLabs Music'], wait: W88, status: 'partly', todo: '画面での確認' },
  {
    n: 12,
    arc: 'half',
    title: '中級ムービー',
    summary: '火星で中級ムービー魔法（いつものMVから、いちばんの場面を1つ選び、中級アート魔法で描き直して、画像から動画で本当に動かす：M-D001）。',
    scenes: ['HALF-S005'],
    opens: ['中級ムービー魔法'],
    parts: ['MVの仕組み', '作品カード', '画像→動画（中級ムービー魔法：half-motion）'],
    wait: W88,
    status: 'partly',
    todo: '参考MVを読む手順（M-R503）',
  },
  { n: 13, arc: 'half', title: 'ラジオ', summary: '金星で中級ラジオ：1周目の曲と2周目の曲を、135でつなぐ。', scenes: ['HALF-S006'], opens: ['中級ラジオ魔法'], parts: ['DJブース（MoonDjBooth の物語モード）'], wait: W88, status: 'partly', todo: '画面での確認' },
  { n: 14, arc: 'half', title: 'ブック', summary: '冥王星で中級ブック魔法（漫画のページ）。', scenes: ['HALF-S007'], opens: ['中級ブック魔法'], parts: ['作品カード'], wait: W88, status: 'partly', todo: '画面での確認' },
  {
    n: 15,
    arc: 'half',
    title: 'ゲーム',
    summary: '海王星で中級ゲーム魔法（自分の曲で遊ぶリズムゲーム、2面）。',
    scenes: ['HALF-S008'],
    opens: ['中級ゲーム魔法'],
    parts: ['ゲームのひな形（rhythm）'],
    wait: W88,
    status: 'partly',
    todo: 'Bluenaに残るゲームを、遊んだものと同じにする',
  },
  {
    n: 16,
    arc: 'half',
    title: 'クラフト・ハーフムーン・月の中',
    summary: '天王星で中級クラフト魔法。ハーフムーンになる。月の裏へ行き、月の中（ナガレの大樹）に入り、3つ目のたまごを手に入れる。',
    scenes: ['HALF-S009', 'HALF-S010', 'HALF-S011'],
    opens: ['中級クラフト魔法', 'ハーフムーン（ランク）', '3つ目のたまご'],
    parts: ['切り抜き・グッズ', 'マイショップ', 'マナジェム（月の形）', 'スペルブック（金色のページ・銀）'],
    wait: W88,
    status: 'partly',
    todo: 'S010の終わりの差しかえとS011「月の中へ」（M-R501、絵 moonin-treebig-3）',
  },
  { n: 17, arc: 'full', title: 'フルムーン編・上級ボイス', summary: 'フルムーン編のはじまり。上級ボイス魔法。', scenes: [], opens: ['上級ボイス魔法'], parts: [], wait: 'これから決める', status: 'not_yet' },
  { n: 18, arc: 'full', title: '上級アート', summary: '上級アート魔法。', scenes: [], opens: ['上級アート魔法'], parts: [], wait: 'これから決める', status: 'not_yet' },
  { n: 19, arc: 'full', title: '上級ソング', summary: '上級ソング魔法。', scenes: [], opens: ['上級ソング魔法'], parts: [], wait: 'これから決める', status: 'not_yet' },
  { n: 20, arc: 'full', title: '上級ムービー', summary: '上級ムービー魔法。', scenes: [], opens: ['上級ムービー魔法'], parts: [], wait: 'これから決める', status: 'not_yet' },
  { n: 21, arc: 'full', title: 'かんたんDJレッスン', summary: 'かんたんDJレッスン。', scenes: [], opens: ['DJレッスン'], parts: ['DJブース'], wait: 'これから決める', status: 'not_yet' },
  { n: 22, arc: 'full', title: '上級ゲーム', summary: '上級ゲーム魔法。', scenes: [], opens: ['上級ゲーム魔法'], parts: [], wait: 'これから決める', status: 'not_yet' },
  { n: 23, arc: 'full', title: 'クラフト・全惑星で売る', summary: 'クラフト魔法から、全部の惑星で売れる機能がひらく。', scenes: [], opens: ['全惑星で売る'], parts: [], wait: 'これから決める', status: 'not_yet' },
  { n: 24, arc: 'full', title: '上級ペルソナ・エンディング', summary: '上級ペルソナ魔法。エンディング。そのまま地球に戻り、コスモスのくだりへ。', scenes: [], opens: ['上級ペルソナ魔法', 'コスモス'], parts: [], wait: 'これから決める', status: 'not_yet' },
];

export const CHAPTER_COUNT = CHAPTERS.length;
export const LAST_BUILT_CHAPTER = Math.max(...CHAPTERS.filter((c) => c.status !== 'not_yet').map((c) => c.n));
export const ARC_JA: Record<ChapterArc, string> = { first: '1周目', half: '半月編（中級）', full: 'フルムーン編（上級）' };

export function chapter(n: number): Chapter | undefined {
  return CHAPTERS.find((c) => c.n === n);
}

/** everything open when a chapter starts (what the chapters before it opened) */
export function opensBefore(n: number): string[] {
  return CHAPTERS.filter((c) => c.n < n).flatMap((c) => c.opens);
}

/** the first trip's chapter a journey day belongs to (1–7 the same; 8–11 = chapter 8) */
export function chapterOfJourneyDay(day: number): number {
  if (day <= 1) return 1;
  if (day <= 7) return day;
  return 8;
}

/** the journey day a first-trip chapter starts on (chapter 8 starts on day 8: the fast-forward) */
export function journeyDayOfChapter(n: number): number {
  return Math.max(1, Math.min(8, n));
}

/** where an account is, in chapters (see the header) */
export function chapterOf(u: { journeyDay: number; orderedAt?: string | Date | null; halfStep?: number | null }): number {
  if (u.journeyDay < JOURNEY_DONE) return chapterOfJourneyDay(u.journeyDay);
  if (!u.orderedAt) return 8;
  const step = u.halfStep ?? 0;
  return step >= HALF_STEPS ? 17 : 9 + step;
}

/** which chapter a script scene is in (null: not in a chapter, e.g. the SYS notices or the first visits after joining) */
export function sceneChapter(id: string): number | null {
  for (const c of CHAPTERS) if (c.scenes.some((s) => (s.endsWith('-') ? id.startsWith(s) : id === s))) return c.n;
  return null;
}

/**
 * The state a tester's 「N章」 seeds on the server (TesterService.chapter): the journey day, the Eclipse, the 半月編's
 * step, {bati2}, and the story flags the chapters before it would have left (kept small: the flags later chapters read).
 * The works made on the way (songs, art, the MV) are not painted — a chapter that needs one asks for a new one, as the
 * members' do when theirs is missing.
 */
export type ChapterSeed = {
  journeyDay: number;
  ordered: boolean;
  bati: boolean;
  bati2: boolean;
  halfStep: number;
  rank: 'half' | null;
  flags: Record<string, string>;
};

/** the story flags each chapter leaves (cumulative into the next ones' seed) */
const CHAPTER_FLAGS: Record<number, Record<string, string>> = {
  // the values the story itself saves (a choice keeps its label, atelierReport keeps made / none …), so a later branch reads
  // them as a played day would leave them
  1: { 'd1.choice1': '行きたい', 'd1.f_d01_ticket': '切符を受け取る' },
  2: { 'd2.f_egg': 'moon' },
  3: { 'd3.f_d04_bluena': 'true' },
  4: { 'd4.f_spellbook': 'true', 'd4.f_d05_art': 'made', 'd4.f_d05_from': 'colorin' },
  5: { 'd5.f_bluena': 'true', 'd5.f_d06_song': 'made', 'd5.f_d06_jacket': 'd05art' },
  6: { 'd6.f_d07_golden': 'true' },
  8: { 'd8.f_m_fast_done': 'true', 'd8.f_m_pluto_done': 'true', 'd8.f_m_neptune_done': 'true', 'd8.f_m_uranus_done': 'true' },
};

/**
 * 〔コスモス後〕 (client 2026-12-13): the base the client builds on before the story is re-cut — every finished part at its
 * newest and on, and NO story at all (no scene ever starts: firstVisit, the days after joining, the 半月編's scenes …).
 * The tester's 〔コスモス後〕 writes this key; the screens read it with isCosmosAfter. Kept in the story (sys.*), so it shows
 * on Me and the server can read it too; 〔最初から〕 / any 〔N章〕 clears it (they start from a clean account).
 */
export const COSMOS_AFTER_KEY = 'sys.cosmos';
export function isCosmosAfter(story: Record<string, string> | null | undefined): boolean {
  return story?.[COSMOS_AFTER_KEY] === 'true';
}
/** what 〔コスモス後〕 adds on top of the chapters' flags: the marker, the three first visits seen, the pouch on (shared/pouch.ts POUCH_SWITCH_KEY) */
const COSMOS_AFTER_FLAGS: Record<string, string> = {
  [COSMOS_AFTER_KEY]: 'true',
  'sys.f_m_pluto_firstvisit_seen': 'true',
  'sys.f_m_neptune_firstvisit_seen': 'true',
  'sys.f_m_uranus_firstvisit_seen': 'true',
  'sys.pouch': '1',
};

export function chapterSeed(n: number | 'cosmos'): ChapterSeed {
  const upTo = n === 'cosmos' ? CHAPTER_COUNT + 1 : n;
  const flags = Object.assign({}, ...Object.entries(CHAPTER_FLAGS).filter(([k]) => Number(k) < upTo).map(([, v]) => v)) as Record<string, string>;
  if (n === 'cosmos') return { journeyDay: JOURNEY_DONE, ordered: true, bati: true, bati2: true, halfStep: HALF_STEPS, rank: 'half', flags: { ...flags, ...COSMOS_AFTER_FLAGS } };
  if (n <= 8) return { journeyDay: journeyDayOfChapter(n), ordered: false, bati: n >= 3, bati2: false, halfStep: 0, rank: null, flags };
  // 9 … 16: an Obolo Order of the day after the Eclipse; chapter 9 starts before {bati2}'s birth, 10 … 16 after it
  return { journeyDay: JOURNEY_DONE, ordered: true, bati: true, bati2: n > 9, halfStep: Math.min(n - 9, HALF_STEPS), rank: null, flags };
}

/** the Sun day's number, kept here so the table's readers need no second import */
export const CHAPTER_ECLIPSE_DAY = JOURNEY_PAYMENT;

/**
 * The 半月編 (chapters 9–16): open by default (client 2026-12-11: no members yet — production is the client's test bed).
 * The switch stays so it can be hidden again: web NEXT_PUBLIC_HALF_OPEN / api HALF_OPEN = 'off' hides it from everyone
 * but the testers. Hidden: {bati2}'s birth does not come, the 88-minute clock and the moon in the gem do not show, and
 * the server refuses its steps.
 */
export function halfOpenFor(u: { tester?: boolean | null } | null | undefined, switchOn: string | undefined): boolean {
  return switchOn !== 'off' || !!u?.tester;
}
