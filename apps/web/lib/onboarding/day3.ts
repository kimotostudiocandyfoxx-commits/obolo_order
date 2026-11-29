import type { Step } from './script';
import { PLANET_HOMES_ENV, planetHomeIsNew } from '../planetHomes';
import { day3NewHomes, journeyNotes } from './newHomeScenes';
import { OBOLO_CARD_CHOICE } from './dachiChat';
import { projection, screenGone, sendSteps, TOLD, toWorkshop, unlessMine } from './workshop';

/**
 * DAY 3 【月 → 土星 → 月の工房（→ 月の広場）】 — wip/P02/c02.md D04-S002, c03.md D04-S003 → S005 → S002b → S005c → S007 (M-R349,
 * the planet first; the scene ids say D04 but it is day 3).
 *  - the Moon morning: Obolo Neo, Bluena (f_d04_bluena), 「作るのは、月。しまうのは、Bluena。見せるのは、、、星だ。」, the
 *    gate's 88 minutes (MONBAN on Bluena's screen), OBOLON 「、、、コロリンが、どう生きているか。土星へ、遊びに行け。」, the
 *    Sushimon at the rocket; the rocket leaves the Moon — the day's 88 minutes start here ('clock', SYS-S001 ①)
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

/** the day as written before M-R341 / M-R336 (journeyNotes adds what they bring) */
const DAY3_OLD: Step[] = [
  // D04-S002 おはようございます／Bluena（M-R207：{bati}は2日目に生まれている。Bluenaと月の工房はここで）
  { t: 'scene', id: 'D04-S002' },
  { t: 'bgm', track: 'moon' }, // 月の神殿の朝
  { t: 'caption', text: '3日目' },
  { t: 'still', image: 's/moon-temple' }, // 月の神殿。窓の外に、青い地球
  // KIMORINが、こちらを向いて立っている。足もとで、うんちピンポンくんと{bati}が、跳ねている
  { t: 'sprite', image: ['kimorin-sun', 'unchi-pinpon', '@bati'] },
  { t: 'say', who: 'KIMORIN', text: 'おはようございます。いつまで寝ているのですか？', expr: 'stand' },
  { t: 'say', who: 'KIMORIN', text: '私は、楽しみすぎて、一睡もしていません。', expr: 'stand' },
  { t: 'say', who: 'KIMORIN', text: 'さぁ、早く、冒険の続きをしますよ。', expr: 'stand' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] }, // 光の柱の中に、黒い球のOBOLON
  { t: 'say', who: 'OBOLON', text: '今日、行く場所は、、、土星だ。' },
  { t: 'say', who: 'KIMORIN', text: '土星ですか。いいですね。せっかくObolo Orderになってあげたこの私を、しっかり案内してくださいね。' },
  { t: 'say', who: 'OBOLON', text: 'まだお前はObolo Orderじゃない。' },
  { t: 'say', who: 'KIMORIN', text: 'え？そうなの？', flip: true }, // OBOLONのほうを向いて
  { t: 'say', who: 'OBOLON', text: 'Obolo Orderはみんなマナを自分の体から生成し、魔法を唱える。' },
  { t: 'say', who: 'OBOLON', text: '{name}たちはまだマナを生成できないし、魔法も何も習得してない。' },
  { t: 'say', who: 'OBOLON', text: 'そんな{name}たちのことを、、Obolo Neo、と呼ぶ。' },
  { t: 'say', who: 'KIMORIN', text: 'なるほど。Obolo Neoですか、響きは、嫌いじゃありませんね。' },
  { t: 'say', who: 'OBOLON', text: '、、、旅立つ前に、、、渡したいものが、ある。' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/bluena' }, // 光の柱から、白くて低い円柱のデバイスが二つ、ふわりと降りてくる
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'Bluenaを手に入れた' },
  { t: 'set', key: 'f_d04_bluena', value: 'true' }, // the atelier's Bluena drawer opens from here
  { t: 'say', who: 'OBOLON', text: 'Bluena（ブルーナ）だ。' },
  { t: 'say', who: 'OBOLON', text: '星を越えても、、、これで繋がれる。' },
  { t: 'say', who: 'OBOLON', text: 'Bluenaの中には、、、月への、門がある。' },
  { t: 'say', who: 'OBOLON', text: '作る時は、、、門が開いて、この神殿の奥の、月の工房に、つながる。' },
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '作ったものは、、、Bluenaに、しまわれる。見せる時は、、、Bluenaから、星へ、投影する。' },
  { t: 'say', who: 'OBOLON', text: '作るのは、月。しまうのは、Bluena。見せるのは、、、星だ。' },
  { t: 'notice', text: 'チャットの画面の右に、Bluenaのバナーができました。最初の棚（顔の記号）に、きのう作った{neo}の姿が、もう入っています' },
  { t: 'action', label: 'Bluenaで投影する' },
  { t: 'se', sound: 'blip' },
  { t: 'screen', open: true }, // 神殿の白い壁に、正方形のスクリーン。門の前のMONBAN
  { t: 'sprite', image: ['', 'kimorin-sun'] },
  { t: 'say', who: 'MONBAN', text: '……聞こえるか…。' },
  { t: 'say', who: 'KIMORIN', text: '……これは....すごい発明品ですね。まぁ私の発明の方がすごいですけど。ね？うんちピンポンくん？' },
  { t: 'sprite', image: ['', 'kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'うんちピンポンくん', text: 'うんポンうんポン！' },
  { t: 'sprite', image: ['', 'kimorin-sun'] },
  { t: 'say', who: 'MONBAN', text: 'ただし…星への門が開くのは…一日、88分だ…。' },
  { t: 'say', who: 'MONBAN', text: 'それを過ぎたら…門を閉める…。そしたら、バティ達は月に…お前たちは地球に、帰ってこい…。' },
  { t: 'say', who: 'KIMORIN', text: 'じゃあ88分過ぎたら、めちゃくちゃ地球に帰ります。' },
  { t: 'say', who: 'KIMORIN', text: 'うんちピンポンくんも、めちゃくちゃ月に帰ってください。' },
  { t: 'sprite', image: ['', 'kimorin-sun', 'unchi-pinpon'] },
  { t: 'say', who: 'うんちピンポンくん', text: 'ピンポーン♪' },
  { t: 'screen', open: false },
  { t: 'sprite', image: null },
  { t: 'notice', text: '星への門が開くのは、一日88分。過ぎると地球に帰り、次の日に、その続きから。月の工房とBluenaは、いつでも使えます。ただし、その日の新しい作品は、また明日' },
  // M-R349: the morning ends here — OBOLON sends {neo} to Saturn (the kororins are made after Saturn, in the Moon workshop)
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、コロリンが、どう生きているか。土星へ、遊びに行け。' },
  { t: 'say', who: 'KIMORIN', text: '言われなくても、行きます。' },
  { t: 'sprite', image: ['', 'obolon'] }, // OBOLONの白い三日月の目が、細くなる。黒い球が、ゆっくり、こちらを見送る
  { t: 'wait', s: 1.6, keepChat: true },
  { t: 'action', label: 'ロケットに乗る' },
  { t: 'sprite', image: null },
  { t: 'bgm', track: 'space' },
  { t: 'se', sound: 'rocket' }, // ロケットが、月から飛び立つ
  { t: 'still', image: 's/rocket-space' },
  // Bluenaの上の青い光の球が、ふっと明るくなる（星への門が開いた）: the day's 88 minutes start here, in the morning (SYS-S001 ①, M-R349)
  { t: 'clock', on: true },
  { t: 'se', sound: 'sparkle' },
  { t: 'sprite', image: ['@bati', 'unchi-pinpon'] }, // {bati}とうんちピンポンくんが、その光に包まれて、となりの席に浮かぶ
  { t: 'wait', s: 1.8 },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/rocket-saturn' }, // 窓の外に、大きな輪のある星が近づいてくる
  { t: 'se', sound: 'whoosh' },

  // D04-S003 趣味の悪い神殿（M-R257: 神殿をやめ、見わたすかぎりのレコードの大地。たこ焼き兄妹の派手なレコードの前）
  { t: 'scene', id: 'D04-S003' },
  { t: 'say', who: 'KIMORIN', text: '見てください。土星に着きました。' },
  { t: 'bgm', track: 'saturn' },
  // 到着カット（止め絵＋ゆっくりしたカメラ）：空いっぱいの輪。夕焼けの大地に、巨大なレコードが何枚も地面に埋まるように並ぶ
  { t: 'arrive', image: 's/saturn-records', caption: '土星に着いた' },
  { t: 'cam', move: 'in' },
  // いちばん手前に、金ぴかのふちに赤い提灯、たこ焼きの形のマイクの針の派手なレコード
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'これが土星ですか、、、レコードだらけですね。……あの手前のは、趣味悪いですね。' },
  { t: 'still', image: 's/saturn-takoyaki-record' },
  { t: 'sprite', image: ['takoyaki-brother', 'takoyaki-sister'] }, // 派手なレコードの陰から。左にブラザー、右にシスター
  { t: 'caption', text: 'たこ焼きブラザーとたこ焼きシスターが現れた' },
  { t: 'say', who: 'たこ焼きシスター', text: '誰？　勝手に、私たちのレコードをのぞいてるのは。' },
  { t: 'say', who: 'たこ焼きブラザー', text: 'この趣味のいいレコードに、何の用だZE!!' },
  { t: 'sprite', image: ['takoyaki-brother', 'kimorin-sun', 'takoyaki-sister'] },
  { t: 'say', who: 'KIMORIN', text: 'はじめまして、たこ焼きのお二人。私たちは、Obolo Neoです。' },
  { t: 'say', who: 'たこ焼きシスター', text: 'ああ、君たちは、Neoなのね。' },
  { t: 'say', who: 'たこ焼きブラザー', text: 'よろしくなZE!!' },
  { t: 'say', who: 'たこ焼きシスター', text: 'ってことは、土星に遊びに来たのね。' },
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
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、{name}は、ついに、コロリンを、作れるようになる。' },
  TOLD, // ⑥: from here the kororin can be made (the Moon atelier too)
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
  // M-R266: まず{neo}のコロリンを8体から選ぶ。M-R263: それから、レコードの色（変えたくなったら、月で{bati}に頼む）
  { t: 'say', who: 'たこ焼きシスター', text: 'そうだワ。まずは、{neo}のコロリンを決めないとね。' },
  { t: 'kororin' }, // あなたのコロリンを選んでね（8体：しろもち・きんぴか・もも・みんと・ぷらむ・そら・ぴーち・よぞら）
  { t: 'say', who: 'たこ焼きシスター', text: 'かわいいワ。これから{neo}が飛ばすコロリンは、みんなこの子の中に入って届くのよ。' },
  { t: 'say', who: 'たこ焼きシスター', text: 'それから、{neo}のレコード、何色にする？' },
  { t: 'recordcolour' }, // レコードの色を選ぶ。選ぶと、スクリーンの中の{neo}のレコードが、その色にふわっと変わる
  { t: 'say', who: 'たこ焼きシスター', text: '似合ってるワ。コロリンもレコードも、変えたくなったら、月で{bati}に言えば、いつでも変えてくれるワ。' },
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
  { t: 'notice', text: 'ダチとの会話も、{bati}とのチャットと同じ画面です。マイクのボタンを押している間だけ録音され、離すと送る前に聞き直せます。Bluenaの作品も、カードで送れます' },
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

/**
 * story 2026-11-27 (M-R330): the day on the planet's NEW home — the script of now, word for word (story-sync checks
 * this one). Played only when the planet's switch is on (lib/planetHomes.ts, off by default).
 */
export const DAY3_NEW_HOME: Step[] = journeyNotes(3, day3NewHomes(DAY3_OLD));

/** the day as played: its steps of before, unchanged, until saturn's switch is on */
export const DAY3: Step[] = planetHomeIsNew('saturn', PLANET_HOMES_ENV) ? DAY3_NEW_HOME : DAY3_BEFORE;
