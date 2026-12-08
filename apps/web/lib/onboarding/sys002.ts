import type { Step } from './script';

/**
 * SYS-S002 「結社で、詳しく話したい」 (M-R202): becoming Obolo Order before day 8. The one way in (M-R274: MONBAN's
 * message at the end of day 3 is gone) — 〔設定〕→〔毎月のマナ〕→〔先にObolo Orderになる〕 — this scene always plays.
 * M-R360: the button goes straight to the Earth temple (no MONBAN calling on Bluena's screen any more). M-R416 (2026-12-08):
 * KIMORIN's one line about the "entry fee", OBOLON's two, one line of price, then the payment screen (now / on day 11).
 * There is no way to pay that skips it.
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
  // M-R416 / M-R420 (story 2026-12-08): ¥88 a month — the long questions (price rises, how to stop, does it all vanish) and
  // KIMORIN walking out are gone; he tries to leave only once, on Mars' day (D07-S007). The same for those who saw it before
  { t: 'say', who: 'KIMORIN', text: '……地球？　さては、超高額入会費の話ですね。' },
  { t: 'set', key: 'f_ej_heard_now', value: 'true' },
  { t: 'say', who: 'OBOLON', text: '、、、そうだ。Obolo Orderになると、毎月、{name}の体から、マナが湧く。{bati}と、ずっと、作れる。' },
  { t: 'say', who: 'OBOLON', text: '、、、儀式は、11日目に、太陽でやる。先に、なっておいても、いい。' },
  { t: 'say', who: 'KIMORIN', text: '私は、全部の星を見てから、決めます。' }, // 腕を組んで、柱にもたれる
  { t: 'bgm', track: 'earth-decide' },
  { t: 'notice', text: 'Obolo Order｜月額88円・いつでもやめられます' },
  {
    t: 'choice',
    key: 'f_join_choice',
    options: [
      { label: 'いま、なる', goto: 'sys-now' },
      { label: '11日目に決める', goto: 'sys-later' },
    ],
  },
  { t: 'label', id: 'sys-now' },
  { t: 'order', cancel: 'sys-back' },
  { t: 'set', key: 'f_join_early_now', value: 'early' },
  // M-R403: paid → f_order (the settings' 〔先にObolo Orderになる〕 is hidden from then on: the member is Obolo Order)
  { t: 'set', key: 'f_order', value: 'Obolo Order' },
  { t: 'caption', text: 'Obolo Orderになった' },
  { t: 'say', who: 'OBOLON', text: '、、、儀式は、11日目だ。それまで、旅を、楽しめ。' },
  { t: 'goto', id: 'sys-out' },
  { t: 'label', id: 'sys-back' },
  { t: 'say', who: 'OBOLON', text: '、、、いつでもいい。' },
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
