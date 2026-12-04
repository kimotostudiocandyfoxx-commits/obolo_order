import type { Step } from './script';
import { kimorinBack } from './kimorinBack';
import { M_END } from './outer';

/**
 * DAY 11 【天王星 → 地球 → 太陽】 — the simple version (M-R198〜M-R204; script P04/c02.md・c03.md, D08-S001〜S011: the
 * scene ids keep their D08). It was day 8 until M-R341 (2026-11-27): the three outer planets are days 8–10 now
 * (lib/onboarding/outer.ts), so the morning is on Uranus with MONBAN (before: on Venus with ボスG).
 * Uranus morning: {bati} is fading, the mana gem is empty → back to Earth. OBOLON 「、、、おかえり。」, MONBAN explains
 * the Eclipse (¥88 a month is the mana that wells up in you), KIMORIN's questions about money, then he storms off.
 * The choice is made here at the Earth temple (D08-S003): 〔今は、住人のままでいる〕 ends the first journey as a
 * resident (D08-S005 → 〔宇宙の地図へ〕); 〔エクリプスを受ける〕 → the payment by the visitor's own hand (D08-S006,
 * EclipsePay) → 〔通信：火星シアターの扉が、開いた〕 → the rocket (KIMORIN jumps in: 「……私も、決めました。Obolo Orderに、なります。」; M-R351 dropped 「……母は、とっくに、…」)
 * → into the Sun (D08-S007) → 「わかりやすく、言う。」 (D08-S009) → the Eclipse (D08-S011) → 最初の旅、おわり → M-END-S001
 * (「ここから先は、自由に」: the letter from the HQ, read by KIMORIN — the end of the day for everyone who took the Eclipse).
 * People who already became Obolo Order (f_join_early = 'true', M-R199/M-R202/M-R204): {bati} is bright in the
 * morning, a short おかえり, no decision and no payment screen, straight to the rocket of D08-S006.
 * People who heard the explanation at the HQ before but did not join (f_ej_heard = 'true'): a short おかえり → D08-S003.
 * No riddle book, no records I〜III, no FilmReel recap in the simple version (M-R198).
 */
export const DAY11: Step[] = [
  // D08-S001 地球へ帰る（M-R403：11日目の朝も、月の神殿の大広間から。{bati}は話さない）
  { t: 'scene', id: 'D08-S001' },
  { t: 'bgm', track: 'moon' },
  { t: 'caption', text: '11日目' },
  { t: 'still', image: 's/moon-hall' },
  { t: 'branch', key: 'f_join_early', cases: { true: 'morning-early', early: 'morning-early' }, otherwise: 'morning-weak' },
  { t: 'label', id: 'morning-weak' },
  // {name}のそばで、{bati}の光が、うすい。体が、前より、透けている。{bati}は、何も言わずに、{name}の肩にとまっている
  // {name}の手もとで、マナジェムの光が、弱くなっている（もう光らない人は、光っていない）
  { t: 'sprite', image: ['obolon', '@bati-weak', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: '……{bati}さんの光が、うすいです。' },
  { t: 'branch', key: 'f_mana_out', cases: { true: 'morning-out' }, otherwise: 'morning-low' },
  { t: 'label', id: 'morning-low' },
  { t: 'say', who: 'OBOLON', text: '、、、マナジェムの光が、弱くなっている。旅で、使ったからだ。' },
  { t: 'goto', id: 'morning-both' },
  { t: 'label', id: 'morning-out' },
  { t: 'say', who: 'OBOLON', text: '、、、マナジェムが、光っていない。旅で、使いきったからだ。' },
  { t: 'goto', id: 'morning-both' },
  { t: 'label', id: 'morning-early' },
  { t: 'sprite', image: ['obolon', '@bati', 'kimorin-sun'] }, // {bati}の光は、明るい
  { t: 'say', who: 'OBOLON', text: '、、、マナが、湧いているな。' },
  { t: 'label', id: 'morning-both' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、今日は、地球の神殿へ、帰れ。MONBANが、待っている。' },
  ...kimorinBack(11), // SYS-S002: once, if he walked out and no great-hall close came since
  { t: 'say', who: 'KIMORIN', text: '……では、問いただしに参りましょう。この結社の、本当の狙いを。' },
  { t: 'action', label: 'ロケットで地球に帰る' },
  { t: 'sprite', image: null },
  { t: 'se', sound: 'whoosh' }, // ロケットが、月から飛び立つ
  { t: 'still', image: 's/rocket-space' },
  { t: 'clock', on: true },
  { t: 'bgm', track: 'space' },
  { t: 'still', image: 's/rocket-earth' }, // 窓の外で、青い地球が、だんだん大きくなる

  // D08-S002 OBOLONの「おかえり」と、KIMORINの質問
  { t: 'scene', id: 'D08-S002' },
  { t: 'clock', on: false },
  { t: 'video', motion: 12 },
  { t: 'bgm', track: 'obolon' },
  { t: 'loop', motion: 13 }, // 天球儀の大広間。光の柱の中に、黒い球のOBOLON
  { t: 'caption', text: '地球の神殿に戻った' },
  { t: 'say', who: 'OBOLON', text: '、、、おかえり。' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……先回り、ですか。' },
  { t: 'sprite', image: null },
  { t: 'say', who: 'OBOLON', text: '、、、八つの星は、どうだった？' },
  { t: 'choice', key: 'f_d08_how', options: [{ label: '楽しかった', goto: 'how-fun' }, { label: '疲れた', goto: 'how-tired' }, { label: 'まだ、わからない', goto: 'how-unsure' }] },
  { t: 'label', id: 'how-fun' },
  { t: 'say', who: 'OBOLON', text: '、、、そうか。' }, // 黒い球が、少しだけ、にっこりする
  { t: 'goto', id: 'monban' },
  { t: 'label', id: 'how-tired' },
  { t: 'say', who: 'OBOLON', text: '、、、そうか。よく、歩いたな。' },
  { t: 'goto', id: 'monban' },
  { t: 'label', id: 'how-unsure' },
  { t: 'say', who: 'OBOLON', text: '、、、そうか。それで、いい。' },
  { t: 'label', id: 'monban' },
  { t: 'bgm', track: 'monban' },
  { t: 'video', motion: '27-c' }, // 黒い煙が湧き、MONBANが現れる（字幕を消した版）
  { t: 'loop', motion: '28-l' },
  // 黒い煙が湧き、MONBANが現れる（M-R403：KIMORIN⭐︎「この前は、天王星に…」）
  { t: 'sprite', image: ['', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: '……この前は、天王星に、いらっしゃいましたよね。' },
  { t: 'sprite', image: null },
  { t: 'say', who: 'MONBAN', text: '……どっちも…俺の受け持ちだ…。' },
  { t: 'branch', key: 'f_join_early', cases: { true: 'home-member', early: 'home-member' }, otherwise: 'home-heard?' },
  { t: 'label', id: 'home-heard?' },
  { t: 'branch', key: 'f_ej_heard', cases: { true: 'home-heard' }, otherwise: 'home-first' },
  // 先に結社で説明を聞いた人（f_ej_heard）：Obolo Orderになった人
  { t: 'label', id: 'home-member' },
  { t: 'say', who: 'MONBAN', text: '……{name}。お前は…もう…Obolo Orderだったな…。' },
  { t: 'sprite', image: ['', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: '……私は、もう一度、母と話してきます。' },
  { t: 'sprite', image: null }, // KIMORINが、門の外へ出ていく。扇の尾が、ぴん、と立っている
  { t: 'say', who: 'MONBAN', text: '……あとは…儀式だけだ…。' },
  { t: 'goto', id: 'rocket-early' }, // → D08-S006 の「……それでは…エクリプス用の…ロケットに…案内する…。」から（支払いの画面は出さない）
  // 先に結社で説明を聞いた人（f_ej_heard）：ならなかった人
  { t: 'label', id: 'home-heard' },
  { t: 'say', who: 'MONBAN', text: '……マナジェムの光が…弱いな…。話は…OBOLONから…聞いたな…。' },
  { t: 'sprite', image: ['', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: '……私は、もう一度、母と話してきます。' },
  { t: 'sprite', image: null }, // KIMORINが、門の外へ出ていく。扇の尾が、ぴん、と立っている
  { t: 'goto', id: 'decide' },
  // 初めて説明を聞く人（金色の目が、{bati}のうすい光を見る）
  { t: 'label', id: 'home-first' },
  { t: 'say', who: 'MONBAN', text: '……マナジェムの光が…弱いな…。' },
  { t: 'say', who: 'MONBAN', text: '……お前は…もう…この宇宙の住人だ…。いつでも…帰ってきていい…。' },
  { t: 'say', who: 'MONBAN', text: '……太陽の神殿で…『エクリプス』を…受けることもできる…。太陽と…お前の魂を…つなぐ儀式だ…。\n成功すれば…お前は…Obolo Orderになる…。' },
  { t: 'say', who: 'MONBAN', text: '……エクリプスを受ければ…お前の体から…マナが湧く…。{bati}も…また…魔法が唱えられる…。' }, // {name}の胸のあたりに、小さな泉の絵。数字は出ない
  { t: 'say', who: 'MONBAN', text: '……星には…これからも…ずっと…通える…。' },
  { t: 'say', who: 'MONBAN', text: '……ここには…勝手に流れてくる広告も…『おすすめ』もない…。' },
  { t: 'say', who: 'MONBAN', text: '……灯りは…みんなの88円で…ともしている…。' },
  { t: 'sprite', image: ['', 'kimorin-sun'] },
  // M-R403: the price was first heard on Mars' day (D07-S007) in the great hall — KIMORIN looks back on it
  { t: 'say', who: 'KIMORIN', text: '……88円の話ですね。火星から戻った日に、聞きました。安すぎて、逆に怪しい話です。' },
  { t: 'say', who: 'OBOLON', text: '、、、88円だ。' },
  { t: 'say', who: 'OBOLON', text: '、、、毎月、湧くマナの、代金が、、、月に、88円だ。' },
  { t: 'say', who: 'OBOLON', text: '、、、マナが湧けば、、、{bati}と、また、作れる。' },
  { t: 'say', who: 'KIMORIN', text: '月に88円、と言って、あとから、値上がりしていくのでしょう？' },
  { t: 'say', who: 'OBOLON', text: '、、、値上げは、しない。' },
  { t: 'say', who: 'KIMORIN', text: 'やめたくなったら？　どうせ、やめさせてくれない仕組みでしょう？' },
  { t: 'say', who: 'OBOLON', text: '、、、いつでも、やめられる。やめ方は、支払いの画面に、書いてある。' },
  { t: 'say', who: 'KIMORIN', text: '……Obolo Orderにならなかったら？　{bati}も、ピンポンくんも、消えるのでしょう？' },
  { t: 'say', who: 'OBOLON', text: '、、、消えない。{name}たちは、もう、住人だ。作ったものも、届けたものも、そのままだ。' },
  { t: 'say', who: 'うんちピンポンくん', text: '……ピンポン♪' },
  { t: 'say', who: 'KIMORIN', text: '…………。' },
  { t: 'say', who: 'KIMORIN', text: 'バカバカしい。私は、帰ります。' },
  { t: 'say', who: 'KIMORIN', text: 'そして、母に、言ってやります。' },
  { t: 'say', who: 'KIMORIN', text: 'さようなら。' },
  { t: 'sprite', image: null }, // ローブの裾をひるがえして、門の外へ。扇の尾が、ぴん、と立っている
  { t: 'notice', text: '月額88円（毎月のマナの代金）。値上げはしません。いつでもやめられます。やめ方は、支払いの画面に書いてあります' },
  { t: 'notice', text: 'Obolo Orderになると｜毎月湧くマナで、{bati}と作り続けられます。いつでもやめられて、やめても作ったものは残ります' },
  { t: 'notice', text: 'エクリプスを受けなくても、住人のまま、星に戻って、作ったものを見て、届けて、回せます。マナジェムのマナを使い切ったあと、マナを使う魔法（ムービー・お話・ゲームなど）で作る時は、エクリプスが必要です' },

  // D08-S003 エクリプスを受けるか（地球の神殿）
  { t: 'scene', id: 'D08-S003' },
  { t: 'label', id: 'decide' },
  { t: 'bgm', track: 'earth-decide' },
  // 大広間の天球儀に、旅でめぐった八つの星が、金の線でつながって光る。線の先に、太陽の印（M-R403：切符の裏の星図はなし）
  { t: 'se', sound: 'glint' },
  { t: 'say', who: 'OBOLON', text: '、、、決めるのは、{name}だ。' },
  { t: 'say', who: 'MONBAN', text: '……エクリプスを受けなくても…お前は…住人のままだ…。それも…道だ…。' },
  { t: 'say', who: 'MONBAN', text: '……払えるなら…今から…エクリプスを始める…。太陽へは…俺が送る…。' },
  { t: 'label', id: 'decide-choice' },
  { t: 'choice', key: 'f_d08_decide', options: [{ label: 'エクリプスを受ける', goto: 'pay' }, { label: '今は、住人のままでいる' }] },
  { t: 'set', key: 'f_join', value: 'stay' },
  { t: 'say', who: 'MONBAN', text: '……そうか…。' },

  // D08-S005 住人のままでいる
  { t: 'scene', id: 'D08-S005' },
  { t: 'say', who: 'MONBAN', text: '……いつでも…来い…。気が変わったら…俺に言え…。' },
  { t: 'say', who: 'MONBAN', text: '……{bati}は…消えない…。月で…お前を…待っている…。' },
  // {name}の肩で、{bati}が、うすい光のまま、静かに丸くなる
  { t: 'sprite', image: ['', 'kimorin-sun'] }, // 門のすき間から、白い顔が、ちらりとのぞく
  { t: 'say', who: 'KIMORIN', text: '……では、私も、もう少しだけ、考えます。決して、怖気づいたわけでは、ありません。' },
  { t: 'say', who: 'うんちピンポンくん', text: 'ピンポン♪' },
  { t: 'sprite', image: null },
  { t: 'bgm', track: 'farewell' },
  { t: 'notice', text: '住人のまま、いつでも星に戻れます。作ったもの・届けたもの・マイ〇〇（星ごとの{name}の場所）・金星の番組・声のコロリンは、ずっとそのままです' },
  { t: 'notice', text: 'Obolo Order（会員）には、いつでもなれます。〔設定〕→〔毎月のマナ〕から、または、マナを使う魔法で作ろうとした時に、地球の神殿のMONBANのところへ行けて、エクリプスを受けられます。なると、体からマナが湧き、{bati}とまた作れて、本物のグッズの注文などもできるようになります' },
  // 〔テロップ：最初の旅、おわり〕 once (f_first_trip_end_seen; M-END-S001 shows it only to those without it)
  { t: 'caption', text: '最初の旅、おわり' },
  { t: 'set', key: 'f_first_trip_end_seen', value: 'true' },
  { t: 'notice', text: '住人のまま、どの星にも遊びに行けます' },
  { t: 'action', label: '月のホームへ' },
  { t: 'end' },
  // D08-S003 再開した人（地球の神殿に戻ってきた住人）：「、、、来たか。」→ 星図 → 同じ二択
  { t: 'label', id: 'resume' },
  { t: 'scene', id: 'D08-S003' },
  { t: 'bgm', track: 'earth-decide' },
  { t: 'loop', motion: '28-l' }, // 地球の神殿。光の柱の中に、OBOLON。そばに、MONBAN
  { t: 'say', who: 'OBOLON', text: '、、、来たか。' },
  { t: 'se', sound: 'glint' }, // 天球儀の八つの星が、金の線でつながって光る
  { t: 'goto', id: 'decide' },

  // D08-S003 (pay) → D08-S006 エクリプスを始める（支払いは本人の手で）
  { t: 'label', id: 'pay' },
  { t: 'say', who: 'MONBAN', text: '……分かった…。' },
  { t: 'scene', id: 'D08-S006' },
  { t: 'say', who: 'MONBAN', text: '……この先は…お前の手で…押せ…。' },
  // 〔画面：エクリプスの支払い（最終確認）〕［支払う／戻る］。完了しなかった時の〔画面：支払いは完了していません〕〔もう一度ためす／戻る〕と
  // MONBANの一言は EclipsePay の中（failLine）
  {
    t: 'order',
    cancel: 'back',
    failLine: { t: 'say', who: 'MONBAN', text: '……まだ…終わっていない…。決めたら…また来い…。' },
  },
  { t: 'set', key: 'f_join', value: 'pay' },
  { t: 'set', key: 'f_order', value: 'Obolo Order' },
  { t: 'say', who: 'MONBAN', text: '……よし…分かった…。' },
  { t: 'label', id: 'rocket-early' },
  { t: 'say', who: 'MONBAN', text: '……それでは…エクリプス用の…ロケットに…案内する…。' },
  { t: 'action', label: 'ロケットに乗る' },
  { t: 'still', image: 's/launch-pit' }, // ロケットの扉が、ゆっくり閉まっていく
  { t: 'say', who: 'KIMORIN', text: '待ちなさい。' }, // 外から
  { t: 'sprite', image: 'kimorin-sun' }, // 閉まりかけた扉のすき間に、白い顔がぬっと差しこまれる
  { t: 'say', who: 'KIMORIN', text: 'そのロケットに、私も、乗ります。' },
  // 扉がもう一度開く。KIMORINが、裾を整えて乗りこんでくる
  { t: 'say', who: 'KIMORIN', text: '……私も、決めました。Obolo Orderに、なります。' },
  { t: 'say', who: 'KIMORIN', text: '……母に言ってやりました。『あの結社は、詐欺です』と。' },
  { t: 'say', who: 'KIMORIN', text: 'そうしたら、『88円なら、なっておきなさい』と。' },
  { t: 'say', who: 'KIMORIN', text: 'そして、oboloとは何か。この手で、解き明かしてみせます。' },
  { t: 'say', who: 'KIMORIN', text: 'はははははは！' },
  { t: 'sprite', image: null },
  { t: 'se', sound: 'rocket' }, // 扉が閉まる。ロケットが、太陽へ飛び立つ
  { t: 'goto', id: 'sun' },
  // the payment screen's 「戻る」 → D08-S003
  { t: 'label', id: 'back' },
  { t: 'say', who: 'MONBAN', text: '……戻るか…。' },
  { t: 'goto', id: 'decide' },

  // D08-S007 太陽の中へ（映画の場面）
  { t: 'label', id: 'sun' },
  { t: 'scene', id: 'D08-S007' },
  { t: 'still', image: 's/rocket-sun' }, // 映像：ロケットの丸い窓いっぱいに、白く燃える太陽 → 炎がゆっくりうねる → 光の中へ吸いこまれていく
  { t: 'whiteout' }, // ロケットごと、太陽の中へ、すぽん、と入る
  { t: 'bgm', track: null }, // 音が消える
  { t: 'still', image: 's/sun-inside' }, // 上も下もない、あたたかい白い光の世界。白い柱が輪になって、かすんで立っている
  { t: 'caption', text: '太陽の中に入った' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'ここは……ええ、知っていますとも。太陽の、中です。……たぶん。' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] }, // 光の玉の手前に、光の柱が立ちのぼり、黒い球が浮かぶ
  { t: 'caption', text: 'OBOLONが現れた' },
  { t: 'say', who: 'OBOLON', text: '、、、{name}。1日目、宇宙に行きたいか、\n聞いたな。' },
  { t: 'say', who: 'OBOLON', text: '、、、『{choice1}』と、\n言った。' },
  { t: 'say', who: 'OBOLON', text: '、、、今は、もう、\n答えは、いらないな。' },
  { t: 'say', who: 'OBOLON', text: '、、、{name}は、もう、八つの星を、渡ってきた。' },

  // D08-S009 「わかりやすく、言う。」（映画の場面）
  { t: 'scene', id: 'D08-S009' },
  { t: 'bgm', track: 'sun' },
  { t: 'say', who: 'KIMORIN', text: 'OBOLONさん。そろそろ、教えていただけますか。……Obolo Orderとは、結局、何なのです？' },
  { t: 'say', who: 'OBOLON', text: '、、、わかりやすく、言う。' },
  { t: 'say', who: 'OBOLON', text: '、、、Obolo Orderは、全員、、、DJ、なんだ。' },
  { t: 'say', who: 'KIMORIN', text: '……DJ？　レコードを、きゅっきゅっと回す、あのDJですか？' },
  { t: 'say', who: 'OBOLON', text: '、、、皿を回すだけが、、、DJじゃない。' },
  { t: 'say', who: 'OBOLON', text: '、、、声、言葉、曲、絵、映像、物語、遊び。、、、混ぜて、誰かに、届ける。それが、DJだ。' },
  // 光の玉に、五つの景色が順に映る：コロリンの声が舞う空の輪／アートを抱えて飛ぶ蝶／曲を積んで港を出る船／スタジオの1枠に映るMV／きのう金星の放送ブースの卓で{neo}が自分の曲を回した瞬間
  { t: 'say', who: 'OBOLON', text: '、、、浴びる、だけの側から、、、混ぜて、届ける、側へ。' },
  { t: 'say', who: 'KIMORIN', text: '……作って、混ぜて、届ける。……思えば、毎日、それでしたね。' },
  { t: 'say', who: 'KIMORIN', text: 'では、もう一つ。……そもそも、oboloとは、何なのです？' },
  // 光の玉の奥に、星図のかけらのような細い線が走る。その端で、小さな灯りがいくつか寄り集まって、瞬く。すぐに、ほどけて消える
  { t: 'say', who: 'OBOLON', text: '、、、それは、、、まだ、言わない。' },
  { t: 'say', who: 'OBOLON', text: '、、、星を、めぐっていれば、、、いつか、わかる。' },
  { t: 'say', who: 'KIMORIN', text: '……ずるいですね。' },

  // D08-S011 エクリプス（映画の場面・いちばんの山場）
  { t: 'scene', id: 'D08-S011' },
  { t: 'sprite', image: null },
  { t: 'bgm', track: null },
  { t: 'still', image: 's/eclipse-ring' }, // OBOLONの黒い球が、遠くの光の玉に重なる。光が隠れて、まわりに金色の輪だけが残る
  { t: 'bgm', track: 'eclipse' }, // 音楽が、静かに始まる
  { t: 'se', sound: 'magic' }, // 金色の輪から、光の粒が、雪のように降ってくる。{neo}と{bati}に。となりで、KIMORINとピンポンくんにも
  { t: 'motes', count: 120 },
  { t: 'sprite', image: '@bati' }, // {bati}の透けていた体に、光が流れこむ。輪郭が、くっきりと戻る（先にObolo Orderになった人：いつもの光が、もう一段、明るくなる）
  { t: 'say', who: 'バティ', text: '……からだが、あったかい！' },
  { t: 'sprite', image: null }, // {neo}の胸のあたりに、小さな光の泉が、ぽっと灯る。音楽が、大きくなっていく
  { t: 'still', image: 's/rec3-warm-city', fade: 2 }, // 金色の輪の向こうに、青い地球の夜の側。窓に、一つ、また一つ、暖かい灯りがともる
  { t: 'still', image: 's/rec3-space', fade: 2 }, // 灯りが、ふわりと空へのぼって、星になる
  { t: 'still', image: 's/sun-inside', fade: 2 }, // 金色の輪が、いちばん強く光る
  { t: 'motes', count: 0 },
  { t: 'branch', key: 'f_join_early', cases: { true: 'eclipse-early', early: 'eclipse-early' }, otherwise: 'eclipse-new' },
  { t: 'label', id: 'eclipse-new' },
  { t: 'caption', text: 'Obolo Orderになった' },
  { t: 'goto', id: 'eclipse-both' },
  { t: 'label', id: 'eclipse-early' },
  { t: 'caption', text: 'エクリプスを受けた' },
  { t: 'label', id: 'eclipse-both' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……エクリプス成功だケン！' },
  // こほん
  { t: 'say', who: 'KIMORIN', text: '……失礼。成功です。' },
  { t: 'say', who: 'KIMORIN', text: 'これで、私も、Obolo Order……ということで、よろしいのですね？' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、そうだ。' },
  // {name}のBluenaが光る。惑星のセレクターの八つの星が、いっせいに、金色に光る（M-R403：切符の裏返しはなし）
  { t: 'se', sound: 'sparkle' },
  { t: 'branch', key: 'f_join_early', cases: { true: 'eclipse-done-early', early: 'eclipse-done-early' }, otherwise: 'eclipse-done-new' },
  { t: 'label', id: 'eclipse-done-new' },
  { t: 'say', who: 'OBOLON', text: '、、、これで、どの星でも、、、毎月、また、作れる。' },
  { t: 'goto', id: 'eclipse-done' },
  { t: 'label', id: 'eclipse-done-early' },
  { t: 'say', who: 'OBOLON', text: '、、、これで、儀式も、すんだ。' },
  { t: 'label', id: 'eclipse-done' },
  { t: 'say', who: 'KIMORIN', text: '……では、また、忙しくなりますね。' },
  // M-R407 (client 2026-12-04): at the joining, two things only — what obolo is (a festival of those who made here, not
  // open yet: the answer to day 1's 「oboloとは、、、」 and D08-S009's 「まだ、言わない」), and MIKIE⭐︎DRILL a little. No
  // agent or scout words (the same lines under 18). Those who joined early see it here too
  { t: 'say', who: 'KIMORIN', text: 'OBOLONさん。さっきの、oboloの答えは？' },
  { t: 'say', who: 'OBOLON', text: '、、、oboloは、、、ここで作った者たちが、集まる祭りだ。' },
  { t: 'say', who: 'OBOLON', text: '、、、まだ、開いていない。' },
  { t: 'say', who: 'KIMORIN', text: '……祭り。てっきり、詐欺グループの名前かと。' },
  { t: 'set', key: 'f_obolo_told', value: 'true' },
  // 金色の輪の光の中から、MIKIE⭐︎DRILLが、歩いてくる。丸いサングラスに、金色の輪が映っている
  { t: 'sprite', image: ['mikie', 'kimorin-sun'] },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: '……私は、探してる。作る人を。' },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: '……{name}。また、話す。' },
  // MIKIE⭐︎DRILLが、光の中へ、ふっと消える
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'wait', s: 0.8 },
  { t: 'set', key: 'f_mikie_reveal', value: 'true' },
  { t: 'sprite', image: null },
  { t: 'bgm', track: null, fade: 4 }, // 音楽が、ゆっくり消えていく。白い光の中に、金色の輪だけが残る
  // M-END-S001 どこへでも — （11日目、エクリプスのあと）: every planet is open, in any order (〔最初の旅、おわり〕 there, once)
  ...M_END,
  { t: 'end' },
];
