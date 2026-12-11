import type { BatiVariantSet } from './batiVariants';

/**
 * 半月編 (story P06, client 2026-12-11): {bati}'s lines in the arc (HALF-S001 the birth of {bati2}, HALF-S010 ハーフムーン)
 * in the other ordinary styles — the rules of batiVariants.ts (the style in about half the sentences at most; ていねいな子
 * writes デス／マス in katakana). H0 writes them as the script is imported; H1 / H6 play them.
 */
const same = (t: string, over: Partial<BatiVariantSet> = {}): BatiVariantSet => ({
  teinei: t,
  kansai: t,
  cool: t,
  mellow: t,
  amae: t,
  gal: t,
  galfuwa: t,
  galane: t,
  galcool: t,
  galkansai: t,
  ...over,
});

export const HALF_VARIANTS: Record<string, BatiVariantSet> = {
  'えっ、えっ！？　ボクの、こうはい！？': same('えっ、えっ！？　{self}の、こうはい！？', {
    cool: 'え……！？　{self}の、こうはい！？',
    kansai: 'えっ、えっ！？　{self}の、こうはいなん！？',
    galkansai: 'えっ、えっ！？　{self}の、こうはいなん！？',
    galcool: 'え……！？　{self}の、こうはい！？',
  }),
  'ボク、{bati}！　せんぱいだよ！　よろしくね！': same('{self}、{bati}！　せんぱいだよ！　よろしくね！', {
    teinei: '{self}、{bati}！　せんぱいデス！　よろしくね！',
    kansai: '{self}、{bati}！　せんぱいやで！　よろしくね！',
    cool: '{self}、{bati}！　せんぱいだ！　よろしくね！',
    gal: '{self}、{bati}！　せんぱいだよ！　よろしくね〜！',
    galkansai: '{self}、{bati}！　せんぱいやで！　よろしくね！',
    galcool: '{self}、{bati}！　せんぱいだ！　よろしくね！',
  }),
  'せんぱい……！　えへへ〜！': same('せんぱい……！　えへへ〜！', {
    cool: 'せんぱい……！　ふふ。',
    galcool: 'せんぱい……！　ふふ。',
  }),
  'すごいすごい！　{name}、はんぶん！': same('すごいすごい！　{name}、はんぶん！', {
    kansai: 'すごいすごい！　{name}、はんぶんや！',
    galkansai: 'すごいすごい！　{name}、はんぶんや！',
    cool: 'すごい！　{name}、はんぶん！',
    galcool: 'すごい！　{name}、はんぶん！',
  }),
};
