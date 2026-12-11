import { chat, countdown, liftOff, morning, say, set, toHall, toMoon } from './days456';
import { learnMagic } from './magics';
import type { Step } from './script';

/**
 * M-R403 (client 2026-12-03, reviewed four times — the story session's 7e09908c): days 7–10 (Venus, Pluto, Neptune,
 * Uranus) in the shape of M-R401's days 4–6 (lib/onboarding/days456.ts): the morning great hall (OBOLON and KIMORIN⭐︎),
 * the rocket and the arrival cut, the planet's home (the oshi met so far already there in the planet's own form; the
 * resident joins as an oshi; tap a glowing work, pinch up, land), the resident's word → black → {bati}'s chat, where the
 * day's magic is learned (the spellbook's 6th–9th pages: ラジオ・ブック・ゲーム・クラフト) and the first work is made and
 * flies to the planet by itself (from the second on, the three fly buttons) → the great hall → the countdown.
 * {bati} talks only in its chat. Radio and craft use no mana; book and game do (〔使う〕〔やめる〕, no numbers). The wait
 * cannot be skipped after day 7 (M-R348); after days 8–10 it can (journeyWaitSkippable). No workshop, no Bluena gate,
 * no ticket stamps, no KIMORIN making scenes, no mana numbers, no Mars theatre. KIMORIN is shown as KIMORIN⭐︎ (day > 6).
 * The making of each work is the closest screen there is (the atelier's radio, the after-joining story / game / goods
 * screens, { t: 'l2' }); where they cannot report what the script branches on, the branch takes the common path.
 */

/** the second work on: only {bati}'s line for マイ〇〇 (the first one flies by itself, so it is passed over in the day) */
let skipN = 0;
const secondOn = (mine: string, kind: string): Step[] => {
  const past = `m403-second-${++skipN}`;
  return [{ t: 'goto', id: past }, say('バティ', `${mine}に、しまったよ。{name}だけの、ひみつの${kind}だね。`), { t: 'label', id: past }];
};

// ───────────────────────────── day 7: Venus ─────────────────────────────
/**
 * Story plan WP3 (script a1c383a6, P04/c01v.md; M-R431 / M-R432 / M-R435 / M-R437 / M-R458 / M-R469): the morning — KIMORIN
 * says OBOLON's 「説明するより、見た方が早い。」 and 「よし、ロケットに乗れ。」 with him, word for word (OBOLON・KIMORIN, a
 * joint line). On Venus he dubs the three gorillas the same way (ボスG・KIMORIN …); the first radio station is ボスGたち's
 * own (M-R437; MIKIE⭐︎DRILL's show and her lines are gone). {bati}'s chat: the ラジオ魔法 (OBOLON's one line + the caption),
 * the DJ booth comes down — M-R497: the four steps on the Moon DJ booth (lib/dj/storyRadio): 録音開始, the left disc (the first
 * Saturn kororin), the right disc (the Mercury song), 録音停止 (the 錬成陣 draws itself). No mana; no remake on the first
 * trip (M-R498).
 */
export const DAY7_LIGHT: Step[] = [
  // D07V-S001 月の朝／ラジオ雲
  ...morning('D07V-S001', 7),
  say('KIMORIN', 'おはようございます、{name}さん。'),
  say('OBOLON', '、、、来たな。今日行く惑星は、ラジオ雲が浮かぶ、金星だ。'),
  say('KIMORIN', 'ラジオ雲？'),
  say('OBOLON・KIMORIN', '、、、説明するより、見た方が早い。'), // KIMORINが、OBOLONに、ぴったり声をかぶせる
  say('OBOLON・KIMORIN', '、、、よし、ロケットに乗れ。'), // これも、そのまま、かぶせる（M-R458）
  { t: 'action', label: 'ロケットで金星へ' },

  // D07V-S002 金星へ／ボスGたち／ラジオ雲
  ...liftOff('D07V-S002'),
  { t: 'still', image: 's/rocket-venus' }, // ロケットの窓の外に、金色にかすむ金星
  { t: 'se', sound: 'whoosh' },
  // 到着カット：星ぜんたいが大きなスピーカーのように脈打つ。金色の雲に、まるいガラスの放送ブース
  { t: 'arrive', image: 's/arr-venus', caption: '金星に着いた' },
  { t: 'bgm', track: 'venus' },
  // いちばん大きなブースの前に、ゴリラが三人。ここから、KIMORINが、ゴリラたちの台詞に、一語一句、ぴったり声をかぶせる
  { t: 'still', image: 's/bg-venus-a-1', fade: 0.8 },
  { t: 'sprite', image: ['hatg', 'bossg', 'longg', 'kimorin-sun'] },
  say('ボスG・KIMORIN', 'ラジオ雲が浮かぶ、金星へようこそ。'),
  say('ボスG・KIMORIN', '俺の名前は、ボスG。'),
  say('ロングG・KIMORIN', '俺の名前は、ロングG。'),
  say('ハットG・KIMORIN', '俺の名前は、ハットG。'),
  say('ボスG・KIMORIN', '会ったのも、何かの縁だ。よかったら、俺たちを推してくれ。'),
  say('ボスG', '、、、、、。'),
  // 金星のホーム：ラジオ雲（放送ブースをのせた小さな雲）が漂う。中に、これまでの推したちとダチ
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'venus', stage: 'oshi' },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'ボスG、ハットG、ロングGが、推しになった', bond: true },
  // ボスGたちのラジオ雲が光る → 番組と〔ボスGたちのラジオ局へ行く〕〔とじる〕→ ラジオ局で番組が流れる → 〔←〕でホームへ。
  // 2つタップするまで、先へ進まない
  { t: 'homestage', planet: 'venus', stage: 'pop', pops: 2 },
  set('f_d07v_touched'),
  // 左手前のラジオのいすが光る（光の輪だけ）→ ショータイム（ダイヤル：ダチや推しの番組が順番に鳴る）で2本 → 金星サーフィン
  // （番組を集めよう 0/2）→ 上空ボタン（光の輪だけ。住人は何も言わない）→ 大陸を選ぼう → 番組を集めよう 0/2（review pass 3:
  // the home's own seat show and surf ride, as on the other planets)
  say('ボスG', 'そこのいすに座ったら、ショータイムだ。'),
  { t: 'homestage', planet: 'venus', stage: 'seat', pops: 2 },
  set('f_d07v_showtime'),
  say('ボスG・ハットG・ロングG', '金星サーフィンだ。', { play: true }),
  { t: 'homestage', planet: 'venus', stage: 'race', pops: 2, count: '番組を集めよう' },
  set('f_d07v_flight'),
  { t: 'homestage', planet: 'venus', stage: 'skybtn' },
  { t: 'homestage', planet: 'venus', stage: 'raceland', pops: 2, count: '番組を集めよう' },
  set('f_d07v_sky'),
  // 2つ集めると、ゆっくりブラックアウト → 夕方の金星のホーム（会話の画面）
  { t: 'bgm', track: null, fade: 1.2 },
  { t: 'black', fade: 1.2 },
  { t: 'still', image: 's/bg-venus-a-1', fade: 1 },
  { t: 'bgm', track: 'venus' },
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……私も、番組を、持つべきですね。'),
  // {bati}のワープで、一瞬で月の神殿へ（M-R422）
  ...toMoon,

  // D07V-S003 {bati}とのチャットで、はじめての番組（ラジオ魔法はマナを使わない。錬成陣は出す：M-R469(4)）
  ...chat('D07V-S003'),
  // M-R469(10): OBOLONの説明の一言＋テロップ（スペルブックの6ページ目に、金色に印字されていく）
  { t: 'se', sound: 'sparkle' },
  { t: 'spellbook', learn: 'radio' },
  say('OBOLON', '、、、声と、曲を、混ぜて、届ける魔法だ。'),
  { t: 'caption', text: '{bati}が『ラジオ魔法』を覚えた' },
  // 曲がある人（Bluenaの曲の棚に1曲でも）／ない人
  { t: 'branch', key: 'd5.f_d06_bluena_save', cases: { true: 'd7v-song' }, otherwise: 'd7v-nosong' },
  { t: 'label', id: 'd7v-song' },
  say('バティ', '{name}の番組、作ろう！　水星で作った曲を、紹介して、流そう！'), // チャットに、水星で作った曲のカード
  set('f_d07v_song', 'own'),
  { t: 'goto', id: 'd7v-booth' },
  { t: 'label', id: 'd7v-nosong' },
  say('バティ', '{name}の番組、作ろう！　曲は、ボクが選んでおくね！'), // {bati}がおまかせで選んだ短い曲のカード
  set('f_d07v_song', 'auto'),
  { t: 'label', id: 'd7v-booth' },
  // 光の柱から、DJブースが、チャットの画面の下に、すうっと降りてくる（ターンテーブルとサンプラーのパッド）
  { t: 'se', sound: 'gem-hum' },
  { t: 'caption', text: 'DJブースが届いた' },
  {
    t: 'atelier',
    autoFirst: true,
    // M-R497（依頼主 2026-12-11）：4ステップ — 録音開始 → 左のディスク＝土星で作った{name}のはじめてのコロリン（ない人は
    // {bati}が「次の曲は、〇〇です！」と読む）→ 右のディスク＝水星の曲 → 録音停止（小さな錬成陣が、ひとりでに描かれる）→
    // 番組のカード（M-R498：最初の旅は作り直しなし）。曲紹介のマイクはなし。パッドは曲の間だけ光る（DJブースの4ステップ：lib/dj/storyRadio）
    kind: 'radio',
    radio4: true,
    lines: [
      { t: 'say', who: 'バティ', text: '{name}の番組、ボタン4つで、できちゃうよ！' },
      { t: 'say', who: 'バティ', text: 'まず、右上の、録音開始！' },
      { t: 'say', who: 'バティ', text: '左のディスクを、再生！' },
      { t: 'say', who: 'バティ', text: 'つぎ、右のディスクを、再生！' },
      { t: 'say', who: 'バティ', text: '最後に、録音停止！' },
      { t: 'say', who: 'バティ', text: '〈スペル〉——ここに、こえを。' },
      { t: 'say', who: 'バティ', text: '電波が、ちょっと乱れちゃった……。もう1回やる？' },
    ],
  },
  ...secondOn('マイラジオ局', '番組'),
  // made / none comes from the making itself (atelierReport); nothing made → no flight
  { t: 'branch', key: 'f_d07v_show', cases: { none: 'd7v-noflight' }, otherwise: 'd7v-made' },
  { t: 'label', id: 'd7v-made' },
  say('バティ', 'できたー！　金星に、飛ばすよ！'),
  // 番組のカードが、小さなラジオになって、画面の上へ。まわりに、電波の輪
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-radio' },
  say('OBOLON', '、、、無事に、金星へ、飛んだな。'),
  { t: 'label', id: 'd7v-noflight' },

  // D07V-S004 大広間で締める
  ...toHall('D07V-S004'),
  // M-R497：コロリンがない人（f_d07v_voice = readname；前の songonly / text も同じ）／コロリンの人（colorin；前の voice も同じ）
  { t: 'branch', key: 'f_d07v_voice', cases: { readname: 'd7v-plain', songonly: 'd7v-plain', text: 'd7v-plain' }, otherwise: 'd7v-voice' },
  { t: 'label', id: 'd7v-voice' },
  say('KIMORIN', '{name}さんの番組、聴きました。……いい声ですね。私の、次くらいに。'),
  say('OBOLON', '、、、声は、、、いちばん、まっすぐ、届く。'),
  { t: 'goto', id: 'd7v-close' },
  { t: 'label', id: 'd7v-plain' },
  say('KIMORIN', '{name}さんの番組、聴きました。……いい番組ですね。私の、次くらいに。'),
  say('OBOLON', '、、、曲も、、、まっすぐ、届く。'),
  { t: 'label', id: 'd7v-close' },
  say('KIMORIN', '私は、まだ、番組の名前しか、決まっていません。『天才の時間』です。'),
  say('OBOLON', '、、、明日は、冥王星だ。いちばん遠くて、暗い星だ。'),
  set('f_d07v_done'),
  ...countdown, // 〔待ちきれない〕で飛ばせる（M-R418）
];

/** the making screens of the days after joining, used for the first book / game / goods in {bati}'s chat (M-R403) */
const make = (what: Extract<Step, { t: 'l2' }>['what'], fly?: 'planet'): Step => ({ t: 'l2', what, ...(fly ? { fly } : {}) });
/** 〔使う〕〔やめる〕 for the magics that use mana (book, game): its lines kept for the voices; no numbers */
const manaAsk: Step[] = [say('バティ', 'マナを、少し使うけど、いい？')];

// ───────────────────────────── day 8: Pluto ─────────────────────────────
export const DAY8_LIGHT: Step[] = [
  // M-PLUTO-S001 月の朝／冥王星へ（KIMORIN⭐︎の首に、大きな懐中電灯）
  ...morning('M-PLUTO-S001', 8),
  say('KIMORIN', 'おはようございます、{name}さん。準備は、万全です。'),
  say('OBOLON', '、、、冥王星へ、遊びに行け。'),
  { t: 'action', label: 'ロケットで冥王星へ' },
  ...liftOff('M-PLUTO-S001'),
  // 到着カット：太陽からいちばん遠い、小さな冥王星 → 白い氷の平原。暗い空に、小さな灯り
  { t: 'arrive', image: 's/arr-pluto', caption: '冥王星に着いた' },
  { t: 'bgm', track: 'night' },

  // M-PLUTO-S002 冥王星のホーム／物語の星（空の灯りの中に、これまでの推したち）
  { t: 'scene', id: 'M-PLUTO-S002' },
  { t: 'homestage', planet: 'pluto', stage: 'oshi' },
  // client 2026-12-03: クロコパトラ's welcome and tap talk cut — straight to touching
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'クロコパトラが、推しになった', bond: true },
  // テロップ：タップしてみよう → 大根カイザーの灯りが光る。タップすると、氷の結晶の本『カイザーの一日』
  { t: 'homestage', planet: 'pluto', stage: 'pop', pops: 1 },
  set('f_m_pluto_touched'),
  { t: 'homestage', planet: 'pluto', stage: 'pinch' },
  { t: 'homestage', planet: 'pluto', stage: 'land' },
  set('f_m_pluto_sky'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……私も、書いてみたくなりました。自伝を。題は、もう決まっています。『天才の一生』。'),
  ...toMoon,

  // M-PLUTO-S003 {bati}とのチャットで、はじめての絵本（M-R405：「A＋B」— 食べ物の話から、または前の作品の続きから）
  ...chat('M-PLUTO-S003'),
  ...learnMagic('book', ['、、、言葉を、、、一冊の物語に、変える魔法だ。']),
  // 前の作品（Bluenaにあるもの）がある人だけ、答えの札〔食べ物の話から作る〕〔前の作品の続きにする〕。ない人は、すぐ食べ物の問いかけ
  { t: 'label', id: 'm-pluto-start' },
  make('m-book-from'), // f_m_pluto_from: food / continue (M-R407: movie / lyrics — the seed is made from the Mars movie's story or the Mercury lyrics at once)
  { t: 'branch', key: 'f_m_pluto_from', cases: { continue: 'm-pluto-cont', movie: 'm-pluto-ask', lyrics: 'm-pluto-ask' }, otherwise: 'm-pluto-food' },
  { t: 'label', id: 'm-pluto-cont' },
  say('バティ', 'どの作品の続きにする？　選んで！'),
  make('m-book-continue'), // {name}が、前の作品から一つ選ぶ（選んだ作品へのつながりを残す）
  { t: 'goto', id: 'm-pluto-ask' },
  { t: 'label', id: 'm-pluto-food' },
  say('バティ', '最近食べて美味しかった食べ物や、まずかった食べ物を教えて！'),
  make('m-book-food'), // マイクで話す（タップで始めて、タップで止める）。言った言葉が、そのまま吹き出しになる
  say('バティ', 'どんな感じで、誰と食べたの？　もっと詳しく教えて！'),
  make('m-book-detail'), // 〔小さく：本当にいる人の顔や名前、ほかの人の作品のキャラクターは、絵本にしません〕。二つの答えから、絵本の種
  // M-R403: 〔使う〕〔やめる〕 for real — 〔やめる〕 says so and asks again
  { t: 'label', id: 'm-pluto-ask' },
  ...manaAsk,
  { t: 'choice', key: 'f_m_pluto_mana', options: [{ label: '使う', goto: 'm-pluto-make', short: 'm-pluto-gem' }, { label: 'やめる', goto: 'm-pluto-stop' }] },
  { t: 'label', id: 'm-pluto-stop' },
  say('バティ', 'じゃあ、また決まったら、教えてね！'), // 〔やめる〕→ はじめの問いかけ（前の作品がある人は答えの札）に戻る
  { t: 'goto', id: 'm-pluto-start' },
  { t: 'label', id: 'm-pluto-gem' },
  say('バティ', 'マナジェムが、光らなくなっちゃった……。スペルは、とっておくね！'),
  set('f_mana_out', 'true'),
  { t: 'goto', id: 'm-pluto-skip' },
  { t: 'label', id: 'm-pluto-make' },
  say('バティ', '〈スペル〉——ここに、ものがたりを。'),
  make('m-story-write', 'planet'), // 絵本のカード（はじめての1冊は、本当に冥王星へ飛ぶ：storyFlight.ts）〔このまま〕〔作り直す（1回だけ）〕
  // made (a title came back) / not made: 〔やる〕 once more or 〔あとで〕 (then on to the great hall without it)
  { t: 'branch', key: 'story_title', cases: { '*': 'm-pluto-ok' }, otherwise: 'm-pluto-fail' },
  { t: 'label', id: 'm-pluto-fail' },
  say('バティ', '魔法陣、ちょっとぶれちゃった……。もう1回やる？'),
  { t: 'choice', key: 'f_m_pluto_retry', options: [{ label: 'やる', goto: 'm-pluto-make' }, { label: 'あとで', goto: 'm-pluto-skip' }] },
  { t: 'label', id: 'm-pluto-ok' },
  say('OBOLON', '、、、最初に読むのは、書いた者だ。'),
  { t: 'goto', id: 'm-pluto-read' },
  say('バティ', 'どこを変える？　言ってみて！'), // 〔作り直す〕
  { t: 'label', id: 'm-pluto-read' },
  ...secondOn('マイ図書館', '絵本'),
  set('f_m_pluto_story', 'made'),
  say('バティ', 'できたー！　{name}の絵本だよ！'),
  // はじめての絵本は、ひとりでに冥王星へ：絵本が閉じて、絵本を抱えた小さなフクロウ（顔は小さな{name}）
  say('バティ', '冥王星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-owl' }, // the first work flying off to 冥王星 (client 2026-12-03)
  say('OBOLON', '、、、無事に、冥王星へ、飛んだな。'),
  { t: 'goto', id: 'm-pluto-hall' },
  { t: 'label', id: 'm-pluto-skip' },
  set('f_m_pluto_story', 'none'),
  { t: 'label', id: 'm-pluto-hall' },

  // M-PLUTO-S004 大広間で締める
  ...toHall('M-PLUTO-S004'),
  { t: 'branch', key: 'f_m_pluto_story', cases: { none: 'm-pluto-none' }, otherwise: 'm-pluto-made' },
  { t: 'label', id: 'm-pluto-made' },
  say('KIMORIN', '{name}さんの絵本、冥王星の空に、灯ったそうですね。'),
  { t: 'goto', id: 'm-pluto-close' },
  { t: 'label', id: 'm-pluto-none' },
  say('OBOLON', '、、、スペルは、残っている。また、唱えればいい。'),
  { t: 'label', id: 'm-pluto-close' },
  say('KIMORIN', '私の自伝は……題のあとが、まだ、白紙です。'),
  say('OBOLON', '、、、明日は、海王星だ。海の、底だ。'),
  say('KIMORIN', '……泳げませんが。'),
  set('f_m_pluto_done'),
  ...countdown,
];

// ───────────────────────────── day 9: Neptune ─────────────────────────────
// (SYS-S003, the 2nd egg, comes before this day's first scene: components/bati/EggMorning)
export const DAY9_LIGHT: Step[] = [
  // M-NEPTUNE-S001 月の朝／海王星へ（KIMORIN⭐︎の腰に、浮き輪）
  ...morning('M-NEPTUNE-S001', 9),
  say('KIMORIN', 'おはようございます、{name}さん。今日も、準備は、万全です。'),
  say('OBOLON', '、、、潜水艇が、ある。'),
  say('KIMORIN', '…………。'), // 浮き輪を、そっと外す
  say('OBOLON', '、、、海王星へ、遊びに行け。'),
  { t: 'action', label: 'ロケットで海王星へ' },
  ...liftOff('M-NEPTUNE-S001'),
  // 到着カット：深い青の海王星 → 潜水艇が沈んでいく → 海の底の、巻き貝の都
  { t: 'arrive', image: 's/arr-neptune', caption: '海王星に着いた' },
  { t: 'bgm', track: 'night' },

  // M-NEPTUNE-S002 海王星のホーム（貝の館の窓に、これまでの推したち）
  // M-R405 (client 2026-12-03): no 『ナガレを越えて』 and no sky on Neptune — オニモンク becomes an oshi, three games are
  // touched on the home, then on to the Moon
  { t: 'scene', id: 'M-NEPTUNE-S002' },
  { t: 'homestage', planet: 'neptune', stage: 'oshi' },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'オニモンクが、推しになった', bond: true },
  // テロップ：ゲームを3つ、さわってみよう → 3つ、遊ぶ（開く）と——
  { t: 'homestage', planet: 'neptune', stage: 'pop', pops: 3 },
  set('f_m_neptune_touched'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……遊ぶより、作る側のほうが、きっと、勝てますね。'),
  ...toMoon,

  // M-NEPTUNE-S003 {bati}とのチャットで、はじめてのゲーム
  ...chat('M-NEPTUNE-S003'),
  ...learnMagic('game', ['、、、絵と、曲と、声を、、、遊べる物に、変える魔法だ。']),
  say('バティ', '{name}の、ちっちゃいゲーム、作ろう！　だれが、何をして、どうなったら勝ち？'),
  // 答えの札：〔話してみる〕〔Bluenaの作品から〕〔おまかせ〕
  say('バティ', '話してみて！'),
  say('バティ', '使いたい絵と曲を、選んで！'),
  say('バティ', 'じゃあ、{name}の旅から、考えるね！'),
  // M-R403: 〔使う〕〔やめる〕 for real — 〔やめる〕 says so and asks again
  { t: 'label', id: 'm-neptune-ask' },
  ...manaAsk,
  { t: 'choice', key: 'f_m_neptune_mana', options: [{ label: '使う', goto: 'm-neptune-make', short: 'm-neptune-gem' }, { label: 'やめる', goto: 'm-neptune-stop' }] },
  { t: 'label', id: 'm-neptune-stop' },
  say('バティ', 'じゃあ、また決まったら、教えてね！'),
  { t: 'goto', id: 'm-neptune-ask' },
  { t: 'label', id: 'm-neptune-gem' },
  say('バティ', 'マナジェムが、光らなくなっちゃった……。スペルは、とっておくね！'),
  set('f_mana_out', 'true'),
  { t: 'goto', id: 'm-neptune-skip' },
  { t: 'label', id: 'm-neptune-make' },
  say('バティ', '〈スペル〉——ここに、あそびを。'),
  make('m-game-play', 'planet'), // ゲームのカード（はじめての1本は、本当に海王星へ飛ぶ）〔このまま〕〔作り直す（1回だけ）〕→〔遊ぶ〕
  { t: 'branch', key: 'game_title', cases: { '*': 'm-neptune-ok' }, otherwise: 'm-neptune-fail' },
  { t: 'label', id: 'm-neptune-fail' },
  say('バティ', '魔法陣、ちょっとぶれちゃった……。もう1回やる？'),
  { t: 'choice', key: 'f_m_neptune_retry', options: [{ label: 'やる', goto: 'm-neptune-make' }, { label: 'あとで', goto: 'm-neptune-skip' }] },
  { t: 'label', id: 'm-neptune-ok' },
  say('OBOLON', '、、、最初に遊ぶのは、作った者だ。'),
  { t: 'goto', id: 'm-neptune-play' },
  say('バティ', 'どこを変える？　言ってみて！'),
  { t: 'label', id: 'm-neptune-play' },
  ...secondOn('マイゲームセンター', 'ゲーム'),
  set('f_m_neptune_game', 'made'),
  say('バティ', 'できたー！　{name}のゲームだよ！'),
  // はじめてのゲームは、ひとりでに海王星へ：小さな潜水艇に乗って、画面の下へ（窓の中で、小さな{name}）
  say('バティ', '海王星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-sub' }, // the first work flying off to 海王星 (client 2026-12-03)
  say('OBOLON', '、、、無事に、海王星へ、飛んだな。'),
  { t: 'goto', id: 'm-neptune-hall' },
  { t: 'label', id: 'm-neptune-skip' },
  set('f_m_neptune_game', 'none'),
  { t: 'label', id: 'm-neptune-hall' },

  // M-NEPTUNE-S004 大広間で締める
  ...toHall('M-NEPTUNE-S004'),
  { t: 'branch', key: 'f_m_neptune_game', cases: { none: 'm-neptune-none' }, otherwise: 'm-neptune-made' },
  { t: 'label', id: 'm-neptune-made' },
  say('KIMORIN', '{name}さんのゲーム、さっそく、遊ばせていただきました。……まだ、クリアできていません。'),
  { t: 'goto', id: 'm-neptune-close' },
  { t: 'label', id: 'm-neptune-none' },
  say('OBOLON', '、、、スペルは、残っている。また、唱えればいい。'),
  { t: 'label', id: 'm-neptune-close' },
  say('KIMORIN', '……私も、自分のゲームの研究を、続けます。'),
  say('OBOLON', '、、、明日は、天王星だ。'),
  say('KIMORIN', '……最後の、新しい星、ですか。'),
  say('OBOLON', '、、、そうだ。'),
  set('f_m_neptune_done'),
  ...countdown,
];

// ───────────────────────────── day 10: Uranus ─────────────────────────────
export const DAY10_LIGHT: Step[] = [
  // M-URANUS-S001 月の朝／天王星へ
  ...morning('M-URANUS-S001', 10),
  say('KIMORIN', 'おはようございます、{name}さん。……今日は、何も、持ってきませんでした。'),
  say('OBOLON', '、、、天王星へ、遊びに行け。'),
  { t: 'action', label: 'ロケットで天王星へ' },
  ...liftOff('M-URANUS-S001'),
  // 到着カット：青緑にかすむ天王星。横倒しの輪 → 雲の上の野原。小さな店が並ぶ町
  { t: 'arrive', image: 's/arr-uranus', caption: '天王星に着いた' },
  { t: 'bgm', track: 'monban' },

  // M-URANUS-S002 天王星のホーム／obolo商店（店の窓に、これまでの推しのグッズ）
  { t: 'scene', id: 'M-URANUS-S002' },
  { t: 'homestage', planet: 'uranus', stage: 'oshi' },
  // client 2026-12-03: MONBAN's welcome and shop talk, KIMORIN's shelf talk cut — straight to touching
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'MONBANが、推しになった', bond: true },
  // テロップ：タップしてみよう → obolo商店の看板が光る。店の中：公式グッズ・住人のグッズの見本（『受注生産』）
  { t: 'homestage', planet: 'uranus', stage: 'pop', pops: 4 }, // client 2026-12-03: 4 touched, then on
  set('f_m_uranus_touched'),
  // たこ焼き柄のトートの札（作った人・素材・大きさ）。〔購入〕の鍵は f_join=pay で外れる
  { t: 'branch', key: 'f_join', cases: { pay: 'm-uranus-member' }, otherwise: 'm-uranus-locked' },
  { t: 'label', id: 'm-uranus-locked' },
  make('m-shop-locked'),
  { t: 'goto', id: 'm-uranus-shelf' },
  { t: 'label', id: 'm-uranus-member' },
  make('m-shop'),
  { t: 'label', id: 'm-uranus-shelf' },
  { t: 'homestage', planet: 'uranus', stage: 'pinch' },
  { t: 'homestage', planet: 'uranus', stage: 'land' },
  set('f_m_uranus_sky'),
  ...toMoon,

  // M-URANUS-S003 {bati}とのチャットで、はじめてのグッズ（クラフト魔法はマナを使わない）
  ...chat('M-URANUS-S003'),
  ...learnMagic('craft', ['、、、絵を、、、手に取れる物の形に、変える魔法だ。']),
  say('バティ', '{name}のグッズ、作ろう！　どの形にする？'),
  // 答えの札：〔Tシャツ〕〔マグカップ〕〔アクリルスタンド〕〔ステッカー〕〔缶バッジ〕〔トート〕〔おまかせ〕
  say('バティ', 'どの絵を、のせる？'),
  { t: 'goto', id: 'm-uranus-make' },
  say('バティ', 'じゃあ、{name}の宇宙での姿を、のせるね！'), // のせる絵がBluenaに一枚もない人
  say('バティ', 'あれ、うまくのらなかった……。もう1回やる？'),
  { t: 'label', id: 'm-uranus-make' },
  say('バティ', '〈スペル〉——ここに、かたちを。'),
  make('m-goods', 'planet'), // グッズの見本のカード（はじめての1つは、本当に天王星へ飛ぶ）（指でくるりと回せる）〔このまま〕〔作り直す〕
  say('OBOLON', '、、、最初に手に取るのは、作った者だ。'),
  { t: 'goto', id: 'm-uranus-turn' },
  say('バティ', '形と絵、どっちを変える？'),
  { t: 'label', id: 'm-uranus-turn' },
  ...secondOn('マイショップ', 'グッズ'),
  set('f_m_uranus_goods', 'made'),
  say('バティ', 'できたー！　{name}のグッズだよ！'),
  // はじめてのグッズは、ひとりでに天王星へ：小さな気球にぶら下がって、画面の上へ
  say('バティ', '天王星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-balloon' }, // the first work flying off to 天王星 (client 2026-12-03)
  say('OBOLON', '、、、無事に、天王星へ、飛んだな。'),

  // M-URANUS-S004 大広間で締める／星は、ぜんぶ
  ...toHall('M-URANUS-S004'),
  say('KIMORIN', '{name}さんのグッズ、天王星の町に、並んでいました。……少し、うらやましいです。'),
  say('OBOLON', '、、、これで、星は、ぜんぶだ。'),
  say('KIMORIN', '……八つ。……長い旅でしたね。'),
  say('OBOLON', '、、、明日は、、、地球へ、帰る日だ。'),
  say('KIMORIN', '……いよいよ、ですね。'),
  // {bati}の光の体が、また少し透けている（f_join_early=early の人には出さない）
  set('f_m_uranus_done'),
  { t: 'sprite', image: null },
  { t: 'countdown', text: '新しい日まで' },
  { t: 'end' },
];
