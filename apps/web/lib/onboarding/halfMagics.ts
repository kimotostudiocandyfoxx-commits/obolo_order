import { HALF_PLACE_OMAKASE } from '@obolo/shared';
import { say, set } from './days456Kit';
import type { Step } from './script';

/**
 * 半月編 H2 (story P06/c01.md, M-R494 / M-R502, story d1334dca): the 中級 art (HALF-S003), movie (HALF-S005) and book
 * (HALF-S007). Each making goes through the spell card's 〔使う〕〔やめる〕 (no numbers on the card; no mana left → the
 * gem stretch, M-R401) and the circle (silver for the 中級 part), is made once (no 作り直す) and charged as usual
 * (components/half/HalfMake → the server's HalfMakeService). The magic is learned at the end ('learn': POST
 * /me/half/learned/:n, the server's order and 88-minute clock).
 */
const B2 = 'バティ2' as const;

/** 〔使う〕〔やめる〕 under the spell card: 〔やめる〕 goes back to `back` (said again), no mana → the gem (the scene waits) */
function useOrStop(key: string, make: string, back: string): Step[] {
  return [
    { t: 'choice', key, options: [{ label: '使う', goto: make, short: `${key}-gem` }, { label: 'やめる', goto: back }] },
    { t: 'label', id: `${key}-gem` },
    { t: 'caption', text: 'マナジェムが光ったら、ここから続けよう' },
    { t: 'end' },
  ];
}

export const HALF_S003: Step[] = [
  { t: 'scene', id: 'HALF-S003' },
  say('OBOLON', '、、、見る場所を、選ぶ魔法だ。'),
  { t: 'caption', text: '{bati2}が『中級アート魔法』を覚えた' },
  { t: 'caption', text: 'スペルブックの『アート魔法』のページに、銀の文字' },
  { t: 'label', id: 'h3-ask' },
  say(B2, '{name}。僕と一緒に、行ってみたい場所って、ある？'),
  { t: 'choice', key: 'f_place', voice: true, prompt: `例：${HALF_PLACE_OMAKASE.join('・')}`, options: [{ label: 'おまかせ' }] },
  say(B2, 'いいね。じゃあ、そこに、僕と{name}を描こう。'),
  say(B2, '中級は、カメラの場所が選べるんだ。'),
  say(B2, 'ローアングルは、下から見上げる。強そうに見える。'),
  say(B2, '空撮は、空の上から。場所の広さが伝わる。'),
  say(B2, '引きは、遠くから。景色の中の、僕たち。'),
  { t: 'choice', key: 'f_angle', options: [{ label: 'ローアングル' }, { label: '空撮' }, { label: '引き' }] },
  ...useOrStop('f_half_art_use', 'h3-make', 'h3-ask'),
  { t: 'label', id: 'h3-make' },
  { t: 'cast', key: 'f_half_art_cast', magic: 'art', tone: 'silver' },
  say(B2, '〈スペル〉——ここに、けしきを。'),
  { t: 'halfmake', what: 'art' },
  say(B2, '……ここ、いつか、本当に行こう。'),
  say(B2, '木星に、飛ばそう。'),
  say('OBOLON', '、、、無事に、木星へ、飛んだな。'),
  set('f_half', '2'),
  { t: 'halfmake', what: 'learn', n: 2 },
  { t: 'end' },
];

/**
 * HALF-S005 (M-D001, client 2026-12-11): the usual MV first; then ONE scene — 中級ムービー魔法 really moves a picture
 * (image-to-video) and uses a lot of mana, so the member picks one. That cut is drawn again with 中級アート魔法 (its angle),
 * then moved (about 5 seconds) and put back in the MV in its place. Each making is charged as usual, once (no 作り直す).
 */
export const HALF_S005: Step[] = [
  { t: 'scene', id: 'HALF-S005' },
  say('OBOLON', '、、、止まった絵に、時間を流す魔法だ。'),
  { t: 'caption', text: '{bati2}が『中級ムービー魔法』を覚えた' },
  { t: 'caption', text: 'スペルブックの『ムービー魔法』のページに、銀の文字' },
  { t: 'label', id: 'h5-ask' },
  say(B2, 'この前の曲を、MVにしよう。まずは、いつもの作り方で。'),
  ...useOrStop('f_half_movie_use', 'h5-make', 'h5-ask'),
  { t: 'label', id: 'h5-make' },
  { t: 'cast', key: 'f_half_movie_cast', magic: 'video' },
  { t: 'halfmake', what: 'movie' },
  say(B2, '中級ムービー魔法は、絵を、本当に動かせるんだ。'),
  say(B2, 'でも、マナをたくさん使う。だから、いちばんの場面を、1つだけ選ぼう。'),
  { t: 'halfmake', what: 'cutpick' },
  { t: 'branch', key: 'f_half_cuts_n', cases: { '0': 'h5-keep' }, otherwise: 'h5-angle' },
  { t: 'label', id: 'h5-angle' },
  say(B2, 'まず、その場面を、中級アート魔法で描き直そう。アングルも決めて。'),
  { t: 'halfmake', what: 'cutangle' },
  ...useOrStop('f_half_cuts_use', 'h5-cuts', 'h5-angle'),
  { t: 'label', id: 'h5-cuts' },
  { t: 'cast', key: 'f_half_cuts_cast', magic: 'art', tone: 'silver' },
  say(B2, '〈スペル〉——ここに、しゅんかんを。'),
  { t: 'halfmake', what: 'cuts' },
  { t: 'label', id: 'h5-move' },
  say(B2, 'よし。中級ムービー魔法で、動かそう。'),
  ...useOrStop('f_half_animate_use', 'h5-animate', 'h5-move'),
  { t: 'label', id: 'h5-animate' },
  { t: 'cast', key: 'f_half_animate_cast', magic: 'video', tone: 'silver' },
  say(B2, '〈スペル〉——ここに、時間を。'),
  { t: 'halfmake', what: 'animate' },
  { t: 'caption', text: '再生してみよう' },
  say(B2, '……動いた。ここが、いちばん、いい。'),
  { t: 'label', id: 'h5-keep' },
  say(B2, '火星に、飛ばそう。'),
  say('OBOLON', '、、、無事に、火星へ、飛んだな。'),
  set('f_half', '4'),
  { t: 'halfmake', what: 'learn', n: 4 },
  { t: 'end' },
];

export const HALF_S007: Step[] = [
  { t: 'scene', id: 'HALF-S007' },
  say('OBOLON', '、、、物語を、ふくらませる魔法だ。'),
  { t: 'caption', text: '{bati2}が『中級ブック魔法』を覚えた' },
  { t: 'caption', text: 'スペルブックの『ブック魔法』のページに、銀の文字' },
  say(B2, '火星で作ったMVを、絵本にしよう。絵は、そのまま使えるから、マナはいらない。'),
  { t: 'halfmake', what: 'bookbase' },
  say(B2, 'でも、それだけじゃ、MVと同じだ。前か後ろに、物語を足そう。'),
  { t: 'label', id: 'h7-ask' },
  { t: 'choice', key: 'f_book_side', options: [{ label: '前に足す（その前に、何があった？）' }, { label: '後ろに足す（そのあと、どうなった？）' }] },
  say(B2, 'どんな話？　ちょっとでいい。'),
  { t: 'choice', key: 'f_book_said', voice: true, options: [{ label: 'おまかせ' }] },
  say(B2, '足すページは、漫画にしよう。吹き出しと、効果つきで。'),
  ...useOrStop('f_half_book_use', 'h7-make', 'h7-ask'),
  { t: 'label', id: 'h7-make' },
  { t: 'cast', key: 'f_half_book_cast', magic: 'novel' },
  say(B2, '〈スペル〉——ここに、つづきを。'),
  { t: 'halfmake', what: 'book' },
  say(B2, '中級の絵にしたいページがあったら、言って。なくても、大丈夫。'),
  { t: 'choice', key: 'f_book_more', options: [{ label: 'このまま', goto: 'h7-done' }, { label: '1ページだけ中級にする' }] },
  { t: 'label', id: 'h7-pick' },
  { t: 'halfmake', what: 'bookpick' },
  ...useOrStop('f_half_page_use', 'h7-page', 'h7-pick'),
  { t: 'label', id: 'h7-page' },
  { t: 'cast', key: 'f_half_page_cast', magic: 'novel', tone: 'silver' },
  { t: 'halfmake', what: 'bookpage' },
  { t: 'label', id: 'h7-done' },
  say(B2, '……続きが、読みたくなる本だ。'),
  say(B2, '冥王星に、飛ばそう。'),
  say('OBOLON', '、、、無事に、冥王星へ、飛んだな。'),
  set('f_half', '6'),
  { t: 'halfmake', what: 'learn', n: 6 },
  { t: 'end' },
];
