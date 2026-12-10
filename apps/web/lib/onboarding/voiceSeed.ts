import type { Step } from './script';

/**
 * M-R456 / M-R457 (D04-S004 声のたね): the voice seed step — the twelve cards (①〜⑫: cards read aloud, not speakers) and
 * {bati}'s lines in it. Day 3 plays it after the first kororin; day 5 (D06-S006) offers it once more to whoever said
 * 〔あとで〕, 「土星と同じ流れ」 — that step names no cards of its own (components/story/VoiceSeed fills them from here).
 */
export const VOICE_SEED: Extract<Step, { t: 'voiceseed' }> = {
  t: 'voiceseed',
  key: 'f_voice_seed',
  cards: [
    { t: 'say', who: '①', text: '私は、{name}。好きな食べ物は、{food}です。' },
    { t: 'say', who: '②', text: 'ある日、私のもとに、招待状が届きました。' },
    { t: 'say', who: '③', text: 'その招待状をもとに、怪しげな建物に入っていくと、' },
    { t: 'say', who: '④', text: '中には、オボロンという、黒い玉みたいな生き物がいました。' },
    { t: 'say', who: '⑤', text: '宇宙に行かないかと誘われたけど、とっても怪しかったです。' },
    { t: 'say', who: '⑥', text: 'もちろん、詐欺だろうと思っています。' },
    { t: 'say', who: '⑦', text: 'なので、詐欺かどうか確かめるために、私は、宇宙にやってきました。' },
    { t: 'say', who: '⑧', text: 'あいうえお、かきくけこ、さしすせそ。' },
    { t: 'say', who: '⑨', text: '月では、たまごから、相方のバティが生まれました。' },
    { t: 'say', who: '⑩', text: 'バティは、{food}にそっくりで、とってもかわいいです。' },
    { t: 'say', who: '⑪', text: 'そして、はじめて、土星に行きました。' },
    { t: 'say', who: '⑫', text: 'たちつてと、なにぬねの、はひふへほ、まみむめも。' },
  ],
  lines: {
    prep: { t: 'say', who: 'バティ', text: '静かな所で、いつもの声で、画面の文字を、読むだけ！　まちがえても、だいじょうぶ！' },
    noisy: { t: 'say', who: 'バティ', text: 'ちょっと、にぎやかだね。静かな所で、もう一回！' },
    far: { t: 'say', who: 'バティ', text: 'いまの、ちょっと遠かった！　もう一回！' },
    done: { t: 'say', who: 'バティ', text: '{name}の声のたね、できた！' },
  },
};
