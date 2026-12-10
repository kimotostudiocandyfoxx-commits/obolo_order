import type { Step } from './script';

// ---------------------------------------------------------------------------------------------------------------
// M-END-S001 どこへでも — the end of day 11, after the Eclipse (lib/onboarding/day11.ts plays it; no 'end' of its own)
// ---------------------------------------------------------------------------------------------------------------
export const M_END: Step[] = [
  { t: 'scene', id: 'M-END-S001' },
  // （11日目、エクリプスのあと）ロケットが、太陽の神殿を離れて、星の海へ出る。窓の外に、八つの星が並ぶ（M-R403：本部の手紙・火星シアターはなし）
  { t: 'bgm', track: 'space' },
  { t: 'se', sound: 'rocket' },
  { t: 'still', image: 's/mend-rocket-planets' }, // 窓の外に、八つの星（client 2026-12-03）
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……さて。次は、どの星から、行きましょうか。' },
  // サングラスを、指で押し上げる
  { t: 'say', who: 'KIMORIN', text: '……私は、まず、天王星の空き棚から。' },
  // {name}のBluenaが光る。正方形のスクリーンに、黒い球。OBOLON
  { t: 'bgm', track: 'obolon' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'OBOLON', text: '、、、{name}。星が、灯ってきたな。' },
  { t: 'say', who: 'OBOLON', text: '、、、灯りが、増えるほど、、、obolo は、近くなる。' },
  // M-R407: no 「oboloとは、、、」 here any more (obolo is told at D08-S011: a festival)
  { t: 'wait', s: 1.2 },
  // スクリーンが、ぷつり、と閉じる
  { t: 'sprite', image: null },
  { t: 'se', sound: 'blip' },
  { t: 'bgm', track: 'ending' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '……祭りが、開く日まで。調査は、続けます。' },
  { t: 'sprite', image: null },
  // 窓の外。土星のコロリン、木星の蝶、水星の船、火星の光の円盤、金星の電波、天王星の店の窓、冥王星の空の灯り、海王星のネオン
  { t: 'still', image: 's/mend-window-works', fade: 1.2 }, // 窓の外の、星ごとの作品の灯り（client 2026-12-03）
  { t: 'motes', count: 60 },
  // 〔テロップ：最初の旅、おわり〕 only for those who did not see it at D08-S005
  { t: 'branch', key: 'f_first_trip_end_seen', cases: { true: 'mend-free' }, otherwise: 'mend-telop' },
  { t: 'label', id: 'mend-telop' },
  { t: 'caption', text: '最初の旅、おわり' },
  { t: 'set', key: 'f_first_trip_end_seen', value: 'true' },
  { t: 'label', id: 'mend-free' },
  { t: 'motes', count: 0 },
  // M-R419 (2026-12-08): the 「1日88分」 is gone with the limit itself
  { t: 'notice', text: 'ここから先は、自由に。どの星でも、{bati}と、また何度でも作れます' },
  { t: 'set', key: 'f_m_end_seen', value: 'true' },
];
