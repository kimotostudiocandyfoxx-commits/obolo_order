import type { Step } from './script';
import { M_END } from './mend';

/**
 * DAY 11 【地球の神殿 → 黒い玉 → 太陽 → エクリプス → 本部の門】 — script P04/c02.md・c03.md (D08-S002〜S011) and P05m/c01.md
 * (M-END-S001), story a1c383a6 (M-R461〜M-R491). The scene ids keep their D08.
 * The night of the 10th day goes on from M-FAST-S003 (lib/onboarding/fast.ts): no morning on the Moon any more (D08-S001
 * went, M-R461). Blackout → the empty great hall of the Earth temple, {name} and KIMORIN walking in from the far gate
 * (M-R488) → OBOLON 「、、、おかえり。」 → MONBAN: the mana is used up, the Eclipse makes 88 mana well up each month → the
 * mana table (the first numbers of the trip, M-R455) → KIMORIN's 「ふむふむ」, the pin, the cough → 「、、、月に、88円だ。」
 * → the thunder cut-in with the client's track (M-R473) → the collapse, slow lines, the walk-away, the stopped feet, the
 * battle-manga deduction (M-R487) → out humming. D08-S003: become Obolo Order (pay) or stay a resident (D08-S005).
 * D08-S006: the payment by the member's own hand → the rocket field: no rocket, the black sphere is OBOLON's body
 * (M-R466・M-R480・M-R483・M-R486; no OBOLON figure from here on, his lines are voice and words only) → KIMORIN comes
 * running back and rides along. D08-S007: the light tree inside the Sun (no speaker zoom: the two small backs are in the
 * picture, M-R482). D08-S011: the Eclipse at the tree's roots, OBOLON's three lines (M-R465・M-R484) → M-END-S001 at the
 * HQ gate (M-R464). MIKIE⭐︎DRILL and MISAKO⭐︎ are not in the Eclipse any more; no early join (SYS-S002 went, M-R433).
 */
export const DAY11: Step[] = [
  // D08-S002 OBOLONの「おかえり」と、KIMORINの質問
  { t: 'scene', id: 'D08-S002' },
  { t: 'black' },
  { t: 'bgm', track: 'obolon' },
  // ブラックアウト → 地球の神殿の大広間（人のいない絵）。奥の光る門から、{name}とKIMORINが、こちらへ歩いてくる（M-R488）
  { t: 'still', image: 's/earth-hall-empty-1', fade: 1.6, clear: true },
  { t: 'se', sound: 'footsteps' },
  { t: 'sprite', image: ['@me', 'kimorin-sun'], together: true },
  { t: 'caption', text: '地球の神殿に戻った' },
  { t: 'sprite', image: null },
  // 天球儀の大広間。光の柱の中に、黒い球のOBOLON
  { t: 'still', image: 's/bg-earth-o-1', fade: 0.8 },
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、おかえり。' },
  // 黒い煙が湧き、MONBANが現れる。金色の目が、{name}のマナジェムを見る
  { t: 'bgm', track: 'monban' },
  { t: 'se', sound: 'smoke' },
  { t: 'sprite', image: ['monban', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: 'あなたからもらったマナジェムが、もう、使い物になりません。これは一体、どういう仕組みなんですか？' },
  { t: 'say', who: 'MONBAN', text: '……マナを…使い切ったんだ…。' },
  { t: 'say', who: 'MONBAN', text: '……太陽の神殿で…『エクリプス』を受ければ…お前の体から…毎月…88マナが湧く…。Obolo Orderだ…。' },
  { t: 'still', image: 's/bg-earth-k-1', fade: 0.6 },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……ちなみに、魔法は、それぞれ、何マナで、唱えられるんですか？' },
  // 画面：マナの表（1枚。マナを使う魔法だけ・88マナでだいたいこのくらい。M-R455・M-R462・M-R469(4)）
  { t: 'manatable', open: true },
  { t: 'say', who: 'KIMORIN', text: 'ふむふむふむふむ……。' }, // 表を、指でなぞりながら、じっくり読む（M-R485）
  { t: 'manatable', open: false },
  { t: 'say', who: 'KIMORIN', text: 'わかりました！　ぜひ！　Obolo Orderに、なりたいと思います！' },
  // 差し込み絵：ピンとくるKIMORIN（2日目と同じカットイン。白い光がはじけ、効果音：ピン）
  { t: 'spark', image: 's/cutin-kimorin-pin-a-2', sound: 'pin' },
  { t: 'say', who: 'KIMORIN', text: 'は！' },
  // KIMORINが我に返り、こぶしを口に当てて、咳払いをする
  { t: 'sprite', image: null },
  { t: 'still', image: 's/kimorin-cough-calm-1', clear: true },
  { t: 'say', who: 'KIMORIN', text: '……ゴホン、ゴホン！' },
  { t: 'say', who: 'KIMORIN', text: 'なるほど、なるほど。……そういう手口ですか。' },
  { t: 'say', who: 'KIMORIN', text: '88マナで、こんな様々な物が作れる魔法が、唱えられる、ですって？' },
  { t: 'say', who: 'KIMORIN', text: 'さすがに、それは、お金が、かかりますよねー？' },
  { t: 'still', image: 's/bg-earth-o-1', clear: true },
  { t: 'sprite', image: 'obolon' },
  { t: 'say', who: 'OBOLON', text: '、、、月に、88円だ。' },
  // 驚くKIMORINの顔の、すさまじいカットイン（暗い紫に集中線と稲妻）。その瞬間から、依頼主の音源「月額88円を伝えられた時」
  // （M-R473：ここから流れ続ける。声の下で少し下がり、D08-S003 の曲へ移る所で、自然に消える）
  { t: 'sprite', image: null },
  { t: 'bgm', track: null },
  { t: 'track', src: '/story/sound/m-r473-88yen.mp3' },
  { t: 'still', image: 's/cutin-kimorin-thunder-b-2', clear: true },
  { t: 'cam', move: 'shake' },
  { t: 'say', who: 'KIMORIN', text: 'あぁぁああああぁあ!!!' },
  // 膝から崩れ落ち、両手を床について、床を見つめる（セリフなし。2秒ほどの間）
  { t: 'still', image: 's/kimorin-collapse-1', clear: true },
  { t: 'wait', s: 2 },
  // 床を見つめたまま、ゆっくりと（「帰らせていただきます」まで、ずっとこの絵。文字送りも、ふだんよりゆっくり：M-R487）
  { t: 'say', who: 'KIMORIN', text: '……出ました……。', slow: true },
  { t: 'say', who: 'KIMORIN', text: '超高額入会費です、、、。', slow: true },
  { t: 'say', who: 'KIMORIN', text: 'ついに、化けの皮が、剥がれました。', slow: true },
  { t: 'say', who: 'KIMORIN', text: 'やはり、そういう仕組みでしたか、、、。', slow: true },
  { t: 'say', who: 'KIMORIN', text: '私は、この結社の実態を、つかむことが、できました。', slow: true },
  { t: 'say', who: 'KIMORIN', text: '{name}さん、今まで、ありがとうございました。', slow: true },
  { t: 'say', who: 'KIMORIN', text: 'それでは、私は、帰らせていただきます。', slow: true },
  // くるりと背を向けて、門へ歩いて立ち去る背中（セリフなし）
  { t: 'still', image: 's/kimorin-walkaway-noglobe-2', fade: 0.8, clear: true },
  { t: 'se', sound: 'footsteps' },
  { t: 'wait', s: 2.2 },
  // 止まる足のアップ。門の前で、KIMORINの足が、止まる
  { t: 'still', image: 's/kimorin-feet-stop-2', clear: true },
  { t: 'wait', s: 0.8 },
  { t: 'say', who: 'KIMORIN', text: '……いや、待って。' },
  // ここから、バトル漫画風のタッチ。サングラスが少しずり落ちて、名推理をするKIMORIN（OBOLONは声と文字だけ）
  { t: 'still', image: 's/kimorin-detective-2', clear: true },
  { t: 'say', who: 'KIMORIN', text: '88円で、88マナが湧くなら……実質、入会費は、ないということですか？' },
  { t: 'say', who: 'OBOLON', text: '、、、そうだ。いつでも、やめられる。' },
  { t: 'say', who: 'KIMORIN', text: '……それに、コスモスを見つければ、宝が手に入るんですよね。' },
  { t: 'say', who: 'KIMORIN', text: '月88円で、宝が手に入るなら……元は、取れますね。' },
  { t: 'say', who: 'KIMORIN', text: '……私は、一応、母に、確認してきます。' },
  { t: 'still', image: 's/bg-earth-k-1', clear: true },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: 'ふふふ〜ん♪　太陽♪　エクリプス♪' },
  // 鼻歌を歌いながら、ご機嫌に、門の外へ出ていく。扇の尾が、ぴん、と立っている
  { t: 'sprite', image: null },
  { t: 'notice', text: 'Obolo Order｜月額88円・いつでもやめられます' },

  // D08-S003 エクリプスを受けるか（地球の神殿）
  { t: 'scene', id: 'D08-S003' },
  { t: 'label', id: 'decide' },
  // review pass 1: early join is gone (M-R416), but members who joined early before it went are Obolo Order already —
  // they don't decide or pay again: straight on to the black sphere
  { t: 'branch', key: 'f_join_early', cases: { true: 'joined' }, otherwise: 'decide-ask' },
  { t: 'label', id: 'decide-ask' },
  { t: 'track', src: null },
  { t: 'bgm', track: 'earth-decide' },
  { t: 'still', image: 's/bg-earth-o-1', fade: 0.8 },
  // 大広間の天球儀に、旅でめぐった八つの星が、金の線でつながって光る。線の先に、太陽の印
  { t: 'se', sound: 'glint' },
  { t: 'sprite', image: ['obolon', 'monban'] },
  { t: 'say', who: 'OBOLON', text: '、、、{name}は、どうする。' },
  { t: 'say', who: 'OBOLON', text: '、、、このまま、太陽の神殿へ行って、Obolo Orderに、なるか？' },
  { t: 'say', who: 'MONBAN', text: '……ならなくても…お前は…住人のままだ…。それも…道だ…。' },
  { t: 'choice', key: 'f_d08_decide', options: [{ label: 'なる', goto: 'pay' }, { label: 'ならない' }] },
  { t: 'set', key: 'f_join', value: 'stay' },
  { t: 'say', who: 'MONBAN', text: '……そうか…。' },

  // D08-S005 住人のままでいる（OBOLONとMONBANだけ。M-R469(7)）
  { t: 'scene', id: 'D08-S005' },
  { t: 'say', who: 'MONBAN', text: '……いつでも…来い…。気が変わったら…俺に言え…。' },
  // {name}の肩で、{bati}が、静かに丸くなる
  { t: 'sprite', image: null },
  { t: 'bgm', track: 'farewell' },
  { t: 'notice', text: '作ったものは、ずっとそのまま。Obolo Orderには、〔設定〕→〔毎月のマナ〕から、いつでもなれます' },
  // 〔テロップ：最初の旅、おわり〕 once (f_first_trip_end_seen; M-END-S001 shows it only to those without it)
  { t: 'caption', text: '最初の旅、おわり' },
  { t: 'set', key: 'f_first_trip_end_seen', value: 'true' },
  { t: 'notice', text: '住人のまま、どの星にも遊びに行けます' },
  { t: 'action', label: '月のホームへ' },
  { t: 'end' },
  // D08-S003 再開した人（地球の神殿に戻ってきた住人）：「、、、来たか。」→ 天球儀 → 同じ二択
  { t: 'label', id: 'resume' },
  { t: 'scene', id: 'D08-S003' },
  { t: 'bgm', track: 'earth-decide' },
  { t: 'still', image: 's/bg-earth-o-1' },
  { t: 'sprite', image: ['obolon', 'monban'] }, // 地球の神殿。光の柱の中に、OBOLON。そばに、MONBAN
  { t: 'say', who: 'OBOLON', text: '、、、来たか。' },
  { t: 'goto', id: 'decide' },

  // D08-S003 (pay) → D08-S006 エクリプスを始める（支払いは本人の手で）
  { t: 'label', id: 'pay' },
  { t: 'say', who: 'MONBAN', text: '……分かった…。' },
  { t: 'scene', id: 'D08-S006' },
  { t: 'say', who: 'MONBAN', text: '……この先は…お前の手で…押せ…。' },
  // 〔画面：支払いの確認〕［支払う／戻る］。完了しなかった時の〔画面：支払いは完了していません〕〔もう一度ためす／戻る〕と
  // MONBANの一言は EclipsePay の中（failLine）
  {
    t: 'order',
    cancel: 'back',
    failLine: { t: 'say', who: 'MONBAN', text: '……まだ…終わっていない…。決めたら…また来い…。' },
  },
  { t: 'set', key: 'f_join', value: 'pay' },
  { t: 'set', key: 'f_order', value: 'Obolo Order' },
  { t: 'goto', id: 'sphere' },
  { t: 'label', id: 'joined' },
  { t: 'track', src: null },
  { t: 'set', key: 'f_join', value: 'pay' },
  { t: 'label', id: 'sphere' },
  { t: 'sprite', image: null },
  { t: 'say', who: 'OBOLON', text: '、、、よし。ロケット場へ、行こう。' },
  // ロケット場。ロケットは、ない。巨大な黒い玉が、地面から少しだけ浮かんで、静かに止まっている。顔も、目もない。
  // ふちだけが、うっすら白金に光っている（M-R466）。ここから先、OBOLONの姿は出さない：黒い玉が、OBOLONの体（M-R486）
  { t: 'bgm', track: null, fade: 2 },
  { t: 'still', image: 's/sun-black-sphere-1', fade: 1.2, clear: true },
  { t: 'se', sound: 'gem-hum' },
  { t: 'say', who: 'OBOLON', text: '、、、乗れ。' },
  { t: 'action', label: '黒い玉に入る' },
  // {name}が、黒い玉に触れようとした、その時
  { t: 'say', who: 'KIMORIN', text: '待ちなさい！' }, // 遠くから
  // KIMORINが、裾をつまんで走って戻ってくる。足もとで、うんちピンポンくんも、ぴょんぴょん
  { t: 'se', sound: 'footsteps' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '{name}さん。私を置いて、先に太陽に行くなんて、ダメです。' },
  { t: 'say', who: 'KIMORIN', text: '一緒に、行きましょう。' },
  { t: 'say', who: 'KIMORIN', text: '……これ、乗り物、なんですか？' }, // 黒い玉を見上げて（M-R483）
  { t: 'say', who: 'OBOLON', text: '、、、これは、OBOLONだ。' }, // 黒い玉から（声だけ）
  // 二人とピンポンくんが、OBOLONの体の中へ、すうっと吸いこまれる。中は、星の見える、静かな暗がり
  { t: 'sprite', image: null },
  { t: 'se', sound: 'portal' },
  { t: 'still', image: 's/sun-black-sphere-inside-2', fade: 1.6, clear: true },
  { t: 'bgm', track: 'space' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……母に、相談してきました。' },
  { t: 'say', who: 'KIMORIN', text: 'そうしたら、『なっておきなさい』と。' },
  { t: 'say', who: 'KIMORIN', text: '……そういえば、招待状を、私に渡してきたのは、母でした。' },
  // KIMORINも、自分の手で、支払いを済ませてきたらしい。胸のマナジェムが、小さく光る。黒い玉が、音もなく、太陽へ浮かび上がる
  { t: 'sprite', image: null },
  { t: 'goto', id: 'sun' },
  // the payment screen's 「戻る」 → D08-S003
  { t: 'label', id: 'back' },
  { t: 'say', who: 'MONBAN', text: '……戻るか…。' },
  { t: 'goto', id: 'decide' },

  // D08-S007 太陽の中へ（映画の場面。キャラは大きく出さない：光の大樹と、絵の中の小さな2人の背中。OBOLONは声と文字だけ）
  { t: 'label', id: 'sun' },
  { t: 'scene', id: 'D08-S007' },
  // 暗がりの奥に白金の光がにじむ → 光が大きくなる → 黒い玉ごと、まぶしい光の中へ吸いこまれる
  { t: 'whiteout' },
  { t: 'bgm', track: 'obolon' }, // 1日目の地球の神殿で流れていた曲
  { t: 'still', image: 's/sun-gold4-tree-2', fade: 2, clear: true },
  { t: 'caption', text: '太陽の中に入った' },
  { t: 'still', image: 's/sun-gold6-tree-two-1', fade: 1.6 },
  { t: 'say', who: 'KIMORIN', text: '……あれは、なんですか？' }, // 光の大樹を、指差す
  { t: 'say', who: 'OBOLON', text: '、、、あれは、、、宇宙の、すべての歴史、、、みたいなものだ。' },
  { t: 'say', who: 'KIMORIN', text: 'なんと。それは、すごい、、、。ぜひ、持って帰りたいです。' },
  { t: 'say', who: 'OBOLON', text: '、、、その必要は、ない。' },
  { t: 'still', image: 's/sun-gold6-tree-two-2', fade: 1.2 },
  { t: 'say', who: 'KIMORIN', text: 'なんでですか？　私は、その、宇宙のすべての歴史とやらを、知りたいです。' },
  { t: 'say', who: 'OBOLON', text: '、、、最初から、、、つながってるんだ。' },
  { t: 'say', who: 'KIMORIN', text: 'さっきから、全然、意味がわかりません。もっと、わかりやすく、説明してください。' },
  { t: 'say', who: 'OBOLON', text: '、、、説明されて、理解するものじゃない。、、、感じるものだ。' },

  // D08-S011 エクリプス（映画の場面。セリフは OBOLON の三行だけ。一行ごとに映像が変わる）
  { t: 'scene', id: 'D08-S011' },
  { t: 'bgm', track: 'eclipse' },
  // 大樹の根元に、顔のない黒い円が浮かび、いちばん明るい光に重なる → 金色の輪だけが残る（M-R484）
  { t: 'still', image: 's/sun-gold6-eclipse-two-2', fade: 2.4, clear: true },
  { t: 'se', sound: 'magic' },
  { t: 'motes', count: 120 }, // 金色の輪から、光の粒が、雪のように降ってくる
  { t: 'say', who: 'OBOLON', text: '、、、今を、感じる。' },
  { t: 'motes', count: 40 }, // 光の粒が、宙で、止まる
  { t: 'say', who: 'OBOLON', text: '、、、自分を、感じる。' },
  { t: 'se', sound: 'sparkle' }, // {name}の胸に、小さな光の泉が、ぽっと灯る。マナジェムが、いっぱいに光る
  { t: 'say', who: 'OBOLON', text: '、、、宇宙を、感じる。' },
  // 大樹の光の線が、空いっぱいに広がって、八つの星まで、つながる
  { t: 'se', sound: 'chime' },
  { t: 'caption', text: 'Obolo Orderになった' },
  { t: 'motes', count: 0 },
  { t: 'whiteout' }, // 金色の輪の光が、画面いっぱいに、白く広がる
  { t: 'bgm', track: null },
  { t: 'black', fade: 1.2 }, // ブラックアウト。音が、すっと消える
  { t: 'set', key: 'f_eclipse_done', value: 'true' },
  // M-END-S001 本部の門の前で（M-R464）
  ...M_END,
  { t: 'end' },
];
