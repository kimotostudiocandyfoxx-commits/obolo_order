import { HALF_FEELINGS, HALF_SEED_CARDS, HALF_SEED_COLORS } from '@obolo/shared';
import { say, set } from './days456Kit';
import type { Speaker, Step } from './script';

/**
 * 半月編 H3 / H4 (story P06/c01.md, M-R494 / M-R495 / M-R502, story d1334dca): the 中級 voice (HALF-S002), song
 * (HALF-S004) and radio (HALF-S006). The voice and the song go through the spell card's 〔使う〕〔やめる〕 (no numbers;
 * no mana → the gem, M-R401) and the silver circle, made once and charged as usual (components/half/HalfSound → the
 * server's HalfSoundService); the radio is the member's own mixing (no mana, no circle: the script's note). Learned at the
 * end ('learn': POST /me/half/learned/:n — the server's order and 88-minute clock).
 */
const B2 = 'バティ2' as const;

/**
 * the seeds' read cards as the script writes them (①「…」: a card the member reads, not a speaker) — kept on the seeds
 * step so the sync check compares them word for word; the screen shows shared HALF_SEED_CARDS (the same words, tested)
 */
export const HALF_SEED_CARD_LINES: Step[] = HALF_SEED_COLORS.flatMap((c) => HALF_SEED_CARDS[c].map((text, k) => ({ t: 'say', who: '①②③④'[k] as Speaker, text }) as Step));

/** 〔使う〕〔やめる〕 under the spell card: 〔やめる〕 goes back to `back`, no mana → the gem (the scene waits) */
function useOrStop(key: string, make: string, back: string, prompt?: string): Step[] {
  return [
    { t: 'choice', key, ...(prompt ? { prompt } : {}), options: [{ label: '使う', goto: make, short: `${key}-gem` }, { label: 'やめる', goto: back }] },
    { t: 'label', id: `${key}-gem` },
    { t: 'caption', text: 'マナジェムが光ったら、ここから続けよう' },
    { t: 'end' },
  ];
}

export const HALF_S002: Step[] = [
  { t: 'scene', id: 'HALF-S002' },
  say('OBOLON', '、、、声に、気持ちを、のせる魔法だ。'),
  { t: 'caption', text: '{bati2}が『中級ボイス魔法』を覚えた' },
  { t: 'caption', text: 'スペルブックの『ボイス魔法』のページに、銀の文字' },
  say(B2, 'まずは、{name}の『声のたね』を作ろう。3つある。'),
  say(B2, '赤は、いつもの声。青は、ささやき声。黄色は……変な声。'),
  say(B2, 'どれも、画面の文字を読むだけ。まちがえても、大丈夫。'),
  { t: 'halfsound', what: 'seeds', lines: HALF_SEED_CARD_LINES },
  say(B2, '……3つとも、いいたねだ。'),
  { t: 'caption', text: '声のたねが、3つできた' },
  say(B2, 'たねは、色で呼べるよ。『コロリン赤』って言えば、いつもの声のコロリン。'),
  say(B2, 'たねの声を変えたくなったら、いつでも僕に言って。'),
  say(B2, 'じゃあ、中級の魔法。コロリンに、気持ちをのせよう。'),
  { t: 'label', id: 'h2v-ask' },
  say(B2, '何か一言、しゃべって。'),
  { t: 'choice', key: 'f_half_said', voice: true, options: [{ label: 'おまかせ' }] },
  say(B2, 'どんな気持ちで、言わせる？'),
  { t: 'choice', key: 'f_feeling', options: HALF_FEELINGS.map((f) => ({ label: f.label })) },
  say(B2, 'どの色のたねで？'),
  // the seeds with a recording; a colour with none is grey (no seed at all: record them here first)
  { t: 'halfsound', what: 'seedpick' },
  ...useOrStop('f_half_voice_use', 'h2v-make', 'h2v-ask'),
  { t: 'label', id: 'h2v-make' },
  { t: 'cast', key: 'f_half_voice_cast', magic: 'voice', tone: 'silver' },
  say(B2, '〈スペル〉——ここに、こころを。'),
  { t: 'halfsound', what: 'speak' },
  say(B2, '……いいね。ちゃんと、気持ちが、のってる。'),
  say(B2, '土星に、飛ばそう。'),
  say('OBOLON', '、、、無事に、土星へ、飛んだな。'),
  set('f_half', '1'),
  { t: 'halfmake', what: 'learn', n: 1 },
  { t: 'end' },
];

export const HALF_S004: Step[] = [
  { t: 'scene', id: 'HALF-S004' },
  say('OBOLON', '、、、思った音に、近づける魔法だ。'),
  { t: 'caption', text: '{bati2}が『中級ソング魔法』を覚えた' },
  { t: 'caption', text: 'スペルブックの『ソング魔法』のページに、銀の文字' },
  say(B2, '初級の曲は、思ったのと、ちょっとちがう時があったよね。'),
  say(B2, '中級は、かなり、思った曲に近づける。'),
  say(B2, '{name}が好きな曲、ある？　コンパスで、その曲の雰囲気を読もう。'),
  say(B2, 'コンパスが読むのは、4つだけ。ジャンル、テンポ、楽器、ムード。'),
  say(B2, 'メロディや歌詞、歌っている人の声は、読まない。それは、その曲を作った人の、宝物だから。'),
  { t: 'label', id: 'h4s-ask' },
  say(B2, '好きな曲のリンクを、送って。'),
  // 〔リンクを貼る〕〔Bluenaから選ぶ〕〔おまかせ〕 → the compass spins → the four pink cards (tap one to take it off)
  { t: 'halfsound', what: 'compass' },
  say(B2, '歌詞は、僕が書くね。この前の絵の、行ってみたい場所の歌。'),
  say(B2, '中級は、曲の長さで、使うマナが変わるんだ。'),
  say(B2, 'まずは、20秒の曲を作ろう。'),
  ...useOrStop('f_half_song_use', 'h4s-make', 'h4s-ask', '20秒'),
  { t: 'label', id: 'h4s-make' },
  { t: 'cast', key: 'f_half_song_cast', magic: 'song', tone: 'silver' },
  say(B2, '〈スペル〉——ここに、しらべを。'),
  { t: 'halfsound', what: 'song' },
  { t: 'caption', text: '聴いてみよう' },
  say(B2, '……最高だ。'),
  say(B2, '水星に、飛ばそう。'),
  say('OBOLON', '、、、無事に、水星へ、飛んだな。'),
  set('f_half', '3'),
  { t: 'halfmake', what: 'learn', n: 3 },
  { t: 'end' },
];

export const HALF_S006: Step[] = [
  { t: 'scene', id: 'HALF-S006' },
  say('OBOLON', '、、、曲と、曲を、つなぐ魔法だ。'),
  { t: 'caption', text: '{bati2}が『中級ラジオ魔法』を覚えた' },
  { t: 'caption', text: 'スペルブックの『ラジオ魔法』のページに、銀の文字' },
  say(B2, '最初の旅の曲と、この前の曲。2つを、つないで流そう。'),
  say(B2, '手順は、これだけ。'),
  // the booth: ①録音開始 ②左を再生 ③シンク ④パッド ⑤録音停止 — {bati2}'s guide lines shown with each step
  {
    t: 'halfsound',
    what: 'radio',
    lines: [say(B2, '右上の、録音開始を押して。'), say(B2, '左を、再生。'), say(B2, '終わりが近づいたら……シンクを押して。'), say(B2, 'パッドも、好きな所で。'), say(B2, '最後に、録音停止。')],
  },
  { t: 'caption', text: '聴いてみよう' },
  say(B2, '……つなぎ目、わからないくらいだ。'),
  say(B2, '金星に、飛ばそう。'),
  say('OBOLON', '、、、無事に、金星へ、飛んだな。'),
  set('f_half', '5'),
  { t: 'halfmake', what: 'learn', n: 5 },
  { t: 'end' },
];
