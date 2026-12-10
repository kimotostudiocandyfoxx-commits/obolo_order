import type { Step } from './script';
import { learnMagic } from './magics';
import { D4_PLAY } from './storyPlay';
import { VOICE_SEED } from './voiceSeed';
import { PLANET_HOMES_ENV, planetHomeIsNew } from '../planetHomes';
import { journeyNotes } from './newHomeScenes';
import { OBOLO_CARD_CHOICE } from './dachiChat';
import { D3M_POSES } from './shots';
import { projection, screenGone, sendSteps, TOLD, toWorkshop, unlessMine } from './workshop';

/**
 * DAY 3 【月 → 土星 → 月の工房（→ 月の広場）】 — wip/P02/c02.md D04-S002, c03.md D04-S003 → S005 → S002b → S005c → S007 (M-R349,
 * the planet first; the scene ids say D04 but it is day 3).
 *  - the Moon morning (M-R360): KIMORIN's greeting by f_d02_skipped (day 2's wait skipped or waited), 「まだ、Obolo
 *    Orderじゃない」 and Obolo Neo (the only place the name is said), the kororin as 「魔法の、しゃべる玉」, Bluena in a word
 *    (f_d04_bluena; its use is told in D04-S002b), 〔ロケットに乗る〕 → the Saturn rocket's MV where the seven Sushimon
 *    join (newHomeScenes.ts D3_SUSHIMON: a placeholder until its cuts exist) → the landing: the day's 88 minutes start
 *    here (SYS-S001 ①, M-R359; counted by the planet clock, not a script step) → the Sushimon's oshi screen. No MONBAN on Bluena's screen any more
 *  - D04-S003: the 88 minutes' screen on the first landing; the siblings greet 「土星へ、ようこそ。」 (no Neo talk)
 *  - D04-S005: the first stranger's kororin → 〔Bluenaにしまう〕, {bati}'s hint once (f_d04_bluena_save = save / none)
 *  - Saturn (M-R257 / M-R259): the land of records, the takoyaki siblings' flashy record — touch its rolling kororins
 *    (D04-S005, the 'home' step: 星のホーム), then {bati}「工房に行こう！」
 *  - D04-S002b, through Bluena's gate in the Moon workshop (the 88 minutes stop there, workshop.ts): OBOLON shows the
 *    workshop and teaches the kororin (TOLD, ⑥); Bluena gains the sound-wave shelf; KIMORIN⭐︎'s 「うんち。」 kororin
 *    sings; {neo}'s two kororins are made in {bati}'s chat (the 'atelier' step: cards, in Bluena at once); M-R352: sent with
 *    the cards' three buttons 〔土星に飛ばす〕〔ダチに飛ばす〕〔マイレコードに飛ばす〕 (f_send_scope_d04 = planet / dachi / mine)
 *  - D04-S005c (M-R352: still in the workshop): Saturn on Bluena's screen on the white wall — KIMORIN's kororins on the
 *    siblings' record, {neo}'s マイレコード, the kororin and the record's colour, the dachi with KIMORIN, {neo}'s record
 *    touched until all are heard ('home'), the Saturn stamp, the brother's 「明日は木星だZE!!」; the screen goes
 *  - D04-S007: out on the Moon plaza the inviter walks up in their own space look, 「やぁ！」 as text only, 〔{inviter}が
 *    ダチになった〕, the dachi talk opens ('dachivoice': the オボロカード unlock point, DACHI_CHAT_OPEN; f_d04_voice_reply
 *    = reply / later); the night in the Moon temple. Invite-only: no branch for nobody having invited
 * Nothing is made on Saturn itself (M-R208): the making is in the Moon workshop.
 */
/** D04-S002b's 〔画面：飛ばし先は3つ｜…〕 (M-R352) */
export const D3_SEND_NOTE =
  '飛ばし先は3つ｜〔土星に飛ばす〕みんなが見られます（88時間、土星の巨大なDJレコードの上で、みんなのコロリンとサイファーし、土星のホームにも並びます。知らない人に推されることもあります。{neo}が土星にいない間も続きます）｜〔ダチに飛ばす〕ダチだけが見られます｜〔マイレコードに飛ばす〕{neo}だけが見られます｜どれを選んでも、土星の{neo}のマイレコードに並びます（Bluenaの中のコロリンと同じ物です）。{neo}は全部、ダチは〔土星〕と〔ダチ〕のもの、ダチでない人は〔土星〕のものだけが見られます｜見られる範囲は、あとからプロフィールで変えられます｜飛ばすのに、マナは使いません';

/** D04-S002b's 〔画面〕 on Bluena (M-R360: moved here from the morning) */
export const D3_BLUENA_NOTE =
  'チャットの画面の右に、Bluenaのバナーができました。開くと、最初の棚（顔の記号）に、きのう作った{neo}の姿が、もう入っています（土星で〔Bluenaにしまう〕を押した人は、その誰かのコロリンも）｜Bluenaにしまった作品は、自分の作品も、誰かの作品も、いつでも見たり聴いたりできます。ダチとのチャットで、ダチに送ることもできます';
/** D04-S005's 〔画面〕 after {bati}'s 「気に入ったら、Bluenaに、しまえるよ！…」 (M-R360) */
export const D3_BLUENA_SAVE_NOTE = 'Bluenaにしまった作品は、いつでも見たり聴いたりできます。ダチとのチャットで、ダチに送ることもできます';
/**
 * D04-S005 (M-R360): the first stranger's kororin {neo} touched on Saturn — 〔Bluenaにしまう〕 lights beside it, {bati}
 * tells it once, the screen, [save / none] (f_d04_bluena_save). The button on the planets' homes (castChoices.ts
 * KEEP_LABEL) does the keeping; the story only asks once and keeps the answer.
 */
export const D3_BLUENA_SAVE: Step[] = [
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '気に入ったら、Bluenaに、しまえるよ！　いつでも、また聴けるんだ。' },
  { t: 'notice', text: D3_BLUENA_SAVE_NOTE },
  {
    t: 'choice',
    key: 'f_d04_bluena_save_pick',
    options: [
      { label: 'Bluenaにしまう', goto: 'd3-keep' },
      { label: '押さずに進む', goto: 'd3-nokeep' },
    ],
  },
  { t: 'label', id: 'd3-keep' },
  { t: 'set', key: 'f_d04_bluena_save', value: 'save' },
  { t: 'sprite', image: null },
  { t: 'se', sound: 'sparkle' }, // コロリンが、小さな光になって、{neo}のBluenaの中へ、すうっと吸いこまれる
  { t: 'caption', text: 'コロリンを、Bluenaにしまった' },
  { t: 'goto', id: 'd3-kept' },
  { t: 'label', id: 'd3-nokeep' },
  { t: 'set', key: 'f_d04_bluena_save', value: 'none' },
  { t: 'se', sound: 'whoosh' }, // コロリンが、レコードの溝に、すうっと吸いこまれる
  { t: 'label', id: 'd3-kept' },
];

/** day 3's morning in the Moon temple's great hall (D04-S002, client 2026-11-29): the three-shot for OBOLON's lines */
export const D3M_STILL = 's/moon-hall';
export const D3M_THREE = 'd3m-three';
const D3M_THREE_CUT = (fade = 0.12): Step[] => [{ t: 'still', image: D3M_STILL, shot: D3M_THREE, fade }];
/** …and the clean cut to KIMORIN alone in the same hall for each of his lines */
const D3M_KIMORIN = (pose: (typeof D3M_POSES)[number]): Step => ({ t: 'still', image: D3M_STILL, shot: `d3m-kimorin-${pose}`, fade: 0.12 });

/** D04-S002 the morning in the Moon temple's great hall, up to OBOLON 「説明するより、、、」 (both versions of the day) */
const D3_MORNING: Step[] = [
  // D04-S002 おはようございます／ロケットで土星へ（M-R360：スキップのあいさつ、コロリンは魔法のしゃべる玉、Bluenaは一言で渡す）
  { t: 'scene', id: 'D04-S002' },
  { t: 'bgm', track: 'moon' }, // 月の神殿の朝
  { t: 'caption', text: '3日目' },
  // 背景：月の神殿の大広間（ダチや推しが歩いている、星のホームの月の背景と同じ場所）／カメラ：正面に、光の柱の中の黒い球の
  // OBOLON。右手前に{neo}の後ろ姿、左手前にKIMORINの後ろ姿（ぼかして大きく）。足もとで、うんちピンポンくんと{bati}が跳ねる。
  // KIMORINが話す時は、KIMORINひとりの絵（正面を向いたソロ）、OBOLONが話す時は三人の構図に戻る（client 2026-11-29;
  // lib/onboarding/shots.ts d3m-three / d3m-kimorin-*, clean cuts)
  { t: 'sprite', image: null },
  ...D3M_THREE_CUT(0.8),
  { t: 'wait', s: 1.4 },
  // M-R385 (client 2026-12-01): one morning for everyone (no greeting by skipped / waited)
  D3M_KIMORIN('smug'),
  // client 2026-12-04: the cosmos and the treasure as the goal of the trip
  { t: 'say', who: 'KIMORIN', text: 'おはようございます。いつまで寝てるんですか？' },
  { t: 'say', who: 'KIMORIN', text: '準備をしてください。さっさとコスモスを見つけて、宝を手に入れますよ。' },
  ...D3M_THREE_CUT(),
  { t: 'say', who: 'OBOLON', text: 'そう焦らずに、じっくり宇宙旅行を楽しもう' },
  D3M_KIMORIN('smug'),
  { t: 'say', who: 'KIMORIN', text: 'うるさいですよ！せっかくObolo Orderになってあげた私に口ごたえですか？' },
  ...D3M_THREE_CUT(),
  { t: 'say', who: 'OBOLON', text: 'お前はまだObolo Orderではない' },
  D3M_KIMORIN('shock'), // OBOLONのほうを向いて (in his solo OBOLON is where the camera is)
  { t: 'say', who: 'KIMORIN', text: 'え？そうなの？' },
  ...D3M_THREE_CUT(),
  { t: 'say', who: 'OBOLON', text: 'Obolo Orderは、みんな、、、自分の体から、マナを生成して、魔法を唱える。' },
  { t: 'say', who: 'OBOLON', text: '{name}たちは、まだ、体からマナを生成できない。' }, // M-R385: the rest of the line is cut
  { t: 'say', who: 'OBOLON', text: 'そんな{name}たちのことを、、、Obolo Neo、と呼ぶ。' },
  D3M_KIMORIN('think'),
  { t: 'say', who: 'KIMORIN', text: 'なるほど。Obolo Neoですか、響きは、嫌いじゃありませんね。' },
  ...D3M_THREE_CUT(),
  { t: 'say', who: 'OBOLON', text: '今日、行く星は、、、コロリンたちが住む、土星だ。' },
  D3M_KIMORIN('think'),
  { t: 'say', who: 'KIMORIN', text: 'コロリン？　何ですか、それ。' },
  ...D3M_THREE_CUT(),
  { t: 'say', who: 'OBOLON', text: '、、、魔法の、しゃべる玉だ。' },
  D3M_KIMORIN('shock'),
  { t: 'say', who: 'KIMORIN', text: '魔法のしゃべる玉？　意味がわかりません。' },
  ...D3M_THREE_CUT(),
  { t: 'say', who: 'OBOLON', text: '説明するより、、、実際に土星に行って、見た方が早い。' },
];

/** the day as written before M-R341 / M-R336 (journeyNotes adds what they bring) */
const DAY3_OLD: Step[] = [
  ...D3_MORNING,
  // 光の柱から、丸いものが二つ、ふわりと降りてくる。白くて低い円柱。ふちが紫に光り、上の面に、地球と月がひとつになった青い光の球
  { t: 'still', image: 's/bluena' },
  { t: 'se', sound: 'sparkle' },
  ...D3M_THREE_CUT(0.4),
  { t: 'say', who: 'OBOLON', text: 'これを、持っていけ。、、、Bluenaだ。使い方は、あとで、教える。' },
  { t: 'caption', text: 'Bluenaを手に入れた' },
  { t: 'set', key: 'f_d04_bluena', value: 'true' }, // the atelier's Bluena drawer opens from here (its use is told in D04-S002b)
  { t: 'say', who: 'OBOLON', text: 'よし。、、、ロケットに、乗れ。' },
  { t: 'wait', s: 0.8, keepChat: true },
  { t: 'action', label: 'ロケットに乗る' },
  // journeyNotes (newHomeScenes.ts D3_SUSHIMON): the Saturn rocket's MV (the seven Sushimon join on the way), the landing
  // (the day's 88 minutes start there, M-R359) and the Sushimon's oshi screen
  { t: 'sprite', image: null },

  // D04-S003 趣味の悪い神殿（M-R257: 神殿をやめ、見わたすかぎりのレコードの大地。たこ焼き兄妹の派手なレコードの前）
  { t: 'scene', id: 'D04-S003' },
  { t: 'say', who: 'KIMORIN', text: '見てください。土星に着きました。' },
  { t: 'bgm', track: 'saturn' },
  // 到着カット（止め絵＋ゆっくりしたカメラ）：空いっぱいの輪。夕焼けの大地に、巨大なレコードが何枚も地面に埋まるように並ぶ
  { t: 'arrive', image: 's/saturn-records', caption: '土星に着いた' },
  // M-R419 (2026-12-08): no daily 88 minutes on the planets any more — nothing to tell on landing
  { t: 'cam', move: 'in' },
  // いちばん手前に、金ぴかのふちに赤い提灯、たこ焼きの形のマイクの針の派手なレコード
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'これが土星ですか、、、レコードだらけですね。……あの手前のは、趣味悪いですね。' },
  { t: 'still', image: 's/saturn-takoyaki-record' },
  { t: 'sprite', image: ['takoyaki-brother', 'takoyaki-sister'] }, // 派手なレコードの陰から。左にブラザー、右にシスター
  { t: 'caption', text: 'たこ焼きブラザーとたこ焼きシスターが現れた' },
  // M-R360: the residents greet with 「〇〇へ、ようこそ」 (no Neo self-introduction any more)
  { t: 'say', who: 'たこ焼きシスター', text: '土星へ、ようこそ。' },
  { t: 'sprite', image: ['takoyaki-brother', 'kimorin-sun', 'takoyaki-sister'] },
  { t: 'say', who: 'たこ焼きブラザー', text: 'よろしくなZE!!' },
  { t: 'say', who: 'たこ焼きシスター', text: '土星に、遊びに来たのね。' },
  { t: 'say', who: 'KIMORIN', text: '遊び、、？いえ、、、私達は、この秘密結社の正体を暴きに来たのです。' },
  { t: 'say', who: 'たこ焼きシスター', text: '遊んでる人って楽しそうで魅力的。とっても素敵だワ。私..大好きだワ' },
  { t: 'say', who: 'KIMORIN', text: '、、、ふふふふ。もももちろん、正体を暴くのも、楽しみの一環、つまり遊びなのです。' },
  { t: 'say', who: 'たこ焼きシスター', text: 'そうなのね！じゃあさっそく、土星のコロリンを見せてあげるワ！' },
  { t: 'say', who: 'たこ焼きブラザー', text: '再生するZE!!!' },

  // D04-S005 たこ焼き兄妹のレコード（M-R259: 転がるコロリンを、つつく・はじく・投げると喋り、聞き終わると溝にしまわれる）
  { t: 'scene', id: 'D04-S005' },
  { t: 'still', image: 's/saturn-takoyaki-record' }, // 派手なレコードの上に、いろんな顔のコロリンが、ころころ転がっている
  { t: 'caption', text: '土星のレコード' },
  { t: 'sprite', image: ['takoyaki-brother', 'takoyaki-sister'] },
  { t: 'say', who: 'たこ焼きブラザー', text: '土星は原石の星だZE!!' },
  { t: 'say', who: 'たこ焼きシスター', text: '土星には、一人に一枚、自分のレコードがあるの。' },
  { t: 'say', who: 'たこ焼きシスター', text: 'ダチや、推してる人がコロリンを飛ばすと、自分のレコードに、降ってくるのよ。' },
  { t: 'sprite', image: ['takoyaki-brother', 'kimorin-sun', 'takoyaki-sister'] },
  { t: 'say', who: 'KIMORIN', text: '降ってくる、、、？' },
  { t: 'say', who: 'たこ焼きブラザー', text: '触ってみるZE!!' },
  { t: 'notice', text: '転がっているコロリンを、つつく・はじく・投げると、そのコロリンが喋ります' },
  // 星のホーム：たこ焼き兄妹のレコード。ブラザーがはじく／MONBANのコロリンを、KIMORINがつつく（触ってみる）
  { t: 'home', planet: 'saturn', place: 'takoyaki' },
  // M-R360: {neo}が、はじめて知らない誰かのコロリンに触る → 歌い終わると、コロリンの横に〔Bluenaにしまう〕が光る (told
  // once, here; on the planets' homes the same button keeps someone's work in Bluena)
  ...D3_BLUENA_SAVE,
  { t: 'sprite', image: null },
  { t: 'say', who: 'コロリン', text: '♪……今日も、異常なし…。♪', voice: 'MONBAN' }, // 黒いフードのMONBANのコロリン
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……MONBANさんのまで、ありますね。' },
  { t: 'sprite', image: ['takoyaki-brother', 'kimorin-sun', 'takoyaki-sister'] },
  { t: 'say', who: 'たこ焼きシスター', text: 'MONBANは、私たちのダチだワ。' },
  { t: 'say', who: 'たこ焼きブラザー', text: '聞き終わったコロリンは、溝にしまわれるZE。再生ボタンを押せば、溝のコロリンが、針のマイクの前で、全部まとめて歌うZE!!' },
  { t: 'say', who: 'たこ焼きブラザー', text: '自分で思ったことや、感じたこと、思いついたことは、全部コロリンにしちゃえ。それは全部、大切な思い出だZE。' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '工房に行こう！' },

  // D04-S002b 月の工房で、はじめてのコロリン（M-R349: 土星で見たあと、{bati}「工房に行こう！」→ Bluenaの門で月の工房へ）
  { t: 'scene', id: 'D04-S002b' },
  ...toWorkshop(), // 〔Bluenaの門が開き、月の工房へ。OBOLONの光の柱が、奥までのびている〕
  // 白い石の丸い小部屋（月の工房）— no picture of it yet: the temple with the Earth in the window
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: 'ここが、、、月の工房だ。{name}たちの相方の、家で、、、仕事場だ。' },
  { t: 'sprite', image: '@bati' }, // {bati}が、作業台の上に、ぴょんと跳びのって、にっこりする
  { t: 'se', sound: 'boing' },
  { t: 'face', who: '@bati', expr: 'smile' },
  { t: 'wait', s: 1.2 },
  // M-R360: Bluena's use, told here at the first workshop (it was handed over in a word in the morning)
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、Bluenaの、使い方を、教える。' },
  { t: 'say', who: 'OBOLON', text: 'Bluenaの中には、、、月への、門がある。星からでも、この工房に、来られる。' },
  { t: 'say', who: 'OBOLON', text: '作ったものは、、、Bluenaに、しまわれる。見せる時は、、、Bluenaから、星へ、投影する。' },
  { t: 'say', who: 'OBOLON', text: '作るのは、月。しまうのは、Bluena。見せるのは、、、星だ。' },
  { t: 'notice', text: D3_BLUENA_NOTE },
  { t: 'say', who: 'OBOLON', text: '、、、{name}は、ついに、コロリンを、作れるようになる。' },
  TOLD, // ⑥: from here the kororin can be made (the Moon atelier too)
  ...learnMagic('voice'), // M-R387: {bati}が『ボイス魔法』を覚えた
  { t: 'say', who: 'OBOLON', text: 'その魔法を、今日は、教える。' },
  { t: 'say', who: 'OBOLON', text: '、、、つぶやきだ。思ったことを、声で、{bati}に、話せ。' },
  { t: 'say', who: 'OBOLON', text: '{bati}が、魔法で、それを、コロリンにする。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/bluena' }, // Bluenaの上の青い光の球に、小さな棚が一つ。棚の右下に、音の波の記号
  { t: 'se', sound: 'sparkle' },
  { t: 'notice', text: 'Bluenaに、新しい棚（音の波）が増えた。作ったコロリンは、できたらすぐ、ここにしまわれます' },
  // 月の工房。作業台の前で、{bati}がこちらを向く。となりの作業台で、KIMORINも、うんちピンポンくんとのチャットを開く
  { t: 'still', image: 's/moon-temple', fade: 0.8 },
  { t: 'cam', move: 'in', focus: '50% 40%' },
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'KIMORIN', text: '……何を、つぶやけばいいですか？' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、最近、食べて、うまかったものを、言ってみろ。' },
  { t: 'say', who: 'KIMORIN', text: 'うんち。' },
  { t: 'wait', s: 1.4, keepChat: true }, // シーン……。OBOLONと、うんちピンポンくんと、{bati}が、無言でKIMORINを見つめる
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'うんちピンポンくん', text: 'ピンポーン！' },
  { t: 'fx', fx: 'kimorin-kororin' }, // KIMORINのチャットに、コロリンのカードが一枚。KIMORINの見た目の、まんまるのたこ焼き
  { t: 'say', who: 'KIMORIN', text: 'なんですかこのかわいいたこ焼きは！' },
  { t: 'say', who: 'OBOLON', text: '、、、タップしてみろ。' },
  // 工房の灯りが暗くなる。サングラスがシャキーンと落ち、ピックがマイクに。KIMORINの声のまま、アカペラで歌う
  { t: 'bgm', track: null, fade: 0.6 },
  { t: 'say', who: 'コロリン', text: '♪うんち。♪', voice: 'KIMORIN' },
  { t: 'fx', fx: null },
  { t: 'bgm', track: 'moon' },
  { t: 'say', who: 'KIMORIN', text: '楽しいですね。' },
  { t: 'say', who: 'OBOLON', text: '、、、コロリンは、歌う。' },
  { t: 'cam', move: 'out' },
  { t: 'sprite', image: '@bati' },
  { t: 'face', who: '@bati', expr: 'sparkle' },
  { t: 'say', who: 'バティ', text: '{neo}も！　最近食べて、おいしかったもの、言ってみて！' },
  {
    t: 'atelier',
    kind: 'voice', // the first kororin in {bati}'s chat: the voice consent once, the mic, the card (〔もう一回〕), in Bluena at once
    lines: [
      { t: 'say', who: 'バティ', text: 'じゃあ、コロリンにするね！' },
      { t: 'say', who: 'コロリン', text: '♪〈{neo}が吹き込んだ言葉、そのまま〉♪' },
    ],
  },
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] }, // KIMORINの扇の尾が、まだ、ビートに合わせて、ぱたぱた揺れている
  { t: 'say', who: 'KIMORIN', text: '……尾が、勝手に。これは、私の意思ではありません。' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、最後は、自由に、なんでもいい。' },
  { t: 'say', who: 'KIMORIN', text: 'ぷりぷりぷりり、うひょひょひょ、げへへ！　ピンポン大正解！' },
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'うんちピンポンくん', text: 'ピンポーン！' },
  { t: 'fx', fx: 'kimorin-kororin' }, // KIMORINのチャットに、二つ目のコロリンのカード。すぐに、サングラスがシャキーンと落ちて、歌う
  { t: 'say', who: 'コロリン', text: '♪ぷりぷりぷりり、うひょひょひょ、げへへ！　ピンポン大正解！♪', voice: 'KIMORIN' },
  { t: 'fx', fx: null },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '{neo}の番だよ！　なんでもいいよ！' },
  {
    t: 'atelier',
    kind: 'voice', // the second kororin (迷った時の例：今したいこと／最近驚いたこと／やりたいこと)
    lines: [{ t: 'say', who: 'コロリン', text: '♪〈{neo}が吹き込んだ言葉、そのまま〉♪' }],
  },
  { t: 'say', who: 'バティ', text: 'ぜんぶ、Bluenaに、しまってあるよ！' },
  { t: 'notice', text: 'コロリンは、できたらすぐ、Bluenaの音の波の棚に、日付と時刻つきでしまわれます。{neo}だけが見られます。コロリンは、いつでも、このチャットで作れます' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、作ったコロリンは、飛ばせる。誰に見せるかは、{name}が、選べ。' },
  // チャットのコロリンのカードの下に、ボタンが三つ光る：〔土星に飛ばす〕〔ダチに飛ばす〕〔マイレコードに飛ばす〕
  { t: 'notice', text: D3_SEND_NOTE },
  { t: 'say', who: 'KIMORIN', text: 'では、全部。……全部、名作ですので。' }, // 二つのカードの〔土星に飛ばす〕。KIMORINのコロリンが二つ、天井の窓から宇宙へ
  { t: 'se', sound: 'whoosh' },
  // M-R352: カードごとに一つ選ぶ — the cards' three buttons (the atelier's fly mode); the day's flag f_send_scope_d04
  ...sendSteps('saturn', {
    planet: [{ t: 'se', sound: 'whoosh' }, { t: 'caption', text: 'コロリンが、土星へ飛んでいった' }],
    dachi: [{ t: 'se', sound: 'sparkle' }, { t: 'caption', text: 'コロリンが、ダチのところへ飛んでいった' }],
    mine: [{ t: 'se', sound: 'sparkle' }, { t: 'caption', text: 'コロリンが、マイレコードへ飛んでいった' }],
  }),

  // D04-S005c 土星のマイレコード／KIMORINとダチになる（M-R352: 工房のまま、Bluenaのスクリーンで土星を見る。土星へは戻らない）
  { t: 'scene', id: 'D04-S005c' },
  { t: 'sprite', image: null },
  // {neo}のBluenaの側面の小さなレンズが光り、工房の白い壁に正方形のスクリーン。スクリーンの中に、土星の、たこ焼き兄妹の派手なレコード
  ...projection('s/saturn-takoyaki-record', 'saturn'),
  // 白い狐の顔のコロリンが二つ、空から、兄妹のレコードに、ころころ降ってくる。シスターが、ひょいと投げる
  { t: 'say', who: 'コロリン', text: '♪うんち。♪', voice: 'KIMORIN' },
  { t: 'wait', s: 1.2, keepChat: true }, // シーン……。スクリーンの中で、たこ焼きの二人が、一瞬だけ、固まる
  { t: 'sprite', image: ['takoyaki-brother', 'kimorin-sun', 'takoyaki-sister'] },
  { t: 'say', who: 'たこ焼きシスター', text: '……今、KIMORINが月から飛ばしたのね。私、KIMORINを推してるの。' },
  { t: 'say', who: 'KIMORIN', text: '……私、推されていたのですね。……さすが、私です。' },
  { t: 'say', who: 'たこ焼きブラザー', text: '次は、{neo}のレコードだZE!!' },
  // スクリーンの中。まっさらなレコードが一枚。ふちの名札に『{neo}』。となりに白いふちの『KIMORIN』のレコード。{neo}のコロリンが溝に
  { t: 'screen', open: true, image: 's/saturn-my-record' },
  { t: 'notice', text: '土星の{neo}の場所は、マイレコード。{neo}が飛ばしたコロリンは、飛ばし先がどれでも、ここに並びます（〔ダチに飛ばす〕〔マイレコードに飛ばす〕のコロリンは、土星のホームには並びません）' },
  // M-R353: 住人の「今、月から飛ばした〜」は planet・dachi の時だけ
  ...unlessMine('saturn', 'own-flown', [{ t: 'say', who: 'たこ焼きシスター', text: '今、月から飛ばしたコロリンね。自分のコロリンは、ずっと、自分のレコードにいるワ。' }]),
  // M-R266: まず{neo}のコロリンを8体から選ぶ（レコードの色は、client 2026-12-05 からひとりでに決まる）
  { t: 'say', who: 'たこ焼きシスター', text: 'そうだワ。まずは、{neo}のコロリンを決めないとね。' },
  { t: 'kororin' }, // あなたのコロリンを選んでね（8体：しろもち・きんぴか・もも・みんと・ぷらむ・そら・ぴーち・よぞら）
  { t: 'say', who: 'たこ焼きシスター', text: 'かわいいワ。これから{neo}が飛ばすコロリンは、みんなこの子の中に入って届くのよ。' },
  // client 2026-12-05: the record's colour is not chosen any more (automatic) — the question and its answer are gone
  { t: 'say', who: 'たこ焼きブラザー', text: '土星では、作ったものを届け合う仲間を、ダチって呼ぶZE。' },
  { t: 'say', who: 'たこ焼きブラザー', text: 'ダチは、本当に知ってる奴とだけ、なるもんだZE。' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'では、ダチに、なりましょう。……というか、もう、ダチですよね？' }, // となりの作業台から、手を差し出す。{neo}と、握手
  { t: 'se', sound: 'chime' },
  { t: 'caption', text: 'KIMORINがダチになった' },
  { t: 'set', key: 'f_dachi_kimorin', value: 'true' },
  // スクリーンの中。ひゅう、ぽとん。{neo}のレコードに、白い狐の顔のコロリンが、もう一つ降ってくる
  { t: 'say', who: 'KIMORIN', text: '……さっそく、私のが、行きましたね。' }, // KIMORINの扇の尾が、ぱたぱた揺れている
  { t: 'sprite', image: ['takoyaki-brother', 'kimorin-sun', 'takoyaki-sister'] },
  { t: 'say', who: 'たこ焼きシスター', text: 'ダチや、{neo}が推した人がコロリンを飛ばすと、{neo}のレコードに降ってくるの。降ってきたコロリンは、88時間ここで歌って、その人のレコードに帰っていくワ。' },
  { t: 'say', who: 'KIMORIN', text: '推し、ですか。……私は、ずっと、自分推しです。' },
  { t: 'notice', text: 'ダチになれるのは、招待状でつながった、本当に知っている人だけです。知らない人から、ダチの申しこみが来ることはありません。ほかの星で見かけた作品の人は、〔推す〕で推せます' },
  { t: 'say', who: 'たこ焼きブラザー', text: 'さあ、{neo}も、触ってみるZE!!' },
  // 星のホーム：スクリーンの中の{neo}のレコード（スクリーンの中のコロリンも、指で触れます）。全部聞くと、次へ
  { t: 'home', planet: 'saturn', place: 'neo' },
  { t: 'sprite', image: null }, // {neo}のコロリン。サングラスがシャキーンと落ち、{neo}の声のまま歌う（どの飛ばし先でも、マイレコードにいる）
  { t: 'say', who: 'コロリン', text: '♪〈{neo}が吹き込んだ言葉、そのまま〉♪' },
  { t: 'sprite', image: ['takoyaki-brother', 'takoyaki-sister'] },
  { t: 'say', who: 'たこ焼きシスター', text: '……いい声だワ。' },
  { t: 'sprite', image: null }, // 白い狐の顔のコロリンを、投げる
  { t: 'say', who: 'コロリン', text: '♪うんち。♪', voice: 'KIMORIN' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……大舞台でも、堂々としていますね。さすが、私です。' },
  // 表に転がっていたコロリンが、全部溝に入る。レコードの上が、すっきりする
  { t: 'sprite', image: ['takoyaki-brother', 'takoyaki-sister'] },
  { t: 'say', who: 'たこ焼きシスター', text: '全部、聞いたワね。新しいコロリンが降ってきたら、また転がってるワ。' },
  { t: 'notice', text: '転がっているコロリンは、前に開いてから降ってきた新しいコロリンです。つつく・はじく・投げると喋って、溝にしまわれます。〔▶ 全部流す〕で、溝のコロリンを、針のマイクの前でまとめて聞けます' },
  { t: 'se', sound: 'stamp' },
  { t: 'ticket', stamp: 'saturn' },
  { t: 'caption', text: '切符に、土星のスタンプが押された' },
  { t: 'sprite', image: ['takoyaki-brother', 'takoyaki-sister'] },
  { t: 'say', who: 'たこ焼きブラザー', text: '明日は木星だZE!!　遅れるんじゃねぇZE!!' },
  ...screenGone('saturn'), // スクリーンが消える〔画面：土星の{neo}のマイレコードには、ホームの地図から、いつでも遊びに行けます〕

  // D04-S007 月の広場の招待者／月の夜（M-R352: 工房を出て月の広場へ。招待者が、本人の選んだ宇宙での姿で歩いてくる）
  { t: 'scene', id: 'D04-S007' },
  { t: 'cam', move: 'out' },
  { t: 'still', image: 's/moon-surface', fade: 0.8 }, // 月の神殿の外の、月の広場。白い砂の上に、ロケットの発射台。空に、青い地球
  { t: 'se', sound: 'footsteps' },
  // 広場の向こうから、{inviter}が自分で選んだ宇宙での姿で歩いてくる。胸もとに、羅針盤の形の金の封印。{neo}の前で、足を止める
  { t: 'sprite', image: '@inviter' },
  { t: 'wait', s: 1.4 },
  // 頭の上に、名札『{inviter}』。文字だけの「やぁ！」（声は出さない：M-R353）
  { t: 'say', who: '{inviter}', text: 'やぁ！' },
  // M-R354: the invitation's note is read on day 2 (the letter with the mana gem), not under the name tag any more
  { t: 'se', sound: 'chime' },
  { t: 'caption', text: '{inviter}がダチになった' },
  { t: 'set', key: 'f_dachi_inviter', value: 'true' },
  { t: 'set', key: 'f_d04_dachi_inviter', value: 'true' },
  { t: 'sprite', image: null },
  // ピロン。チャットの画面が開く。左のバナーの会話の一覧の、{bati}の下に、『{inviter}』と『KIMORIN』の会話
  { t: 'se', sound: 'blip' },
  { t: 'notice', text: '右上の〔ダチ〕に、名札が二つ並ぶ。白い狐の顔の『ダチ　KIMORIN』と、羅針盤の封印の『ダチ　{inviter}』' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '{neo}、声で、返してみよう！' },
  { t: 'notice', text: 'ダチとの会話も、{bati}とのチャットと同じ画面です。マイクのボタンをタップすると録音が始まり、もう一度タップすると止まって、送る前に聞き直せます。Bluenaの作品も（自分の作品も、星でBluenaにしまった誰かの作品も）、カードで送れます' },
  // the inviter's dachi talk full screen (POST /dachi/inviter sets Me.dachiAt) — the オボロカード unlock point
  // (DACHI_CHAT_OPEN); 〔声で返す〕 by the mic, 〔あとで〕. M-R353: no voice message from the inviter here
  { t: 'dachivoice', unlock: true },
  { t: 'branch', key: 'f_d04_voice_reply', cases: { reply: 'reply' }, otherwise: 'reply-later' },
  { t: 'label', id: 'reply' },
  { t: 'caption', text: 'はじめての声のメッセージを送った' },
  { t: 'goto', id: 'reply-end' },
  { t: 'label', id: 'reply-later' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: 'いつでも、左のバナーから、返せるよ！' },
  { t: 'label', id: 'reply-end' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……私にも、送っていいですよ。返事は、気が向いたら、しますので。' },
  { t: 'notice', text: '声のメッセージは、ダチどうしの間だけで届きます。知らない人からは届きません。困った時は、会話の右上から、ブロックや通報ができます' },
  // M-R356: オボロカード — {bati}が、チャットのすみで、ぴょんと跳ねる。{bati}の手のひらに、丸い魔法陣の模様が、くるくると光る
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '{neo}、ほかのダチも、オボロカードで呼べるよ！' },
  { t: 'say', who: 'バティ', text: 'この丸い魔法陣が、{neo}の名刺なんだ。見せたり、送ったりすると、読んだ人が〔ダチになる〕を押せるの。' },
  { t: 'say', who: 'バティ', text: '{neo}も〔ダチになる〕を押したら、ダチになれるよ！' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……名刺、ですか。私の名刺は、もう少し、金色の多いデザインにしてください。' },
  {
    t: 'notice',
    text: 'オボロカード：あなたの丸い魔法陣のコード（名刺のようなもの）。期限はなく、いつでも作り直せます。読んだ人が〔ダチになる〕を押すと申請が届き、あなたも〔ダチになる〕を押した時だけ、ダチになります。ダチになった人は、次の日から、星のホームに来てくれます。作り直すと、前のカードは使えなくなります',
  },
  {
    t: 'choice',
    key: OBOLO_CARD_CHOICE,
    options: [
      { label: 'オボロカードを見る', goto: 'card-see' },
      { label: 'あとで', goto: 'card-end' },
    ],
  },
  { t: 'label', id: 'card-see' },
  { t: 'obolocard' },
  { t: 'label', id: 'card-end' },
  { t: 'sprite', image: null },
  { t: 'bgm', track: 'night' },
  { t: 'caption', text: 'その夜' },
  { t: 'still', image: 's/moon-night', fade: 0.8 }, // 月の神殿のベッド。{bati}は、{neo}の枕もとで丸くなる。光の糸が一本、木星の方角へ
  { t: 'sprite', image: ['kimorin-sun', '@bati'] },
  { t: 'say', who: 'KIMORIN', text: '……明日は、あっちですね。' }, // 寝ぼけて、丸いサングラスを押し上げて、光の糸の先を、じっと見る
  { t: 'sprite', image: null },
  { t: 'wait', s: 1.6 },
  { t: 'caption', text: 'また明日' },
  // M-R274: MONBAN's transmission (become Obolo Order early, 月に88円) is gone from here — the price is first said on
  // Jupiter (D05-S006); becoming a member early is from the settings on days 4–7 (SYS-S002)
  { t: 'end' },
];

/** the day on the planet's screen of before: played until the planet's switch is on */
export const DAY3_BEFORE: Step[] = journeyNotes(3, DAY3_OLD);

/** how many kororins first on the home, then in the cypher (D04-S003's 「6個ぐらい」, the app may tune it) */
export const D3_POPS = 6;
/** D04-S007's countdown words (text only, M-R366) */
export const D3_COUNTDOWN = '新しい惑星まで';

/**
 * M-R366 (client 2026-11-30, story 0a365677): day 3 made much lighter, so that days 1–3 can be played in one go — it ends
 * once {neo} can talk with the dachi who invited them. wip/P02/c02.md D04-S002 → D04-S003, c03.md D04-S004 → D04-S007:
 *  - D04-S002: the morning as before, without Bluena (handed over on day 4's morning now, D05-S001) → 〔ロケットに乗る〕 →
 *    the Saturn MV (MVS.saturn; M-R398, client 2026-12-02: the finished video, played to its end — it fades to black
 *    itself — with the user's and the inviter's cut-outs and the subtitles drawn over it); no talk in the rocket or on
 *    arrival
 *  - D04-S003 (M-R395, client 2026-12-02 「土星へようこそ／推しあい」): {neo}'s Saturn home with no kororin yet, up behind
 *    the lines ('homestage', lib/onboarding/storyLayers.ts); the takoyaki siblings, KIMORIN and the Sushimon talk 推しあい
 *    → the bond telop 「スシモン、たこ焼きファミリーの推しになった」 (f_d04_oshi) → their nine kororins fall onto the home
 *    → pop six (f_d04_touched) → the sister's line, only ▶ pressable → six in the cypher (f_d04_cypher) → the sister's two
 *    lines → pinch up to the sky (from this first visit) → land on a plaza (f_d04_sky) → the closing talk → black
 *  - D04-S004 (M-R395): from black into {bati}'s chat screen ('chatroom'); the first kororin is made and flown for real in
 *    it ('bowl' drawn as the chat, components/onboarding/StoryBatiChat)
 *  - D04-S007: OBOLON 「明日は、、、別の惑星に、行くぞ。」 → the countdown ('countdown') → the inviter on the Moon plaza
 *    (「やぁ！」, the dachi talk opens) → the small オボロカード → its reading button at the top → the day ends on the Moon
 *    home with the countdown at the top right (HomeGate). No Moon night.
 */
export const DAY3_LIGHT: Step[] = [
  ...D3_MORNING,
  { t: 'say', who: 'OBOLON', text: 'よし。、、、ロケットに、乗れ。' },
  { t: 'wait', s: 0.8, keepChat: true },
  { t: 'action', label: 'ロケットに乗る' },
  { t: 'sprite', image: null },
  { t: 'bgm', track: null, fade: 0.8 },
  // 依頼主 2026-12-03：月の地表にロケット。ロケットに向かって歩く{neo}・招待者・KIMORIN（いちばん右）の後ろ姿。足音。約3秒でフェードアウト
  { t: 'still', image: 's/moon-rocket-walk', shot: 'rocket-walk', fade: 0.6 },
  { t: 'se', sound: 'footsteps' },
  { t: 'wait', s: 3 },
  { t: 'black', fade: 0.8 },
  { t: 'wait', s: 1 },
  // 豪華映像（約81秒・M-R398）：できあがった土星のMVの動画。ユーザーと招待者の切り抜き（ポーズ画像）と、テロップを、その上に重ねる。
  // 最後のブラックアウトまで流して、土星のホームへ。途中で、スシモンの7体が合流する
  { t: 'mv', id: 'saturn' },
  { t: 'mvend' },

  // D04-S003 土星へようこそ／推しあい（M-R395 → M-R421：依頼主の台本。handoff/D04-S003_first_saturn.md）
  { t: 'scene', id: 'D04-S003' },
  // 豪華映像がブラックアウト → フェードインすると、土星のホーム。見わたすかぎりの巨大なレコードの上。コロリンは、まだ1個も
  // いない
  { t: 'bgm', track: 'saturn' },
  { t: 'still', image: 's/saturn-records' }, // the land of records, under the home while its picture comes
  { t: 'homestage', stage: 'empty' },
  { t: 'sprite', image: 'takoyaki-brother' }, // 画面の手前に、たこ焼きブラザー（背景を抜いた立ち絵）
  { t: 'say', who: 'たこ焼きブラザー', text: '声の星、土星へようこそ。' }, // M-R428
  { t: 'sprite', image: 'takoyaki-sister' }, // 話している人だけを、大きく
  { t: 'say', who: 'たこ焼きシスター', text: '今日も、たくさんのコロリンが、飛んできてるワ。' },
  // 依頼主 2026-12-03：KIMORINの「どこにも、見当たりませんよ」の前に、コロリンが1個もいない土星のホームを3秒ほど見せる
  { t: 'sprite', image: null },
  { t: 'wait', s: 3 },
  { t: 'sprite', image: 'kimorin-sun' }, // KIMORINが、口をパクパク動かしながら話す
  { t: 'say', who: 'KIMORIN', text: 'コロリン？　どこにも、見当たりませんよ。' },
  { t: 'sprite', image: 'takoyaki-sister' },
  { t: 'say', who: 'たこ焼きシスター', text: 'それはまだ、あなたたちに、推しがいないからワよ。' },
  { t: 'sprite', image: 'takoyaki-brother' },
  { t: 'say', who: 'たこ焼きブラザー', text: '自分のホームには、“ダチ”と“推し”のコロリンしか、現れないゼ。' },
  // スシモンたちが、わらわらと出てくる
  { t: 'se', sound: 'pop' },
  { t: 'sprite', image: ['sushi-sapon', 'sushi-kani', 'sushi-ebi', 'sushi-shari', 'sushi-gari', 'sushi-uni', 'sushi-ika'] },
  { t: 'say', who: 'サーぽん', text: 'じゃあ、あなたたちの推しが見つかるまで、' },
  { t: 'say', who: 'かにぶぅ', text: '代わりに、私たちを推すのは、どうだぶぅ？' },
  { t: 'sprite', image: 'takoyaki-sister' },
  { t: 'say', who: 'たこ焼きシスター', text: 'あなたたちは……？' },
  { t: 'sprite', image: ['sushi-sapon', 'sushi-kani', 'sushi-ebi', 'sushi-shari', 'sushi-gari', 'sushi-uni', 'sushi-ika'] },
  { t: 'say', who: 'えびすけ', text: '俺ら、スシモンっす！' },
  { t: 'say', who: 'しゃりお', text: 'せっかく、同じロケットに乗ってきたんだし、' },
  { t: 'say', who: 'ガリみ♡', text: 'お互いに、推しあっちゃお🎵' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '全然、嫌です。なんで、さっき知り合った人たちのことを、推さないといけないんですか？' },
  { t: 'say', who: 'KIMORIN', text: '私は、フォロー数やフォロワー数を、気にするタイプなので、遠慮しときます。' },
  { t: 'sprite', image: 'takoyaki-sister' },
  { t: 'say', who: 'たこ焼きシスター', text: 'なるほど、地球人らしくて、いいワね。' },
  { t: 'sprite', image: 'takoyaki-brother' },
  { t: 'say', who: 'たこ焼きブラザー', text: 'でも宇宙では、推していることも、推しを外したことも、数も、本人以外、誰にもわからないゼ。' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'え？　そうなんですか？' },
  { t: 'sprite', image: 'takoyaki-sister' },
  { t: 'say', who: 'たこ焼きシスター', text: 'だから、今だけ推しといて、後で外せばいいワ。' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'そうですか。では、そうさせていただきます。' },
  // M-R421: いかチョロのプロテインのくだりは外した
  // テロップ（光の輪）：they become {neo}'s oshi here (M-R395; 「着いた時に、だまって推しに入る」 is gone)
  { t: 'sprite', image: null },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'スシモン、たこ焼きファミリーの推しになった', bond: true },
  // 保存：推し（スシモン7体・たこ焼きブラザー・たこ焼きシスター — the homes' day-3 roster, lib/planetTemplate/roster)
  { t: 'set', key: 'f_d04_oshi', value: 'true' },
  // 空から、スシモン7体とたこ焼きファミリーのコロリンが、ホームに、ころころ落ちてくる
  { t: 'homestage', stage: 'drop' },
  // テロップ：タップしてみよう → {name}が、コロリンを5個割ると、そのまま自動で、サイファーモード（ボタンは押さない）
  { t: 'homestage', stage: 'pop', pops: D4_PLAY.pops },
  { t: 'set', key: 'f_d04_touched', value: 'true' },
  { t: 'homestage', stage: 'cypher', pops: D4_PLAY.cypher },
  { t: 'set', key: 'f_d04_cypher', value: 'true' },
  // サイファーで5個流れたら、ホームに戻る
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'でも、ダチや推しは、私たちには、まだ少ないです。' },
  { t: 'say', who: 'KIMORIN', text: 'もっと、いろんな人のコロリンを、見てみたいです。' },
  { t: 'sprite', image: 'takoyaki-brother' },
  { t: 'say', who: 'たこ焼きブラザー', text: 'それじゃあ、旅に出るゼ。' },
  { t: 'sprite', image: 'takoyaki-sister' },
  { t: 'say', who: 'たこ焼きシスター', text: 'カートに乗るワよ。' },
  // みんなで、土星のカートに乗りこむ → いきなり、カウントダウン：3、2、1——発射！（今の土星のカートを起動）
  { t: 'sprite', image: null },
  { t: 'homestage', stage: 'race', pops: 0 },
  { t: 'wait', s: 4.2 },
  { t: 'say', who: 'たこ焼きブラザー', text: '土星レーシングだゼ。街に転がってるコロリンを、取るんだゼ！', play: true },
  // カートで走る。{name}が、コロリンを5個取ると——（それまで上空のボタンは出さない）
  { t: 'homestage', stage: 'race', pops: D4_PLAY.race, count: 'コロリンを取ろう' },
  { t: 'set', key: 'f_d04_race', value: 'true' },
  // カートの右はしに、上空のボタン（雲のボタン）が出る — 光らせて、上空のボタン以外は反応しない
  { t: 'say', who: 'たこ焼きブラザー', text: '上空に、飛ぶゼ。', play: true },
  { t: 'say', who: 'たこ焼きブラザー', text: '上空ボタンを、押すんだゼ。', play: true },
  // 〔3秒押さないと〕たこ焼きブラザー「ボタンを、押すんだゼ！」（そのあとも8秒ごと）
  { t: 'homestage', stage: 'skybtn', nudge: { t: 'say', who: 'たこ焼きブラザー', text: 'ボタンを、押すんだゼ！' } },
  // カートが、土星の上空へ飛ぶ。空から、いくつもの広場が見える
  { t: 'say', who: 'たこ焼きブラザー', text: '気になる広場に、降りるんだゼ。', play: true },
  // テロップ：広場を選ぼう → その広場に降りて、レースが続く。{name}が、コロリンを3個取ると——
  { t: 'homestage', stage: 'raceland', pops: D4_PLAY.land, count: 'コロリンを取ろう' },
  { t: 'set', key: 'f_d04_sky', value: 'true' },
  // 画面がゆっくりブラックアウトし、曲も、ゆっくりフェードアウトする
  { t: 'bgm', track: null, fade: 2 },
  { t: 'black', fade: 2 },
  { t: 'wait', s: 0.8 },
  // フェードインすると、夕方の土星のホーム。カートが止まっている（会話の画面：話している人の背景、M-R472）
  { t: 'bgm', track: 'saturn' },
  { t: 'still', image: 's/bg-saturn-brother-1', fade: 1 },
  { t: 'sprite', image: 'takoyaki-brother' },
  { t: 'say', who: 'たこ焼きブラザー', text: 'どうだった、土星は。コロリンが何か、分かったか？' },
  { t: 'still', image: 's/bg-saturn-kimorin-1', fade: 0.3 },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'なんとなく、分かりました。私も、コロリンを、作ってみたくなりました。' },
  { t: 'still', image: 's/bg-saturn-sister-1', fade: 0.3 },
  { t: 'sprite', image: 'takoyaki-sister' },
  { t: 'say', who: 'たこ焼きシスター', text: 'コロリンを作るなら、月に帰るワよ。' },
  { t: 'still', image: 's/bg-saturn-kimorin-1', fade: 0.3 },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'なぜです？' },
  { t: 'still', image: 's/bg-saturn-brother-1', fade: 0.3 },
  { t: 'sprite', image: 'takoyaki-brother' },
  { t: 'say', who: 'たこ焼きブラザー', text: 'コロリンは、『ボイス魔法』。魔法は、月で唱えるんだゼ。' },
  { t: 'still', image: 's/bg-saturn-kimorin-1', fade: 0.3 },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'そうなんですね。わかりました。' },
  { t: 'say', who: 'KIMORIN', text: 'それでは、ロケットに乗りましょう。' },
  // 画面の右下にいる{bati}が、ぽんと飛び出して、KIMORINの横に来る（M-R422）
  { t: 'se', sound: 'boing' },
  { t: 'sprite', image: ['kimorin-sun', '@bati'] },
  { t: 'say', who: 'バティ', text: 'ちょっと待って。' },
  { t: 'say', who: 'バティ', text: 'ロケットに乗らなくても、月に帰れそうな気がする。' },
  { t: 'say', who: 'KIMORIN', text: '何を、バカなことを言ってるんですか。' },
  { t: 'say', who: 'バティ', text: 'なんか、ワープ、できそうな気がする！' },
  // {bati}の体が、ぽうっと光る
  { t: 'se', sound: 'sparkle' },
  { t: 'face', who: '@bati', expr: 'smile' },
  { t: 'still', image: 's/bg-saturn-brother-1', fade: 0.3 },
  { t: 'sprite', image: 'takoyaki-brother' },
  { t: 'say', who: 'たこ焼きブラザー', text: 'お！　{bati}が、ワープ魔法を覚えたみたいだゼ。' },
  { t: 'caption', text: '{bati}が『ワープ魔法』を覚えた' },
  { t: 'still', image: 's/bg-saturn-sister-1', fade: 0.3 },
  { t: 'sprite', image: 'takoyaki-sister' },
  { t: 'say', who: 'たこ焼きシスター', text: 'ワープ魔法があれば、一度行った星には、一瞬で行けるワ。' },
  { t: 'still', image: 's/bg-saturn-kimorin-1', fade: 0.3 },
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'KIMORIN', text: '本当ですか？　ワープ、できるのですか？　うんぽんくん？' },
  { t: 'say', who: 'うんちピンポンくん', text: 'うんぽーん！' },
  // {bati}とのチャットの画面（右下の{bati}を押した時と同じ画面）：「月にワープ」と言ったら（声。〔文字で答える〕も）
  { t: 'sprite', image: null },
  { t: 'chatroom', fade: 0.6 },
  { t: 'say', who: 'バティ', text: '『月にワープ』って言ってくれたら、月に行くよ！' },
  { t: 'choice', key: 'f_d04_warp_said', voice: true, options: [{ label: '月にワープ' }] },
  { t: 'set', key: 'f_d04_warp', value: 'true' },
  // ワープの演出（右下の{bati}でワープする時と同じ演出）→ 一瞬で、月の神殿の大広間
  { t: 'warp', to: 'moon' },
  { t: 'still', image: 's/moon-hall', fade: 0.5 },
  { t: 'bgm', track: 'moon' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……すごいですね。' },

  // D04-S004 {bati}とのチャットで、はじめてのコロリン（M-R422：月の神殿に着いたら、そのままチャットへ戻る）
  { t: 'scene', id: 'D04-S004' },
  { t: 'sprite', image: null },
  { t: 'chatroom', fade: 0.6 },
  TOLD,
  // {bati}の体が、ぽうっと光る（M-R422：{bati}が自分で言う。スペルブックは4日目から）
  { t: 'se', sound: 'sparkle' },
  { t: 'spellbook', learn: 'voice', glow: true },
  { t: 'say', who: 'バティ', text: 'ボイス魔法を、覚えた！' },
  { t: 'caption', text: '{bati}が『ボイス魔法』を覚えた' },
  { t: 'say', who: 'バティ', text: 'なんでもいいから、つぶやいて！　それを、コロリンにするよ！', live: true },
  { t: 'say', who: 'バティ', text: 'なんてつぶやけばいいか、わかんなかったら、「なんてつぶやけばいいかわかんない」って、つぶやいちゃおう！', live: true },
  {
    t: 'bowl',
    chat: true,
    // はじめてのコロリンは、飛ばし先を選ばない（土星へ、ひとりでに飛ぶ）。選べるのは2回目から
    autoFirst: true,
    retry: { t: 'say', who: 'バティ', text: 'うまく聞こえなかった！　もう一回、話してみて！' },
    sing: { t: 'say', who: 'コロリン', text: '〈{name}が吹き込んだ言葉、そのまま〉' },
    made: { t: 'say', who: 'バティ', text: 'コロリン、土星に、飛ばすよ！' },
    flown: {
      planet: { t: 'say', who: 'OBOLON', text: '、、、無事に、土星へ、飛んだな。' },
      mine: { t: 'say', who: 'OBOLON', text: '、、、無事に、マイレコードへ、飛んだな。' },
      dachi: { t: 'say', who: 'OBOLON', text: '、、、無事に、ダチのもとへ、飛んだな。' },
      dachis: { t: 'say', who: 'OBOLON', text: '、、、無事に、ダチのもとへ、飛んだな。' },
    },
  },
  { t: 'set', key: 'f_d04_colorin', value: 'true' },
  // M-R456 声のたね（the app: after the first kororin has flown — its making and flight are one step here）
  { t: 'say', who: 'バティ', text: '{name}の声、いいね！　もっと、聞かせて！' },
  { t: 'say', who: 'バティ', text: '{name}の『声のたね』を、作っておこう！　いつか、{name}の声で、歌えるようになるよ！' },
  { t: 'choice', key: 'f_voice_seed_ask', options: [{ label: '声のたねを作る', goto: 'd3-seed' }, { label: 'あとで', goto: 'd3-seed-later' }] },
  { t: 'label', id: 'd3-seed' },
  { t: 'bgm', track: null, fade: 0.4 }, // 録音中は BGM・効果音を止める
  VOICE_SEED,
  { t: 'bgm', track: 'moon' },
  { t: 'goto', id: 'd3-seed-end' },
  { t: 'label', id: 'd3-seed-later' },
  { t: 'set', key: 'f_voice_seed', value: 'later' },
  { t: 'label', id: 'd3-seed-end' },
  // 画面が黒くフェードアウトして、自動で次へ（マイクも〔次へ〕も出さない）

  // D04-S007 明日は、別の惑星へ／KIMORINからのコロリン（M-R426・M-R427：Oboloカードは4日目へ）
  { t: 'scene', id: 'D04-S007' },
  { t: 'black', fade: 1 },
  { t: 'wait', s: 0.6 },
  { t: 'still', image: 's/moon-hall', fade: 0.8 }, // 月の神殿の大広間
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、ちなみに、コロリンは、ダチに送ることもできる。' },
  { t: 'say', who: 'OBOLON', text: '、、、気持ちを込めて、何かを伝えたい時に、使え。' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '{name}さん。私、{name}さん宛てに、気持ちを込めて、コロリンを作りました。受け取ってください。' },
  // KIMORINの手から、コロリンが、ふわりと{name}の前に浮かぶ（自分のコロリンが浮かんだ時と同じ見せ方）
  { t: 'sprite', image: null },
  { t: 'se', sound: 'sparkle' },
  { t: 'fx', fx: 'kimorin-kororin' },
  { t: 'caption', text: 'KIMORINから、コロリンが届いた' },
  { t: 'action', label: 'タップしてみよう' },
  // 割れて、サングラスをかけたミニKIMORINが飛び出す。サイファーと同じカットインつきで、派手に再生
  { t: 'se', sound: 'pop' },
  { t: 'cutin', who: 'KIMORIN' },
  { t: 'bgm', track: null, fade: 0.4 },
  { t: 'say', who: 'KIMORIN', text: 'ぷりぷりぷりり、ウヒョヒョ、すね毛楽しい。滑り台でボカーン。' },
  { t: 'fx', fx: null },
  { t: 'set', key: 'f_d04_gift', value: 'true' },
  { t: 'bgm', track: 'moon' },
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、、' },
  { t: 'say', who: 'OBOLON', text: '、、、明日は、別の惑星へ行く。今日は、月で眠れ。' },
  // そのまま、みんな眠りにつく。大広間の明かりが、ゆっくり落ちて、夜になる → カウントダウン（〔明日まで待つと思いますか？〕）
  { t: 'sprite', image: null },
  { t: 'countdown', text: D3_COUNTDOWN },
  // ここから、月のホーム（{bati}とのチャット／大広間）で、自由に過ごせる（右上に、新しい惑星までのカウントダウン）
  { t: 'end' },
];

/**
 * story 2026-11-27 (M-R330): the day on the planet's NEW home — the script of now, word for word (story-sync checks
 * this one). M-R366: the light day 3 (DAY3_LIGHT); the long day of before is kept in DAY3_BEFORE (the switch off).
 */
export const DAY3_NEW_HOME: Step[] = DAY3_LIGHT;

/** the day as played: its steps of before, unchanged, until saturn's switch is on */
export const DAY3: Step[] = planetHomeIsNew('saturn', PLANET_HOMES_ENV) ? DAY3_NEW_HOME : DAY3_BEFORE;
