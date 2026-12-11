import type { Step } from './script';

/** the flag HALF-S010 keeps (story P06: `f_half_done`) — the rank itself is the server's (users.rank = 'half' at the 8th) */
export const HALF_DONE_FLAG = 'f_half_done';

/**
 * 半月編 HALF-S010 「ハーフムーンになった」 (story P06/c01.md, M-R493 / M-R500; H6): after the eighth 中級 magic, at once (no
 * 88 minutes). The Moon temple: OBOLON (the black sphere in the pillar of light), {bati} and {bati2} by {name}. The
 * spellbook opens by itself on its eight pages' silver lower halves, the moon in the mana gem fills to half, the
 * telop; then the book flips to the back — the golden page of Mars's night, half of its pattern almost letters — and
 * the way on to 上級 (the third egg, red and blue, at the bottom of the water bowl).
 */
export const HALF_S010: Step[] = [
  { t: 'scene', id: 'HALF-S010' },
  { t: 'bgm', track: 'moon' },
  // ワープ。月の神殿。光の柱の中に、黒い球のOBOLON。{name}のそばに、{bati}と{bati2}
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: ['obolon', '@bati'] },
  { t: 'say', who: 'OBOLON', text: '、、、中級の魔法を、、、ぜんぶ、覚えたな。' },
  // スペルブックが、ひとりでに開く。8つのページの下半分に、銀の文字が並んでいる
  { t: 'se', sound: 'sparkle' },
  { t: 'silverbook', open: true },
  { t: 'wait', s: 3 },
  { t: 'silverbook', open: false },
  // {name}のマナジェムの中の月が、ゆっくり満ちて、半分になる
  { t: 'moongem', to: 'half' },
  { t: 'se', sound: 'gem-hum' },
  { t: 'wait', s: 2.6 },
  { t: 'caption', text: 'ハーフムーン（半月）になった' },
  // スペルブックが、いちばん後ろのページまで、ぱらぱらとめくれる。火星の夜に読めなかった、金色のページ。光る模様の、ちょうど
  // 半分だけが、文字になりかけて、ゆらいでいる（M-R500）
  { t: 'golden', open: true, half: true },
  { t: 'wait', s: 1.6 },
  { t: 'say', who: 'バティ2', text: '……あのページ、半分だけ、読めそうだ。' },
  { t: 'say', who: 'OBOLON', text: '、、、満月になれば、、、ぜんぶ、読める。' },
  { t: 'golden', open: false },
  { t: 'say', who: 'OBOLON', text: '、、、月は、半分だ。' },
  { t: 'say', who: 'OBOLON', text: '、、、満ちきった時、、、コスモスへの、道が開く。' },
  { t: 'say', who: 'バティ', text: 'すごいすごい！　{name}、はんぶん！' },
  { t: 'say', who: 'バティ2', text: '……ここまで、早かったね。' },
  { t: 'say', who: 'OBOLON', text: '、、、次は、上級の魔法だ。' },
  { t: 'say', who: 'OBOLON', text: '、、、上級は、、、8時間8分8秒に、一つ。' },
  { t: 'say', who: 'OBOLON', text: '、、、急がなくていい。、、、ゆっくり、満ちていけ。' },
  { t: 'say', who: 'バティ2', text: 'その前に……3つ目のたまごが、待ってるみたいだ。' },
  // 水の器の底で、何かが、赤と青に、かすかに光る（火と水のたまご。上級編へ）
  { t: 'se', sound: 'gem-hum' },
  { t: 'wait', s: 1.4 },
  { t: 'set', key: HALF_DONE_FLAG, value: 'true' },
  { t: 'black', fade: 1.2 },
  { t: 'end' },
];

/**
 * HALF-CLOCK 「次の魔法まで」 (H6): its first time only, after the first magic (voice) is learned — OBOLON tells the
 * 88 minutes and {bati2} the water bowl's clock. The clock itself is components/half/HalfClock (the server's
 * half_next_at); when it reaches 0, {bati2}'s 「次の魔法、覚えられるよ。」 (HALF_READY_LINE) comes as the notice and
 * the glowing card.
 */
export const HALF_CLOCK_FIRST: Step[] = [
  { t: 'scene', id: 'HALF-CLOCK' },
  { t: 'still', image: 's/moon-temple' },
  { t: 'sprite', image: ['obolon', '@bati'] },
  { t: 'say', who: 'OBOLON', text: '、、、次の魔法は、、、88分後だ。' },
  { t: 'say', who: 'バティ2', text: '水盤の時計が0になったら、教えるよ。それまで、好きな星で遊ぼう。' },
  { t: 'end' },
];
