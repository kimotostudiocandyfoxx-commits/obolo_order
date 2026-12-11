import { z } from 'zod';
import { HOME_PLANETS, type HomePlanet } from './planetHomeConfig';

/**
 * バティに話すだけで何でもできる — phase 1 (client 2026-12-07, docs/bati-assistant/phase0.md): the round {bati} button on
 * every planet. What the member said (heard by the phone's own recogniser, or typed) goes to POST /buddy/assist; Claude
 * picks ONE action from a fixed list (tool use) and this file turns that pick into what the app does. Phase 1 is
 * moving only: go (a planet, its home / sky / your own place / someone's place), back, travel, a profile, help, asking
 * back, or a kind "can't". Nothing here spends money, deletes, makes, or leaves the app.
 *
 * Everything the member sees (Bati's line, the choices) is built here from templates — the model never writes it — so
 * it is quick, cheap and always one of our own words.
 */

export const ASSIST_PLANETS = [...HOME_PLANETS, 'moon'] as const;
export type AssistPlanet = (typeof ASSIST_PLANETS)[number];
export const isAssistPlanet = (v: unknown): v is AssistPlanet => typeof v === 'string' && (ASSIST_PLANETS as readonly string[]).includes(v);

/** the planet's name as Bati says it */
export const PLANET_JA: Record<AssistPlanet, string> = {
  saturn: '土星',
  jupiter: '木星',
  mercury: '水星',
  mars: '火星',
  venus: '金星',
  pluto: '冥王星',
  neptune: '海王星',
  uranus: '天王星',
  moon: '月',
};

/** each planet's own place (the profile room, the 〔マイ〇〇〕 pill) */
export const PLACE_OF: Record<HomePlanet, { mine: string; theirs: string }> = {
  saturn: { mine: 'マイレコード', theirs: 'レコード' },
  jupiter: { mine: 'マイアトリエ', theirs: 'アトリエ' },
  mercury: { mine: 'マイアイランド', theirs: '島' },
  mars: { mine: 'マイシアター', theirs: 'シアター' },
  venus: { mine: 'マイラジオ局', theirs: 'ラジオ局' },
  pluto: { mine: 'マイ図書館', theirs: '図書館' },
  neptune: { mine: 'マイゲームセンター', theirs: 'ゲームセンター' },
  uranus: { mine: 'マイショップ', theirs: 'お店' },
};

export const HELP_TOPICS = ['overview', 'what_bati_can', 'planet', 'oshi', 'dachi_invite', 'mana', 'mana_get', '88h', 'report', 'block', 'goods_buy', 'now_playing', 'home_tour'] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

/** the few words of help Bati says (phase 1: fixed — never the model's own words) */
export function helpText(topic: HelpTopic, o: { planet?: AssistPlanet | null; nowPlaying?: { title: string; maker: string } | null } = {}): string {
  switch (topic) {
    case 'overview':
      return '星をめぐって、みんなの作品を見たり聴いたりできるよ。行きたい場所や会いたい人を、わたしに言ってみて！';
    case 'what_bati_can':
      return '「水星に行きたい」「〇〇の島」「自分のシアター」「戻って」みたいに言えば、そこに連れていくよ。';
    case 'planet': {
      const p = o.planet && o.planet !== 'moon' ? o.planet : null;
      return p ? `ここは${PLANET_JA[p]}。${PLANET_WHAT[p]}の星だよ。` : 'ここは月。作品を作る場所だよ。';
    }
    case 'oshi':
      return '推しは、♡を押した人のこと。推しの作品は、あなたの星にも飛んでくるよ。';
    case 'dachi_invite':
      return 'ダチは、招待でつながった友だち。月の招待カードから増やせるよ。';
    case 'mana':
      return 'マナは、作品を作るときに使う力だよ。';
    case 'mana_get':
      return 'マナは月のマナの画面で増やせるよ。買うかどうかは、あなたが画面で決めてね。';
    case '88h':
      return '作品は88時間、星を旅したら、作った人の部屋に帰るよ。部屋に行けば、いつでも見られるよ。';
    case 'report':
      return '困った作品は、その作品の〔…〕から通報できるよ。';
    case 'block':
      return '会いたくない人は、その人のプロフィールの〔…〕からブロックできるよ。';
    case 'goods_buy':
      return 'グッズは天王星のお店の画面で買えるよ。買うかどうかは、あなたが画面で決めてね。';
    case 'now_playing':
      return o.nowPlaying ? `今のは、${o.nowPlaying.maker}の「${o.nowPlaying.title}」だよ。` : '今は何も流れてないみたい。';
    // client 2026-12-11 (no help buttons — ask Bati): the home's tour (the seat, the vehicle, your place), one by one
    case 'home_tour': {
      const p = o.planet && o.planet !== 'moon' ? o.planet : null;
      return p
        ? `${PLANET_JA[p]}は、${PLANET_WHAT[p]}の星。すわって見る、のりもので遊ぶ、${PLACE_OF[p].mine}。ひとつずつ見せるね！`
        : '月は、作品を作る場所だよ。わからないことは、なんでもわたしに聞いてね！';
    }
  }
}

const PLANET_WHAT: Record<HomePlanet, string> = {
  saturn: '声（コロリン）',
  jupiter: '絵',
  mercury: '曲',
  mars: '映像',
  venus: 'ラジオ',
  pluto: '本',
  neptune: 'ゲーム',
  uranus: 'グッズ',
};

// --- inside a show (client 2026-12-08: バティはショーや旅の最中も右下に) ----------------------------------------------

/**
 * What Bati can do inside a show, a ride or the sky view: the mood (the beat and the look), the time of day (the look),
 * the next / previous work, open the one on screen, more from its maker, the show's sound, and — in the sky — find
 * places. A show says which of these it has (`here.show.can`); anything else is a kind "can't".
 */
export const SHOW_DOS = [
  'mood', 'time', 'next', 'prev', 'open', 'maker', 'volume', 'find', 'gag', 'drama', 'profile', 'bluena', 'members', 'invite', 'voice', 'settings',
  // client 2026-12-10 (バティはチャットでも): send words / a translation / a work / a reaction, the talk's BGM, the keyboard,
  // another talk, and 「やめる」 after Bati asks 「これで送る？」
  'say', 'translate', 'send_work', 'react', 'bgm', 'keyboard', 'open_chat', 'cancel',
] as const;
export type ShowDo = (typeof SHOW_DOS)[number];
export const SHOW_MOODS = ['up', 'chill'] as const;
export type ShowMood = (typeof SHOW_MOODS)[number];
export const TIMES_OF_DAY = ['morning', 'day', 'evening', 'night'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];
export const SHOW_VOLUMES = ['small', 'mid', 'off'] as const;
export type ShowVolume = (typeof SHOW_VOLUMES)[number];
/** a ダチ / group talk's two dials (client 2026-12-08): ギャグ and 演出 — つよめ / ふつう / ひかえめ */
export const CHAT_FX_LEVELS = ['strong', 'normal', 'calm'] as const;
export type ChatFxLevel = (typeof CHAT_FX_LEVELS)[number];

/** client 2026-12-10: the languages Bati turns a line into (「英語にして送って」) */
export const CHAT_LANGS = ['en', 'ko', 'zh', 'es', 'fr', 'de', 'it', 'pt', 'th', 'vi', 'id', 'ja'] as const;
export type ChatLang = (typeof CHAT_LANGS)[number];
export const LANG_JA: Record<ChatLang, string> = { en: '英語', ko: '韓国語', zh: '中国語', es: 'スペイン語', fr: 'フランス語', de: 'ドイツ語', it: 'イタリア語', pt: 'ポルトガル語', th: 'タイ語', vi: 'ベトナム語', id: 'インドネシア語', ja: '日本語' };
const LANG_WORDS: ReadonlyArray<[ChatLang, RegExp]> = [
  ['en', /英語|えいご|イングリッシュ|english/iu],
  ['ko', /韓国語|かんこくご|ハングル|はんぐる/u],
  ['zh', /中国語|ちゅうごくご/u],
  ['es', /スペイン語|すぺいんご/u],
  ['fr', /フランス語|ふらんすご/u],
  ['de', /ドイツ語|どいつご/u],
  ['it', /イタリア語|いたりあご/u],
  ['pt', /ポルトガル語|ぽるとがるご/u],
  ['th', /タイ語|たいご/u],
  ['vi', /ベトナム語|べとなむご/u],
  ['id', /インドネシア語|いんどねしあご/u],
  ['ja', /日本語|にほんご|にっぽんご/u],
];
/** the language a request names (the first one said), else null */
export function langOf(text: string): ChatLang | null {
  let best: { l: ChatLang; at: number } | null = null;
  for (const [l, re] of LANG_WORDS) {
    const m = re.exec(text);
    if (m && (!best || m.index < best.at)) best = { l, at: m.index };
  }
  return best?.l ?? null;
}
/** the kinds of work a member asks to send (「あの曲送っといて」「新しい絵送って」) */
export const CHAT_WORK_KINDS = ['song', 'art', 'mv', 'radio', 'kororin', 'book', 'game'] as const;
export type ChatWorkKind = (typeof CHAT_WORK_KINDS)[number];
export const CHAT_WORK_JA: Record<ChatWorkKind, string> = { song: '曲', art: '絵', mv: '映像', radio: 'ラジオ', kororin: 'つぶやき', book: '本', game: 'ゲーム' };
const WORK_WORDS: ReadonlyArray<[ChatWorkKind, RegExp]> = [
  ['song', /曲|きょく|うた|歌|ソング/u],
  ['mv', /mv|ミュージックビデオ|映像|えいぞう|動画|どうが|ムービー|映画/iu],
  ['art', /絵|イラスト|いらすと|写真|しゃしん/u],
  ['radio', /ラジオ|らじお/u],
  ['kororin', /つぶやき|コロリン|ころりん/u],
  ['book', /本|ほん(?=を|送|おく)|小説/u],
  ['game', /ゲーム|げーむ/u],
];
export function workKindOf(text: string): ChatWorkKind | null {
  return WORK_WORDS.find(([, re]) => re.test(text))?.[0] ?? null;
}
/** the talk's quick reactions (shared talk.ts TALK_REACTIONS) */
export const CHAT_REACTIONS = ['clap', 'lol', 'wow', 'love'] as const;
export type ChatReaction = (typeof CHAT_REACTIONS)[number];
const REACTION_JA: Record<ChatReaction, string> = { clap: '拍手', lol: '爆笑', wow: 'びっくり', love: 'すき' };
/** the talk's BGM moods (the app's own loops, public/planets/beats/ace) */
export const BGM_MOODS = ['chill', 'ageage', 'emo', 'hiphop', 'jparty'] as const;
export type BgmMood = (typeof BGM_MOODS)[number];
export const BGM_MOOD_JA: Record<BgmMood, string> = { chill: 'チル', ageage: 'アゲアゲ', emo: 'エモい', hiphop: 'ヒップホップ', jparty: 'パーティー' };

export type ShowCmd =
  | { do: 'mood'; mood: ShowMood }
  | { do: 'time'; time: TimeOfDay }
  | { do: 'next' }
  | { do: 'prev' }
  | { do: 'open' }
  | { do: 'maker' }
  | { do: 'volume'; level: ShowVolume }
  | { do: 'find'; query: string }
  // a ダチ / group talk (client 2026-12-08: バティにたのむ — the talk keeps no buttons of its own)
  | { do: 'gag'; level: ChatFxLevel }
  | { do: 'drama'; level: ChatFxLevel }
  | { do: 'profile' }
  | { do: 'bluena' }
  | { do: 'members' }
  | { do: 'invite' }
  // client 2026-12-09: the talk's settings sheet (your mini voice, the dials)
  | { do: 'voice' }
  // client 2026-12-09: the app's settings page (your data, deleting the account)
  | { do: 'settings' }
  // client 2026-12-10 (バティはチャットでも). Words go only after 「送る」 is tapped (`ok`): Bati shows them first
  | { do: 'say'; text: string; ok?: boolean }
  /** turn the member's last line (mine), the other's last line (theirs) or the words said (given) into `lang`; the server fills `out` */
  | { do: 'translate'; lang: ChatLang; from: 'mine' | 'theirs' | 'given'; text?: string; send: boolean; out?: string }
  /** your works (and the ones kept in Bluena) of that kind / title, to pick and send */
  | { do: 'send_work'; work?: ChatWorkKind; query?: string }
  | { do: 'react'; reaction: ChatReaction }
  /** the talk's BGM: the app's loop of a mood, a song by its title, or the song just sent here (`recent`) */
  | { do: 'bgm'; on: boolean; mood?: BgmMood; query?: string; recent?: boolean }
  | { do: 'keyboard' }
  | { do: 'open_chat'; person: AssistPerson }
  | { do: 'cancel' };

export const AssistShowIn = z.object({
  kind: z.enum(['watch', 'play', 'sky', 'chat']),
  /** the mode's name as the member sees it (「ダイヤルを回す」) */
  label: z.string().max(40).default(''),
  can: z.array(z.enum(SHOW_DOS)).max(SHOW_DOS.length).default([]),
  /** the sky's place word (図書館 / シアター街 / 大陸 …) */
  place: z.string().max(20).optional(),
  /** a talk: its last lines (yours / the other's) — what 「今言ったの英語にして」「これどういう意味？」 mean; never kept */
  said: z.object({ mine: z.string().max(300).optional(), theirs: z.string().max(300).optional() }).optional(),
});
export type AssistShowIn = z.infer<typeof AssistShowIn>;

const SHOW_RULES: ReadonlyArray<[RegExp, (m: RegExpExecArray) => ShowCmd]> = [
  // a ダチ / group talk's own (only a talk has these; a show skips them)
  [/ふざけないで|まじめに|真面目に|ギャグ(を)?(ひかえ|控え|少な|なし|へら|減ら|おさえ|抑え)/u, () => ({ do: 'gag', level: 'calm' })],
  [/もっとふざけ|ふざけて|おもしろく|面白く|ボケて|ギャグ(を)?(つよ|強|多|ふや|増や)/u, () => ({ do: 'gag', level: 'strong' })],
  [/ギャグ(を)?(ふつう|普通|もとに|元に|戻)/u, () => ({ do: 'gag', level: 'normal' })],
  [/演出(を)?(ひかえ|控え|少な|なし|へら|減ら|おさえ|抑え|おとなしく)|しっとり|落ち着いた演出|静かにして/u, () => ({ do: 'drama', level: 'calm' })],
  [/演出(を)?(つよ|強|派手|はで|多|ふや|増や)|派手に|はでに|ドラマチック/u, () => ({ do: 'drama', level: 'strong' })],
  [/演出(を)?(ふつう|普通|もとに|元に|戻)/u, () => ({ do: 'drama', level: 'normal' })],
  [/プロフィール|ぷろふぃーる|(この人|このひと|相手|あいて)(の|を)?(こと|詳しく|くわしく)/u, () => ({ do: 'profile' })],
  [/ブルーナ|ぶるーな|作品を(送|おく)|さくひんをおく/u, () => ({ do: 'bluena' })],
  [/招待|しょうたい|(ダチ|だち|友だち|友達)を(誘|さそ|追加|ついか|入れ|いれ)/u, () => ({ do: 'invite' })],
  [/メンバー|めんばー|(だれ|誰)が(いる|いた)/u, () => ({ do: 'members' })],
  [/ミニ声|みにごえ|(自分|じぶん)の声(を)?(かえ|変え|えら|選)|声の(高さ|どうぶつ|動物)/u, () => ({ do: 'voice' })],
  // the app's settings page — after the talk's own (「ミニ声の設定」 is the talk's sheet)
  [/(アプリ|あぷり)?の?(設定|せってい)(を)?(ひら|開|見|み)|^(設定|せってい)$|データ(を)?(うけと|受け取|ダウンロード|だうんろーど)|アカウント(を)?(けし|消し|けす|消す|削除|さくじょ)|退会|たいかい/u, () => ({ do: 'settings' })],
  // the sound first (「音あげて」 is the sound, not the mood)
  [/(音|おと|音量|ボリューム).*(消して|けして|オフ|なし|止めて|とめて)|ミュート|消音/u, () => ({ do: 'volume', level: 'off' })],
  [/(音|おと|音量|ボリューム).*(小さく|ちいさく|下げ|さげ|しずか|静か|控えめ)|うるさい/u, () => ({ do: 'volume', level: 'small' })],
  [/(音|おと|音量|ボリューム).*(大きく|おおきく|上げ|あげ|戻して|もどして|ふつう|普通)/u, () => ({ do: 'volume', level: 'mid' })],
  [/(夜|よる|ナイト)(に|っぽく|がいい|モード|にして|に変え|にかえ)|夜景/u, () => ({ do: 'time', time: 'night' })],
  [/(夕方|ゆうがた|夕焼け|ゆうやけ|夕暮れ)/u, () => ({ do: 'time', time: 'evening' })],
  [/(朝|あさ)(に|っぽく|がいい|にして|に変え)|朝日|あさひ/u, () => ({ do: 'time', time: 'morning' })],
  [/(昼|ひる|お昼|おひる)(に|っぽく|がいい|にして|に変え)|明るく|あかるく/u, () => ({ do: 'time', time: 'day' })],
  [/(チル|ちる|落ち着|おちつ|ゆったり|まったり|しっとり|リラックス|癒|いやし|のんびり)/u, () => ({ do: 'mood', mood: 'chill' })],
  [/(アゲ|あげて|上げて|盛り上|もりあ|テンション|ノリノリ|のりのり|はげしく|激しく|アップテンポ|元気な|にぎやか)/u, () => ({ do: 'mood', mood: 'up' })],
  [/(この人|このひと|作った人|つくったひと|作者).*(ほか|他|別|もっと|ぜんぶ|全部)/u, () => ({ do: 'maker' })],
  [/(前の人|まえのひと|前の作品|ひとつ前|一つ前|まえにもどして|前に戻して)/u, () => ({ do: 'prev' })],
  [/^(次|つぎ|スキップ|すきっぷ|飛ばして|とばして|ネクスト)(へ|に)?(いこう|行こう|いって|行って|お願い|おねがい|して|で)?$|次の(人|ひと|作品|曲|本|ゲーム|番組|グッズ)|つぎのひと/u, () => ({ do: 'next' })],
  [/(この作品|これ|今の|いまの).*(もっと|ぜんぶ|全部|じっくり|最後まで|ちゃんと|見たい|みたい|聴きたい|ききたい|読みたい|よみたい|遊びたい|あそびたい|開いて|ひらいて)|^(開いて|ひらいて|見る|みる|読む|よむ|遊ぶ|あそぶ|聴く|きく)$/u, () => ({ do: 'open' })],
];

/** client 2026-12-09: 「設定」「データをうけとる」「アカウントを消して」 — the app's settings page, from any talk with {bati} */
export function isSettingsAsk(text: string): boolean {
  const t = text.normalize('NFKC').trim().replace(/[\s、。！!？?]/g, '');
  if (/ミニ声|みにごえ|声の|こえの/u.test(t)) return false;
  return /(アプリ|あぷり)?の?(設定|せってい)(を)?(ひら|開|見|み)|^(設定|せってい)$|データ(を)?(うけと|受け取|ダウンロード|だうんろーど)|アカウント(を)?(けし|消し|けす|消す|削除|さくじょ)|退会|たいかい/u.test(t);
}

const SEND_VERB = /(送|おく)(って|っといて|っておいて|りたい|ってほしい|る)|伝えて|つたえて|返して|かえして|言っといて|いっといて/u;
const QUOTED = /[「『"](.+?)[」』"]/u;
const SAID_TAIL = /って(送|おく|伝|つた|返|かえ|言っ|いっ)/u;

/**
 * client 2026-12-10 (バティはチャットでも): a talk's plain requests — 「〇〇って送って」, 「今の英語にして送って」, 「あの曲送っといて」,
 * 「拍手送って」, 「BGM流して」, 「キーボードにして」, 「やめる」 — as commands, else null. `t` is flattened (no spaces or
 * marks), `raw` keeps the 「」 of words said.
 */
export function chatRuleCmd(t: string, raw: string): ShowCmd | null {
  if (/^(やっぱり?)?(やめて|やめる|やめとく|いいや|キャンセル|なし|送らない|おくらない)$/u.test(t)) return { do: 'cancel' };
  if (/(キーボード|きーぼーど)|文字で(打|う|書|か|送|おく|入力)|(タイプ|入力)(したい|する)/u.test(t)) return { do: 'keyboard' };
  // the BGM before the sound (「音楽止めて」 is the BGM, not muting the talk)
  const bgmWord = /(bgm|ビージーエム|びーじーえむ|バックミュージック|ばっくみゅーじっく|バックグラウンドミュージック|音楽|おんがく|ミュージック|みゅーじっく)/iu;
  const songPlay = /(曲|きょく|うた|歌)(を)?(流|なが|かけ|再生|さいせい|止|とめ|消|けし)/u;
  if (bgmWord.test(t) || songPlay.test(t) || (QUOTED.test(raw) && /(流して|ながして|かけて|再生して)$/u.test(t))) {
    const play = /(流|なが|かけ|つけ|再生|さいせい|オン|on|ほしい|欲しい|聴きたい|ききたい)/iu.test(t);
    if (!play && /(止|とめ|消|けし|けす|オフ|off|やめ|いらない|なし)/iu.test(t)) return { do: 'bgm', on: false };
    if (play) {
      const mood: BgmMood | undefined = /(アゲ|あげ|ノリノリ|のりのり|盛り上|もりあ|元気)/u.test(t)
        ? 'ageage'
        : /(エモ|えも|切な|せつな|泣)/u.test(t)
          ? 'emo'
          : /(ヒップホップ|ひっぷほっぷ|hiphop)/iu.test(t)
            ? 'hiphop'
            : /(パーティ|ぱーてぃ|お祭|まつり)/u.test(t)
              ? 'jparty'
              : /(チル|ちる|落ち着|おちつ|しっとり|静か|しずか|ゆったり|リラックス)/u.test(t)
                ? 'chill'
                : undefined;
      const q = QUOTED.exec(raw)?.[1] ?? /^(.+?)(って|という|っていう)(曲|うた|歌)/u.exec(t)?.[1];
      const recent = /(あの|この|さっきの|今の|いまの|送った|おくった|もらった)(曲|うた|歌)/u.test(t);
      return { do: 'bgm', on: true, ...(mood ? { mood } : {}), ...(q ? { query: q.slice(0, 40) } : {}), ...(recent && !q ? { recent: true } : {}) };
    }
  }
  // a translation: 「今の英語にして送って」「ありがとうを韓国語で送って」「これどういう意味？」「今の英語訳して」
  const lang = langOf(t);
  const means = /(どういう意味|どゆ意味|なんて意味|何て意味|意味(を)?(教|おし)|なんて(言って|いって|書いて|かいて)(る|ある))/u.test(t);
  if (lang || means) {
    const turn = /(訳|やく|翻訳|ほんやく|に(して|直|なお|変え|かえ)|で(送|おく|言|い|返|かえ|伝|つたえ|書|か))/u.test(t);
    if (means || turn) {
      const send = SEND_VERB.test(t);
      const foreignSaid = !!lang && lang !== 'ja' && /^(今|いま|さっき|この|その)?の?(英語|韓国語|中国語|スペイン語|フランス語|ドイツ語|イタリア語|ポルトガル語|タイ語|ベトナム語|インドネシア語)(を|の|って)?(訳|やく|翻訳|ほんやく|意味|いみ|日本語)/u.test(t);
      // 「これどういう意味？」「今の英語訳して」: the other's line, into Japanese, shown (never sent)
      if ((means || foreignSaid) && !send) return { do: 'translate', lang: 'ja', from: 'theirs', send: false };
      if (!lang) return null;
      const given = QUOTED.exec(raw)?.[1] ?? /^(.+?)(って|を)/u.exec(t.replace(/^(今|いま|さっき)(言った|いった|送った|おくった|の)?(文章|文|こと|の|やつ|メッセージ|言葉|ことば)?(を)?/u, ''))?.[1];
      const g = given && !/^(今|いま|さっき|これ|それ|この|その|私|わたし|僕|ぼく|俺|おれ)(の|が|言った|いった)?(こと|の|文|文章|メッセージ|やつ)?$/u.test(given) && !langOf(given) ? given.slice(0, 300) : null;
      return { do: 'translate', lang, from: g ? 'given' : 'mine', ...(g ? { text: g } : {}), send };
    }
  }
  // 「拍手送って」「爆笑して」「ハート送って」 (「好きって送って」 is words: the last rule)
  if (!SAID_TAIL.test(t)) {
    const r: ChatReaction | null = /(拍手|はくしゅ|パチパチ|ぱちぱち)(を)?(送|おく|して|しといて|ちょうだい)|^(拍手|はくしゅ)$/u.test(t)
      ? 'clap'
      : /(爆笑|ばくしょう)(を)?(送|おく|して|しといて)|^(爆笑|ばくしょう)$/u.test(t)
        ? 'lol'
        : /(びっくり|ビックリ|驚き|おどろき)(を)?(送|おく)/u.test(t)
          ? 'wow'
          : /(すき|好き|ハート|はーと|♡|いいね)(を)?(送|おく)/u.test(t)
            ? 'love'
            : null;
    if (r) return { do: 'react', reaction: r };
  }
  // 「あの曲送っといて」「夏の夜って曲送って」「新しい絵送って」「作品送りたい」
  const titled = /^(.+?)(って|という|っていう)(曲|うた|歌|絵|映像|動画|本|ゲーム|ラジオ|作品)/u.exec(t);
  const rest = titled ? t.slice(titled[0].length) : t;
  const work = workKindOf(t);
  if ((work || /(作品|さくひん)/u.test(t)) && SEND_VERB.test(rest) && !SAID_TAIL.test(rest)) {
    const q = QUOTED.exec(raw)?.[1] ?? titled?.[1];
    return { do: 'send_work', ...(work ? { work } : {}), ...(q ? { query: q.slice(0, 40) } : {}) };
  }
  // 「おつかれって送って」「ありがとうって伝えて」
  const said = /^(.+?)(って|と)(送って|おくって|送っといて|おくっといて|送っておいて|伝えて|つたえて|返して|かえして|言っといて|いっといて|言っておいて)$/u.exec(t);
  if (said) {
    const words = QUOTED.exec(raw)?.[1] ?? said[1];
    if (words && !/^(今|いま|さっき|これ|それ)(の)?$/u.test(words)) return { do: 'say', text: words.slice(0, 300) };
  }
  return null;
}

/** words about to go into a talk, asked first: 「これで送る？」 〔送る〕〔やめる〕 */
export function confirmSend(text: string): { act: BatiAct; say: string } {
  return {
    act: { kind: 'ask', choices: [{ label: '送る', act: { kind: 'show', cmd: { do: 'say', text, ok: true } } }, { label: 'やめる', act: { kind: 'show', cmd: { do: 'cancel' } } }] },
    say: `「${text}」\nこれで送る？`,
  };
}

/** a plain request inside a show that our own rules can answer (no model call): only what the show has */
/**
 * client 2026-12-10: 「返事考えて」「なんて返せばいい？」「代わりに返して」 — no reply ideas from Bati. How you WANT to answer
 * matters more than how you SHOULD, so Bati lightly hands it back. (「おつかれって返して」 is words said: still sent.)
 */
const REPLY_ASK =
  /(返事|返信|へんじ|へんしん|返し|かえし)(を|の)?(考|かんが|書いて|かいて|作|つく|して|お願い|おねがい|任せ|まかせ|案|あん|例|れい|どうしよ|どうする|なに|何|なんて)|(なんて|何て|なにを?|何を|どう|どうやって)(返|かえ|答|こた)(せば|したら|そう|す|える|えれば|えたら|していい|すれば)|(代わり|かわり)に(返|かえ|答|こた|書|か|送|おく|言|い)|(返|かえ)す(言葉|ことば)(を|が)?(考|かんが|ない|わから|浮かば|うかば)/u;
export const REPLY_LINE = '返事に正解なんてないよ！キミがいま言いたいことが、いちばんの返事。思ったまま、話してみて！';

/**
 * client 2026-12-11 (no top bar): the mana chip is gone from the top of the screens, so 「マナはいくつ？」 is answered by
 * {bati} with the balance (the app answers it on its own, no request). First trip: no numbers (M-R455).
 */
const MANA_LEFT = /マナ.{0,4}(いくつ|いくら|何|なん|どれ|どのくらい|残|のこ)|(残り|のこり|今|いま)の?マナ/u;
export function isManaAsk(text: string): boolean {
  const flat = text.normalize('NFKC').replace(/[\s、。？?！!]/g, '');
  return flat.length <= 24 && MANA_LEFT.test(flat);
}
export function manaLeftLine(mana: number | null, firstTrip: boolean): string {
  if (firstTrip) return 'マナのことは、もうすぐわかるよ！';
  if (mana === null) return 'マナの残りは、設定の「毎月のマナ」で見られるよ。';
  return `いまのマナは、${mana.toLocaleString()}だよ。設定でも見られるよ。`;
}
export function isReplyAsk(text: string): boolean {
  const t = text.normalize('NFKC').trim().replace(/[\s、。！!？?]/g, '');
  if (SAID_TAIL.test(t) && !/(代わり|かわり)に/u.test(t)) return false;
  return REPLY_ASK.test(t);
}

export function showRuleAct(text: string, show: Pick<AssistShowIn, 'can'> | null | undefined): BatiAct | null {
  if (!show) return null;
  const t = text.normalize('NFKC').trim().replace(/[\s、。！!？?]/g, '');
  // a talk's own requests first (only what this talk has: a talk is the one place with 「やめる」)
  if (show.can.includes('cancel') && isReplyAsk(text)) return { kind: 'cannot', mine: true };
  const chat = show.can.includes('cancel') ? chatRuleCmd(t, text.normalize('NFKC').trim()) : null;
  if (chat && show.can.includes(chat.do)) return { kind: 'show', cmd: chat };
  for (const [re, cmd] of SHOW_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    const c = cmd(m);
    // what this place lacks is not an answer (「しっとり」 is a talk's 演出, a show's mood): the next rule may fit
    if (show.can.includes(c.do)) return { kind: 'show', cmd: c };
  }
  return null;
}

/** the verb for 「じっくり〇〇しよう」 by planet */
const OPEN_VERB: Record<HomePlanet, string> = { saturn: '聴こう', jupiter: '見よう', mercury: '聴こう', mars: '観よう', venus: '聴こう', pluto: '読もう', neptune: '遊ぼう', uranus: '見よう' };

export function showLine(cmd: ShowCmd, o: { here?: AssistPlanet | null; nowPlaying?: { title: string; maker: string } | null; place?: string | null } = {}): string {
  switch (cmd.do) {
    case 'mood':
      return cmd.mood === 'up' ? 'アゲていくよ！' : 'チルな感じにするね。';
    case 'time':
      return { morning: '朝の光にしたよ。', day: '明るいお昼にしたよ。', evening: '夕焼けにしたよ。', night: '夜にしたよ。きれいだね。' }[cmd.time];
    case 'next':
      return '次にいこう！';
    case 'prev':
      return 'ひとつ前に戻るね。';
    case 'open': {
      const v = o.here && o.here !== 'moon' ? OPEN_VERB[o.here] : '見よう';
      return o.nowPlaying?.title ? `「${o.nowPlaying.title}」をじっくり${v}！` : `じっくり${v}！`;
    }
    case 'maker': {
      const pl = o.here && o.here !== 'moon' ? PLACE_OF[o.here].theirs : '部屋';
      return o.nowPlaying?.maker ? `${o.nowPlaying.maker}の${pl}に行こう！` : `作った人の${pl}に行こう！`;
    }
    case 'volume':
      return { small: '音を小さくしたよ。', mid: '音をふつうに戻したよ。', off: '音を消したよ。' }[cmd.level];
    case 'find':
      return `「${cmd.query}」の${o.place ?? '場所'}をさがすね！`;
    case 'gag':
      return { strong: 'ギャグ、つよめにするね！', normal: 'ギャグはふつうに戻したよ。', calm: 'ギャグはひかえめにしておくね。' }[cmd.level];
    case 'drama':
      return { strong: '演出、つよめでいくよ！', normal: '演出はふつうに戻したよ。', calm: '演出はひかえめにしておくね。' }[cmd.level];
    case 'profile':
      return 'プロフィールを開くね。';
    case 'bluena':
      return 'ブルーナを開くよ。送りたい作品をえらんでね！';
    case 'members':
      return 'メンバーを見せるね。';
    case 'invite':
      return '招待するダチをえらんでね！';
    case 'voice':
      return 'ミニ声と演出のせっていを開くね！';
    case 'settings':
      return '設定を開くね。';
    case 'say':
      return cmd.ok ? '送ったよ！' : `「${cmd.text}」って送る？`;
    case 'translate':
      if (cmd.out) return cmd.send ? `「${cmd.out}」\nこれで送る？` : cmd.lang === 'ja' ? `「${cmd.out}」って意味だよ。` : `${LANG_JA[cmd.lang]}だと「${cmd.out}」だよ。`;
      return `${LANG_JA[cmd.lang]}にするね。`;
    case 'send_work':
      return cmd.query ? `「${cmd.query}」をさがすね。送るのをえらんでね！` : `送る${cmd.work ? CHAT_WORK_JA[cmd.work] : '作品'}をえらんでね！`;
    case 'react':
      return `${REACTION_JA[cmd.reaction]}を送ったよ！`;
    case 'bgm':
      if (!cmd.on) return 'BGMを止めたよ。';
      return cmd.query ? `「${cmd.query}」をさがして流すね！` : cmd.recent ? 'さっきの曲をさがして流すね！' : cmd.mood ? `${BGM_MOOD_JA[cmd.mood]}なBGMを流すね！` : 'BGMを流すね！';
    case 'keyboard':
      return '文字で打てるようにしたよ！';
    case 'open_chat':
      return `${cmd.person.name}との会話を開くね！`;
    case 'cancel':
      return 'やめておくね。';
  }
}

// --- the request ------------------------------------------------------------------------------------------------

/** someone the member's screen knows about (the homes' people, ダチ, 推し, the cast, the one just seen) */
export const AssistPersonIn = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(60),
  /** the name's reading (members' nameReading; the cast's own) */
  reading: z.string().max(60).optional(),
  rel: z.enum(['dachi', 'oshi', 'cast', 'member']).default('member'),
});
export type AssistPersonIn = z.infer<typeof AssistPersonIn>;

export const BatiAssistBody = z.object({
  text: z.string().trim().min(1).max(300),
  via: z.enum(['voice', 'text']).default('voice'),
  here: z
    .object({
      planet: z.enum(ASSIST_PLANETS).nullable().default(null),
      /** whose page / place is open (the one 「この人」 means) */
      viewing: z.string().max(80).nullable().default(null),
      nowPlaying: z.object({ title: z.string().max(120), maker: z.string().max(60) }).nullable().default(null),
      /** a show / ride / the sky is open: what Bati can do there (client 2026-12-08) */
      show: AssistShowIn.nullable().default(null),
    })
    .default({ planet: null, viewing: null, nowPlaying: null, show: null }),
  /** the person seen last (「さっきの人」) */
  recent: z.string().max(80).nullable().default(null),
  people: z.array(AssistPersonIn).max(400).default([]),
});
export type BatiAssistBody = z.infer<typeof BatiAssistBody>;

// --- what the app does --------------------------------------------------------------------------------------------

export type AssistPerson = { id: string; name: string };
/** client 2026-12-11 (AC homes): `watch` — sit on the home's seat (its 見て楽しむ show); `play` — get on its vehicle (動かして遊ぶ) */
export type AssistPlace = 'home' | 'sky' | 'my' | 'person' | 'watch' | 'play';

export type BatiAct =
  | { kind: 'go'; planet: AssistPlanet; place: AssistPlace; person?: AssistPerson }
  | { kind: 'back' }
  | { kind: 'travel'; planet?: HomePlanet }
  | { kind: 'profile'; person: AssistPerson }
  | { kind: 'help'; topic: HelpTopic }
  | { kind: 'ask'; choices: BatiChoice[]; retype?: boolean; /** no choices: what to say instead (who = name them, unclear = say more) */ topic?: 'who' | 'unclear' }
  /** mine: 「返事考えて」 — client 2026-12-10: Bati never writes a reply for you; what you want to say matters more than the right answer */
  | { kind: 'cannot'; later?: boolean; mine?: boolean }
  /** inside a show / ride / the sky (client 2026-12-08) */
  | { kind: 'show'; cmd: ShowCmd };

/** a button under Bati's question: tapping it does `act`, or sends `text` as if said */
export type BatiChoice = { label: string; act?: BatiAct; text?: string };

/** the short recorded line that plays at once (the reply voice follows it — apps/web/lib/bati/quickVoice) */
export const QUICK_INTENTS = ['go', 'back', 'travel', 'profile', 'help', 'ask', 'again', 'cannot', 'later', 'tired', 'show'] as const;
export type QuickIntent = (typeof QUICK_INTENTS)[number];

export interface BatiAssistResponse {
  act: BatiAct;
  /** Bati's line in the bubble */
  say: string;
  quick: QuickIntent;
  /** the words Bati understood (shown right away under the button) */
  heard: string;
  /** how the answer was found: our own rules (no model call), the model, or a rest (limit / no key) */
  by: 'rule' | 'model' | 'rest';
  usedToday?: number;
  dailyCap?: number | null;
}

// --- names -----------------------------------------------------------------------------------------------------

/** the cast's names as people say them, and the ways the recogniser mishears them (phase0.md 付録) */
export const CAST_NAME_ALIASES: Readonly<Record<string, readonly string[]>> = {
  'KIMORIN⭐︎': ['キモリン', 'きもりん', '気持ちリン', 'きもちりん', 'KIMORIN'],
  'MIKIE⭐︎DRILL': ['ミキエドリル', 'みきえどりる', '三木家ドリル', 'みきえ', 'ミキエ', 'MIKIE'],
  'MISAKO⭐︎': ['ミサコ', 'みさこ', '美砂子', 'MISAKO'],
  MISAKO: ['ミサコ', 'みさこ', '美砂子'],
  MONBAN: ['モンバン', 'もんばん', '門番'],
  'いかチョロ': ['いかちょろ', 'イカチョロ', 'イカ千代郎', 'いか千代ろう'],
  'ボスG': ['ボスジー', 'ぼすじー', 'ボスゴリ', 'ぼすごり', 'ボスゴリラ'],
  'ロングG': ['ロングジー', 'ろんぐじー'],
  'ハットG': ['ハットジー', 'はっとじー'],
  'サーぽん': ['サーポン', 'さーぽん', 'サーモン'],
  'ガリみ♡': ['ガリミ', 'がりみ'],
  'えびすけ': ['エビスケ', '恵比寿け', 'えびすけ'],
  'ウニまる': ['ウニマル', 'うにまる'],
  'しゃりお': ['シャリオ', 'しゃりお'],
  'かにぶぅ': ['カニブー', 'かにぶー', 'カニブウ'],
  'たこ焼きブラザー': ['たこやきブラザー', 'タコヤキブラザー', 'ブラザー'],
  'たこ焼きシスター': ['たこやきシスター', 'タコヤキシスター', 'シスター'],
  '大根カイザー': ['だいこんカイザー', 'ダイコンカイザー', 'カイザー'],
  'フリージー': ['ふりーじー'],
  'ヒポキン': ['ひぽきん', 'カバ'],
  'クロコパトラ': ['くろこぱとら', 'クロコ'],
  'オニモンク': ['おにもんく', '鬼モンク'],
};

const kataToHira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** a name made comparable: width, case, kana, honorifics and decorations away (サーポン = さーぽん = サーぽん) */
export function nameKey(s: string): string {
  let t = s.normalize('NFKC').toLowerCase();
  t = kataToHira(t);
  t = t.replace(/(さん|ちゃん|くん|さま|様|氏|たん|っち)$/u, '');
  // marks, symbols, spaces, the long sound and small tsu do not tell names apart when heard
  t = t.replace(/[\s　・.,、。!！?？~〜ー\-_*＊⭐☆★♡♥❤︎️⭐︎️'"「」『』()（）]/gu, '');
  return t;
}

function lev(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/** how close a heard name is to one key (1 = the same) */
export function nameScore(heard: string, key: string): number {
  if (!heard || !key) return 0;
  if (heard === key) return 1;
  if (heard.length >= 2 && key.length >= 2 && (key.startsWith(heard) || heard.startsWith(key))) return 0.86;
  if (heard.length >= 3 && key.length >= 3 && (key.includes(heard) || heard.includes(key))) return 0.8;
  return 1 - lev(heard, key) / Math.max(heard.length, key.length);
}

export const NAME_MATCH = { min: 0.7, tie: 0.06, relBonus: 0.03 } as const;

export type NameMatch = { kind: 'one'; person: AssistPersonIn } | { kind: 'many'; people: AssistPersonIn[] } | { kind: 'none'; near: AssistPersonIn[] };

/** who in `people` a heard name means: one, a few equally close (ask), or nobody (with the nearest few) */
export function matchPerson(heard: string, people: readonly AssistPersonIn[]): NameMatch {
  const h = nameKey(heard);
  const scored = people
    .map((p) => {
      const keys = [p.name, p.reading ?? '', ...(CAST_NAME_ALIASES[p.name] ?? [])].map(nameKey).filter(Boolean);
      const best = Math.max(0, ...keys.map((k) => nameScore(h, k)));
      const bonus = p.rel === 'dachi' || p.rel === 'oshi' ? NAME_MATCH.relBonus : 0;
      return { p, s: best + (best >= NAME_MATCH.min ? bonus : 0) };
    })
    .sort((a, b) => b.s - a.s);
  // the same person can come twice (a member on two lists): keep their best
  const seen = new Set<string>();
  const uniq = scored.filter((x) => (seen.has(x.p.id) ? false : (seen.add(x.p.id), true)));
  const top = uniq[0];
  if (!top || top.s < NAME_MATCH.min) return { kind: 'none', near: uniq.filter((x) => x.s >= 0.45).slice(0, 3).map((x) => x.p) };
  const close = uniq.filter((x) => x.s >= NAME_MATCH.min && top.s - x.s <= NAME_MATCH.tie);
  // two equally close (ゆうと and ゆうと, ガリみ♡ and ガリガリ): Bati asks — never guesses (phase0.md)
  if (close.length > 1) return { kind: 'many', people: close.slice(0, 4).map((x) => x.p) };
  return { kind: 'one', person: top.p };
}

// --- our own rules (no model call) -------------------------------------------------------------------------------

/** the planet words, and the ways they are misheard (彗星→水星, 金生→金星) */
export const PLANET_WORDS: ReadonlyArray<[AssistPlanet, readonly string[]]> = [
  // the short forms are the long sound heard as ー (「かせーー」): the tail check keeps 「かせぎたい」 out
  ['mercury', ['水星', 'すいせい', '彗星', 'すいせ']],
  ['mars', ['火星', 'かせい', 'かせ']],
  ['jupiter', ['木星', 'もくせい', 'もくせ']],
  ['uranus', ['天王星', 'てんのうせい', 'てんのうせ']],
  ['neptune', ['海王星', 'かいおうせい', 'かいおうせ']],
  ['pluto', ['冥王星', 'めいおうせい', 'めいおうせ']],
  ['saturn', ['土星', 'どせい', 'どせ']],
  ['venus', ['金星', 'きんせい', '金生', 'きんせ']],
  ['moon', ['月', 'つき']],
];

const GO_TAIL = /^(に|へ)?(行きたい|いきたい|行く|いく|行こ|いこ|いこう|行こう|行って|いって|連れてって|つれてって|連れて行って|飛んで|とんで|飛びたい|ワープ|わーぷ|戻る|もどる|帰る|かえる|帰りたい)?(よ|ね|な|ー|！|!)*$/u;
const BACK_WORDS = /^(戻って|もどって|戻る|もどる|戻して|もどして|やっぱやめた|やっぱりやめた|やめた|やっぱ戻って|やっぱり戻って|前の画面|まえのがめん|前に戻って|閉じて|とじて|キャンセル)(ください|よ|ね|ー|！|!)*$/u;

/** the planet a short request is only about (「すいせい」「火星行きたい」「かせーー」), else null */
export function planetOnly(text: string): AssistPlanet | null {
  const t = kataToHira(text.normalize('NFKC').trim())
    .replace(/[ー〜~\s。.！!、]/g, '')
    // client 2026-12-10: 「今すぐ水星に行きたい」「ねえばてぃ、火星」 — the words before the planet say nothing about where
    .replace(/^(ねえ|ねぇ|ばてぃ|今すぐ|いますぐ|すぐに|すぐ|ちょっと|やっぱり|やっぱ|あのさ|じゃあ)+/u, '');
  for (const [p, words] of PLANET_WORDS) {
    for (const w of words) {
      const k = kataToHira(w).replace(/ー/g, '');
      if (t.startsWith(k) && GO_TAIL.test(t.slice(k.length))) return p;
    }
  }
  return null;
}

/** 「ホーム」 alone (which home is not said) */
const HOME_ONLY = /^(ホーム|ほーむ|ホーム画面|ほーむがめん)(に|へ)?(戻る|もどる|戻りたい|もどりたい|戻って|もどって|行きたい|いきたい|行く|いく|帰る|かえる|帰りたい|かえりたい)?(よ|ね|ー|！|!)*$/u;
/** wanting goods (how to buy — never buying): 「グッズ買いたい」「グッズほしい」「グッズの買い方」; 「グッズ買って」 is Bati buying: not this */
const GOODS_WANT = /(グッズ|ぐっず).*(買いたい|かいたい|買い方|かいかた|買える|かえる|ほしい|欲しい)/u;
/** the home's seat (見て楽しむ): sitting, the sofa / chair, watching the show */
const SEAT_WORDS = /(すわ(る|りたい|って|ろう)|座(る|りたい|って|ろう)|ソファ|そふぁ|いす|椅子|チェア|王座|シート|ショー(を|が)?(見|み)|見て楽しむ|みてたのしむ)/u;
/** the home's vehicle (動かして遊ぶ): getting on, its name */
const RIDE_WORDS = /(乗り物|のりもの|乗(る|りたい|って|ろう)|のり(たい|ます)|のって|のろう|動かして遊|うごかしてあそ|UFO|ユーフォー|潜水艦|せんすいかん|そり|ソリ|プロペラ機|飛行機|ひこうき|小舟|ボート|サーフボード|サーフィン|レコードカート|カート)/u;
/**
 * client 2026-12-11 (no help buttons — ask Bati): how to use this screen / what this planet is for. On a planet home
 * it starts the home's tour (the old 〔?〕); about Bati itself (「バティは何ができる？」) is left to the model.
 */
const TOUR_WORDS = /(使い方|使いかた|つかいかた|遊び方|あそびかた|どうやって(遊|あそ|使|つか)|どう(遊|あそ)ぶ|(何|なに)(が|を)?(できる|すれば|したら|して遊|してあそ)|ここ(は)?(何|なに|どこ)|ここって(何|なに)|操作|そうさ|^(わからない|分からない|わかんない|どうすればいい|どうしたらいい)[?？!！ー〜…]*$)/u;
/** about Bati itself, or another topic (マナ, 推し, ダチ, グッズ…): the model answers those */
const ABOUT_BATI = /(バティ|ばてぃ|きみ|君|あなた|おまえ|お前|マナ|推し|ダチ|グッズ|通報|ブロック|曲|作品|招待)/u;
/** a request that trails off: 「えっと…」「あの…」, 「…」 */
const TRAILING = /(^(えっと|えーと|えと|あの|あのー|うーん|んー)|…|\.\.\.)/u;
/** each planet's place word as said (「〇〇の島」…) */
const PLACE_WORDS: ReadonlyArray<[HomePlanet, RegExp]> = [
  ['mercury', /島|アイランド/u],
  ['mars', /シアター|映画館/u],
  ['pluto', /図書館/u],
  ['neptune', /ゲーセン|ゲームセンター/u],
  ['venus', /ラジオ局|放送局/u],
  ['uranus', /ショップ|お店/u],
  ['jupiter', /アトリエ/u],
  ['saturn', /レコード/u],
];

/** the choices for 「whose 〇〇?」: your own, the people the screen knows best (ダチ / 推し first), or someone else by name */
function whoseChoices(planet: HomePlanet, people: readonly AssistPersonIn[]): BatiChoice[] {
  const rank = (p: AssistPersonIn) => (p.rel === 'dachi' ? 0 : p.rel === 'oshi' ? 1 : p.rel === 'cast' ? 3 : 2);
  const known = [...people].sort((a, b) => rank(a) - rank(b)).slice(0, 3);
  return [
    { label: `じぶんの${PLACE_OF[planet].theirs}`, act: { kind: 'go', planet, place: 'my' } },
    ...known.map((p) => ({ label: `${p.name}の${PLACE_OF[planet].theirs}`, act: { kind: 'go', planet, place: 'person', person: person(p) } as BatiAct })),
    { label: `ほかの人の${PLACE_OF[planet].theirs}（名前で言ってね）`, act: { kind: 'ask', choices: [], topic: 'who' } },
  ];
}

/**
 * what our own rules can answer without asking the model, else null: back, a planet alone, 「ホーム」 alone (which one?),
 * wanting goods (how to buy), and a request that trails off at a place word (「えっと…水星の…島…」: whose?)
 */
export function ruleAct(text: string, ctx?: { here?: AssistPlanet | null; people?: readonly AssistPersonIn[] }): BatiAct | null {
  const t = text.normalize('NFKC').trim();
  const flat = t.replace(/[\s、。]/g, '');
  if (BACK_WORDS.test(flat)) return { kind: 'back' };
  const p = planetOnly(t);
  if (p) return { kind: 'go', planet: p, place: 'home' };
  if (HOME_ONLY.test(flat)) {
    const here = homePlanet(ctx?.here);
    const planets = here ? [here] : HOME_PLANETS;
    return { kind: 'ask', choices: [...planets.map((q) => ({ label: here ? `今の星（${PLANET_JA[q]}）のホーム` : `${PLANET_JA[q]}のホーム`, act: { kind: 'go', planet: q, place: 'home' } as BatiAct })), { label: '月', act: { kind: 'go', planet: 'moon', place: 'home' } }] };
  }
  if (GOODS_WANT.test(flat)) return { kind: 'help', topic: 'goods_buy' };
  if (TOUR_WORDS.test(flat) && !ABOUT_BATI.test(flat) && flat.length <= 24 && homePlanet(ctx?.here)) return { kind: 'help', topic: 'home_tour' };
  // client 2026-12-11 (AC homes, second route): the home's seat and vehicle — 「すわって見たい」「UFOに乗りたい」
  const obj = SEAT_WORDS.test(flat) ? 'watch' : RIDE_WORDS.test(flat) ? 'play' : null;
  if (obj && flat.length <= 24) {
    const here = homePlanet(ctx?.here) ?? homePlanet(PLANET_WORDS.find(([, ws]) => ws.some((w) => flat.includes(w)))?.[0]);
    if (here) return { kind: 'go', planet: here, place: obj };
    return { kind: 'ask', choices: HOME_PLANETS.map((q) => ({ label: PLANET_JA[q], act: { kind: 'go', planet: q, place: obj } as BatiAct })) };
  }
  if (TRAILING.test(t)) {
    // only a planet and a place word are left once the hesitation is taken away: nobody's name was said
    const bare = flat.replace(/^(えーと|えっと|えと|あのー|あの|うーん|んー)ー*/u, '').replace(/[…．.〜~]/g, '').replace(/(あの|えっと|の|に|へ|行きたい|いきたい)/gu, '');
    const word = PLACE_WORDS.find(([, re]) => re.test(bare));
    if (word) {
      const rest = bare.replace(word[1], '').replace(new RegExp(PLANET_WORDS.flatMap(([, ws]) => ws).join('|'), 'u'), '');
      const said = PLANET_WORDS.find(([, ws]) => ws.some((w) => bare.includes(w)))?.[0];
      const planet = homePlanet(said) ?? word[0];
      if (!rest) return { kind: 'ask', choices: whoseChoices(planet, ctx?.people ?? []) };
    }
  }
  return null;
}

/** does the model's pick name a person (then the member's dachi and 推し are looked through too) */
export function callNamesPerson(raw: { name: string; input: unknown } | null): boolean {
  if (!raw) return false;
  const i = (raw.input ?? {}) as { person?: unknown; about?: unknown };
  return (raw.name === 'go' && typeof i.person === 'string' && !!i.person) || raw.name === 'open_profile' || (raw.name === 'ask_back' && i.about === 'person') || (raw.name === 'show' && (i as { do?: unknown }).do === 'open_chat');
}

// --- the model's pick → what the app does --------------------------------------------------------------------------

/** the tools the model may call (phase 1), checked again here: the model's input is never trusted as it is */
export const AssistCall = z.discriminatedUnion('name', [
  z.object({
    name: z.literal('go'),
    input: z.object({
      planet: z.enum(ASSIST_PLANETS).optional(),
      place: z.enum(['home', 'sky', 'my', 'person', 'watch', 'play']).optional(),
      person: z.string().max(80).optional(),
    }),
  }),
  z.object({ name: z.literal('back'), input: z.object({}).passthrough() }),
  z.object({ name: z.literal('travel'), input: z.object({ planet: z.enum(HOME_PLANETS).optional() }) }),
  z.object({ name: z.literal('open_profile'), input: z.object({ person: z.string().min(1).max(80) }) }),
  z.object({ name: z.literal('help'), input: z.object({ topic: z.enum(HELP_TOPICS) }) }),
  z.object({
    name: z.literal('ask_back'),
    input: z.object({
      about: z.enum(['planet', 'place', 'person', 'unclear', 'nothing_heard', 'noisy']).default('unclear'),
      choices: z.array(z.string().min(1).max(40)).max(8).default([]),
    }),
  }),
  z.object({ name: z.literal('cannot'), input: z.object({ why: z.enum(['not_allowed', 'not_yet', 'not_found', 'outside', 'reply']).default('not_allowed') }) }),
  // client 2026-12-08: inside a show / ride / the sky only (checked against what the show has)
  z.object({
    name: z.literal('show'),
    input: z.object({
      do: z.enum(SHOW_DOS),
      mood: z.enum(SHOW_MOODS).optional(),
      time: z.enum(TIMES_OF_DAY).optional(),
      level: z.enum(SHOW_VOLUMES).optional(),
      query: z.string().trim().max(40).optional(),
      /** gag / drama: the dial's level */
      fx: z.enum(CHAT_FX_LEVELS).optional(),
      // client 2026-12-10: a talk's sending
      text: z.string().trim().max(300).optional(),
      lang: z.enum(CHAT_LANGS).optional(),
      from: z.enum(['mine', 'theirs', 'given']).optional(),
      send: z.boolean().optional(),
      work: z.enum(CHAT_WORK_KINDS).optional(),
      reaction: z.enum(CHAT_REACTIONS).optional(),
      on: z.boolean().optional(),
      bgm: z.enum(BGM_MOODS).optional(),
      recent: z.boolean().optional(),
      person: z.string().trim().max(80).optional(),
    }),
  }),
]);

/** the model's show pick → a command, or null when it is incomplete (a mood without which mood…) */
type ShowCallIn = Extract<z.infer<typeof AssistCall>, { name: 'show' }>['input'];
function showCmdOf(i: ShowCallIn): ShowCmd | null {
  switch (i.do) {
    case 'mood':
      return i.mood ? { do: 'mood', mood: i.mood } : null;
    case 'time':
      return i.time ? { do: 'time', time: i.time } : null;
    case 'volume':
      return i.level ? { do: 'volume', level: i.level } : null;
    case 'find':
      return i.query ? { do: 'find', query: i.query.slice(0, 40) } : null;
    case 'gag':
    case 'drama':
      return i.fx ? { do: i.do, level: i.fx } : null;
    case 'say':
      return i.text ? { do: 'say', text: i.text.slice(0, 300) } : null;
    case 'translate': {
      if (!i.lang) return null;
      const from = i.from ?? (i.text ? 'given' : 'mine');
      if (from === 'given' && !i.text) return null;
      return { do: 'translate', lang: i.lang, from, ...(from === 'given' && i.text ? { text: i.text.slice(0, 300) } : {}), send: !!i.send };
    }
    case 'send_work':
      return { do: 'send_work', ...(i.work ? { work: i.work } : {}), ...(i.query ? { query: i.query.slice(0, 40) } : {}) };
    case 'react':
      return i.reaction ? { do: 'react', reaction: i.reaction } : null;
    case 'bgm':
      return { do: 'bgm', on: i.on !== false, ...(i.bgm ? { mood: i.bgm } : {}), ...(i.query ? { query: i.query.slice(0, 40) } : {}), ...(i.recent ? { recent: true } : {}) };
    // a person is found by resolveCall (among the people the member talks with)
    case 'open_chat':
      return null;
    default:
      return { do: i.do } as ShowCmd;
  }
}
export type AssistCall = z.infer<typeof AssistCall>;

export interface AssistCtx {
  /** where the member is (the show they are in is optional: callers from before shows had Bati leave it out) */
  here: Omit<BatiAssistBody['here'], 'show'> & { show?: AssistShowIn | null };
  recent: string | null;
  people: readonly AssistPersonIn[];
  me: AssistPerson;
}

const MY_ROOMS: BatiChoice[] = HOME_PLANETS.map((p) => ({ label: PLACE_OF[p].mine, act: { kind: 'go', planet: p, place: 'my' } as BatiAct }));
const homePlanet = (p: AssistPlanet | null | undefined): HomePlanet | null => (p && p !== 'moon' ? p : null);

/** a spoken person → someone on the list (「自分」「さっきの人」「この人」 too) */
function personOf(spoken: string, ctx: AssistCtx): NameMatch {
  const s = nameKey(spoken);
  if (/^(じぶん|自分|わたし|私|ぼく|僕|おれ|俺|うち|me|self)$/.test(s)) return { kind: 'one', person: { id: ctx.me.id, name: ctx.me.name, rel: 'member' } };
  if (/(さっき|前に見た|直前|recent)/.test(spoken)) {
    const p = ctx.recent ? ctx.people.find((x) => x.id === ctx.recent) : null;
    return p ? { kind: 'one', person: p } : { kind: 'none', near: [] };
  }
  if (/^(このひと|この人|いまのひと|今の人|current)$/.test(s) || /^(この|今の)(人|ひと)/.test(spoken)) {
    const p = ctx.here.viewing ? ctx.people.find((x) => x.id === ctx.here.viewing) : null;
    return p ? { kind: 'one', person: p } : { kind: 'none', near: [] };
  }
  return matchPerson(spoken, ctx.people);
}

const person = (p: AssistPersonIn): AssistPerson => ({ id: p.id, name: p.name });

/** the model's tool call (or our rule's act) → the act the app runs; anything off the list becomes a kind "can't" */
export function resolveCall(raw: unknown, ctx: AssistCtx): BatiAct {
  const parsed = AssistCall.safeParse(raw);
  if (!parsed.success) return { kind: 'cannot' };
  const c = parsed.data;
  switch (c.name) {
    case 'back':
      return { kind: 'back' };
    case 'travel':
      {
        // 「知らない広場」 said on a planet: that planet's sky (from the Moon: whichever)
        const planet = c.input.planet ?? homePlanet(ctx.here.planet) ?? undefined;
        return { kind: 'travel', ...(planet ? { planet } : {}) };
      }
    case 'help':
      return { kind: 'help', topic: c.input.topic };
    case 'cannot':
      return { kind: 'cannot', ...(c.input.why === 'not_yet' ? { later: true } : {}), ...(c.input.why === 'reply' ? { mine: true } : {}) };
    case 'show': {
      // only inside a show, and only what that show has: never trusted as the model gave it
      const can = ctx.here.show?.can ?? [];
      if (c.input.do === 'open_chat') {
        if (!can.includes('open_chat') || !c.input.person) return { kind: 'cannot' };
        // only the people the member talks with (their dachi): never a stranger's talk
        const m = personOf(c.input.person, { ...ctx, people: ctx.people.filter((p) => p.rel === 'dachi') });
        return actForMatch(m, (p) => ({ kind: 'show', cmd: { do: 'open_chat', person: person(p) } }));
      }
      const cmd = showCmdOf(c.input);
      if (!cmd || !can.includes(cmd.do)) return { kind: 'cannot' };
      return { kind: 'show', cmd };
    }
    case 'open_profile': {
      const m = personOf(c.input.person, ctx);
      return actForMatch(m, (p) => ({ kind: 'profile', person: person(p) }));
    }
    case 'ask_back': {
      const { about, choices } = c.input;
      if (about === 'nothing_heard' || about === 'noisy') return { kind: 'ask', choices: [], retype: about === 'noisy' };
      if (about === 'place' && !choices.length) return { kind: 'ask', choices: MY_ROOMS };
      if (!choices.length) return { kind: 'ask', choices: [], topic: about === 'person' ? 'who' : 'unclear' };
      return { kind: 'ask', choices: choices.map((label) => choiceOf(label, ctx)) };
    }
    case 'go': {
      const { place, person: spoken } = c.input;
      let planet: AssistPlanet | undefined = c.input.planet;
      if (spoken) {
        const m = personOf(spoken, ctx);
        if (m.kind !== 'one') return actForMatch(m, () => ({ kind: 'cannot' }));
        const target = homePlanet(planet) ?? homePlanet(ctx.here.planet);
        // from the Moon, someone's place needs a planet: which of their eight places
        if (!target) return { kind: 'ask', choices: HOME_PLANETS.map((p) => ({ label: `${PLANET_JA[p]}の${PLACE_OF[p].theirs}`, act: { kind: 'go', planet: p, place: 'person', person: person(m.person) } as BatiAct })) };
        if (m.person.id === ctx.me.id) return { kind: 'go', planet: target, place: 'my' };
        return { kind: 'go', planet: target, place: 'person', person: person(m.person) };
      }
      if (place === 'my') {
        const target = homePlanet(planet) ?? homePlanet(ctx.here.planet);
        return target ? { kind: 'go', planet: target, place: 'my' } : { kind: 'ask', choices: MY_ROOMS };
      }
      if (place === 'watch' || place === 'play') {
        const target = homePlanet(planet) ?? homePlanet(ctx.here.planet);
        return target ? { kind: 'go', planet: target, place } : { kind: 'ask', choices: HOME_PLANETS.map((p) => ({ label: PLANET_JA[p], act: { kind: 'go', planet: p, place } as BatiAct })) };
      }
      if (place === 'sky') {
        const target = homePlanet(planet) ?? homePlanet(ctx.here.planet);
        return target ? { kind: 'go', planet: target, place: 'sky' } : { kind: 'ask', choices: HOME_PLANETS.map((p) => ({ label: `${PLANET_JA[p]}の空`, act: { kind: 'go', planet: p, place: 'sky' } as BatiAct })) };
      }
      if (!planet) planet = ctx.here.planet ?? undefined;
      if (!planet) return { kind: 'ask', choices: [...HOME_PLANETS, 'moon' as const].map((p) => ({ label: PLANET_JA[p], act: { kind: 'go', planet: p, place: 'home' } as BatiAct })) };
      return { kind: 'go', planet, place: 'home' };
    }
  }
}

function actForMatch(m: NameMatch, one: (p: AssistPersonIn) => BatiAct): BatiAct {
  if (m.kind === 'one') return one(m.person);
  if (m.kind === 'many') return { kind: 'ask', choices: m.people.map((p) => ({ label: p.name, act: one(p) })) };
  // nobody by that name: the nearest names as choices, else a kind "can't"
  if (m.near.length) return { kind: 'ask', choices: m.near.map((p) => ({ label: p.name, act: one(p) })) };
  return { kind: 'cannot' };
}

/** a label the model offered → a button (a planet / a room / a person when it names one; else sent as words) */
function choiceOf(label: string, ctx: AssistCtx): BatiChoice {
  const room = HOME_PLANETS.find((p) => PLACE_OF[p].mine === label);
  if (room) return { label, act: { kind: 'go', planet: room, place: 'my' } };
  const p = planetOnly(label);
  if (p) return { label, act: { kind: 'go', planet: p, place: 'home' } };
  if (/今の星のホーム|この星のホーム/.test(label) && ctx.here.planet) return { label, act: { kind: 'go', planet: ctx.here.planet, place: 'home' } };
  const who = ctx.people.find((x) => x.name === label);
  if (who) return { label, act: { kind: 'profile', person: person(who) } };
  return { label, text: label };
}

/** Bati's line for an act (our own words) and the recorded voice that plays first */
export function lineOf(act: BatiAct, o: { here?: AssistPlanet | null; nowPlaying?: { title: string; maker: string } | null; place?: string | null } = {}): { say: string; quick: QuickIntent } {
  switch (act.kind) {
    case 'show':
      return { say: showLine(act.cmd, o), quick: 'show' };
    case 'go': {
      const pj = PLANET_JA[act.planet];
      if (act.place === 'person' && act.person && act.planet !== 'moon') return { say: `${act.person.name}の${PLACE_OF[act.planet].theirs}に行くね！`, quick: 'go' };
      if (act.place === 'my' && act.planet !== 'moon') return { say: `${PLACE_OF[act.planet].mine}を開くね！`, quick: 'go' };
      if (act.place === 'sky') return { say: `${pj}の空から見よう！`, quick: 'go' };
      if (act.place === 'watch') return { say: 'すわって、ショーを見よう！', quick: 'go' };
      if (act.place === 'play') return { say: 'のりものに乗って、出発しよう！', quick: 'go' };
      if (act.planet === 'moon') return { say: '月に帰るね！', quick: 'go' };
      return { say: act.planet === o.here ? `${pj}のホームだよ！` : `${pj}に行くね！`, quick: 'go' };
    }
    case 'back':
      return { say: '戻ったよ！', quick: 'back' };
    case 'travel':
      return { say: act.planet ? `${PLANET_JA[act.planet]}の、まだ行ったことない広場に行ってみよ！` : 'まだ行ったことない広場に行ってみよ！', quick: 'travel' };
    case 'profile':
      return { say: `${act.person.name}のプロフィールだよ！`, quick: 'profile' };
    case 'help':
      return { say: helpText(act.topic, { planet: o.here ?? null, nowPlaying: o.nowPlaying ?? null }), quick: 'help' };
    case 'ask':
      if (!act.choices.length && act.topic === 'who') return { say: 'だれのことか、名前で言ってみて！', quick: 'ask' };
      if (!act.choices.length && act.topic === 'unclear') return { say: 'もう少しくわしく言ってみて！どこに行きたい？', quick: 'ask' };
      if (!act.choices.length) return { say: act.retype ? 'ごめん、まわりの音でよく聞こえなかった。文字でも大丈夫だよ！' : 'ごめん、聞こえなかった。もう一回言ってみて！', quick: 'again' };
      return { say: 'どれにする？', quick: 'ask' };
    case 'cannot':
      if (act.mine) return { say: REPLY_LINE, quick: 'cannot' };
      return act.later ? { say: 'それはもうすぐできるようになるよ！今は、行きたい場所や会いたい人を言ってみて。', quick: 'later' } : { say: 'ごめん、それはできないんだ。行きたい場所や会いたい人なら、すぐ連れていくよ！', quick: 'cannot' };
  }
}

/** phase 1's day: how many requests a member may make (testers: no limit) */
export const BATI_ASSIST_DAILY = 50;
