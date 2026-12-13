import { isCosmosAfter } from '@obolo/shared';
import type { Step } from './script';
import { chat, liftOff, say, set, toMoon } from './days456Kit';

/**
 * M-R460 / M-R469(12) (story 2026-12-10; script wip/P05m/c01.md 「入会後に初めて行く時の流れ」): the scenes of Pluto, Neptune
 * and Uranus (M-PLUTO / M-NEPTUNE / M-URANUS S001–S003) are no longer the first trip's days 8–10 (those are the
 * fast-forward, lib/onboarding/fast.ts) — they play once, the first time an Obolo Order picks that planet himself:
 * 「その星をちゃんと案内してもらう回」. The resident is already an oshi and the magic already learned (the fast-forward did
 * both), so no 〔〇〇が、推しになった〕 telop and no learning scene; mana numbers may show (M-R455: after the first trip).
 * It ends after S003 — back to free play on the Moon (the S004 night endings are not used, and no next planet).
 * Seen once: the story value `sys.f_m_<planet>_firstvisit_seen` (saved with saveSysStory; components/story/FirstVisitStory).
 */

export type FirstVisitPlanet = 'pluto' | 'neptune' | 'uranus';

/** the story value a first visit leaves (saved under `sys.`) */
export const firstVisitKey = (planet: FirstVisitPlanet): string => `f_m_${planet}_firstvisit_seen`;
/** the story value as it is on the member (me.story) */
export const firstVisitStoryKey = (planet: FirstVisitPlanet): string => `sys.${firstVisitKey(planet)}`;

/**
 * whether the member's first trip went through the fast-forward (day 8 of now; days 9 / 10 for an account already on them
 * when it shipped): only they never played the three planets' own scenes. A member who joined before (the old days 8–10, or
 * the eight-day journey's LAP2 after joining) has seen them already — no first visit for them (review pass 2).
 */
export function passedFastForward(story: Record<string, string> | null | undefined): boolean {
  return ['d8', 'd9', 'd10'].some((d) => story?.[`${d}.f_m_fast_done`] === 'true');
}

/** the planet's own old journey day was played (an account on day 9 / 10 when the fast-forward shipped had Pluto, maybe Neptune) */
function playedOldDay(planet: FirstVisitPlanet, story: Record<string, string> | null | undefined): boolean {
  return ['d8', 'd9', 'd10'].some((d) => story?.[`${d}.f_m_${planet}_done`] === 'true' && story?.[`${d}.f_m_fast_done`] !== 'true');
}

/** is the first visit still to be played for this member (an Obolo Order whose first trip was the fast-forward, not seen yet) */
export function firstVisitDue(planet: FirstVisitPlanet, m: { ordered: boolean; story?: Record<string, string> | null }): boolean {
  // 〔コスモス後〕 (client 2026-12-13): no story at all
  if (isCosmosAfter(m.story)) return false;
  return m.ordered && passedFastForward(m.story) && !playedOldDay(planet, m.story) && m.story?.[firstVisitStoryKey(planet)] !== 'true';
}

/** the making screens of the days after joining ({ t: 'l2' }); the first work flies to its planet */
const make = (what: Extract<Step, { t: 'l2' }>['what'], fly?: 'planet'): Step => ({ t: 'l2', what, ...(fly ? { fly } : {}) });

/** the morning in the Moon temple's great hall (no day telop: this is not a journey day) */
const hall = (sceneId: string): Step[] => [
  { t: 'scene', id: sceneId },
  { t: 'bgm', track: 'moon' },
  { t: 'still', image: 's/moon-hall' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
];

/** the rocket from the Moon, its window, the arrival cut and telop (the window: the Saturn film's cabin, a still here) */
const rocketTo = (sceneId: string, label: string, window: string, arrive: string, caption: string): Step[] => [
  { t: 'action', label },
  ...liftOff(sceneId),
  { t: 'still', image: window },
  { t: 'se', sound: 'whoosh' },
  { t: 'se', sound: 'arrive' },
  { t: 'arrive', image: arrive, caption },
];

/**
 * 錬成陣 in place of 〔使う〕〔やめる〕 (M-R454): drawn → `yes`; 〔やめる〕 → `no` (the cast step's cancel); the gem does not
 * light (no mana) → `gem`
 */
const cast = (key: string, magic: string, yes: string, no: string, gem: string): Step[] => [
  { t: 'cast', key, magic, cancel: no },
  { t: 'branch', key, cases: { cast: yes }, otherwise: gem },
];

/**
 * the second work on (〔〇〇に飛ばす〕〔ダチに飛ばす〕〔マイ〇〇に飛ばす〕): the first one flies by itself, so the 〔マイ〇〇〕 line is
 * passed over here (kept for its voice; the Moon atelier's cards fly the later ones)
 */
let skipN = 0;
const secondOn = (mine: string, kind: string): Step[] => {
  const past = `fv-second-${++skipN}`;
  return [{ t: 'goto', id: past }, say('バティ', `${mine}に、しまったよ。{name}だけの、ひみつの${kind}だね。`), { t: 'label', id: past }];
};

const end = (planet: FirstVisitPlanet): Step[] => [set(firstVisitKey(planet)), { t: 'black', fade: 1 }, { t: 'end' }];

// ───────────────────────────── 冥王星 ─────────────────────────────
export const M_PLUTO_FIRST: Step[] = [
  // M-PLUTO-S001 月の朝／ブック鳥／冥王星へ（M-R500：懐中電灯はなくした）
  ...hall('M-PLUTO-S001'),
  say('KIMORIN', 'おはようございます、{name}さん。準備は、万全です。'),
  say('OBOLON', '、、、来たな。今日行く惑星は、ブック鳥が飛ぶ、冥王星だ。'),
  say('KIMORIN', 'ブック鳥？　……きっと、説明されるより、見た方が早いんでしょうね。'),
  say('OBOLON', '、、、、、、。'),
  say('OBOLON', '、、、よし、ロケットに乗れ。'),
  ...rocketTo('M-PLUTO-S001', 'ロケットで冥王星へ', 's/rocket-space', 's/arr-pluto', '冥王星に着いた'),
  { t: 'bgm', track: 'night' },
  // 氷の平原を、白いフクロウたちに引かれた氷のそり → ワインレッドのドレスのワニの貴婦人が、扇子をひらいて降りてくる
  { t: 'still', image: 's/pluto-plain', fade: 0.6 },
  say('クロコパトラ', '物語の星、冥王星へようこそ。'),
  say('クロコパトラ', 'わたくしの名前は、クロコパトラですわ。'),
  say('クロコパトラ', '会えたのも、何かの縁ですわ。よろしければ、わたくしを、推してくださる？'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'わかりました。今回は、外しません。……たぶん。'),
  say('クロコパトラ', 'あら、正直ですこと。'),

  // M-PLUTO-S002 冥王星のホーム／ブック鳥（クロコパトラは、もう推し：テロップなし）
  { t: 'scene', id: 'M-PLUTO-S002' },
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'pluto', stage: 'oshi' },
  say('クロコパトラ', 'ごらんなさい。ホームに、ダチや推しの、ブック鳥が飛んでいますわ。'),
  // 大根カイザーのブック鳥 → 図書館（はじめの一つだけ）→ 2つタップするまで先へ進まない
  { t: 'homestage', planet: 'pluto', stage: 'pop', pops: 2 },
  set('f_m_pluto_touched'),
  say('クロコパトラ', 'そこの暖炉のいすに、お座りなさい。ショータイムですわ。'),
  // the home's own seat show, then its ride (2 caught → the cloud button, light ring only) → land (2 caught), as on Mars
  // and Venus (first visits: the demo's shows, the picker skipped)
  { t: 'homestage', planet: 'pluto', stage: 'seat', pops: 2 },
  set('f_m_pluto_showtime'),
  say('クロコパトラ', '冥王星そりですわ。', { play: true }),
  { t: 'homestage', planet: 'pluto', stage: 'race', pops: 2, count: '本を集めよう' },
  set('f_m_pluto_flight'),
  { t: 'homestage', planet: 'pluto', stage: 'skybtn' },
  { t: 'homestage', planet: 'pluto', stage: 'raceland', pops: 2, count: '本を集めよう' },
  set('f_m_pluto_sky'),
  // 夕方の冥王星のホーム（会話の画面）
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……私も、書いてみたくなりました。自伝を。題は、もう決まっています。『天才の一生』。'),
  ...toMoon, // {bati}のワープで、一瞬で月の神殿へ

  // M-PLUTO-S003 {bati}とのチャットで、はじめての絵本（ブック魔法は、もう覚えている）
  ...chat('M-PLUTO-S003'),
  { t: 'label', id: 'fv-pluto-start' },
  say('バティ', '{name}の絵本、作ろう！　どんなお話にする？'),
  make('m-book-from'), // 前の作品がある人だけ〔食べ物の話から作る〕〔前の作品の続きにする〕
  { t: 'branch', key: 'f_m_pluto_from', cases: { continue: 'fv-pluto-cont', movie: 'fv-pluto-cast', lyrics: 'fv-pluto-cast' }, otherwise: 'fv-pluto-food' },
  { t: 'label', id: 'fv-pluto-cont' },
  say('バティ', 'どの作品の続きにする？　選んで！'),
  make('m-book-continue'),
  { t: 'goto', id: 'fv-pluto-cast' },
  { t: 'label', id: 'fv-pluto-food' },
  say('バティ', '最近食べて美味しかった食べ物や、まずかった食べ物を教えて！'),
  make('m-book-food'),
  say('バティ', 'どんな味で、どんな気分だった？　もっと詳しく教えて！'),
  make('m-book-detail'),
  { t: 'label', id: 'fv-pluto-cast' },
  ...cast('f_m_pluto_cast', 'book', 'fv-pluto-make', 'fv-pluto-stop', 'fv-pluto-gem'),
  { t: 'label', id: 'fv-pluto-stop' },
  say('バティ', 'じゃあ、また決まったら、教えてね！'),
  { t: 'goto', id: 'fv-pluto-start' },
  { t: 'label', id: 'fv-pluto-gem' },
  say('バティ', 'マナジェムが、光らなくなっちゃった……。スペルは、とっておくね！'),
  set('f_m_pluto_story', 'none'),
  { t: 'goto', id: 'fv-pluto-end' },
  { t: 'label', id: 'fv-pluto-make' },
  say('バティ', '〈スペル〉——ここに、ものがたりを。'),
  make('m-story-write', 'planet'), // 絵本のカード〔このまま〕〔作り直す（1回だけ）〕→〔読む〕
  { t: 'branch', key: 'story_title', cases: { '*': 'fv-pluto-ok' }, otherwise: 'fv-pluto-fail' },
  { t: 'label', id: 'fv-pluto-fail' },
  say('バティ', '錬成陣、ちょっとぶれちゃった……。もう1回やる？'),
  { t: 'choice', key: 'f_m_pluto_retry', options: [{ label: 'やる', goto: 'fv-pluto-make' }, { label: 'あとで', goto: 'fv-pluto-later' }] },
  { t: 'label', id: 'fv-pluto-later' },
  set('f_m_pluto_story', 'none'),
  { t: 'goto', id: 'fv-pluto-end' },
  { t: 'goto', id: 'fv-pluto-ok' },
  say('バティ', 'どこを変える？　言ってみて！'), // 〔作り直す〕
  { t: 'label', id: 'fv-pluto-ok' },
  ...secondOn('マイ図書館', '絵本'),
  set('f_m_pluto_story', 'made'),
  say('バティ', 'できたー！　冥王星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-owl' }, // 絵本を両足で抱えた小さなフクロウ（顔は小さな{name}）
  say('OBOLON', '、、、無事に、冥王星へ、飛んだな。'),
  { t: 'label', id: 'fv-pluto-end' },
  ...end('pluto'),
];

// ───────────────────────────── 海王星 ─────────────────────────────
export const M_NEPTUNE_FIRST: Step[] = [
  // M-NEPTUNE-S001 月の朝／ゲーム玉／海王星へ（KIMORINの腰に、浮き輪）
  ...hall('M-NEPTUNE-S001'),
  say('KIMORIN', 'おはようございます、{name}さん。今日も、準備は、万全です。'),
  say('OBOLON', '、、、来たな。今日行く惑星は、ゲーム玉がただよう、、、'),
  // 〔OBOLONが言い終わる前に、KIMORINは、浮き輪をはめたまま、もうロケットの方へ歩きだしている〕
  { t: 'sprite', image: 'obolon' },
  say('OBOLON', '、、、海王星だ。'),
  say('OBOLON', '、、、潜水艇が、ある。'),
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  say('KIMORIN', '…………。'), // 〔立ち止まって、浮き輪を、そっと外して、床に置いていく〕
  ...rocketTo('M-NEPTUNE-S001', 'ロケットで海王星へ', 's/rocket-space', 's/arr-neptune', '海王星に着いた'),
  { t: 'bgm', track: 'night' },
  // 巻き貝の館の前に、背の高い鬼のお坊さん
  { t: 'still', image: 's/neptune-town', fade: 0.6 },
  say('オニモンク', 'ゲームの星、海王星へ、ようこそ。'),
  say('オニモンク', '拙僧の名は、オニモンクと申す。'),
  say('オニモンク', '会えたのも、何かの縁。よければ、拙僧を、推してくだされ。'),
  say('オニモンク', '……噂は、聞いておる。外すなら、静かに頼む。'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……私、有名になってますね。'),

  // M-NEPTUNE-S002 海王星のホーム／ゲーム玉（オニモンクは、もう推し：テロップなし）
  { t: 'scene', id: 'M-NEPTUNE-S002' },
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'neptune', stage: 'oshi' },
  // ゲーム玉 → ゲームセンター（はじめの一つだけ）→ 2つタップするまで先へ進まない
  { t: 'homestage', planet: 'neptune', stage: 'pop', pops: 2 },
  set('f_m_neptune_touched'),
  say('オニモンク', 'その貝がらの座に、座られよ。ショータイムでござる。'),
  // the home's own seat show, then its ride (2 caught → the cloud button, light ring only) → land (2 caught), as on Mars
  // and Venus (first visits: the demo's shows, the picker skipped)
  { t: 'homestage', planet: 'neptune', stage: 'seat', pops: 2 },
  set('f_m_neptune_showtime'),
  say('オニモンク', '海王星ダイブでござる。', { play: true }),
  { t: 'homestage', planet: 'neptune', stage: 'race', pops: 2, count: 'ゲームを集めよう' },
  set('f_m_neptune_flight'),
  { t: 'homestage', planet: 'neptune', stage: 'skybtn' },
  { t: 'homestage', planet: 'neptune', stage: 'raceland', pops: 2, count: 'ゲームを集めよう' },
  set('f_m_neptune_sky'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……遊ぶより、作る側のほうが、きっと、勝てますね。'),
  ...toMoon,

  // M-NEPTUNE-S003 {bati}とのチャットで、はじめてのゲーム（ゲーム魔法は、もう覚えている）
  ...chat('M-NEPTUNE-S003'),
  { t: 'label', id: 'fv-neptune-start' },
  say('バティ', '{name}の、ちっちゃいゲーム、作ろう！　だれが、何をして、どうなったら勝ち？'),
  // 答えの札：〔話してみる〕〔Bluenaの作品から〕〔おまかせ〕（the making screen asks; its lines kept here for the voices）
  { t: 'goto', id: 'fv-neptune-cast' },
  say('バティ', '話してみて！'),
  say('バティ', '使いたい絵と曲を、選んで！'),
  say('バティ', 'じゃあ、{name}の旅から、考えるね！'),
  { t: 'label', id: 'fv-neptune-cast' },
  ...cast('f_m_neptune_cast', 'game', 'fv-neptune-make', 'fv-neptune-stop', 'fv-neptune-gem'),
  { t: 'label', id: 'fv-neptune-stop' },
  say('バティ', 'じゃあ、また決まったら、教えてね！'),
  { t: 'goto', id: 'fv-neptune-start' },
  { t: 'label', id: 'fv-neptune-gem' },
  say('バティ', 'マナジェムが、光らなくなっちゃった……。スペルは、とっておくね！'),
  set('f_m_neptune_game', 'none'),
  { t: 'goto', id: 'fv-neptune-end' },
  { t: 'label', id: 'fv-neptune-make' },
  say('バティ', '〈スペル〉——ここに、あそびを。'),
  make('m-game-play', 'planet'), // ゲームのカード〔このまま〕〔作り直す（1回だけ）〕→〔遊ぶ〕
  { t: 'branch', key: 'game_title', cases: { '*': 'fv-neptune-ok' }, otherwise: 'fv-neptune-fail' },
  { t: 'label', id: 'fv-neptune-fail' },
  say('バティ', '錬成陣、ちょっとぶれちゃった……。もう1回やる？'),
  { t: 'choice', key: 'f_m_neptune_retry', options: [{ label: 'やる', goto: 'fv-neptune-make' }, { label: 'あとで', goto: 'fv-neptune-later' }] },
  { t: 'label', id: 'fv-neptune-later' },
  set('f_m_neptune_game', 'none'),
  { t: 'goto', id: 'fv-neptune-end' },
  { t: 'goto', id: 'fv-neptune-ok' },
  say('バティ', 'どこを変える？　言ってみて！'),
  { t: 'label', id: 'fv-neptune-ok' },
  ...secondOn('マイゲームセンター', 'ゲーム'),
  set('f_m_neptune_game', 'made'),
  say('バティ', 'できたー！　海王星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-sub' }, // 小さな潜水艇（丸い窓の中で、小さな{name}が手をふる）
  say('OBOLON', '、、、無事に、海王星へ、飛んだな。'),
  { t: 'label', id: 'fv-neptune-end' },
  ...end('neptune'),
];

// ───────────────────────────── 天王星 ─────────────────────────────
export const M_URANUS_FIRST: Step[] = [
  // M-URANUS-S001 月の朝／グッズ風船／天王星へ
  ...hall('M-URANUS-S001'),
  say('KIMORIN', 'おはようございます、{name}さん。……今日は、何も、持ってきませんでした。'),
  say('OBOLON', '、、、来たな。今日行く惑星は、グッズ風船が浮かぶ、天王星だ。'),
  say('KIMORIN', 'グッズ風船？'), // 〔もう、ロケットの方へ、一歩ふみだしている〕
  say('OBOLON', '、、、今日は、説明する。'),
  say('KIMORIN', '！？'), // 〔足が止まる〕
  say('OBOLON', '、、、、、、。'),
  say('OBOLON', '、、、、、、見た方が早い。'),
  say('KIMORIN', '…………。'),
  say('OBOLON', '、、、よし、ロケットに乗れ。'),
  ...rocketTo('M-URANUS-S001', 'ロケットで天王星へ', 's/rocket-space', 's/arr-uranus', '天王星に着いた'),
  { t: 'bgm', track: 'monban' },
  // 雲の上の野原に、黒い煙が湧く。MONBANが現れる
  { t: 'still', image: 's/uranus-field', fade: 0.6 },
  { t: 'se', sound: 'whoosh' },
  say('MONBAN', '……グッズの星…天王星へ、ようこそ…。'),
  say('MONBAN', '……ここは…天空の、ショッピングモールだ…。'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'MONBANさん。……お店番も、されているんですか。'),
  say('MONBAN', '……会えたのも…縁だ…。推せ…。'),
  say('KIMORIN', 'わかりました。後で外し……いえ。MONBANさんは、外すと、こわいので、やめておきます。'),
  say('MONBAN', '……賢明だ…。'),

  // M-URANUS-S002 天王星のホーム／obolo商店／グッズ風船（MONBANは、もう推し：テロップなし）
  { t: 'scene', id: 'M-URANUS-S002' },
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'uranus', stage: 'oshi' },
  // obolo商店の看板 → 店の中（『受注生産』、たこ焼き柄のトートの札、〔購入〕、空き棚）→ 3つタップするまで先へ進まない
  make('m-shop'),
  { t: 'homestage', planet: 'uranus', stage: 'pop', pops: 3 },
  set('f_m_uranus_touched'),
  say('MONBAN', '……そこの、いすに座れ…。ショータイムだ…。'),
  // the home's own seat show, then its ride (2 caught → the cloud button, light ring only) → land (2 caught), as on Mars
  // and Venus (first visits: the demo's shows, the picker skipped)
  { t: 'homestage', planet: 'uranus', stage: 'seat', pops: 2 },
  set('f_m_uranus_showtime'),
  say('MONBAN', '……天王星さんぽだ…。', { play: true }),
  { t: 'homestage', planet: 'uranus', stage: 'race', pops: 2, count: 'グッズを集めよう' },
  set('f_m_uranus_flight'),
  { t: 'homestage', planet: 'uranus', stage: 'skybtn' },
  { t: 'homestage', planet: 'uranus', stage: 'raceland', pops: 2, count: 'グッズを集めよう' },
  set('f_m_uranus_sky'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', 'あの空き棚。……私も、何か、並べてみたいです。'),
  ...toMoon,

  // M-URANUS-S003 {bati}とのチャットで、はじめてのグッズ（クラフト魔法は、もう覚えている。マナは使わない）
  ...chat('M-URANUS-S003'),
  { t: 'label', id: 'fv-uranus-start' },
  say('バティ', '{name}のグッズ、作ろう！　どの形にする？'),
  // 答えの札：〔Tシャツ〕〔マグカップ〕〔アクリルスタンド〕〔ステッカー〕〔缶バッジ〕〔トート〕〔おまかせ〕
  say('バティ', 'どの絵を、のせる？'),
  { t: 'goto', id: 'fv-uranus-cast' },
  say('バティ', 'じゃあ、{name}の宇宙での姿を、のせるね！'), // のせる絵がBluenaに一枚もない人
  { t: 'label', id: 'fv-uranus-cast' },
  ...cast('f_m_uranus_cast', 'craft', 'fv-uranus-make', 'fv-uranus-stop', 'fv-uranus-make'),
  { t: 'label', id: 'fv-uranus-stop' },
  say('バティ', 'じゃあ、また決まったら、教えてね！'),
  { t: 'goto', id: 'fv-uranus-start' },
  { t: 'label', id: 'fv-uranus-make' },
  say('バティ', '〈スペル〉——ここに、かたちを。'),
  make('m-goods', 'planet'), // グッズの見本のカード（指でくるりと回せる）〔このまま〕〔作り直す〕
  { t: 'goto', id: 'fv-uranus-turn' },
  say('バティ', '形と絵、どっちを変える？'),
  say('バティ', 'あれ、うまくのらなかった……。もう1回やる？'),
  { t: 'label', id: 'fv-uranus-turn' },
  ...secondOn('マイショップ', 'グッズ'),
  set('f_m_uranus_goods', 'made'),
  say('バティ', 'できたー！　天王星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-balloon' }, // 小さな気球にぶら下がって、画面の上へ
  say('OBOLON', '、、、無事に、天王星へ、飛んだな。'),
  ...end('uranus'),
];

export const FIRST_VISITS: Record<FirstVisitPlanet, Step[]> = { pluto: M_PLUTO_FIRST, neptune: M_NEPTUNE_FIRST, uranus: M_URANUS_FIRST };
