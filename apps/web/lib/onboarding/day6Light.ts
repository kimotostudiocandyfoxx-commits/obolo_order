import type { Step } from './script';

/** M-R478 (D07-S007): the golden page has appeared — saved as d6.f_d07_golden; the spellbook shows it at its back from then on */
export const GOLDEN_PAGE_FLAG = 'f_d07_golden';
import { countdown, morning, liftOff, toMoon, chat, toHall, say, set, secondOn } from './days456Kit';
// ───────────────────────────── day 6: Mars ─────────────────────────────
/**
 * Story plan WP3 (script a1c383a6, P04/c01.md; M-R431 / M-R435 / M-R449 / M-R454 / M-R469 / M-R478): Mars's resident is
 * ヒポキン (MISAKO⭐︎ is out of the first trip, and KIMORIN keeps his plain name — M-R464 / M-R471). The morning: KIMORIN
 * finishes OBOLON's 「説明するより、見た方が早い。」. The home: ヒポキン's ムーフォー teaches the theater (his movie, his song
 * over his art until it is made). {bati}'s chat: the ムービー魔法 (OBOLON's one line + the caption), the compass, the first
 * movie (one song = one MV, M-R449). The night: KIMORIN gives his own movie, and the spellbook opens on a golden page no
 * one can read. No mana talk (it moved to the Earth temple, D08-S002).
 */
export const DAY6_LIGHT: Step[] = [
  // D07-S001 月の朝／ムーフォー
  ...morning('D07-S001', 6),
  say('KIMORIN', 'おはようございます！　どうせ、スキップしたんでしょ？'), // 待ってから来た人も、同じ台詞（M-R447）
  say('OBOLON', '、、、来たな。今日行く惑星は、ムーフォーが飛んでいる、火星だ。'),
  say('KIMORIN', 'ムーフォー？'),
  say('OBOLON', '、、、ムービーUFOの、略だ。説明するより、'),
  say('KIMORIN', '見た方が早い。'), // KIMORINが、OBOLONの決まり文句の後ろ半分を、先に言ってしまう
  say('OBOLON', '、、、、、、。'),
  say('OBOLON', '、、、よし、ロケットに乗れ。'),
  { t: 'action', label: 'ロケットで火星へ' },

  // D07-S002 火星へ／監督ヒポキン
  ...liftOff('D07-S002'),
  { t: 'still', image: 's/rocket-mars' }, // ロケットの窓の外に、赤い火星が近づいてくる
  { t: 'se', sound: 'whoosh' },
  // 到着カット：赤から紫へ移る空に大きな惑星。水晶のような塔の未来の町、空に浮かぶ光る輪のステージ
  { t: 'still', image: 's/arr-mars-city', fade: 1.2 },
  { t: 'cam', move: 'in', focus: '50% 60%' },
  { t: 'se', sound: 'arrive' },
  { t: 'bgm', track: 'mars' },
  { t: 'caption', text: '火星に着いた' },
  { t: 'cam', move: 'out' },
  // 赤い砂の上に、監督のいすが一つ。大きなカバ（ヒポキン）が、どっしり座っている。手に、メガホン
  { t: 'still', image: 's/mars-sand', fade: 0.6 },
  { t: 'sprite', image: ['hipokin', 'kimorin-sun'] },
  say('ヒポキン', 'ムーフォーの星、火星へようこそ。'),
  say('ヒポキン', '私は、ヒポキンだ。'),
  say('KIMORIN', '私は、KIMORINです。あなたのことは、推しました。さあ、早く、火星を紹介してください。'),
  say('ヒポキン', '、、、、、。'),

  // D07-S003 火星のホーム／「次は、お前が撮る番だ。」
  { t: 'scene', id: 'D07-S003' },
  { t: 'sprite', image: null },
  { t: 'bgm', track: 'mars-play' },
  { t: 'homestage', planet: 'mars', stage: 'oshi' },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'ヒポキンが、推しになった', bond: true },
  // M-R492 (story 2026-12-11): ヒポキンの MV は、ない。シアターで観る流れ（町じゅうの画面のサビ・MISAKO⭐︎の新曲の MV も）は
  // 使わない。火星も、ほかの星と同じ：ホームのムーフォー → シートのショータイム → 火星チェイス → 上空 → 降りる
  { t: 'homestage', planet: 'mars', stage: 'pop', pops: 2 },
  set('f_d07_touched'),
  // 左手前のシアターシートが光る → ショータイム（ドライブインシアター）
  { t: 'sprite', image: 'hipokin' },
  say('ヒポキン', 'そこのシートに座れ。ショータイムだ。'),
  { t: 'sprite', image: null },
  { t: 'homestage', planet: 'mars', stage: 'seat', pops: 2 },
  set('f_d07_showtime'),
  say('ヒポキン', '火星チェイスだ。', { play: true }),
  // 火星チェイス（左奥のUFO）→ 上空ボタン → 火星の空の地図 → 大陸を選ぼう → 降りた所で、知らない誰かのムーフォー
  { t: 'homestage', planet: 'mars', stage: 'race', pops: 2, count: 'ムービーを集めよう' },
  // 上空ボタンの誘導は、光の輪だけ（「押せ！」のくり返しはしない）
  { t: 'homestage', planet: 'mars', stage: 'skybtn' },
  { t: 'homestage', planet: 'mars', stage: 'raceland', pops: 2, count: 'ムービーを集めよう' },
  set('f_d07_sky'),
  // 2つ集めると、ゆっくりブラックアウト → 夕方の火星のホーム（会話の画面）
  { t: 'bgm', track: null, fade: 1.2 },
  { t: 'black', fade: 1.2 },
  { t: 'still', image: 's/bg-mars-a-1', fade: 1 },
  { t: 'bgm', track: 'mars' },
  { t: 'sprite', image: ['hipokin', 'kimorin-sun'] },
  say('ヒポキン', '次は、お前が撮る番だ。'),
  say('KIMORIN', '……私も、撮ってみたいです。主役は、もちろん、私で。'),
  // {bati}のワープで、一瞬で月の神殿へ（M-R422）
  ...toMoon,

  // D07-S004 {bati}とのチャットで、はじめてのムービー／コンパス
  ...chat('D07-S004'),
  // M-R469(10): 魔法を覚えた所は、OBOLONの説明の一言＋テロップ（スペルブックの5ページ目に、金色に印字されていく）
  { t: 'se', sound: 'sparkle' },
  { t: 'spellbook', learn: 'movie' },
  say('OBOLON', '、、、曲を、、、動く絵に、変える魔法だ。'),
  { t: 'caption', text: '{bati}が『ムービー魔法』を覚えた' },
  // チャットに、水星の曲のカード（〔ほかの曲にする〕）。曲がない人は、{bati}がおまかせで選んだ短い曲（そのためのマナは使わない）
  { t: 'branch', key: 'd5.f_d06_song', cases: { none: 'd7-nosong' }, otherwise: 'd7-song' },
  { t: 'label', id: 'd7-song' },
  set('f_d07_song', 'd06song'),
  { t: 'goto', id: 'd7-mv' },
  { t: 'label', id: 'd7-nosong' },
  set('f_d07_song', 'auto'),
  { t: 'label', id: 'd7-mv' },
  say('バティ', 'よし、水星で作った曲を、MVにしよう！'),
  // スペルの札：〈{name}が主役〉〈{food}の曲〉（金）
  say('バティ', 'どんなMVに、したい？'),
  { t: 'choice', key: 'f_d07_mood', voice: true, options: [{ label: 'かっこいい' }, { label: 'かわいい' }, { label: 'エモい' }, { label: 'おもしろい' }, { label: 'おまかせ' }] },
  // 答えから、ピンクの札（雰囲気）が増える
  say('OBOLON', '、、、{bati}。これを、渡しておく。'),
  { t: 'spark', image: 's/bati-compass', sound: 'gem-hum' }, // 光の柱から、金の羅針盤が、{bati}の手もとへ降りてくる
  say('OBOLON', '、、、コンパスだ。気に入った物の、スペルを、読める。'),
  { t: 'caption', text: '{bati}が、コンパスを手に入れた' },
  set('f_compass'),
  {
    t: 'atelier',
    autoFirst: true,
    // リンクを貼る（YouTube など）／Bluenaから選ぶ（ヒポキンのムービー）／おまかせ → コンパスが読んだ札（全部選ばれた状態、いらない
    // 札だけ外す）→ 使えない札は灰色で消える → 錬成陣（WP1）→ 一枚のカード〔このまま〕〔作り直す（1回だけ）〕
    kind: 'video',
    lines: [
      { t: 'say', who: 'バティ', text: 'コンパスを、使おう！　参考にしたいMVのリンクを、送って！' },
      { t: 'say', who: 'バティ', text: 'このMVの、どういうところを、特に参考にしたい？' },
      { t: 'say', who: 'バティ', text: 'じゃあ、こんな感じで、作るね！' },
      { t: 'say', who: 'バティ', text: '人の顔や名前、ロゴ、キャラクターみたいな、そのまま使っちゃいけない所は、外しておくね！' },
      // M-D001: two steps — the アート魔法 paints every cut (shown as they are), then the ムービー魔法 (almost no mana)
      { t: 'say', who: 'バティ', text: 'まずは、アート魔法で、MVのカットを描こう！　指で、まるを描いて！　錬成陣が、発動するよ！' },
      { t: 'say', who: 'バティ', text: 'カットが、ぜんぶ描けたよ！　次は、ムービー魔法で、動かそう！' }, // VIDEO_LINES.cutsDone
      { t: 'say', who: 'バティ', text: '切り抜いて、動きと光と、歌詞をつけるね。ムービー魔法は、マナはほとんど使わないよ。' }, // VIDEO_LINES.moveSpell
      { t: 'say', who: 'バティ', text: 'よし、ムービー魔法、唱えちゃおう！　指で、まるを描いて！　錬成陣が、発動するよ！' },
      { t: 'say', who: 'バティ', text: 'スペルは、ここに残しておくね！' }, // 〔やめる〕：札の並んだ画面に戻る
      { t: 'say', who: 'バティ', text: '〈{name}が主役〉〈……〉〈……〉——ここに、ひかりを。' }, // the ムービー魔法's circle
      { t: 'say', who: 'バティ', text: '錬成陣、ちょっとぶれちゃった……。もう1回やる？' },
      { t: 'say', who: 'バティ', text: 'マナジェムが、光らなくなっちゃった……。スペルは、とっておくね！' },
      { t: 'say', who: 'バティ', text: 'この動画は、読めなかった……。Bluenaから、選んでみて！' },
    ],
  },
  ...secondOn('火星', 'マイシアター', 'ムービー'),
  // made / none comes from the making itself (atelierReport); nothing made → no flight
  { t: 'branch', key: 'f_d07_mv', cases: { none: 'd7-noflight' }, otherwise: 'd7-flight' },
  { t: 'label', id: 'd7-flight' },
  say('バティ', 'できたー！　{name}が、主役だよ！'),
  // はじめてのムービーは、ひとりでに火星へ：空飛ぶステージのような UFO の上に、小さな{name}（{name}の選んだ色）
  say('バティ', '火星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-ufo' },
  say('OBOLON', '、、、無事に、火星へ、飛んだな。'),
  { t: 'label', id: 'd7-noflight' },

  // D07-S007 一本のムービーに、なった／KIMORINのムービー
  ...toHall('D07-S007'),
  { t: 'branch', key: 'f_d07_mv', cases: { none: 'd7-nomv' }, otherwise: 'd7-mv-made' },
  { t: 'label', id: 'd7-mv-made' },
  // つながっている人（M-R450：木星のアートから）— the link is kept as f_d07_link (all / jupiter: both are 「つながっている」 now)
  { t: 'branch', key: 'f_d07_link', cases: { all: 'd7-linked', jupiter: 'd7-linked' }, otherwise: 'd7-other' },
  { t: 'label', id: 'd7-linked' },
  say('OBOLON', '、、、木星の絵が、水星で歌になり、、、火星で、動きだした。'),
  { t: 'goto', id: 'd7-gift' },
  { t: 'label', id: 'd7-other' },
  say('OBOLON', '、、、絵も、歌も、ムービーも、、、もう、唱えられるな。'),
  { t: 'goto', id: 'd7-gift' },
  { t: 'label', id: 'd7-nomv' },
  say('OBOLON', '、、、スペルは、残っている。また、唱えればいい。'),
  { t: 'label', id: 'd7-gift' },
  // M-R435: KIMORIN が自分で撮ったムービーを、{name}にプレゼントする（3日目のKIMORINのコロリンと同じ見せ方。依頼主が作る —
  // until it is made: the little ムーフォー and the caption; it goes into Bluena by itself）
  say('KIMORIN', '{name}さん。私も、ムービーを撮りました。受け取ってください。'),
  { t: 'se', sound: 'sparkle' },
  { t: 'spark', image: 's/fly-ufo' }, // KIMORINの手から、小さなムーフォーが一機、{name}の前に浮かぶ
  { t: 'caption', text: 'KIMORINから、ムービーが届いた' },
  set('f_d07_kimorin_mv'),
  // M-R478：{name}のスペルブックが、ひとりでに開く。いちばん後ろのページだけ、金色にうっすら光っている。文字は読めない
  // (the page is drawn in the spellbook: components/bati/SpellBook GoldenPage; from here the book shows it at its back)
  { t: 'se', sound: 'paper' },
  { t: 'golden', open: true },
  set(GOLDEN_PAGE_FLAG),
  say('KIMORIN', '……このページ、何も、読めませんね。'),
  say('OBOLON', '、、、いずれ、わかる。'),
  // ページの光が、すっと消えて、本が閉じる
  { t: 'golden', open: false },
  say('OBOLON', '、、、明日は、金星だ。'),
  set('f_d07_done'),
  ...countdown, // 〔待ちきれない〕で飛ばせる（M-R423）
];
