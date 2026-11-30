import type { Step } from './script';
import { KIMORIN_STAR_FLAG } from '../story/kimorinStar';
import { moonNight, projection, screenGone } from './workshop';

/**
 * Story days 3–7 on the NEW planet homes (story session M-R330, 2026-11-27; wip/P02/c03.md D04-S005, P03/c02.md
 * D05-S005 / D05-S008b, P03/c04.md D06-S005 / D06-S007b, P04/c01.md D07-S002 / D07-S005b, P04/c01v.md D07V-S003 /
 * D07V-S004). Played only when the planet's switch is on (lib/planetHomes.ts — off by default: then each day plays its
 * steps of before, unchanged). The script's lines word for word (story-sync checks THESE: the script of now is written
 * for the new homes); the 〔画面：…〕 lines are the notices.
 *
 * M-R341 / M-R336 (handoff planets-08): each planet's resident becomes {neo}'s oshi (OSHI_NOTES) and the seven Sushimon
 * board the rocket on day 3 (D3_SUSHIMON) — on both versions of a day (journeyNotes, M-R343); the new homes show the
 * roster of that day (storyCast).
 *
 * What changes against the days of before: the planet is no longer told over a still with a 〔…をタップする〕 button —
 * the 'home' step opens the planet's new home (components/planetTemplate) with the people the script names
 * (lib/planetTemplate/storyCast.ts): first the resident's own place (`host`: touch what came to them, 〔次へ〕), then
 * {neo}'s own place (`neo`: the inviter's — when someone invited — and KIMORIN⭐︎'s works come around; two fingers pinch
 * up to the sky; tapping {neo}'s own place opens it — `until: 'door'` — and the story goes on from inside).
 */

/** a scene's steps of before replaced by its steps for the new homes (a scene = from its 'scene' step to the next one) */
export function withNewHomes(steps: readonly Step[], scenes: Record<string, Step[]>): Step[] {
  const out: Step[] = [];
  let skip = false;
  for (const s of steps) {
    if (s.t === 'scene') {
      const fresh = scenes[s.id];
      skip = !!fresh;
      if (fresh) out.push(...fresh);
    }
    if (!skip) out.push(s);
  }
  return out;
}

// ───────────────────────────── day 3: Saturn (D04-S005) ─────────────────────────────
/** the one line M-R330 changed, and the screen note after it (the 'home' steps themselves show the new home by the switch) */
export const D3_GROOVE_BEFORE = '聞き終わったコロリンは、溝にしまわれるZE。再生ボタンを押せば、溝のコロリンが、針のマイクの前で、全部まとめて歌うZE!!';
export const D3_GROOVE_NOW = '聞き終わったコロリンは、溝にしまわれるZE。再生ボタンを押せば、レコードに降りられて、コロリンが溝を流れてきて、順番に喋ってくれるZE!!';
export const D3_GROOVE_NOTE = 'コロリンは、指でつまんで投げられます。右上の再生ボタンで、レコードに降りて、コロリンの声をまとめて聞けます';
/**
 * D04-S005c's screen note of the home of before: it names 〔▶ 全部流す〕 and the needle's mic. The new Saturn home has
 * neither (its ▶ at the top right drops onto the record and the kororins ride the groove — told by D3_GROOVE_NOTE), so
 * the new-home day leaves this one note out (story session M-R340: shown only where the two controls exist).
 */
export const D3_PLAY_ALL_NOTE = '転がっているコロリンは、前に開いてから降ってきた新しいコロリンです。つつく・はじく・投げると喋って、溝にしまわれます。〔▶ 全部流す〕で、溝のコロリンを、針のマイクの前でまとめて聞けます';
/**
 * The new-home day keeps day 3's morning as staged in day3.ts (D04-S002, client 2026-11-29: the Moon temple's great
 * hall, the three-shot `d3m-three` for OBOLON and KIMORIN's solo `d3m-kimorin-*` for his lines) — only the lines below
 * change, so both versions of the day play the same morning (newHomeScenes.test.ts checks it).
 */
export function day3NewHomes(steps: readonly Step[]): Step[] {
  return steps.flatMap((s): Step[] => {
    if (s.t === 'say' && s.text === D3_GROOVE_BEFORE) return [{ ...s, text: D3_GROOVE_NOW }, { t: 'notice', text: D3_GROOVE_NOTE }];
    if (s.t === 'notice' && s.text === D3_PLAY_ALL_NOTE) return [];
    return [s];
  });
}

// ───────────────────────────── M-R341: the oshi roster ─────────────────────────────
/**
 * 〔画面：〇〇が、{neo}の推しになった｜推しは、どの星でも、{neo}の島に遊びに来ます〕 — the last line of the scene where a
 * planet's resident first appears (the script's place for it). M-R343: shown whether the planet's new home is switched
 * on or not, so it is part of the day itself (journeyNotes) — the days of before and the new-home days both carry it.
 * The script's own text; its decision tag 「（M-R341）」, which the script carries inside five of these notes, is not shown.
 */
export const OSHI_LINE = '推しは、どの星でも、{neo}の島に遊びに来ます';
export const OSHI_NOTES: Record<3 | 4 | 5 | 6 | 7, { scene: string; who: string }> = {
  3: { scene: 'D04-S003', who: 'たこ焼きブラザーとたこ焼きシスター' },
  4: { scene: 'D05-S002', who: '大根カイザー' },
  5: { scene: 'D06-S003', who: 'フリージー' },
  6: { scene: 'D07-S002', who: 'ヒポキン' },
  7: { scene: 'D07V-S003', who: 'ボスG・ロングG・ハットG' },
};
/** {bati}'s line before Bluena's gate to the Moon workshop (M-R349) */
export const TO_WORKSHOP = '工房に行こう！';
export const oshiNote = (who: string): string => `${who}が、{neo}の推しになった｜${OSHI_LINE}`;
/** the note as the last thing of scene `o.scene` (just before the next scene starts) */
export function withOshi(steps: readonly Step[], o: { scene: string; who: string }): Step[] {
  const out: Step[] = [];
  let inScene = false;
  let done = false;
  const note = (): Step[] => [{ t: 'se', sound: 'sparkle' }, { t: 'notice', text: oshiNote(o.who) }];
  for (const s of steps) {
    if (s.t === 'scene') {
      if (inScene && !done) {
        // M-R349: before {bati}'s 「工房に行こう！」 when the scene ends with it (the script's place for the note)
        const n = out.length;
        const go = out[n - 1]?.t === 'say' && (out[n - 1] as { text: string }).text === TO_WORKSHOP ? (out[n - 2]?.t === 'sprite' ? n - 2 : n - 1) : n;
        out.splice(go, 0, ...note());
        done = true;
      }
      inScene = s.id === o.scene && !done;
    }
    out.push(s);
  }
  return out;
}
/**
 * What M-R341 / M-R336 add to a day whichever home the planet has (M-R343): on day 3 the seven Sushimon board the
 * rocket (after 〔ロケットに乗る〕), and on days 3–7 the planet's resident becomes {neo}'s oshi.
 */
export function journeyNotes(day: 3 | 4 | 5 | 6 | 7, steps: readonly Step[]): Step[] {
  const base = day === 3 ? steps.flatMap((s): Step[] => (s.t === 'action' && s.label === D3_BOARD ? [s, ...D3_SUSHIMON] : [s])) : steps;
  const noted = withOshi(base, OSHI_NOTES[day]);
  // M-R351: on Mars, right after ヒポキン's oshi screen, MIKIE⭐︎DRILL's new MV and her own oshi screen
  if (day !== 6) return noted;
  const at = noted.findIndex((s) => s.t === 'notice' && s.text === oshiNote(OSHI_NOTES[6].who));
  return at < 0 ? noted : [...noted.slice(0, at + 1), ...D6_MIKIE_MARS, ...noted.slice(at + 1)];
}

// ───────────────────────────── day 3: the Saturn rocket, the Sushimon join (M-R336 / M-R360, D04-S002) ─────────────────────────────
/** the button the scene follows */
export const D3_BOARD = 'ロケットに乗る';
const SUSHI_ROW = ['sushi-shari', 'sushi-gari', 'sushi-sapon', 'sushi-ebi', 'sushi-uni', 'sushi-ika', 'sushi-kani'];
/**
 * M-R360: 〔豪華映像（曲・約140秒、止め絵のカット）：土星へ向かうロケットの歌。途中で、スシモンの7体が合流する〕 — the
 * Sushimon's introduction and their lines live inside this song (the script no longer writes them). PLACEHOLDER until the
 * song and its cut list exist: the rocket over the stills, the seven Sushimon hopping in beside the window, Saturn
 * coming close. Then: add lib/onboarding/mv/saturn.json to MVS (its `sung` lines are the Sushimon's) and put
 * `{ t: 'mv', id: 'saturn' }` here in place of these steps (components/story/MvPlayer.tsx plays it, 〔スキップ〕 included).
 * The 88 minutes do not count during the film (M-R359): the clock starts at the landing below.
 */
export const D3_SATURN_MV_PLACEHOLDER: Step[] = [
  { t: 'sprite', image: null },
  { t: 'bgm', track: 'space' },
  { t: 'se', sound: 'rocket' }, // ロケットが、月から飛び立つ
  { t: 'still', image: 's/rocket-space' },
  { t: 'wait', s: 1.6 },
  // 途中で、スシモンの7体が合流する
  { t: 'se', sound: 'sparkle' },
  { t: 'sprite', image: SUSHI_ROW.slice(0, 4) },
  { t: 'se', sound: 'boing' },
  { t: 'wait', s: 1.1 },
  { t: 'sprite', image: SUSHI_ROW.slice(4) },
  { t: 'se', sound: 'boing' },
  { t: 'wait', s: 1.1 },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/rocket-saturn' }, // 窓の外に、大きな輪のある星が近づいてくる
  { t: 'se', sound: 'whoosh' },
  { t: 'wait', s: 1.2 },
];
/** the oshi screen after landing (its last line only this first time: the script's 〔画面〕) */
export const D3_SUSHIMON_OSHI = `${oshiNote('スシモンの7体')}｜推しは、プロフィールの〔推し〕で外せます`;
export const D3_SUSHIMON: Step[] = [
  ...D3_SATURN_MV_PLACEHOLDER,
  // ロケットが、土星の大地に降りる。Bluenaの上の青い光の球が、ふっと明るくなる（星への門が開いた。ここから、その日の88分）
  { t: 'se', sound: 'arrive' },
  { t: 'clock', on: true },
  { t: 'se', sound: 'sparkle' },
  // スシモンの7体の紹介と台詞は、豪華映像の曲の中にある。着いたら、推しの画面
  { t: 'sprite', image: SUSHI_ROW.slice(0, 4) },
  { t: 'wait', s: 0.6 },
  { t: 'sprite', image: SUSHI_ROW.slice(4) },
  { t: 'wait', s: 0.6 },
  { t: 'sprite', image: null },
  { t: 'notice', text: D3_SUSHIMON_OSHI },
];

// ───────────────────────────── day 4: Jupiter ─────────────────────────────
export const D4_NEW: Record<string, Step[]> = {
  // D05-S005 蝶の森：大根カイザーの木（その人の場所）。まわりに、ダチと推しの蝶
  'D05-S005': [
    { t: 'scene', id: 'D05-S005' },
    { t: 'bgm', track: 'jupiter-play' },
    { t: 'still', image: 's/jupiter-forest' }, // 見わたすかぎりの大森林。一本一本の木の幹に、小さな扉と名札
    { t: 'caption', text: '木星の、蝶の森' },
    { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
    { t: 'say', who: '大根カイザー', text: '木星は、命が宿る星ダ。' },
    { t: 'say', who: '大根カイザー', text: '木星には、一人に一本、自分の木があるダ。' },
    { t: 'say', who: '大根カイザー', text: 'ダチや、推している人がアートを飛ばすと、蝶になって、自分の木のまわりに、飛んでくるダ。' },
    { t: 'say', who: '大根カイザー', text: '君が見た風景だったり、今日食べたご飯だったり。そんな何気ない日常でも、命を宿し、蝶になって、思い出になっていくのダ。' },
    { t: 'say', who: '大根カイザー', text: '百聞は、一見にしかず、ダ。触ってみるダ。' },
    { t: 'notice', text: '蝶をタップすると、その蝶のアートが大きく見られます' },
    // 新しいホーム：大根カイザーの木。丸いサングラスの蝶（KIMORIN⭐︎、『プリプリ・ボカン』）が舞っている
    { t: 'home', planet: 'jupiter', place: 'host' },
    { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
    // 蝶が一羽、パタパタと目の前を横切る。KIMORINがタップすると、知らない誰かのアート（夕焼けの湖の写真）が、大きく広がる
    { t: 'say', who: 'KIMORIN', text: '……百聞は、一見にしかず。いい言葉ですね。今日から、私の言葉にしましょう。' },
    { t: 'say', who: '大根カイザー', text: '蝶は、88時間、飛んだら、その人の木へ帰っていくダ。' },
    { t: 'sprite', image: '@bati' },
    { t: 'say', who: 'バティ', text: '工房に行こう！' },
  ],
  // D05-S008b {neo}の木とマイアトリエ（M-R352: 工房のスクリーンで）
  'D05-S008b': d4Atelier(true),
};

/**
 * D05-S008b (M-R352): Jupiter on Bluena's screen on the workshop's wall — KIMORIN's butterfly at 大根カイザー's tree, {neo}'s
 * tree, the door into {neo}'s マイアトリエ. `home`: the planet's new home opens for the door (the day on the new homes);
 * without it the stills of before stand in.
 */
export function d4Atelier(home: boolean): Step[] {
  return [
    { t: 'scene', id: 'D05-S008b' },
    { t: 'sprite', image: null },
    ...projection('s/jupiter-forest', 'jupiter-mm'), // スクリーンの中に、木星の森の、大根カイザーの木
    // 大根カイザーの木のまわりに、丸いサングラスの蝶が一羽、パタパタと舞いこんでくる。羽の模様は『プリプリ・ボカン』
    { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
    { t: 'say', who: 'KIMORIN', text: '……おや。私の蝶が、なぜ大根さんの木に？' },
    { t: 'say', who: '大根カイザー', text: '推しているからダ。' },
    { t: 'say', who: 'KIMORIN', text: '……私、また、推されていましたか。' },
    { t: 'say', who: '大根カイザー', text: 'こっちが、{neo}の木ダ。' },
    { t: 'screen', open: true, image: 's/jupiter-daikon' }, // 大根カイザーの木のとなりに、まだ若い一本の木。名札『{neo}』。となりに『KIMORIN』の木
    // ひらり。羅針盤の封印の蝶（招待者）。続いて、丸いサングラスの蝶
    { t: 'say', who: 'KIMORIN', text: '……ダチですから。当然、来ますね。' },
    { t: 'notice', text: '{neo}の木のまわりには、ダチと推しのアートが、蝶になって88時間あつまります' },
    { t: 'say', who: '大根カイザー', text: '森の上から見わたすと、まだ知らない誰かのアートが集まる広場が、いっぱいあるダ。気に入ったら、推すといいダ。次から、{neo}の木にも飛んでくるダ。' },
    { t: 'notice', text: '2本の指でつまむと、空から森を見わたせます。広場に降りると、知らない人のアートを見られます。♡を押すと、その人の蝶が、{neo}の木にも飛んでくるようになります' },
    { t: 'say', who: '大根カイザー', text: 'そして、木の扉を開けてみるダ。' },
    { t: 'notice', text: 'スクリーンの中の{neo}の木の扉をタップする' },
    // 扉が開く。木の中は、木の香りのする、丸いアトリエ。壁に、額が、いくつも並んでいる
    ...(home ? [{ t: 'home', planet: 'jupiter', place: 'neo', until: 'door', sent: true } as Step] : [{ t: 'action', label: '扉をタップする' } as Step]),
    { t: 'sprite', image: ['kaiser1', 'kimorin-sun'] },
    { t: 'say', who: '大根カイザー', text: 'ここが、{neo}のアトリエダ。{neo}の作ったアートは、ここに、ずっと飾られるダ。' },
    { t: 'notice', text: '木星の{neo}の場所は、マイアトリエ。{neo}が飛ばしたアートは、飛ばし先がどれでも、ここに飾られます（〔ダチに飛ばす〕〔マイアトリエに飛ばす〕のアートは、木星のホームには並びません）' },
    // いちばん大きな額に、今、{neo}が月から飛ばしたアートが、もう飾られている（どの飛ばし先でも）
    { t: 'say', who: 'KIMORIN', text: '……悪くないですね。私の次くらいには。' },
    // となりの作業台のスクリーンで、KIMORINも、自分の木の扉を開けている
    { t: 'say', who: 'KIMORIN', text: '……私のアトリエの額は、もっと大きいのが、よろしいかと。' },
    { t: 'say', who: '大根カイザー', text: '同じ大きさダ。' },
    { t: 'notice', text: '木のまわりの蝶はダチと推しのアート（88時間）、木の中のアトリエは{neo}のアート（ずっと）。アトリエの見た目は、あとで月の工房で{bati}と話して変えられます' },
  ];
}

/** D05-S009 木星のスタンプ (M-R352: on the workshop's screen) → the screen goes → the night on the Moon */
export const D4_STAMP: Step[] = [
  { t: 'scene', id: 'D05-S009' },
  { t: 'say', who: '大根カイザー', text: '明日は、水星へ行くダ。' },
  { t: 'se', sound: 'stamp' },
  { t: 'ticket', stamp: 'jupiter' },
  { t: 'caption', text: '切符に、木星のスタンプが押された' },
  ...screenGone('jupiter'),
  ...moonNight(),
];

// ───────────────────────────── day 5: Mercury ─────────────────────────────
export const D5_NEW: Record<string, Step[]> = {
  // D06-S005 音楽の船の海：フリージーの島（その人の場所）。まわりに、ダチと推しの音船
  'D06-S005': [
    { t: 'scene', id: 'D06-S005' },
    { t: 'bgm', track: 'mercury-play' },
    { t: 'still', image: 's/mercury-port' }, // 見わたすかぎりの海に、小さな島が点々。どの島にも、小さな家と桟橋と名札
    { t: 'caption', text: '水星の、音楽の船の海' },
    { t: 'sprite', image: ['freezy', 'kimorin-sun'] },
    { t: 'say', who: 'フリージー', text: '水星には、一人に一つ、自分の島がある。' },
    { t: 'say', who: 'フリージー', text: 'ダチや、推してる人が曲を飛ばすと、音船になって、自分の島のまわりに、やってくる。' },
    { t: 'say', who: 'フリージー', text: '実はな、音に乗っけると、100倍のパワーを持つ。' },
    { t: 'say', who: 'KIMORIN', text: '百倍。根拠は？' },
    { t: 'say', who: 'フリージー', text: '聴けば、わかる。' },
    { t: 'notice', text: '船をタップすると、その船の曲が聴けます（押した時だけ鳴ります）' },
    // 新しいホーム：フリージーの島。帆に『プリプリ・ボカン』の船（KIMORIN⭐︎）
    // 帆に、知らない誰かのジャケット（青い空の写真）の船が一隻、近づいてくる。KIMORINがタップすると、明るくて、軽い曲
    { t: 'home', planet: 'mercury', place: 'host' },
    { t: 'sprite', image: ['freezy', 'kimorin-sun'] },
    { t: 'say', who: 'フリージー', text: '船は、88時間、島のまわりを回ったら、その人の島へ帰っていく。' },
    { t: 'sprite', image: '@bati' },
    { t: 'say', who: 'バティ', text: '工房に行こう！' },
  ],
  // D06-S007b {neo}のマイアイランド（M-R352: 工房のスクリーンで）
  'D06-S007b': d5Island(true),
};

/** D06-S007b (M-R352): Mercury on Bluena's screen on the workshop's wall — KIMORIN's ship, {neo}'s island, マイアイランド */
export function d5Island(home: boolean): Step[] {
  return [
    { t: 'scene', id: 'D06-S007b' },
    { t: 'sprite', image: null },
    ...projection('s/mercury-port', 'mercury'), // スクリーンの中に、水星の海の、フリージーの島
    // 帆に『プリプリ・ボカン』のジャケットの船。KIMORINがスクリーンの船をタップすると、KIMORINの曲（2）。サングラスの下から、涙が一筋
    { t: 'sprite', image: ['freezy', 'kimorin-sun'] },
    { t: 'say', who: 'KIMORIN', text: '……二回目でも、泣けますね。……ところで、なぜ私の船が、冷蔵庫の島に？' },
    { t: 'say', who: 'フリージー', text: '推してるからだ。' },
    { t: 'say', who: 'KIMORIN', text: '……私、どの星でも、推されていますね。' },
    { t: 'say', who: 'フリージー', text: '次は、{neo}の島だ。' },
    { t: 'se', sound: 'whoosh' }, // スクリーンの中で汽笛。海の底から五線の輪。白い砂とヤシの木の、小さな島がせり上がる。浜の立て札に『{neo}』
    { t: 'say', who: 'KIMORIN', text: '……島とは、生えるものだったのですね。' },
    // ぽう、と汽笛。羅針盤の封印の船（招待者）。続いて、帆に『プリプリ・ボカン』の船
    { t: 'say', who: 'KIMORIN', text: '……ダチですから。当然、来ますね。' },
    { t: 'notice', text: '{neo}の島のまわりには、ダチと推しの曲が、音船になって88時間やってきます' },
    { t: 'say', who: 'フリージー', text: '空から見ろ。まだ知らない誰かの曲が流れ着く島が、いくらでもある。気に入ったら推せ。次から、{neo}の島にも来る。' },
    { t: 'notice', text: '2本の指でつまむと、空から海を見わたせます。島に降りると、知らない人の曲を聴けます。♡を押すと、その人の船が、{neo}の島にもやってくるようになります' },
    { t: 'say', who: 'フリージー', text: '家に入ってみろ。' },
    { t: 'notice', text: 'スクリーンの中の、島の小さな家をタップする' },
    ...(home ? [{ t: 'home', planet: 'mercury', place: 'neo', until: 'door', sent: true } as Step] : [{ t: 'action', label: '家をタップする' } as Step]),
    { t: 'sprite', image: ['freezy', 'kimorin-sun'] },
    { t: 'say', who: 'フリージー', text: '{neo}の作った曲は、ここに、レコードになって、ずっと並ぶ。' },
    { t: 'notice', text: '水星の{neo}の場所は、マイアイランド。{neo}が飛ばした曲は、飛ばし先がどれでも、ここに並びます（〔ダチに飛ばす〕〔マイアイランドに飛ばす〕の曲は、水星のホームには並びません）' },
    // 棚のいちばん手前に、今、{neo}が月から飛ばした曲のレコード。ジャケットに、船長の帽子をかぶった小さな{neo}
    { t: 'sprite', image: '@bati' },
    { t: 'say', who: 'バティ', text: 'ボクたちの歌、ちゃんと並んでる！' },
    { t: 'notice', text: '島のまわりの船はダチと推しの曲（88時間）、島の家の棚は{neo}の曲（ずっと）。島の見た目は、あとで月の工房で{bati}と話して変えられます' },
    { t: 'sprite', image: ['freezy', 'kimorin-sun'] },
    { t: 'say', who: 'フリージー', text: '{neo}の日常も、立派な歌になる。また聴かせてくれ。' },
  ];
}

/** D06-S008 水星のスタンプ (M-R352: on the workshop's screen) → the screen goes → the night on the Moon */
export const D5_STAMP: Step[] = [
  { t: 'scene', id: 'D06-S008' },
  { t: 'sprite', image: 'kimorin-sun' },
  { t: 'say', who: 'KIMORIN', text: '{bati}、よく頑張りましたね。' },
  { t: 'se', sound: 'stamp' },
  { t: 'ticket', stamp: 'mercury' },
  { t: 'caption', text: '切符に、水星のスタンプが押された' },
  { t: 'sprite', image: 'kimorin-sun' }, // 切符の次の空いた欄を見て、丸いサングラスを、指でくいっとかけ直す
  { t: 'say', who: 'KIMORIN', text: '明日は、火星。' },
  ...screenGone('mercury'),
  ...moonNight(),
];

// ───────────────────────────── day 6: MIKIE⭐︎DRILL (M-R351) ─────────────────────────────
/**
 * The MV of 『MIKIE⭐︎ドリル（feat. KIMORIN⭐︎）』 played inside the story (components/lap2/MikieDrillMv: the video at
 * MIKIE_DRILL_MV.video once it is made, until then the song over her poster with its lines; 〔スキップ〕 either way).
 */
export const MIKIE_MV_STEP: Step = { t: 'song', id: 'mikie-drill' };
/** her oshi screen (the script's 〔画面：…〕; tapping her on the Mars home plays the MV — lib/planetTemplate/castWorks.ts) */
export const MIKIE_OSHI_NOTE = 'MIKIE⭐︎DRILLも、{neo}の推しになった｜火星のホームで、MIKIE⭐︎DRILLをタップすると、『MIKIE⭐︎ドリル（feat. KIMORIN⭐︎）』が観られます｜ダチになれるのは、Obolo Orderになってから';
/**
 * D07-S001 after OBOLON 「、、、火星へ、遊びに行け。」: at the rocket, 「待ちなさい。」 from behind — MIKIE⭐︎DRILL. She names
 * him KIMORIN⭐︎; the caption sets the flag (from here his name plate, dachi thread and name tags carry the star). OBOLON
 * only narrows his eyes. Both versions of day 6 play it (the scene is the day's own). Pictures: her own stills
 * (design/mikie-art-queue.json, painted 2026-11-30): the rocket, her reveal on the white sand, the wink.
 */
export const D6_MIKIE_MOON: Step[] = [
  // ロケットの前。{bati}とうんちピンポンくんが、先にタラップを駆け上がる。KIMORINが、タラップに足をかける
  { t: 'sprite', image: null },
  { t: 'still', image: 's/d6-mikie-rocket', fade: 0.8 },
  { t: 'se', sound: 'footsteps' },
  { t: 'say', who: '？？？', text: '待ちなさい。', voice: 'MIKIE⭐︎DRILL' }, // 後ろから
  // ふり返る。白い砂の上に、ひとりの女性。黒いボブ、丸いサングラス、ピンクのブラウス。腰に手を当てて仁王立ち。背中で青い地球が後光のように
  { t: 'se', sound: 'glint' },
  { t: 'still', image: 's/d6-mikie-reveal', fade: 0.3 },
  { t: 'say', who: 'KIMORIN', text: 'あれは、、、私の母、ミキエじゃありませんか。' },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: '私はミキエじゃない。MIKIE⭐︎DRILLよ。' },
  { t: 'still', image: 's/d6-mikie-wink', fade: 0.1 }, // サングラスを指でくいっと下げて、ウインク
  { t: 'se', sound: 'sparkle' }, // きらーん
  { t: 'say', who: 'KIMORIN', text: 'いや、どう見ても、母です。なぜ、月に、、、どういう仕組みで、、、' },
  { t: 'still', image: 's/d6-mikie-reveal', fade: 0.2 },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: '仕組みなんて、どうでもいいの。大事なのは、ノリよ。' },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: '私も、そのロケットに乗るわ。' },
  { t: 'se', sound: 'footsteps' }, // 返事を待たずに、MIKIEが、タラップをずんずん上がっていく
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: 'それから、あんた。名前に、星くらい、付けなさい。地味なのよ。' }, // タラップの上から
  { t: 'say', who: 'KIMORIN', text: '……星？' },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: 'KIMORIN⭐︎。ほら、売れそうになった。' },
  { t: 'say', who: 'KIMORIN', text: '……悪くありませんね。今日から、私は、KIMORIN⭐︎です。' },
  { t: 'se', sound: 'sparkle' },
  { t: 'caption', text: 'KIMORINが、KIMORIN⭐︎になった' },
  { t: 'set', key: KIMORIN_STAR_FLAG, value: 'true' },
  // 光の柱の中で、黒い球の白い三日月の目が、MIKIEを見て、ほんの少しだけ細くなる。何も言わない
  { t: 'still', image: 's/moon-temple', fade: 0.6 },
  { t: 'sprite', image: ['obolon'] },
  { t: 'wait', s: 1.6 },
];
/**
 * D07-S002 after ヒポキン's oshi screen (journeyNotes puts it there, on both versions of day 6): her new song is out —
 * everyone watches the MV on the towers' screens (MIKIE_MV_STEP), she moves to Mars and becomes an oshi too.
 */
export const D6_MIKIE_MARS: Step[] = [
  { t: 'sprite', image: ['hipokin', 'kimorin-sun'] },
  { t: 'say', who: 'ヒポキン', text: '……そうだ。今日は、MIKIE⭐︎DRILLの新曲が、公開されたんだ！' },
  // ヒポキンが、メガホンを放り投げて、目を輝かせる。塔の壁の大画面が、いっせいにピンクに光る (s/d6-mars-pink, 2026-11-30)
  { t: 'sprite', image: null },
  { t: 'still', image: 's/d6-mars-pink', fade: 0.4 },
  { t: 'se', sound: 'sparkle' },
  { t: 'sprite', image: ['hipokin', 'mikie'] },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: 'あら、もう出たの。' },
  { t: 'say', who: 'ヒポキン', text: '……え？　ほ、本人！？' },
  // 映像（約108秒・〔スキップ〕あり）：『MIKIE⭐︎ドリル（feat. KIMORIN⭐︎）』のMV。火星の塔の大画面いっぱいに。みんなで見上げる
  { t: 'sprite', image: null },
  { t: 'bgm', track: null, fade: 1 },
  MIKIE_MV_STEP,
  { t: 'bgm', track: 'mars-play' },
  { t: 'sprite', image: ['mikie', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: '……なぜ、私が、出ているのですか。こんなの、撮った覚えが、、、' },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: 'ノリよ。' },
  { t: 'say', who: 'KIMORIN', text: '……でも、ちょっと、かっこいいですね。' },
  // ヒポキンが、大画面に向かって、メガホンで「アンコール！」と叫んでいる
  { t: 'sprite', image: ['hipokin', 'mikie'] },
  { t: 'se', sound: 'crackers' },
  { t: 'wait', s: 1.2 },
  { t: 'sprite', image: ['mikie', 'kimorin-sun'] },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: '火星、いいじゃない。派手で。私、ここに住むわ。' },
  { t: 'say', who: 'KIMORIN', text: '……母さん、本当に、何者なんですか。' },
  { t: 'say', who: 'MIKIE⭐︎DRILL', text: 'MIKIE⭐︎DRILLよ。それ以上でも、それ以下でもないわ。' },
  { t: 'se', sound: 'sparkle' },
  { t: 'notice', text: MIKIE_OSHI_NOTE },
];

// ───────────────────────────── day 6: Mars ─────────────────────────────
/** D07-S002 from 「火星は、映像の星だ。」 on (the flight and the arrival before it stay the day's own steps) */
export const D6_STUDIOS: Step[] = [
  { t: 'say', who: 'ヒポキン', text: '火星は、映像の星だ。' },
  { t: 'say', who: 'ヒポキン', text: '火星には、一人に一つ、自分のスタジオがある。' },
  { t: 'say', who: 'ヒポキン', text: 'ダチや、推してるやつが映像を飛ばすと、そいつがUFOに乗って、自分のスタジオの空へ、飛んでくる。' },
  { t: 'se', sound: 'knock' }, // 指をパチン。ヒポキンのスタジオの空に、小さなUFOが何機も、すいすい飛んでいる
  { t: 'bgm', track: 'mars-play' },
  { t: 'notice', text: 'UFOをタップすると、UFOがBluenaの光で、空にその人の映像を映します' },
  // 新しいホーム：ヒポキンのスタジオ。金色の滑り台のマークのUFO（KIMORIN⭐︎）
  // UFOが一機、すいっと近づく。KIMORINがタップすると、空いっぱいに、知らない誰かの映像（夜の海辺を、自転車で走る一本）
  { t: 'home', planet: 'mars', place: 'host' },
  { t: 'sprite', image: ['hipokin', 'kimorin-sun'] },
  { t: 'say', who: 'ヒポキン', text: 'UFOは、88時間、飛んだら、そいつのスタジオへ帰る。' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '工房に行こう！' },
];
export const D6_NEW: Record<string, Step[]> = {
  // D07-S005b {neo}のマイスタジオ（M-R352: 工房のスクリーンで）
  'D07-S005b': d6Studio(true),
};

/** D07-S005b (M-R352): Mars on Bluena's screen on the workshop's wall — KIMORIN's UFO, {neo}'s studio, マイスタジオ */
export function d6Studio(home: boolean): Step[] {
  return [
    { t: 'scene', id: 'D07-S005b' },
    { t: 'sprite', image: null },
    ...projection('s/mars-screens', 'mars-play'), // スクリーンの中に、火星の町の、ヒポキンのスタジオの空
    // 金色の滑り台のマークのUFO（KIMORIN）。KIMORINがスクリーンのUFOをタップすると、空いっぱいに、金色の滑り台
    { t: 'sprite', image: ['hipokin', 'kimorin-sun'] },
    { t: 'say', who: 'KIMORIN', text: '……空じゅうの、注目の的ですね。……ところで、なぜ私のUFOが、カバのスタジオに？' },
    { t: 'say', who: 'ヒポキン', text: '推してるからだ。' },
    { t: 'say', who: 'KIMORIN', text: '……私、全部の星で、推されていますね。' },
    { t: 'bgm', track: 'mars' },
    { t: 'say', who: 'ヒポキン', text: 'ここが、{neo}のスタジオだ。' },
    { t: 'screen', open: true, image: 's/arr-mars-city' }, // スクリーンの中。ヒポキンのスタジオのとなりに、まだ新しい四角いスタジオ。屋根の名札に『{neo}』
    // ひゅうん。羅針盤の封印のUFO（招待者）。続いて、金色の滑り台のマークのUFO
    { t: 'say', who: 'KIMORIN', text: '……ダチですから。当然、来ますね。' },
    { t: 'notice', text: '{neo}のスタジオの空には、ダチと推しが、映像を連れて、UFOで88時間やってきます' },
    { t: 'say', who: 'ヒポキン', text: '上から見りゃ、まだ知らないやつの映像が集まる地区が、いくつもある。気に入ったら推せ。次から、{neo}の空にも来る。' },
    { t: 'notice', text: '2本の指でつまむと、空から街を見わたせます。地区に降りると、知らない人の映像を見られます。♡を押すと、その人のUFOが、{neo}のスタジオにも来るようになります' },
    { t: 'say', who: 'ヒポキン', text: '中に入れ。' },
    { t: 'notice', text: 'スクリーンの中の{neo}のスタジオの扉をタップする' },
    ...(home ? [{ t: 'home', planet: 'mars', place: 'neo', until: 'door', sent: true } as Step] : [{ t: 'action', label: '扉をタップする' } as Step]),
    { t: 'sprite', image: ['hipokin', 'kimorin-sun'] },
    { t: 'say', who: 'ヒポキン', text: '{neo}の作った映像は、ここに、ずっとある。Bluenaで、映せ。' },
    { t: 'notice', text: '火星の{neo}の場所は、マイスタジオ。{neo}が飛ばした映像は、飛ばし先がどれでも、ここにかかります（〔ダチに飛ばす〕〔マイスタジオに飛ばす〕の映像は、火星のホームには並びません）' },
    // KIMORINがBluenaを光らせる。スクリーンの中の白い壁に、今、{neo}が月から飛ばした一本が、壁いっぱいに映る
    { t: 'say', who: 'ヒポキン', text: '……いい画だ。' },
    { t: 'notice', text: 'スタジオの空のUFOはダチと推しの映像（88時間）、スタジオの中の上映室は{neo}の映像（ずっと）。スタジオの見た目は、あとで月の工房で{bati}と話して変えられます' },
    { t: 'say', who: 'KIMORIN', text: 'ご覧なさい。土星、木星、水星、火星。四つの星に、作って、飛ばしきりました。……飛ばしきったケン!!' },
    { t: 'say', who: 'KIMORIN', text: '……失礼。少々、熱くなりました。' },
    { t: 'se', sound: 'knock' }, // スクリーンの中で、ヒポキンが、指を鳴らす。パチン
    { t: 'say', who: 'ヒポキン', text: '{neo}の毎日も、一本の映画になる。\nまた見せに来い。' },
  ];
}

/** M-R354: OBOLON's talk of Obolo Order was heard (day 6's night); SYS-S002 opens from here */
export const ORDER_TALK_HEARD = 'f_d07_order_talk';
/** M-R354: the Obolo Order talk of day 6's night (D07-S007), in the Moon temple */
export const D6_ORDER_NOTE = 'Obolo Orderになると、毎月、体からマナが湧きます（月額88円）。ならなくても、ダチとの会話・星に遊びに行くこと・作ったものは、ずっとそのままです。決めるのは、旅の終わり（太陽）でも、設定からいつでもでも、かまいません';

/**
 * D07-S007 (M-R352 / M-R354): the stamp and the star map on the workshop's screen, the screen goes, then in the Moon
 * temple the talk of Obolo Order (月に88円) — from here SYS-S002 (joining early from the settings) is open — and the night
 */
export const D6_NIGHT: Step[] = [
  { t: 'scene', id: 'D07-S007' },
  { t: 'bgm', track: 'night' },
  { t: 'caption', text: 'その夜' },
  { t: 'branch', key: 'f_join_early', cases: { true: 'night-early' }, otherwise: 'night-new' },
  { t: 'label', id: 'night-new' },
  // 工房の作業台の上で、{bati}が、スクリーンの中のスタジオの1枠を見上げている。光の体が、少しだけ透けている
  { t: 'sprite', image: ['@bati-weak'] },
  { t: 'wait', s: 2.5 },
  { t: 'goto', id: 'night-stamp' },
  { t: 'label', id: 'night-early' },
  { t: 'sprite', image: ['@bati'] }, // 先にObolo Orderになった人は、透けない
  { t: 'wait', s: 2.5 },
  { t: 'label', id: 'night-stamp' },
  { t: 'sprite', image: null },
  { t: 'se', sound: 'stamp' },
  // 火星の欄に、ぽん、とスタンプ。4つの欄が全部うまる → 5つ目の欄『金星』 → ひとりでに裏返る：星図
  { t: 'ticket', stamp: 'mars', flip: true },
  { t: 'caption', text: '4つの星を、まわった' },
  { t: 'sprite', image: ['hipokin', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: '……金星には、錠が、ありませんね。' },
  { t: 'say', who: 'ヒポキン', text: '次は、金星だ。明日の朝、ロケットに乗れ。' },
  // 切符の星図の火星の印のそばに、小さな金色の幕の絵。錠がかかっている（先にObolo Orderになった人は、錠が外れている）
  { t: 'branch', key: 'f_join_early', cases: { true: 'theater-early' }, otherwise: 'theater-new' },
  { t: 'label', id: 'theater-new' },
  { t: 'notice', text: '火星シアター（Obolo Orderのみ）' },
  { t: 'say', who: 'KIMORIN', text: '……この幕の絵は？' },
  { t: 'say', who: 'ヒポキン', text: '火星シアターだ。町の奥にある。……結社の、昔の話がかかっている。' },
  { t: 'say', who: 'KIMORIN', text: '……その先の三つの星も、そのシアターも、Obolo Orderになってから。ほら、やっぱり、お金です。' },
  { t: 'goto', id: 'night-end' },
  { t: 'label', id: 'theater-early' },
  { t: 'notice', text: '火星シアター' },
  { t: 'say', who: 'KIMORIN', text: '……この幕の絵は？' },
  { t: 'say', who: 'ヒポキン', text: '火星シアターだ。町の奥にある。……結社の、昔の話がかかっている。' },
  { t: 'say', who: 'KIMORIN', text: '……{neo}の幕は、もう錠が外れていますね。私のは、錠つきです。……ほら、やっぱり、お金です。' },
  { t: 'label', id: 'night-end' },
  ...screenGone('mars'),
  // M-R354: 月の神殿。光の柱の中に、黒い球のOBOLON。KIMORINが、マナジェムを、手のひらで転がしている
  { t: 'still', image: 's/moon-temple', fade: 0.8 },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] },
  { t: 'say', who: 'KIMORIN', text: 'OBOLONさん。マナジェムのマナを、全部使い切ったら、どうなるんですか？' },
  { t: 'say', who: 'OBOLON', text: '、、、ダチと話すのも、星に遊びに行くのも、、、マナは、いらない。ずっと、できる。' },
  { t: 'say', who: 'OBOLON', text: 'だが、、、魔法は、使えなくなる。新しく、作れなくなる。' },
  { t: 'say', who: 'KIMORIN', text: 'では、マナを増やすには？' },
  { t: 'say', who: 'OBOLON', text: '、、、Obolo Orderになれば、、、毎月、体から、マナが湧いてくる。' },
  { t: 'say', who: 'OBOLON', text: '、、、月に、88円だ。' },
  { t: 'say', who: 'KIMORIN', text: 'はい、化けの皮が剥がれました。超高額入会費です。' },
  { t: 'say', who: 'KIMORIN', text: 'バカバカしい。私は、地球に帰らせてもらいます。' },
  { t: 'sprite', image: ['obolon', ''] }, // KIMORINが、ローブの裾をひるがえして、神殿の出口へ歩きだす
  { t: 'se', sound: 'footsteps' },
  { t: 'say', who: 'OBOLON', text: '、、、別に、今、決める必要は、ない。' },
  { t: 'say', who: 'OBOLON', text: '明日も、明後日も、、、違う星に行く。全部見てから、決めればいいさ。' },
  { t: 'sprite', image: ['obolon', 'kimorin-sun'] }, // KIMORINが、足を止める
  { t: 'say', who: 'KIMORIN', text: '、、、そうですか。確かに。' },
  { t: 'say', who: 'KIMORIN', text: '全部の星を見てから決めるのも、悪くないですね。' },
  { t: 'notice', text: D6_ORDER_NOTE },
  { t: 'set', key: ORDER_TALK_HEARD, value: 'true' },
  { t: 'sprite', image: null },
  { t: 'still', image: 's/moon-night', fade: 0.8 }, // 月の神殿のベッドで、KIMORIN⭐︎とうんちピンポンくんが、寝息を立てている
  { t: 'sprite', image: ['kimorin-sun', '@bati'] },
  { t: 'wait', s: 1.6 },
  { t: 'sprite', image: null },
  { t: 'caption', text: 'また明日' },
  { t: 'end' },
];

/** D07-S002's steps of before from 「火星は、映像の星だ。……見てみろ。」 to the scene's end are replaced by D6_STUDIOS */
export const D6_STUDIOS_FROM = '火星は、映像の星だ。……見てみろ。';

// ───────────────────────────── day 7: Venus ─────────────────────────────
/** D07V-S003 from 「ここは、ラジオの星だ。」 on (the flight and the arrival before it stay the day's own steps) */
export const D7_BOOTHS: Step[] = [
  { t: 'say', who: 'ボスG', text: 'ここは、ラジオの星だ。' },
  { t: 'say', who: 'ボスG', text: '金星の雲の上には、一人に一つ、自分の放送ブースがある。' },
  { t: 'say', who: 'ボスG', text: 'ダチや、推してるやつが番組を飛ばすと、電波の輪になって、自分のブースのまわりに、漂ってくる。……近づけば、聞こえる。' },
  { t: 'cam', move: 'out' },
  { t: 'notice', text: '電波の輪をタップすると、その番組が聞こえます' },
  // 新しいホーム：ボスGのブース。ひときわ大きな声の番組（KIMORIN⭐︎：すね毛、すね毛、すね毛楽しい！）
  // 電波の輪の一つに近づく。知らない誰かの、眠そうな声のあいさつと、やさしいギターの曲
  { t: 'home', planet: 'venus', place: 'host' },
  { t: 'sprite', image: ['bossg', 'kimorin-sun'] },
  { t: 'say', who: 'ボスG', text: '88時間、漂ったら、電波は、そいつのブースへ帰る。' },
  { t: 'sprite', image: '@bati' },
  { t: 'say', who: 'バティ', text: '工房に行こう！' },
];
export const D7_BOOTHS_FROM = 'ここは、ラジオの星だ。……近づけば、聞こえる。';
/**
 * D07V-S004 (M-R352): Venus on Bluena's screen on the workshop's wall — KIMORIN's show at ボスG's booth, {neo}'s booth and
 * マイブース, the fifth stamp; the screen goes and the night is on the Moon. `home`: the new home opens for the door.
 */
export function d7Booth(home: boolean): Step[] {
  return [
    { t: 'scene', id: 'D07V-S004' },
    { t: 'sprite', image: null },
    ...projection('s/venus-stage', 'venus'), // スクリーンの中に、金星の雲の上の、ボスGのブース
    // ボスGのブースのまわりに、ひときわ大きな声の輪（KIMORIN⭐︎：すね毛、すね毛、すね毛楽しい！）
    { t: 'sprite', image: ['bossg', 'kimorin-sun'] },
    { t: 'say', who: 'KIMORIN', text: '……遠くからでも、聞こえますね。さすが、私です。……ところで、なぜ私の番組が、ゴリラさんのブースに？' },
    { t: 'say', who: 'ボスG', text: '推してるからだ。' },
    { t: 'sprite', image: ['hatg', 'bossg', 'longg'] },
    { t: 'say', who: 'ハットG', text: '推してる。' },
    { t: 'say', who: 'ロングG', text: '推してるわ。' },
    { t: 'sprite', image: ['bossg', 'kimorin-sun'] },
    { t: 'say', who: 'KIMORIN', text: '……私、宇宙じゅうで、推されていますね。' },
    { t: 'say', who: 'ボスG', text: '……音量は、みんな、同じだ。' },
    { t: 'say', who: 'ボスG', text: 'ここが、{neo}のブースだ。' },
    { t: 'bgm', track: 'night' },
    { t: 'screen', open: true, image: 's/venus-night' }, // スクリーンの中。まるいガラスの小さなブース。屋根の名札に『{neo}』。『ON AIR』は消えている
    // ふわり。羅針盤の封印の電波の輪（招待者）。続いて、すね毛の声の輪
    { t: 'sprite', image: ['bossg', 'kimorin-sun'] },
    { t: 'say', who: 'KIMORIN', text: '……ダチですから。当然、来ますね。' },
    { t: 'notice', text: '{neo}のブースのまわりには、ダチと推しの番組が、電波の輪になって88時間漂ってきます' },
    { t: 'say', who: 'ボスG', text: '雲の上には、まだ知らないやつの番組が集まる放送局が、いくつもある。気に入ったら推せ。次から、{neo}のブースにも来る。' },
    { t: 'notice', text: '2本の指でつまむと、空から雲の海を見わたせます。放送局に降りると、知らない人の番組を聴けます。♡を押すと、その人の電波が、{neo}のブースにも漂ってくるようになります' },
    { t: 'say', who: 'ボスG', text: '中に入れ。' },
    { t: 'notice', text: 'スクリーンの中の{neo}のブースの扉をタップする' },
    ...(home ? [{ t: 'home', planet: 'venus', place: 'neo', until: 'door', sent: true } as Step] : [{ t: 'action', label: '扉をタップする' } as Step]),
    { t: 'sprite', image: ['bossg', 'kimorin-sun'] },
    { t: 'say', who: 'ボスG', text: '{neo}の作った番組は、この棚に、ずっと並ぶ。いつでも、聴き返せる。' },
    { t: 'notice', text: '金星の{neo}の場所は、マイブース。{neo}が飛ばした番組は、飛ばし先がどれでも、ここに並びます（〔ダチに飛ばす〕〔マイブースに飛ばす〕の番組は、金星のホームには並びません）' },
    // 棚のいちばん手前に、今、{neo}が月から飛ばした番組のテープが、もう一本、立っている
    { t: 'say', who: 'ボスG', text: '……いい番組だ。' },
    { t: 'notice', text: 'ブースのまわりの電波はダチと推しの番組（88時間）、ブースの中の棚は{neo}の番組（ずっと）。ブースの見た目は、あとで月の工房で{bati}と話して変えられます' },
    { t: 'say', who: 'ボスG', text: '……生で、やりたくなったら、いつでも来い。' },
    { t: 'say', who: 'KIMORIN', text: '生、ですか。……心の準備が、要りますね。' },
    { t: 'notice', text: '生配信は、Obolo Orderになったあと、金星の放送ブースから始められます' },
    { t: 'se', sound: 'stamp' },
    { t: 'ticket', stamp: 'venus' }, // 5つの欄が、全部うまる。切符が、金色に光る
    { t: 'caption', text: '5つの星を、まわった' },
    { t: 'sprite', image: ['bossg', 'kimorin-sun'] },
    // M-R341: the journey goes on — Pluto is tomorrow
    { t: 'say', who: 'ボスG', text: '明日は、冥王星だ。いちばん遠くて、暗い星だ。' },
    { t: 'say', who: 'KIMORIN', text: '……まだ、星めぐりは続くのですね。' },
    { t: 'sprite', image: 'kimorin-sun' },
    { t: 'say', who: 'KIMORIN', text: '……{neo}の曲が、まだ耳に残っています。……すね毛の、次くらいに。' },
    { t: 'set', key: 'f_d07v_done', value: 'true' },
    ...screenGone('venus'),
    ...moonNight(),
  ];
}

/**
 * A scene's steps of before with a stretch replaced: from the 'say' whose text is `from` (that step too) up to the 'say'
 * whose text is `until` (not that step; none: the scene's end) → `fresh`. Used where a scene keeps its flight and
 * arrival and only its planet part is told on the new home.
 */
export function replaceStretch(steps: readonly Step[], scene: string, fresh: Step[], o: { from?: string; until?: string }): Step[] {
  const out: Step[] = [];
  let inScene = false;
  let cut = false;
  for (const s of steps) {
    if (s.t === 'scene') {
      inScene = s.id === scene;
      if (cut) cut = false;
      if (inScene && !o.from) {
        // the whole head of the scene is replaced (`fresh` carries its own 'scene' step)
        out.push(...fresh);
        cut = true;
        continue;
      }
    }
    if (inScene && !cut && o.from && s.t === 'say' && s.text === o.from) {
      out.push(...fresh);
      cut = true;
    }
    if (inScene && cut && o.until && s.t === 'say' && s.text === o.until) cut = false;
    if (!cut) out.push(s);
  }
  return out;
}
