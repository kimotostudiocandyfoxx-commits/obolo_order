import type { Step } from './script';

// ---------------------------------------------------------------------------------------------------------------
// M-END-S001 本部の門の前で — the end of day 11, after the Eclipse (lib/onboarding/day11.ts plays it; no 'end' of its own).
// M-R464 (story a1c383a6): from the blackout, quietly lighter — the HQ gate under the sunset clouds (day 1's place), {name}
// and KIMORIN side by side; KIMORIN says goodbye and walks off down the sunset road. No rocket window, no works in the
// window, no 「調査は、続けます」. KIMORIN stays plain KIMORIN (M-R471).
// ---------------------------------------------------------------------------------------------------------------
export const M_END: Step[] = [
  { t: 'scene', id: 'M-END-S001' },
  // （ブラックアウトのあと）静かに、明るくなる。夕焼けの雲の下、本部の大きな門。1日目に、はじめて来た場所
  { t: 'bgm', track: 'ending' },
  { t: 'still', image: 's/bg-hqgate-a-1', fade: 2.4, clear: true },
  // 門の前に、{name}とKIMORINが、二人で並んで立っている
  { t: 'sprite', image: ['@me', 'kimorin-sun'], together: true },
  { t: 'wait', s: 1.2 },
  // KIMORINが、門を見上げて、それから、{name}の方を向く
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……スピリチュアルすぎて、よくわかりませんでしたが、なんだか、エモかったですね。エクリプス。' },
  { t: 'say', who: 'KIMORIN', text: '……そして、何より、楽しかったですね。' },
  // KIMORINが、サングラスを、指で押し上げる
  { t: 'sprite', image: ['@me', 'kimorin-sun'], together: true },
  { t: 'say', who: 'KIMORIN', text: 'また、宇宙で、会いましょう。{name}さん。' },
  // KIMORINが、扇の尾をひと振りして、夕焼けの道を歩いていく。門の上の天球儀が、金色に光る
  { t: 'sprite', image: '@me' },
  { t: 'se', sound: 'sparkle' },
  { t: 'motes', count: 40 },
  // 〔テロップ：最初の旅、おわり〕 only for those who did not see it at D08-S005
  { t: 'branch', key: 'f_first_trip_end_seen', cases: { true: 'mend-free' }, otherwise: 'mend-telop' },
  { t: 'label', id: 'mend-telop' },
  { t: 'caption', text: '最初の旅、おわり' },
  { t: 'set', key: 'f_first_trip_end_seen', value: 'true' },
  { t: 'label', id: 'mend-free' },
  { t: 'motes', count: 0 },
  { t: 'sprite', image: null },
  { t: 'notice', text: 'ここから先は、自由に。どの星でも、{bati}と、また何度でも作れます' },
  { t: 'set', key: 'f_m_end_seen', value: 'true' },
];
