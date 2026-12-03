import { kimorinBack } from './kimorinBack';
import { learnMagic, SPELLBOOK_APPEARS } from './magics';
import type { Step } from './script';
import { DAY4_LIGHT } from './days456';
import { PLANET_HOMES_ENV, planetHomeIsNew } from '../planetHomes';
import { D4_NEW, D4_STAMP, d4Atelier, journeyNotes, withNewHomes } from './newHomeScenes';
import { sendSteps, TOLD, toWorkshop } from './workshop';

/**
 * DAY 4 【月 → 木星 → 月の工房】 — wip/P03/c01.md D05-S001 → S002, c02.md D05-S005 → S006 → S007 → S008b → S009
 * (M-R349, the planet first; the scene ids say D05 but it is day 4).
 *  - the Moon morning, short: KIMORIN⭐︎, OBOLON 「、、、木星へ、遊びに行け。」; the rocket leaves the Moon — the day's 88
 *    minutes start here ('clock', SYS-S001 ①)
 *  - Jupiter: KIMORIN⭐︎'s たこ焼き guess, 大根カイザー, the butterfly forest (D05-S005: a stranger's butterfly), {bati}
 *    「工房に行こう！」
 *  - the Moon workshop through Bluena's gate (the 88 minutes stop there, workshop.ts): OBOLON 「お前は、ついに、アートを、
 *    作れるようになる。」 (TOLD, ⑥); Bluena gains the square-frame shelf; KIMORIN⭐︎'s 『プリプリ・ボカン』 in his chat
 *    (D05-S006, f_d05_kimorin_sticker = like / next), then {neo}'s art in {bati}'s chat (the 'atelier' step: one card, in
 *    Bluena at once), sent with the card's three buttons (M-R352: f_send_scope_d05 = planet / dachi / mine)
 *  - still in the workshop (M-R352): Jupiter on Bluena's screen — KIMORIN⭐︎'s butterfly at 大根カイザー's tree, {neo}'s
 *    tree and マイアトリエ (D05-S008b), the Jupiter stamp; the screen goes and the night is on the Moon (D05-S009).
 *    M-R354: the talk of 月88円 is no longer here (day 6's night). Nothing is made on Jupiter itself (M-R208).
 */
/** D05-S007's 〔画面：飛ばし先は3つ｜…〕 (M-R352) */
export const D4_SEND_NOTE =
  '飛ばし先は3つ｜〔木星に飛ばす〕みんなが見られます（アートを抱えた蝶が生まれ、88時間、木星の森を羽ばたき、木星のホームにも並びます。知らない人に推されることもあります）｜〔ダチに飛ばす〕ダチだけが見られます（蝶は、ダチの木へ飛んでいきます）｜〔マイアトリエに飛ばす〕{neo}だけが見られます｜どれを選んでも、木星の{neo}のマイアトリエに飾られます。{neo}は全部、ダチは〔木星〕と〔ダチ〕のもの、ダチでない人は〔木星〕のものだけが見られます｜見られる範囲は、あとからプロフィールで変えられます｜飛ばすのに、マナは使いません';

/** the day as written before M-R341 / M-R336 (journeyNotes adds what they bring) */
const DAY4_OLD: Step[] = [
  // D05-S001 月の朝／アートが作れる
  { t: 'scene', id: 'D05-S001' },
  { t: 'bgm', track: 'moon' },
  { t: 'caption', text: '4日目' },
  { t: 'still', image: 's/moon-temple' }, // 月の神殿。窓の外に、青い地球。光の柱の中に、黒い球のOBOLON
  // M-R366 (client 2026-11-30): opened once day 3's countdown has reached 0 — the new planet; Bluena is handed over here
  // now (moved from day 3's morning, provisional: the client is asked)
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: 'よし、、、それでは、新しい惑星に、行くぞ。' },
  // 光の柱から、丸いものが一つ、ふわりと降りてくる。白くて低い円柱。ふちが紫に光り、上の面に、地球と月がひとつになった青い光の球
  { t: 'still', image: 's/bluena' },
  { t: 'se', sound: 'sparkle' },
  { t: 'say', who: 'OBOLON', text: 'これを、持っていけ。、、、Bluenaだ。使い方は、あとで、教える。' },
  { t: 'caption', text: 'Bluenaを手に入れた' },
  { t: 'set', key: 'f_d04_bluena', value: 'true' },
  { t: 'still', image: 's/moon-temple', fade: 0.6 },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  ...kimorinBack(4), // SYS-S002: once, if he walked out
  { t: 'say', who: 'KIMORIN', text: 'おはようございます、{neo}。' },
  { t: 'say', who: 'KIMORIN', text: '切符によると、次は、木星です。' },
  { t: 'say', who: 'OBOLON', text: '、、、木星へ、遊びに行け。' },
  { t: 'action', label: 'ロケットで木星へ' },

  // D05-S002 たこ焼き推理／大森林の大根
  { t: 'scene', id: 'D05-S002' },
  { t: 'sprite', image: null },
  { t: 'se', sound: 'rocket' }, // ロケットが、月から飛び立つ
  { t: 'still', image: 's/rocket-space' },
  { t: 'bgm', track: 'space' },
  { t: 'sprite', image: ['@bati', 'unchi-pinpon'] }, // Bluenaの光に包まれて、となりの席に浮かんでいる
  { t: 'wait', s: 1.2 },
  // M-R360: no MONBAN on Bluena's screen any more — KIMORIN's guess is said to himself in the rocket
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '私、分かりました。' },
  { t: 'say', who: 'KIMORIN', text: 'Obolo Orderは全員、、、たこ焼き。そうですよね？' },
  { t: 'say', who: 'KIMORIN', text: 'OBOLONも、よくよく見たら、焦げたたこ焼きでは、ありませんか。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/rocket-jupiter' },
  { t: 'se', sound: 'whoosh' },
  { t: 'bgm', track: 'jupiter-mm' }, // the forest theme (bgm-jupiter-mm; there is no bgm-jupiter)
  { t: 'se', sound: 'arrive' },
  // 到着カット（止め絵＋ゆっくりしたカメラ）：緑の縞もようの雲が切れると、見わたすかぎりの大森林
  { t: 'arrive', image: 's/arr-jupiter-canopy', caption: '木星に着いた' },
  { t: 'clock', on: true }, // the day's 88 minutes start as the rocket lands on the planet (SYS-S001 ①, M-R359)
  { t: 'cam', move: 'in' },
  { t: 'still', image: 's/jupiter-forest' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'すごい、、、神秘的な森ですね。' },
  { t: 'say', who: '？？？', text: 'おい。', voice: '大根カイザー' },
  { t: 'say', who: 'KIMORIN', text: 'ん？　どこですか？' },
  { t: 'say', who: '？？？', text: 'ここダ。', voice: '大根カイザー' },
  { t: 'still', image: 's/jupiter-daikon' }, // 並んだ木のうちの一本だけ、幹が白くて太い。てっぺんに、青い葉の冠。大根だった
  { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
  { t: 'caption', text: '大根カイザーが現れた' },
  { t: 'say', who: 'KIMORIN', text: '……たこ焼きでは、ありませんでしたか。' },
  { t: 'say', who: '大根カイザー', text: '木星へ、ようこそダ。' },
  { t: 'say', who: '大根カイザー', text: '我が、木星の森を、見せてやるダ。' },

  // D05-S005 蝶の森／「いい言葉ですね」（見るだけ。飛ばしたアートが、蝶になって88時間羽ばたく）
  { t: 'scene', id: 'D05-S005' },
  { t: 'bgm', track: 'jupiter-play' },
  { t: 'still', image: 's/jupiter-forest' }, // 木漏れ日の中を、数えきれない蝶。どの蝶も、誰かの顔に光る羽。正方形のアートを抱えている
  { t: 'caption', text: '木星の、蝶の森' },
  { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
  { t: 'say', who: '大根カイザー', text: '木星は、命が宿る星ダ。' },
  { t: 'say', who: '大根カイザー', text: '君が見た風景だったり、今日食べたご飯だったり。そんな何気ない日常でも、命を宿し、そして思い出になっていくのダ。' },
  { t: 'say', who: '大根カイザー', text: '百聞は、一見にしかず、ダ。見てみるダ。' },
  { t: 'say', who: 'KIMORIN', text: '……百聞は、一見にしかず。いい言葉ですね。今日から、私の言葉にしましょう。' },
  { t: 'notice', text: 'ここには、この88時間に木星へ飛ばされたアートが、蝶になって羽ばたいています（ダチの分も、ほかの人の分も）。蝶をタップすると、アートが見られます' },
  { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
  { t: 'say', who: '大根カイザー', text: '88時間、羽ばたいたら、蝶は、自分のアトリエへ帰るダ。' },
  // 蝶が一羽、パタパタと目の前を横切る。KIMORINがタップすると、知らない誰かのアート（夕焼けの湖の写真）が、大きく広がる
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '工房に行こう！' },

  // D05-S006 月の工房／天才の手本（KIMORINのチャット）
  { t: 'scene', id: 'D05-S006' },
  ...toWorkshop(), // 〔Bluenaの門が開き、月の工房へ。OBOLONの光の柱が、奥までのびている。となりの作業台で、KIMORINも、うんちピンポンくんとのチャットを開く〕
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、{name}は、ついに、アートを、作れるようになる。' },
  TOLD, // ⑥: from here the art can be made (the Moon atelier too)
  ...learnMagic('art'), // M-R387: {bati}が『アート魔法』を覚えた
  { t: 'say', who: 'OBOLON', text: 'その魔法を、今日は、教える。' },
  { t: 'say', who: 'OBOLON', text: 'アートは、、、正方形の、一枚の絵だ。写真でも、描いた絵でも、字だけでも、いい。' },
  { t: 'say', who: 'OBOLON', text: '{bati}に、話せ。どんな絵にしたいか。{bati}が、それを、魔法で、描く。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/bluena' }, // Bluenaの上の青い光の球に、小さな棚が、もう一つ。棚の右下に、正方形の額の記号
  { t: 'se', sound: 'sparkle' },
  { t: 'notice', text: 'Bluenaに、新しい棚（正方形の額）が増えた。作ったアートは、できたらすぐ、ここにしまわれます' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'KIMORIN', text: 'では、私から。天才の手本を、お見せしましょう。' },
  { t: 'say', who: 'KIMORIN', text: 'きのうの、二つ目のつぶやきで。『ぷりぷりぷりり、うひょひょひょ、げへへ！　ピンポン大正解！』。……重い額縁が似合う、本物の名画で、お願いします。' },
  { t: 'say', who: 'うんちピンポンくん', text: 'ピンポン♪' },
  { t: 'se', sound: 'magic' }, // KIMORINのチャットに、アートのカード。金色の滑り台を、うんちピンポンくんが威厳たっぷりに滑り降りる名画
  { t: 'say', who: 'KIMORIN', text: '題名は、『プリプリ・ボカン』で。' },
  { t: 'say', who: 'KIMORIN', text: '……天才の絵です。' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、いいアートだ。' },
  { t: 'say', who: 'KIMORIN', text: '反応の数は、どこで拝見できます？' },
  { t: 'say', who: 'OBOLON', text: '、、、点も、数も、ない。' },
  // M-R354: the talk of the mana running out and 月88円 moved to day 6's night (D07-S007)
  { t: 'se', sound: 'sparkle' }, // KIMORINのカードの端で、Bluenaの小さな光が、一瞬光る
  {
    t: 'choice',
    key: 'f_d05_kimorin_sticker',
    options: [
      { label: '「そのアート、好きだよ」と言う', goto: 'like' },
      { label: '次は自分の番だと手を挙げる', goto: 'next' },
    ],
  },
  { t: 'label', id: 'like' },
  { t: 'set', key: 'f_d05_kimorin_sticker', value: 'like' },
  { t: 'sprite', image: 'kimorin-sun' }, // サングラスが、鼻先までずり落ちる。目の切れ目が、青く光る
  { t: 'say', who: 'KIMORIN', text: '好き？　オレのが？　……ほんとケン？' },
  { t: 'say', who: 'KIMORIN', text: '……失礼。点より、効きますね。' }, // こほん。サングラスを、指でかけ直す
  { t: 'goto', id: 'mine' },
  { t: 'label', id: 'next' },
  { t: 'set', key: 'f_d05_kimorin_sticker', value: 'next' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'おや、やる気ですね。どうぞ。' },
  { t: 'label', id: 'mine' },

  // D05-S007 {neo}のアート／木星へ飛ばす（{bati}とのチャット）
  { t: 'scene', id: 'D05-S007' },
  { t: 'sprite', image: ['obolon', '@bati'] },
  { t: 'say', who: 'OBOLON', text: '、、、{name}。土星の言葉のなかで、形にしたくなったものは、あるか。' },
  { t: 'say', who: 'OBOLON', text: '焦って、撮らなくても、いい。思い出は、あとから、作れる。' },
  {
    t: 'atelier',
    kind: 'art', // 〔きのうのつぶやきのカード〕／新しく話す → 写真を添える／{bati}が描く／字だけ → one card (〔もう一回（1回だけ）〕)
    lines: [
      { t: 'say', who: 'バティ', text: 'じゃあ、話してみて！' },
      // R12 (client 2026-11-25): {bati}'s compass is shown as the art's talk opens (it floats up over the bowl a moment)
      { t: 'say', who: 'バティ', text: 'そうだ、好きな絵の写真があったら、見せてね。ボクのコンパスで、どんなスペルか読めるんだ！' },
      { t: 'say', who: 'バティ', text: 'どんなアートにする？　写真を使う？　ボクが描く？　字だけでもいいよ！' },
      { t: 'say', who: 'バティ', text: 'どんな絵にする？　色とか、タッチとか、できるだけ、くわしく教えて！' },
      { t: 'say', who: 'バティ', text: 'じゃあ、言葉に合うのを、ボクが選ぶね！' },
      { t: 'say', who: 'バティ', text: 'マナを少し使うけど、いい？' },
      { t: 'say', who: 'バティ', text: '〈{neo}の言葉〉——ここに、かたちを。' },
      { t: 'say', who: 'バティ', text: 'マナジェムが、光らなくなっちゃった……。いまは、魔法は唱えられないや。写真か、字だけなら、できるよ！' },
      { t: 'say', who: 'バティ', text: '魔法陣、ちょっと焦げちゃった……。言葉は残ってるよ。もう1回やる？　字だけにする？' },
      { t: 'say', who: 'OBOLON', text: '、、、字だけのアートも、ある。' },
      { t: 'say', who: 'バティ', text: 'Bluenaに、しまったよ！' },
      // (M-R389: the art's spell goes into the スペルブック after the talk — the book's first appearance, SPELLBOOK_APPEARS)
      { t: 'say', who: 'バティ', text: 'わかった！　直してみるね！' },
    ],
  },
  // M-R389 (client 2026-12-02): the スペルブック appears for the first time, out of {bati}'s palm; the art's spell goes in
  ...SPELLBOOK_APPEARS,
  { t: 'notice', text: 'アートを、Bluenaの額の棚にしまいました。{neo}だけの作品集です。誰にも送られていません' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、作ったアートは、飛ばせる。誰に見せるかは、{name}が、選べ。' },
  // チャットのアートのカードの下に、ボタンが三つ光る：〔木星に飛ばす〕〔ダチに飛ばす〕〔マイアトリエに飛ばす〕
  { t: 'notice', text: D4_SEND_NOTE },
  { t: 'say', who: 'KIMORIN', text: 'では、私も。' }, // 『プリプリ・ボカン』の〔木星に飛ばす〕。KIMORINを小さくした蝶が、アートを抱えて、天井の窓から宇宙へ
  { t: 'se', sound: 'whoosh' },
  ...sendSteps('jupiter', {
    // カードのアートの中から、{neo}を小さくデフォルメした蝶が生まれ、アートを両手で抱えて、天井の窓を抜け、宇宙へ
    planet: [{ t: 'se', sound: 'whoosh' }],
    dachi: [{ t: 'se', sound: 'whoosh' }],
    // アートが、すうっと光になって、木星の{neo}のマイアトリエへ
    mine: [{ t: 'se', sound: 'sparkle' }],
  }),

  // D05-S008b {neo}の木とマイアトリエ（M-R352: 工房のまま、Bluenaのスクリーンで木星を見る。木星へは戻らない）
  ...d4Atelier(false),

  // D05-S009 木星のスタンプ（工房のスクリーン）→ スクリーンが消える → 月の夜
  ...D4_STAMP,
];

/** the day on the planet's screen of before: played until the planet's switch is on */
export const DAY4_BEFORE: Step[] = journeyNotes(4, DAY4_OLD);

/**
 * story 2026-11-27 (M-R330): the day on the planet's NEW home — the script of now, word for word (story-sync checks
 * this one). Played only when the planet's switch is on (lib/planetHomes.ts, off by default).
 */
/** M-R401 (client 2026-12-03): days 4–6 as one block, in day 3's shape (lib/onboarding/days456.ts) */
export const DAY4_NEW_HOME: Step[] = DAY4_LIGHT;
/** the day as written before M-R401 (kept for reference; not played) */
export const DAY4_BEFORE_MR401: Step[] = journeyNotes(4, withNewHomes(DAY4_OLD, D4_NEW));

/** the day as played: its steps of before, unchanged, until jupiter's switch is on */
export const DAY4: Step[] = planetHomeIsNew('jupiter', PLANET_HOMES_ENV) ? DAY4_NEW_HOME : DAY4_BEFORE;
