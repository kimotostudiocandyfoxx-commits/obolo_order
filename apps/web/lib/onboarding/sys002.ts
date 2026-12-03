import type { Step } from './script';

/**
 * SYS-S002 「結社で、詳しく話したい」 (M-R202): becoming Obolo Order before day 8. The one way in (M-R274: MONBAN's
 * message at the end of day 3 is gone) — 〔設定〕→〔毎月のマナ〕→〔先にObolo Orderになる〕 — this scene always plays.
 * M-R360: the button goes straight to the Earth temple (no MONBAN calling on Bluena's screen any more): OBOLON's
 * explanation and KIMORIN's suspicion of the "entry fee", then the payment screen (now / on day 8).
 * There is no way to pay that skips it. Someone who saw it before (f_ej_heard) gets the short version.
 * Saved: f_ej_heard = true; f_join_early = early (paid) / later; f_join = pay when paid. Day 8 reads them (story keys
 * f_join_early / f_ej_heard, see lib/onboarding/joinFlags.ts).
 * Labels start with sys- so the scene can be spliced into a day.
 */
export const SYS002: Step[] = [
  { t: 'scene', id: 'SYS-S002' },
  { t: 'motes', count: 40 }, // 景色が光の粒になってほどけ、地球の神殿の天球儀の大広間へ
  { t: 'video', motion: 12 },
  { t: 'bgm', track: 'obolon' },
  { t: 'loop', motion: 13 }, // 光の柱の中に、黒い球のOBOLON。となりに、KIMORINとうんちピンポンくん
  { t: 'motes', count: 0 },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: '……地球？　急に、どうしたのですか。' },
  { t: 'say', who: 'KIMORIN', text: '怪しいですね。' },
  { t: 'set', key: 'f_ej_heard_now', value: 'true' },
  { t: 'branch', key: 'f_ej_heard', cases: { true: 'sys-again' }, otherwise: 'sys-first' },

  { t: 'label', id: 'sys-again' },
  { t: 'say', who: 'OBOLON', text: '、、、話は、前に、したな。決めたか。' },
  { t: 'say', who: 'KIMORIN', text: '……また、その話ですか。今日は帰りません。見張ります。' }, // 腕を組んで、柱にもたれる
  { t: 'goto', id: 'sys-price' },

  { t: 'label', id: 'sys-first' },
  { t: 'set', key: 'f_ej_first_now', value: 'true' }, // KIMORIN walks out: next time he appears, he says so once
  { t: 'cam', move: 'in', focus: '50% 30%' },
  { t: 'say', who: 'OBOLON', text: '、、、{name}。旅の途中で、Obolo Orderに、なりたいのか。' },
  { t: 'say', who: 'OBOLON', text: '、、、Obolo Orderになると、{name}の体から、マナが湧くようになる。毎月、また、作れる。' },
  // {neo}の胸のあたりに、小さな泉の絵。水が湧いては、静かになる。数字は出ない
  { t: 'say', who: 'OBOLON', text: '、、、ここには、勝手に流れてくる広告も、ない。知らない誰かの『おすすめ』も、流れてこない。' },
  { t: 'say', who: 'OBOLON', text: '、、、あるのは、誰かが、自分の言葉で作ったものだけだ。灯りは、みんなの88円で、ともしている。' },
  { t: 'cam', move: 'out' },
  { t: 'bgm', track: 'suspect' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  // M-R274: the price was first heard on Jupiter (D05-S006) — KIMORIN looks back on it
  { t: 'say', who: 'KIMORIN', text: '……88円の話ですね。安すぎて、逆に怪しい話です。' },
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
  { t: 'say', who: 'KIMORIN', text: 'そして、火星の母に、言ってやります。' },
  { t: 'say', who: 'KIMORIN', text: 'さようなら。' },
  { t: 'sprite', image: 'obolon' }, // KIMORINが、ローブの裾をひるがえして、門の外へ。扇の尾が、ぴん、と立っている
  { t: 'bgm', track: 'earth-decide' },

  { t: 'label', id: 'sys-price' },
  { t: 'notice', text: '月額88円（毎月のマナの代金）。値上げはしません。いつでもやめられます。やめ方は、支払いの画面に書いてあります' },
  // no day numbers shown (client 2026-11-28): the 11th day is the Sun (OBOLON's own lines keep their words)
  { t: 'notice', text: 'Obolo Orderにならなくても、太陽に着くまで旅は同じように続きます。旅の途中でマナジェムのマナを使い切ると、新しく作れなくなることがあります' },
  { t: 'say', who: 'OBOLON', text: '、、、決めるのは、{name}だ。11日目まで、待っても、いい。' },
  {
    t: 'choice',
    key: 'f_join_choice',
    options: [
      { label: 'いま、Obolo Orderになる', goto: 'sys-now' },
      { label: '11日目に決める', goto: 'sys-later' },
    ],
  },
  { t: 'label', id: 'sys-now' },
  { t: 'order', cancel: 'sys-back' },
  { t: 'set', key: 'f_join_early_now', value: 'early' },
  // M-R403: paid → f_order (the settings' 〔先にObolo Orderになる〕 is hidden from then on: the member is Obolo Order)
  { t: 'set', key: 'f_order', value: 'Obolo Order' },
  { t: 'caption', text: 'Obolo Orderになった' },
  { t: 'say', who: 'OBOLON', text: '、、、儀式は、11日目に、太陽でやる。招待状も、儀式のあとだ。それまで、旅を、楽しめ。' },
  { t: 'goto', id: 'sys-out' },
  { t: 'label', id: 'sys-back' },
  { t: 'say', who: 'OBOLON', text: '、、、いつでもいい。設定からも、なれる。' },
  { t: 'goto', id: 'sys-out' },
  { t: 'label', id: 'sys-later' },
  { t: 'say', who: 'OBOLON', text: '、、、そうか。11日目に、待っている。' },
  { t: 'label', id: 'sys-out' },
  { t: 'bgm', track: null, fade: 3 },
  { t: 'motes', count: 40 }, // 景色が光の粒になってほどけ、元いた所へ戻る
  { t: 'black' },
];

/**
 * SYS-S002 played on its own (the settings' 〔先にObolo Orderになる〕 and the review page's day=sys002): the same steps,
 * then the end — without it the player stopped on the black screen and never handed back (inside day 3 the day goes on).
 */
export const SYS002_ALONE: Step[] = [...SYS002, { t: 'end' }];
