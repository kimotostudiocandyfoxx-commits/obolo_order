import { KIMORIN_STAR_FLAG } from '../story/kimorinStar';
import { learnMagic } from './magics';
import type { Step } from './script';
import { countdown, featArrives, morning, liftOff, toMoon, chat, toHall, say, set, secondOn } from './days456Kit';
// ───────────────────────────── day 6: Mars ─────────────────────────────
export const DAY6_LIGHT: Step[] = [
  // D07-S001 月の朝
  ...morning('D07-S001', 6),
  say('KIMORIN', 'おはようございます。……火星。赤い星ですね。'),
  // M-R407: KIMORIN⭐︎'s version of yesterday's song, when asked for and not handed over at D06-S008
  { t: 'branch', key: 'd5.f_d06_feat_arrived', cases: { true: 'd7-feat-done' }, otherwise: 'd7-feat-asked?' },
  { t: 'label', id: 'd7-feat-asked?' },
  { t: 'branch', key: 'd5.f_d06_feat_kimorin', cases: { asked: 'd7-feat-arrive' }, otherwise: 'd7-feat-done' },
  { t: 'label', id: 'd7-feat-arrive' },
  ...featArrives,
  { t: 'label', id: 'd7-feat-done' },
  say('OBOLON', '、、、火星へ、遊びに行け。'),
  { t: 'action', label: 'ロケットで火星へ' },

  // D07-S002 火星へ／MISAKO⭐︎の新曲（M-R407：前は MIKIE⭐︎DRILL）
  ...liftOff('D07-S002'),
  { t: 'still', image: 's/rocket-mars' },
  { t: 'se', sound: 'whoosh' },
  // 到着カット：赤い砂の平原に、塔が何十本も立つ未来都市。塔の壁も、橋の裏も、ぜんぶ画面
  { t: 'still', image: 's/arr-mars-city', fade: 1.2 },
  { t: 'cam', move: 'in', focus: '50% 60%' },
  { t: 'se', sound: 'arrive' },
  { t: 'bgm', track: 'mars' },
  { t: 'caption', text: '火星に着いた' },
  { t: 'cam', move: 'out' },
  { t: 'still', image: 's/mars-screens', fade: 1 },
  // client 2026-12-03: ヒポキン's welcome cut — straight to the town screens
  // 町じゅうの塔の画面が、いっせいに白く光る → M-R411 (client 2026-12-04): MISAKO⭐︎の新曲のサビだけ（5〜10秒、カウントも
  // 〔スキップ〕もなし。動画を強制して見せない — MV ぜんぶは D07-S003、彼女のシアターで）. Neither the song nor the MV is made
  // yet: MISAKO_MV is a placeholder (her poster), and the white screens are the pink still of before (design/misako-art-queue.json)
  { t: 'sprite', image: null },
  { t: 'still', image: 's/d6-mars-pink', fade: 0.4 },
  { t: 'se', sound: 'sparkle' },
  { t: 'bgm', track: null, fade: 1 },
  { t: 'song', id: 'misako', noSkip: true, sabi: true },
  set('f_d07_misako_sabi'),
  { t: 'bgm', track: 'mars-play' },
  { t: 'still', image: 's/mars-screens', fade: 0.6 },
  { t: 'sprite', image: 'kimorin-sun' },
  say('KIMORIN', '……すごい。'),
  say('KIMORIN', 'でも、あの人、、、どこかで、、、'),
  say('？？？', '……続きは、あなたのシアターで。', { voice: 'MISAKO⭐︎' }),
  // ふり返る。赤い砂の上に、小柄なおばあさんが、ふわりと浮いている。白い光の衣、うっすらと後光、手のひらに小さな水晶、丸いサングラス
  { t: 'se', sound: 'glint' },
  { t: 'still', image: 's/mars-sand', fade: 0.4 }, // 赤い砂の上（client 2026-12-03）
  { t: 'sprite', image: ['misako', 'kimorin-sun'] },
  say('KIMORIN', '……おばあさま？'),
  say('KIMORIN', 'いや、どう見ても、私の祖母じゃありませんか。'),
  say('MISAKO⭐︎', '祖母じゃない。ミサコ・ハードトランスよ。'),
  say('KIMORIN', 'おばあさま、なぜ、火星に、、、どういう仕組みで、、、'),
  say('MISAKO⭐︎', '仕組みなんて、どうでもいいの。大事なのは、ノリよ。'),
  say('MISAKO⭐︎', 'それから、あんた。名前に、星くらい、付けなさい。地味なのよ。'),
  say('MISAKO⭐︎', 'KIMORIN⭐︎。ほら、売れそうになった。'),
  say('KIMORIN', '……悪くありませんね。今日から、私は、KIMORIN⭐︎です。'),
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'KIMORINが、KIMORIN⭐︎になった' },
  // from here on he is shown as KIMORIN⭐︎ in every scene (Venus, day 8 on, SYS-S002 too)
  set(KIMORIN_STAR_FLAG),
  set('f_d07_kimorin_star'),

  // D07-S003 火星のホーム／「次は、あんたの番よ。」（推しの光の円盤は、もう飛んでいる）
  { t: 'scene', id: 'D07-S003' },
  { t: 'homestage', planet: 'mars', stage: 'oshi' },
  // client 2026-12-03: the residents' home talk and tap lines cut (ヒポキン, the resident's 「推しなさい」)
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'ヒポキン、MISAKO⭐︎が、推しになった', bond: true },
  // M-R411 / M-R412 (client 2026-12-04) 「はじめてのシアター」: テロップ：タップしてみよう → MISAKOの光の円盤が光る。タップすると、
  // 今までどおり作品（MISAKOの新曲のMV。空いっぱいには流さない）と〔シアターで観る〕〔とじる〕 → テロップ：〔シアターで観る〕を
  // 押してみよう（押すまで先へ進まない）→ ワープ →「MISAKO⭐︎のシアター」で、着いた瞬間に MV が流れる → 〔もどる〕でホームへ
  // (最後まで観ても途中でもいい。最後まで観た時は f_d07_misako_mv — StorySaturnHome / Theater)
  { t: 'homestage', planet: 'mars', stage: 'theater' },
  set('f_d07_theater'),
  set('f_d07_touched'),
  { t: 'homestage', planet: 'mars', stage: 'pinch' },
  { t: 'homestage', planet: 'mars', stage: 'land' },
  set('f_d07_sky'),
  // the block's climax line stays (M-R401)
  { t: 'sprite', image: ['misako', 'kimorin-sun'] },
  say('MISAKO⭐︎', '次は、あんたの番よ。魔法で、ド派手なムービー、作ってきなさい。'),
  say('KIMORIN', '……私にも、あんなムービーが、作れるのでしょうか。'),
  say('MISAKO⭐︎', '作れるか、じゃないの。ノリで、唱えるのよ。'),
  ...toMoon,

  // D07-S004 {bati}とのチャットで、はじめてのムービー／コンパス
  ...chat('D07-S004'),
  ...learnMagic('movie', ['、、、言葉を、、、動く画に、変える魔法だ。']),
  { t: 'branch', key: 'd5.f_d06_song', cases: { none: 'd7-nosong' }, otherwise: 'd7-song' },
  { t: 'label', id: 'd7-song' },
  say('バティ', 'きのうの曲に、ムービーをつけよう！'), // チャットに、きのうの曲のカード（〔ほかの曲にする〕）
  set('f_d07_song', 'd06song'),
  { t: 'goto', id: 'd7-compass' },
  { t: 'label', id: 'd7-nosong' },
  say('バティ', '曲は、ボクが選んでおくね！'), // {bati}がおまかせで選んだ短い曲のカード（この曲のためのマナは使わない）
  set('f_d07_song', 'auto'),
  { t: 'label', id: 'd7-compass' },
  say('バティ', 'MISAKOみたいな、ド派手なのに、したいな！'),
  say('OBOLON', '、、、あんなムービーを、どう唱えるか、、、知りたいか。'),
  say('OBOLON', '、、、{bati}。これを、渡しておく。'),
  // 光の柱から、金の羅針盤が、{bati}の手もとへ降りてくる
  { t: 'spark', image: 's/bati-compass', sound: 'gem-hum' }, // 金の羅針盤が、光の柱から降りてくる
  say('OBOLON', '、、、コンパスだ。気に入った物の、スペルを、読める。'),
  say('OBOLON', '、、、絵でも、曲でも、映像でも、、、うまくいった物には、スペルがある。'),
  { t: 'caption', text: '{bati}が、コンパスを手に入れた' },
  set('f_compass'),
  say('バティ', 'じゃあ、MISAKOのMVを、読んでみるね！'),
  // チャットに、MISAKOのMVのカード。コンパスの針が、くるくる回って、ぴたりと止まる → 読んだスペルが光の文字で：
  // はじまりの物語（10秒）／曲／おわりの物語（10秒）／極端なアップ／拍で切りかわる／白いフラッシュ／光の粒
  { t: 'se', sound: 'sparkle' },
  say('バティ', 'わかった！　MISAKOのMVは、曲の前と後ろに、短い物語があるんだ！'),
  say('バティ', '{name}のムービーも、『はじまり』→『曲』→『おわり』で、唱えよう！'),
  // M-R407: the story around the song — {bati}'s 2–3 plans from the Saturn mutter, the Jupiter art and the Mercury
  // lyrics (lib/onboarding/movieStory.ts), or 〔おまかせ〕 / 〔物語なしで作る〕 (f_d07_story plan1/plan2/plan3/auto/none)
  say('バティ', '土星のつぶやきと、木星の絵と、水星の歌詞から、物語を考えてみたよ！'),
  { t: 'moviestory' },
  { t: 'branch', key: 'f_d07_story', cases: { auto: 'd7-story-auto', none: 'd7-story-none' }, otherwise: 'd7-story-plan' },
  { t: 'label', id: 'd7-story-plan' },
  say('バティ', 'ちょっと直したい所があったら、言ってね！'),
  { t: 'moviestory', edit: true }, // {name}が話すと、{bati}が案を少し書き直す（f_d07_story_edited）。そのままでもいい
  { t: 'goto', id: 'd7-story-done' },
  { t: 'label', id: 'd7-story-auto' },
  say('バティ', 'じゃあ、いちばん合うのにするね！'),
  { t: 'goto', id: 'd7-story-done' },
  { t: 'label', id: 'd7-story-none' },
  say('バティ', '曲だけの、ムービーにするね！'),
  { t: 'label', id: 'd7-story-done' },
  { t: 'notice', text: '台詞は、字幕で出ます' },
  say('バティ', '絵の感じは、どうする？'),
  {
    t: 'atelier',
    autoFirst: true,
    kind: 'video', // 答えの札：〔MISAKOのスペルで〕〔自分で話す〕〔おまかせ〕 → one card, 〔作り直す（1回だけ）〕
    lines: [
      { t: 'say', who: 'バティ', text: '主役は、{name}だよ！' },
      { t: 'say', who: 'バティ', text: 'どんな感じの絵に、したい？　話してみて！' },
      { t: 'say', who: 'バティ', text: 'じゃあ、曲から考えるね！' },
      { t: 'say', who: 'バティ', text: 'マナを、少し多めに使うけど、いい？' },
      { t: 'say', who: 'バティ', text: 'じゃあ、また決まったら、教えてね！' },
      { t: 'say', who: 'バティ', text: '〈スペル〉——ここに、ひかりを。' },
      { t: 'say', who: 'OBOLON', text: '、、、最初に見るのは、作った者だ。' },
      { t: 'say', who: 'バティ', text: 'どこを変える？　言ってみて！' },
      { t: 'say', who: 'バティ', text: '魔法陣、ちょっとぶれちゃった……。もう1回やる？' },
      { t: 'say', who: 'バティ', text: 'マナジェムが、光らなくなっちゃった……。スペルは、とっておくね！' },
    ],
  },
  ...secondOn('火星', 'マイシアター', 'ムービー'),
  // M-R401 / M-R403: made / none comes from the making itself (atelierReport); nothing made → no flight
  { t: 'branch', key: 'f_d07_mv', cases: { none: 'd7-noflight' }, otherwise: 'd7-flight' },
  { t: 'label', id: 'd7-flight' },
  say('バティ', 'できたー！　{name}が、主役だよ！'),
  // はじめてのムービーは、ひとりでに火星へ：光の円盤が一枚、ムービーをぶら下げて、画面の上へ（窓の中で、小さな{name}が操縦かん）
  say('バティ', '火星に、飛ばすよ！'),
  { t: 'se', sound: 'whoosh' },
  { t: 'spark', image: 's/fly-ufo' }, // the first work flying off to 火星 (client 2026-12-03)
  say('OBOLON', '、、、無事に、火星へ、飛んだな。'),
  say('バティ', '好きな絵や曲や写真があったら、見せてね。いつでも、コンパスで読めるよ！'),
  { t: 'label', id: 'd7-noflight' },

  // D07-S007 一本のムービーに、なった／88円
  ...toHall('D07-S007'),
  { t: 'branch', key: 'f_d07_mv', cases: { none: 'd7-nomv' }, otherwise: 'd7-mv' },
  { t: 'label', id: 'd7-mv' },
  // OBOLONの1行目（M-R401 review 4）：全部つながっている／木星から先がつながっている／それ以外 — the link is kept as f_d07_link
  { t: 'branch', key: 'f_d07_link', cases: { all: 'd7-all', jupiter: 'd7-jupiter' }, otherwise: 'd7-other' },
  { t: 'label', id: 'd7-all' },
  say('OBOLON', '、、、土星のつぶやきが、木星で絵になり、水星で歌になり、、、火星で、動きだした。'),
  { t: 'goto', id: 'd7-made' },
  { t: 'label', id: 'd7-jupiter' },
  say('OBOLON', '、、、木星の絵が、水星で歌になり、、、火星で、動きだした。'),
  { t: 'goto', id: 'd7-made' },
  { t: 'label', id: 'd7-other' },
  say('OBOLON', '、、、絵も、歌も、ムービーも、、、もう、唱えられるな。'),
  { t: 'label', id: 'd7-made' },
  say('KIMORIN', '3日で、ムービーまで。……祖母に、追いつきそうです。'),
  say('OBOLON', '、、、見たくなったら、いつでも火星に行け。'),
  { t: 'goto', id: 'd7-mana' },
  { t: 'label', id: 'd7-nomv' },
  say('OBOLON', '、、、スペルは、残っている。また、唱えればいい。'),
  { t: 'label', id: 'd7-mana' },
  // KIMORIN⭐︎が、マナジェムを、手のひらで転がしている
  say('KIMORIN', 'OBOLONさん。マナジェムのマナを、全部使い切ったら、どうなるんですか？'),
  say('OBOLON', '、、、ダチと話すのも、星に遊びに行くのも、、、ずっと、できる。'),
  say('OBOLON', '、、、だが、マナを使う魔法は、唱えられなくなる。'),
  say('KIMORIN', 'では、マナを増やすには？'),
  say('OBOLON', '、、、Obolo Orderになれば、、、毎月、体から、マナが湧いてくる。'),
  say('OBOLON', '、、、月に、88円だ。'),
  // M-R420 (story 2026-12-08): KIMORIN⭐︎ calls it a fee and walks off to the gate; OBOLON's one line stops him
  say('KIMORIN', '出ました。ついに化けの皮が剥がれましたね。'),
  say('KIMORIN', '超高額入会費です。バカバカしい。'),
  say('KIMORIN', '私は地球に帰らせていただきます。'),
  // KIMORIN⭐︎が、くるりと背を向けて、大広間の門へ歩きだす。扇の尾が、ぴん、と立っている
  { t: 'sprite', image: 'obolon' },
  { t: 'se', sound: 'footsteps' },
  say('OBOLON', '、、、星は、まだ、半分だ。全部、見てから、決めればいい。'),
  // KIMORIN⭐︎の足が、門の手前で、止まる
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  say('KIMORIN', '…………。'),
  say('KIMORIN', '……確かに、その通りですね。'),
  say('KIMORIN', '調査の途中で帰るのは、天才のすることでは、ありません。'),
  // こほん、と咳ばらいして、戻ってくる
  set('f_mana_talk'),
  // {bati}の光の体が、少しだけ透けている。{bati}は、気づいていない
  say('OBOLON', '、、、明日は、金星だ。'),
  set('f_d07_done'),
  ...countdown,
];
