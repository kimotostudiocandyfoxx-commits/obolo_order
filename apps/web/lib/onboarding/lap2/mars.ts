/**
 * 『MIKIE⭐︎ドリル（feat. KIMORIN⭐︎）』 (M-R134): the song played whole over a poster with its lines ({ t: 'song' }).
 * The old second journey's Mars chapter that played it is gone (replaced by the days after joining, lib/onboarding/after.ts).
 */
export const MIKIE_DRILL = {
  src: '/onboarding/mikie-drill.m4a',
  title: 'MIKIE⭐︎ドリル', // M-R401: no 「feat. KIMORIN⭐︎」 (he is not in the MV)
  // the lines as the MV goes (review/L2_火星.md); the scenes of the film are drawn as stills until the MV is made
  lines: [
    { who: 'MIKIE⭐︎', text: 'Ayy! Ayy! Ayy!　MIKIE⭐︎ドリル are you ready?' },
    { who: '二人', text: 'hook! hook! hook!' },
    { who: 'KIMORIN', text: '右腕はフック　船長スタイル／洗濯物ひっかけて　干してスマイル' },
    { who: 'MIKIE⭐︎', text: '左腕はガトリング　調味料ラッシュ／塩！コショウ！醤油！MAYO' },
    { who: '二人', text: 'shot! shot! shot!' },
    { who: 'KIMORIN', text: '右足はドリル　庭をゴリゴリ／穴を開けて　トマトを埋める' },
    { who: 'MIKIE⭐︎', text: 'Oh my god' },
    { who: '二人', text: 'みきえ　みきえ　run run run／YOGAピラティス散髪　go go GO' },
    { who: 'MIKIE⭐︎', text: '間に合った　これがMIKIE⭐︎Style' },
  ],
};

/**
 * The MV of 『MIKIE⭐︎ドリル（feat. KIMORIN⭐︎）』 (script M-R351, client 2026-11-29): what plays when MIKIE⭐︎DRILL is
 * tapped on the Mars home, and in the story (`{ t: 'song', id: 'mikie-drill' }`). The video is not made yet: `video`
 * stays null and the song plays over her poster with its lines (components/lap2/MikieDrillMv). When the MV is made,
 * put its URL here — every place that plays it picks it up.
 */
export const MIKIE_DRILL_MV: { video: string | null; poster: string; src: string; title: string; lines: { who: string; text: string }[] } = {
  video: null,
  poster: '/onboarding/mikie-drill-thumb.webp', // the MV's thumbnail (design/mikie-art-queue.json, 2026-11-30)
  src: MIKIE_DRILL.src,
  title: MIKIE_DRILL.title,
  lines: MIKIE_DRILL.lines,
};
