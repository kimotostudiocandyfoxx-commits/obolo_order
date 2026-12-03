import { kimorinBack } from './kimorinBack';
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
export const DAY7_LIGHT: Step[] = [
  // D07V-S001 月の朝
  ...morning('D07V-S001', 7),
  say('KIMORIN', 'おはようございます、{name}さん。……ゆうべは、ムービーの夢を見ました。主役は、私でした。'),
  say('OBOLON', '、、、今日は、金星だ。'),
  say('KIMORIN', '金星。……大根の皇帝に、冠のカバに、母。次は、きっと、女王様です。'),
  say('OBOLON', '、、、金星へ、遊びに行け。'),
  { t: 'action', label: 'ロケットで金星へ' },

  // D07V-S002 金星へ／ボスGたち
  ...liftOff('D07V-S002'),
  { t: 'still', image: 's/rocket-venus' },
  { t: 'se', sound: 'whoosh' },
  // 到着カット：金色にかすむ金星。星ぜんたいが大きなスピーカーのように脈打つ。金色の雲に、まるいガラスの放送ブース
  { t: 'arrive', image: 's/arr-venus', caption: '金星に着いた' },
  { t: 'clock', on: true }, // the day's 88 minutes from the arrival (SYS-S001)
  { t: 'bgm', track: 'venus' },
  // 金星のホーム：金色の雲の上を、光る電波の輪が漂う。輪の真ん中に、これまでの推したち
  { t: 'homestage', planet: 'venus', stage: 'oshi' },
  { t: 'sprite', image: ['bossg', 'hatg', 'longg'] },
  say('KIMORIN', '……女王様では、ありませんでしたか。'),
  say('ボスG', '金星へ、ようこそ。俺は、ボスG。'),
  say('ボスG', 'ここは、ラジオの星だ。'),
  say('ボスG', '推してるやつの番組は、電波の輪になって、漂ってくる。'),
  say('ボスG', '……近づけば、聞こえる。'),
  // テロップ：タップしてみよう → MIKIE⭐︎DRILLの電波の輪が光る。タップすると、輪から声が流れだす
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'venus', stage: 'pop', pops: 1 },
  set('f_d07v_touched'),
  say('MIKIE⭐︎DRILL', 'こんばんは。MIKIE⭐︎DRILLよ。今夜も、ドリルで、いくわよ。'),
  // 『MIKIE⭐︎ドリル』のサビが、金色の雲いっぱいに鳴りわたる。番組の横に〔Bluenaにしまう〕（押さなくても進める）
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……母は、ラジオまで、やっていたのですね。'),
  { t: 'sprite', image: ['bossg', 'kimorin-sun'] },
  say('ボスG', '……音量は、みんな、同じだ。'),
  say('KIMORIN', '母の声が、いちばん、大きく聞こえましたが。'),
  say('ボスG', '気のせいだ。'),
  { t: 'sprite', image: ['bossg', 'hatg', 'longg'] },
  say('ボスG', '推してくれ。'),
  say('ハットG', '推してくれ。'),
  say('ロングG', '推してほしいわ。'),
  { t: 'sprite', image: null },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'ボスG、ハットG、ロングGが、推しになった', bond: true },
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……三人、まとめて、ですか。'),
  { t: 'sprite', image: ['bossg', 'kimorin-sun'] },
  say('ボスG', 'ほかのやつの番組は、空から探せ。'),
  // テロップ：2本の指で、つまんでみよう → 雲の海の放送局 → 放送局に降りると、知らない誰かの番組
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'venus', stage: 'pinch' },
  { t: 'homestage', planet: 'venus', stage: 'land' },
  set('f_d07v_sky'),
  { t: 'sprite', image: ['bossg', 'kimorin-sun'] },
  say('ボスG', '自分の声で、好きな曲を、かける。それが、番組だ。'),
  say('KIMORIN', '……私も、しゃべってみたくなりました。'),
  say('ボスG', 'ラジオの魔法は、月で唱えるもんだ。行ってこい。'),
  ...toMoon,

  // D07V-S003 {bati}とのチャットで、はじめての番組（ラジオ魔法はマナを使わない）
  ...chat('D07V-S003'),
  ...learnMagic('radio', ['、、、声と、曲を、混ぜて、届ける魔法だ。']),
  // 曲がある人（Bluenaの曲の棚に1曲でも）／ない人
  { t: 'branch', key: 'd5.f_d06_bluena_save', cases: { true: 'd7v-song' }, otherwise: 'd7v-nosong' },
  { t: 'label', id: 'd7v-song' },
  say('バティ', '{name}の番組、作ろう！　どの曲、かける？'), // チャットに、Bluenaの曲がカードで並ぶ（{name}の曲がいちばん前）
  set('f_d07v_song', 'own'),
  { t: 'goto', id: 'd7v-talk' },
  { t: 'label', id: 'd7v-nosong' },
  say('バティ', '{name}の番組、作ろう！　曲は、ボクが選んでおくね！'),
  set('f_d07v_song', 'auto'),
  { t: 'label', id: 'd7v-talk' },
  say('バティ', 'じゃあ、マイクで、しゃべって！　しゃべり終わったら、曲をかけるよ！'),
  {
    t: 'atelier',
    autoFirst: true,
    kind: 'radio', // 〔マイク〕で話す（〔曲だけにする〕〔文字で答える〕）→ 番組のカード〔このまま〕〔録り直す〕
    lines: [
      { t: 'say', who: 'バティ', text: '〈スペル〉——ここに、こえを。' },
      { t: 'say', who: 'OBOLON', text: '、、、最初に聴くのは、作った者だ。' },
      { t: 'say', who: 'バティ', text: '何回でも、いいよ！' },
      { t: 'say', who: 'バティ', text: '電波が、ちょっと乱れちゃった……。もう1回やる？' },
    ],
  },
  ...secondOn('マイブース', '番組'),
  // M-R401 / M-R403: made / none comes from the making itself (atelierReport); nothing made → no flight
  { t: 'branch', key: 'f_d07v_show', cases: { none: 'd7v-noflight' }, otherwise: 'd7v-made' },
  { t: 'label', id: 'd7v-made' },
  { t: 'branch', key: 'f_d07v_voice', cases: { songonly: 'd7v-made-plain', text: 'd7v-made-plain' }, otherwise: 'd7v-made-voice' },
  { t: 'label', id: 'd7v-made-voice' },
  say('バティ', 'できたー！　{name}の声、ラジオっぽい！'),
  { t: 'goto', id: 'd7v-fly' },
  { t: 'label', id: 'd7v-made-plain' },
  say('バティ', 'できたー！　{name}の番組だよ！'),
  { t: 'label', id: 'd7v-fly' },
  // はじめての番組は、ひとりでに金星へ：カードが小さなラジオになって画面の上へ。まわりに電波の輪
  say('バティ', '金星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-radio' }, // the first work flying off to 金星 (client 2026-12-03)
  say('OBOLON', '、、、無事に、金星へ、飛んだな。'),
  { t: 'label', id: 'd7v-noflight' },

  // D07V-S004 大広間で締める
  ...toHall('D07V-S004'),
  ...kimorinBack(7), // SYS-S002: at the next great-hall close, once
  { t: 'branch', key: 'f_d07v_voice', cases: { songonly: 'd7v-plain', text: 'd7v-plain' }, otherwise: 'd7v-voice' },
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
  say('KIMORIN', '……暗い星。……懐中電灯を、持っていきます。'),
  // {bati}の光の体が、きのうより、また少し透けている（f_join_early=early の人には出さない）
  set('f_d07v_done'),
  ...countdown, // 〔待ちきれない〕は出さない（7日目→8日目、M-R348）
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
  { t: 'clock', on: true },
  { t: 'bgm', track: 'night' },

  // M-PLUTO-S002 冥王星のホーム／物語の星（空の灯りの中に、これまでの推したち）
  { t: 'scene', id: 'M-PLUTO-S002' },
  { t: 'homestage', planet: 'pluto', stage: 'oshi' },
  // 白いフクロウたちに引かれた氷のそりが、すべってくる。ワインレッドのドレスのワニの貴婦人
  { t: 'sprite', image: ['crocopatra', 'kimorin-sun'] },
  say('クロコパトラ', 'あら。冥王星へ、ようこそ。わたくし、クロコパトラ。この星の書庫を、おあずかりしておりますの。'),
  say('クロコパトラ', '冥王星は、物語の星。'),
  say('クロコパトラ', '空の灯りは、ぜんぶ、どなたかの物語ですのよ。'),
  say('KIMORIN', '……懐中電灯は、いりませんでしたね。'),
  // テロップ：タップしてみよう → 大根カイザーの灯りが光る。タップすると、氷の結晶の本『カイザーの一日』
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'pluto', stage: 'pop', pops: 1 },
  set('f_m_pluto_touched'),
  { t: 'sprite', image: ['crocopatra', 'kimorin-sun'] },
  say('KIMORIN', '……短いですね。'),
  say('クロコパトラ', '物語は、長さではありませんのよ。'),
  say('KIMORIN', '……なぜか、少し、泣けてきました。'),
  // 本の横に〔Bluenaにしまう〕（押さなくても進める：f_m_pluto_save）
  say('クロコパトラ', 'わたくしのことも、推してくださる？'),
  { t: 'sprite', image: null },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'クロコパトラが、推しになった', bond: true },
  { t: 'sprite', image: ['crocopatra', 'kimorin-sun'] },
  say('クロコパトラ', 'ほかの方の物語は、空から、お探しになって。'),
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'pluto', stage: 'pinch' },
  { t: 'homestage', planet: 'pluto', stage: 'land' },
  set('f_m_pluto_sky'),
  { t: 'sprite', image: ['crocopatra', 'kimorin-sun'] },
  say('KIMORIN', '……私も、書いてみたくなりました。自伝を。題は、もう決まっています。『天才の一生』。'),
  say('クロコパトラ', '物語の魔法は、月で、唱えるものですわ。いってらっしゃいませ。'),
  ...toMoon,

  // M-PLUTO-S003 {bati}とのチャットで、はじめてのお話
  ...chat('M-PLUTO-S003'),
  ...learnMagic('book', ['、、、言葉を、、、一冊の物語に、変える魔法だ。']),
  say('バティ', '{name}のお話、書こう！　だれが、どこで、何をするお話にする？'),
  // 答えの札：〔話してみる〕〔旅で作ったものから〕〔おまかせ〕
  say('バティ', '話してみて！　くわしいほど、いいよ！'),
  say('バティ', 'Bluenaから、一つ選んで！　そこから、お話を考えるね！'),
  say('バティ', 'じゃあ、{name}の旅から、考えるね！'),
  // M-R403: 〔使う〕〔やめる〕 for real — 〔やめる〕 says so and asks again
  { t: 'label', id: 'm-pluto-ask' },
  ...manaAsk,
  { t: 'choice', key: 'f_m_pluto_mana', options: [{ label: '使う', goto: 'm-pluto-make', short: 'm-pluto-gem' }, { label: 'やめる', goto: 'm-pluto-stop' }] },
  { t: 'label', id: 'm-pluto-stop' },
  say('バティ', 'じゃあ、また決まったら、教えてね！'), // 〔やめる〕→ 答えの札に戻る
  { t: 'goto', id: 'm-pluto-ask' },
  { t: 'label', id: 'm-pluto-gem' },
  say('バティ', 'マナジェムが、光らなくなっちゃった……。スペルは、とっておくね！'),
  set('f_mana_out', 'true'),
  { t: 'goto', id: 'm-pluto-skip' },
  { t: 'label', id: 'm-pluto-make' },
  say('バティ', '〈スペル〉——ここに、ものがたりを。'),
  make('m-story-write', 'planet'), // お話のカード（はじめての1冊は、本当に冥王星へ飛ぶ：storyFlight.ts）〔このまま〕〔作り直す（1回だけ）〕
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
  ...secondOn('マイライブラリー', 'お話'),
  set('f_m_pluto_story', 'made'),
  say('バティ', 'できたー！　{name}のお話だよ！'),
  // はじめてのお話は、ひとりでに冥王星へ：氷の結晶の本を抱えたフクロウ（顔は小さな{name}）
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
  ...kimorinBack(8), // SYS-S002: at the next great-hall close, once
  { t: 'branch', key: 'f_m_pluto_story', cases: { none: 'm-pluto-none' }, otherwise: 'm-pluto-made' },
  { t: 'label', id: 'm-pluto-made' },
  say('KIMORIN', '{name}さんのお話、冥王星の空に、灯ったそうですね。'),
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
  { t: 'clock', on: true },
  { t: 'bgm', track: 'night' },

  // M-NEPTUNE-S002 海王星のホーム／『ナガレを越えて』（貝の館の窓に、これまでの推したち）
  { t: 'scene', id: 'M-NEPTUNE-S002' },
  { t: 'homestage', planet: 'neptune', stage: 'oshi' },
  { t: 'sprite', image: ['onimonk', 'kimorin-sun'] },
  say('オニモンク', '海王星へ、ようこそ。わしは、オニモンク。この都の、遊びの番人じゃ。'),
  say('オニモンク', '海王星は、ゲームの星。貝の館の一つ一つが、だれかの作った遊びじゃ。'),
  say('KIMORIN', '……海の底に、遊ぶためだけの都、ですか。'),
  // テロップ：タップしてみよう → オニモンクの巻き貝の館が光る。タップすると、すごろくの地図
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'neptune', stage: 'pop', pops: 1 },
  { t: 'sprite', image: 'onimonk' },
  say('オニモンク', 'わしの遊び、『ナガレを越えて』じゃ。主役は、おぬしじゃよ。'),
  // 土星のステージ：灰色の嵐の中を、字だけの言葉が石のように飛んでくる → テロップ：コロリンをタップしよう → クリア
  { t: 'sprite', image: null },
  make('m-nagare'),
  set('f_m_neptune_trial', 'clear'),
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……{name}さんの声で、石の言葉が、ほどけました。'),
  say('KIMORIN', 'では、私も。'),
  // KIMORIN⭐︎の小さな姿が、石の言葉に、こつん、と当たる
  say('KIMORIN', '……もう一回。'),
  say('KIMORIN', '……もう一回だけ、やらせてほしいケン。'),
  say('KIMORIN', '……失礼。研究の、ためです。'),
  { t: 'sprite', image: ['onimonk', 'kimorin-sun'] },
  say('オニモンク', 'わしのことも、推してくれるかのう。'),
  { t: 'sprite', image: null },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'オニモンクが、推しになった', bond: true },
  { t: 'sprite', image: ['onimonk', 'kimorin-sun'] },
  say('オニモンク', 'ほかの館は、上から探すんじゃ。'),
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'neptune', stage: 'pinch' },
  { t: 'homestage', planet: 'neptune', stage: 'land' },
  set('f_m_neptune_sky'),
  { t: 'sprite', image: ['onimonk', 'kimorin-sun'] },
  say('KIMORIN', '……遊ぶより、作る側のほうが、きっと、勝てますね。'),
  say('オニモンク', 'ゲームの魔法は、月で唱えるもんじゃ。行ってきなされ。'),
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
  ...secondOn('マイパレス', 'ゲーム'),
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
  ...kimorinBack(9), // SYS-S002: at the next great-hall close, once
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
  { t: 'clock', on: true },
  { t: 'bgm', track: 'monban' },

  // M-URANUS-S002 天王星のホーム／obolo商店（店の窓に、これまでの推しのグッズ）
  { t: 'scene', id: 'M-URANUS-S002' },
  { t: 'homestage', planet: 'uranus', stage: 'oshi' },
  // 雲の上の野原に、黒い煙が湧く。MONBANが現れる
  { t: 'se', sound: 'smoke' },
  { t: 'sprite', image: ['monban', 'kimorin-sun'] },
  say('MONBAN', '……天王星へ…ようこそ…。'),
  say('KIMORIN', '……門番さん？　門は、いいのですか？'),
  say('MONBAN', '……天王星は…俺の…受け持ちだ…。'),
  say('MONBAN', '……天王星は…グッズの星だ…。'),
  say('MONBAN', '……魔法で作った物が…ここで…品物になる…。'),
  // テロップ：タップしてみよう → obolo商店の看板が光る。店の中：公式グッズ・住人のグッズの見本（『受注生産』）
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'uranus', stage: 'pop', pops: 1 },
  set('f_m_uranus_touched'),
  // たこ焼き柄のトートの札（作った人・素材・大きさ）。〔購入〕の鍵は f_join=pay で外れる
  { t: 'branch', key: 'f_join', cases: { pay: 'm-uranus-member' }, otherwise: 'm-uranus-locked' },
  { t: 'label', id: 'm-uranus-locked' },
  make('m-shop-locked'),
  { t: 'sprite', image: 'monban' },
  say('MONBAN', '……注文すれば…本物が…家に届く…。それは…Obolo Orderになってからだ…。'),
  { t: 'goto', id: 'm-uranus-shelf' },
  { t: 'label', id: 'm-uranus-member' },
  make('m-shop'),
  { t: 'sprite', image: 'monban' },
  say('MONBAN', '……注文すれば…本物が…家に届く…。お前は…もう…頼める…。'),
  { t: 'label', id: 'm-uranus-shelf' },
  // いちばん奥に、何も並んでいない棚。札『空き棚』
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '公式のじゃなくて、オレが作ったのを、いつか並べるケン。……黒くて、しましまのやつがいい。'),
  say('KIMORIN', '……失礼。ただの、計画です。'),
  { t: 'sprite', image: ['monban', 'kimorin-sun'] },
  say('MONBAN', '……推して…くれるか…。'),
  { t: 'sprite', image: null },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'MONBANが、推しになった', bond: true },
  { t: 'sprite', image: ['monban', 'kimorin-sun'] },
  say('KIMORIN', '……門番さんを、推す日が、来るとは。'),
  say('MONBAN', '……ほかの店は…空から探せ…。'),
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'uranus', stage: 'pinch' },
  { t: 'homestage', planet: 'uranus', stage: 'land' },
  set('f_m_uranus_sky'),
  { t: 'sprite', image: ['monban', 'kimorin-sun'] },
  say('KIMORIN', '……空き棚の、予行演習を、してきます。'),
  say('MONBAN', '……グッズの魔法は…月で唱えろ…。'),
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
  ...kimorinBack(10), // SYS-S002: at the next great-hall close, once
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
