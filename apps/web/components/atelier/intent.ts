import { asksForPicture, MAGIC, spellSaid, type BluenaPlanet, type ItemMarkId, type MarkNames } from '@obolo/shared';
import type { AtelierKind } from '@/lib/atelier/unlock';

/**
 * R12 (client): the words of a request to make (作って / 描いて / ほしい / 魔法で …) and of a search for something that
 * exists (探して / 見せて / 見たい / 調べて / 〇〇の画像ある？). Only a search word with no making word is a picture search.
 */
/** story 2026-11-25: グッズ and its six kinds (トート, Tシャツ, ステッカー, アクスタ, マグカップ, 缶バッジ) */
const GOODS_WORD = /グッズ|ぐっず|クラフト|トート|Tシャツ|ティーシャツ|ステッカー|シール|アクスタ|アクリルスタンド|マグカップ|マグ(?!ロ)|缶バッ[ジチ]/i;
const ART_WORD = /アート|絵|イラスト|画像|がぞう|写真|しゃしん|ペイント|お絵かき|おえかき|ピクチャ|draw|picture|image|illustration|painting/i;
// 「え、かいて」「えかいて」: 絵 in kana (only in front of a drawing / making word)
const KANA_E = /(^|[^ぁ-ん])え(を|、|,|\s)?(かいて|描いて|つくって|作って|ほしい|欲しい)/;
const ART = new RegExp(`${ART_WORD.source}|描いて|描きたい|描く|描け|かいて|かきたい|${KANA_E.source}`);
const MAKE = /作って|つくって|作りたい|つくりたい|作ろ|つくろ|作れ|つくれ|作る|つくる|創って|描いて|描きたい|描く|描け|かいて|かきたい|生成|ほしい|欲しい|魔法で|まほうで|スペル|\bmake\b|\bcreate\b|\bdraw\b|\bgenerate\b|\bpaint\b/i;
const SEE = /見せて|みせて|見たい|(?<!て)みたい(?!な)|探して|さがして|探したい|さがしたい|調べて|しらべて|検索|けんさく|ある[？?]|あります[かー]?[？?]?|ない[？?]|(写真|画像|絵|イラスト|しゃしん|がぞう)(って|は|が|とか)?(ある|あります|ない)(か|かな|の)?$|show me|search|look up/i;
/** client 2026-12-09: a picture that already exists, from the web (never a making) */
const WEB = /ネットから|ネットで|ネット上|インターネット|ウェブ|web|ググ|引っ張って|ひっぱって|持ってきて|もってきて|拾って|ひろって|見つけて|みつけて|実物|本物の|ほんものの|実際の|じっさいの|写真を見せて|写真見せて/i;
/** 「作るんじゃなくて」「描かなくていい」: the making said NOT to be wanted (taken out before MAKE is read) */
const NOT_MAKING = /(作|つく|描|か)(る|く)?(ん|の)?(じゃ|では|でわ)(なく|ない)(て)?|(作|つく)らなくて(いい|大丈夫)?|(描|か)かなくて(いい|大丈夫)?|生成(じゃ|では)なく(て)?/g;
/** R12: a request to make with no kind named (「魔法で作って欲しい」): the kind comes from the talk before (carry.ts) */
const MAKE_ANY = /作って|つくって|作りたい|つくりたい|作れる|つくれる|創って|魔法で|まほうで|生成して/;

/** client 2026-12-09: asking for the DJ booth itself (the radio magic's booth) */
export const BOOTH = /((DJ|ＤＪ|dj|ディージェー|でぃーじぇー)(ブース)?(を|が|の)?(やりたい|したい|する|やる|やろう|やらせて|出して|だして|ひらいて|開いて|ひらく|開く|使いたい|つかいたい|やってみたい|してみたい|練習|れんしゅう))|((DJ|ＤＪ|dj|ラジオ)?ブース(を|が)?(出して|だして|ひらいて|開いて|ひらく|開く|使いたい|つかいたい|どこ|ある))|ラジオブース|DJブース|ＤＪブース/i;

/**
 * What a request in the Moon atelier's chat asks for (M-R210): plain keyword matching, no model. More than one kind,
 * or none at all, is ambiguous — {bati} asks back. Words that only change the last thing made ("もっと明るく",
 * "やり直して") are a refinement of the newest card.
 */
const WORDS: [AtelierKind, RegExp][] = [
  ['look', /ペルソナ|姿|見た目|プロフィール|アイコン|自分の顔/],
  ['bati', /着せ?[替か]え|着替え|きせかえ|きがえ|変身|コスプレ/],
  // R12: seeing / finding a picture needs a clear search word (SEE); 「画像を作って」 is art (detect sorts them)
  ['image', /画像|がぞう|写真|しゃしん|絵|イラスト|いらすと|見せて|みせて|picture|photo|image/i],
  ['lookup', /調べ|しらべ|教えて|おしえて|ってなに|って何|とは[？?]?$|知りたい|しりたい/],
  ['voice', /コロリン|ころりん|つぶや|メモ/],
  ['art', ART],
  ['song', /曲|きょく(?!せん|げい)|歌|うた|音楽|おんがく|ソング|BGM|ＢＧＭ|メロディ|バラード|ラップ|ボカロ|アニソン|主題歌|ジングル|\bsong\b|\bmusic\b|\btrack\b/i],
  ['video', /映像|えいぞう|MV|ＭＶ|ムービー|むーびー|動画|どうが|ビデオ|\bvideo\b|\bmovie\b/i],
  ['radio', /ラジオ|らじお|番組/],
  // client 2026-12-09: 「DJブース出して」「DJやりたい」「ブースひらいて」 open the radio booth (the radio magic's card opens it);
  // a DJ talked about (「DJってなに？」「DJっぽい曲」) is not
  ['radio', BOOTH],
  // client 2026-11-25: a book (a story chapter by chapter) and a small game
  ['novel', /小説|しょうせつ|物語|ものがたり|お話(を|に|が|、|。|！|$)|おはなし(を|に|が|、|。|$)|(?<!日|見|絵)本(を|に|が|、|。|！|$)|(?<!スペル)ブック/],
  ['game', /ゲーム|げーむ/],
  // story 2026-11-25: グッズ — a kind of goods with one of your arts on it
  ['goods', GOODS_WORD],
];

const REFINE = /もっと|やり直|やりなお|ちがう|違う|変えて|かえて|にして|っぽく|明るく|暗く|元気に|静かに|かわいく|かっこよく|足して|入れて/;

export type Intent =
  | { kind: 'find'; star: boolean; mark?: ItemMarkId; planet?: BluenaPlanet }
  | { kind: 'make'; what: AtelierKind; content: string }
  | { kind: 'refine'; content: string }
  | { kind: 'ask'; options: AtelierKind[] }
  | { kind: 'talk'; content: string }
  /** R12: 「魔法で作って欲しい」 — making, no kind named */
  | { kind: 'makeAny'; content: string };

/** the words around the keyword: 「」 quotes win, otherwise the request with the "make a …" part taken off */
export function contentOf(text: string): string {
  const q = text.match(/[「『"](.+?)[」』"]/);
  if (q) return q[1].trim();
  // R12: a greeting before the request is not what to make (「ヤッホー画像を作って…」)
  const t = text.replace(/^(ヤッホー|やっほー|やっほ|ヤッホ|ねえバティ|ねえ|ねぇ|ねー|あのね|あの|えっと|バティ)[、,！!\s　ー〜]*/, '').trim();
  // R12: the description after the request (「画像を作って欲しいんだけど、空飛ぶクジラが…」) is what to make
  const m = REQUEST.exec(t);
  if (m) {
    const after = t.slice(m.index + m[0].length).replace(/^[、。,.！!？?\s　]+/, '').trim();
    if (after.replace(/[、。！!？?\s　]/g, '').length >= 2) {
      const before = t
        .slice(0, m.index)
        .replace(/(画像|がぞう|写真|絵|イラスト|アート|曲|歌|音楽|動画|映像|MV|ムービー|本|小説|物語|ゲーム)$/i, '')
        .trim();
      return [before, after].filter(Boolean).join('、').replace(/[！!。]+$/, '');
    }
  }
  return t
    .replace(/(を|で|の)?(作って|つくって|作りたい|つくりたい|作る|つくる|描いて|かいて|お願い|おねがい|ください|して|ちょうだい)(欲しい|ほしい|ください|くれる|くれない)?(な|の|よ|ね)?[？?！!。]*$/, '')
    .replace(/(を|が|の)?(欲しい|ほしい)[な！!。]*$/, '')
    .trim();
}
/** 「〇〇を作って欲しいんだけど」: the making words, with what may follow them */
const REQUEST = /(を|で|の|が)?(作って|つくって|描いて|かいて|作りたい|つくりたい|描きたい|作れる|つくれる|生成して)(欲しい|ほしい|ください|くれる|くれない|ちょうだい|もらえる|みて)?(ん?だ?けど|んですけど|んだが|が|な|の|よ|ね)?[？?！!。、]*/;

/**
 * M-R236 §4: 「★がついた曲、見せて」「♠の画像、出して」 — show your works with a ★ / a mark (a mark by its sign, its
 * name, or the name you gave it), of one planet when its kind is named. Asking to see, with no ★ or mark, is not this.
 */
const FIND = /見せ|みせ|出して|だして|探して|さがして|見たい|みたい|どれ|一覧|リスト|教えて/;
const STAR = /[★☆⭐]|星(が|の)?つい|ほし(が|の)?つい|お気に入り|おきにいり/;
const MARK_WORDS: [ItemMarkId, RegExp][] = [
  ['spade', /♠|♤|スペード/],
  ['diamond', /♦|♢|ダイヤ/],
  ['heart', /♥|♡|❤|ハート/],
  ['club', /♣|♧|クラブ/],
];
const FIND_PLANET: [BluenaPlanet, RegExp][] = [
  ['saturn', /コロリン|ころりん|つぶやき/],
  ['jupiter', /アート|絵|画像|写真|イラスト/],
  ['mercury', /曲|歌|うた/],
  ['mars', /映像|MV|ＭＶ|ムービー|動画/i],
  ['venus', /ラジオ|番組/],
];
export function detectFind(text: string, names?: MarkNames): Extract<Intent, { kind: 'find' }> | null {
  const t = text.trim();
  if (!FIND.test(t)) return null;
  const star = STAR.test(t);
  let mark = MARK_WORDS.find(([, re]) => re.test(t))?.[0];
  if (!mark && names) mark = (Object.entries(names) as [ItemMarkId, string][]).find(([, n]) => n && n.length >= 1 && new RegExp(`${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(の|が|で|しるし)`).test(t))?.[0];
  if (!star && !mark) return null;
  return { kind: 'find', star, mark, planet: FIND_PLANET.find(([, re]) => re.test(t))?.[0] };
}

/**
 * client 2026-12-09 (Bati QA): words ABOUT a kind that ask for nothing — 「絵が下手なんだよね」「歌うの好き」「昨日MV見た」
 * 「推しの新曲よかった」 started the making ({bati} asked 「どんな絵にする？」). Feelings, past and ongoing doings are talk.
 */
const ABOUT_ONLY = /(好き|すき|大好き|嫌い|きらい|苦手|にがて|下手|へた|上手|じょうず|うまい|得意|見た|観た|見てる|観てる|見てた|聞いた|聴いた|きいた|聞いてる|聴いてる|聞いてた|聴いてた|してた|してる|やってた|やってる|読んだ|読んでる|だった|でした|よかった|良かった|おもしろかった|面白かった|楽しかった|たのしかった|ばっかり|ばかり|してるだけ|だけ|なんだよね|だよね|だよな|ってさ)(よ|ね|な|わ|の|ー|[。！!、…]|$)/;
/** 「画像って何？」「MVってなんの略？」「コロリンってなに」: what a word means is a question, never a making */
const WHAT_IS = /(って|とは)(なに|何|なん|どういう|どんな)|とは[？?]?$|の略/;

export function detect(text: string, hasCard: boolean, names?: MarkNames): Intent {
  // R13: プロンプト / 呪文 / 指示文 are the spell
  const t = spellSaid(text.trim());
  const found = detectFind(t, names);
  if (found) return found;
  {
    const web0 = WEB.test(t);
    const making0 = MAKE.test(t.replace(NOT_MAKING, '')) && !web0;
    if (!making0 && WHAT_IS.test(t)) return { kind: 'make', what: 'lookup', content: t };
    if (!making0 && !SEE.test(t) && !web0 && ABOUT_ONLY.test(t)) return { kind: 'talk', content: t };
    // 「さっきの絵もっと明るくして」: a change of the work on the table, even when it names its kind
    if (hasCard && !making0 && REFINE.test(t) && /さっき|いまの|今の|この|その|それ|これ/.test(t)) return { kind: 'refine', content: t };
  }
  let kinds = [...new Set(WORDS.filter(([, re]) => re.test(t)).map(([k]) => k))];
  // R12 (client): a picture to SEE needs a search word and no making word (「絵を見せて」「パンダの写真ある？」); with a
  // making word it is art (「画像を作って欲しい」「イラストほしい」「え、かいて」); with neither, a picture word is art too
  // client 2026-12-09: 「ネットから画像を引っ張ってきてほしい」「画像を作るんじゃなくて、食べ物の画像を見たい」 started the art
  // magic every time — a picture from the web, or a making said not to be wanted, is seeing, never making
  const web = WEB.test(t);
  const making = MAKE.test(t.replace(NOT_MAKING, '')) && !web;
  const seeing = (SEE.test(t) || web) && !making;
  if (kinds.includes('image')) {
    if (seeing) kinds = kinds.filter((k) => k !== 'art' && k !== 'lookup');
    else kinds = kinds.filter((k) => k !== 'image');
  }
  // 「描き方を教えて」 is a question
  if (kinds.includes('lookup') && /(方|かた)(を|って|が)?(教えて|おしえて|知りたい|しりたい)/.test(t)) kinds = ['lookup'];
  else if (kinds.includes('lookup') && making) kinds = kinds.filter((k) => k !== 'lookup');
  // 「お話をかいて」 is a book (かいて = 書いて); a drawing word beside another kind with no picture named goes with it
  if (kinds.includes('art') && kinds.length > 1 && !ART_WORD.test(t) && !KANA_E.test(t)) kinds = kinds.filter((k) => k !== 'art');
  // 「姿を変身」 is the look
  if (kinds.includes('look') && kinds.includes('bati') && !/バティ|着せ?かえ|着替え/.test(t)) kinds = kinds.filter((k) => k !== 'bati');
  if (kinds.includes('video') && kinds.includes('song')) kinds = kinds.filter((k) => k !== 'song'); // 「この曲のMV」
  // 「この絵でトートを作って」: the art is what goes on the goods
  if (kinds.includes('goods')) kinds = kinds.filter((k) => k !== 'art' && k !== 'image' && (k !== 'game' || !/グッズ/.test(t)));
  if (kinds.includes('radio') && kinds.includes('song')) kinds = kinds.filter((k) => k !== 'song'); // 「曲を流すラジオ」
  if (kinds.length === 1) return { kind: 'make', what: kinds[0], content: contentOf(t) };
  if (kinds.length > 1) return { kind: 'ask', options: kinds };
  if (hasCard && REFINE.test(t)) return { kind: 'refine', content: t };
  if (MAKE_ANY.test(t)) return { kind: 'makeAny', content: contentOf(t) };
  // a question is a lookup; anything else is just talk ({bati} asks what to do with it)
  // client 2026-12-09 (Bati QA): a phone drops the 「？」 — question words alone make it a question too
  if (/[？?]$|なに|なんで|どうして|いつ|どこ|(何|なん)(キロ|メートル|時|日|人|歳|才|個|回|円|色|語|年|分)|どういう意味|どれ(くらい|ぐらい)|どの(くらい|ぐらい)|いくら|いくつ|だれ|誰|どんな(料理|食べ物|意味|味|場所|人)/.test(t)) return { kind: 'make', what: 'lookup', content: t };
  return { kind: 'talk', content: t };
}

/** how each kind is said in a chip / a line */
export const KIND_WORD: Record<AtelierKind, string> = {
  look: 'ペルソナ',
  bati: '着せかえ・変身',
  lookup: '調べもの',
  image: '絵を見る',
  voice: 'コロリン',
  art: 'アート',
  song: '曲',
  video: '映像（MV）',
  radio: 'ラジオ番組',
  novel: '本',
  game: 'ゲーム',
  // M-R387 (client 2026-12-02): the goods' making is called by its magic's name (the shop, obolo商店, stays)
  goods: MAGIC.craft.name,
};

/** the request names only the kind (「アートを作って」): {bati} asks what it should be */
export function isBare(content: string): boolean {
  let t = content;
  for (const [, re] of WORDS) t = t.replace(new RegExp(re.source, 'g' + re.flags.replace('g', '')), '');
  // R12: the request's own words (欲しい / 魔法で / お願い / ヤッホー …) say nothing about what to make either
  t = t.replace(/ヤッホー|やっほー|やっほ|ねえ|ねぇ|バティ|魔法|まほう|欲しい|ください|ちょうだい|お願い|おねがい|んだけど|けど|なにか|何か|なんか|一つ|ひとつ|一枚|いちまい|描|かい/g, '');
  // 「新しく曲を作って」 (M-R253 §1: a new card) names only the kind too
  return t.replace(/新しく|あたらしく|別の|べつの|もう一つ|もうひとつ/g, '').replace(/[をのでとにがはもへ、。！!？?\s　]|作|つく|して|ほしい|たい/g, '').length < 2;
}

/**
 * {bati}'s short lines around the making.
 * PLACEHOLDER (P-ATELIER-5): UI stand-ins until the story script writes them.
 */
export const ASK: Record<AtelierKind, string> = {
  look: 'どんなふうに変える？',
  bati: 'どんなかっこうにする？',
  lookup: 'なにを調べる？',
  image: 'なんの絵を見る？',
  voice: 'なんてつぶやく？',
  art: 'どんな絵にする？',
  song: 'どんな曲にする？ 歌にしたいことを話して',
  video: 'どんな映像にする？',
  radio: '番組の名前は？',
  novel: 'どんなお話にする？',
  game: 'どんなゲームにする？',
  goods: 'どんなグッズにする？',
};
export const DONE: Record<AtelierKind, string> = {
  look: 'どう？ 気に入ったら〔これにする〕。「もっと…」で、まだ変えられるよ',
  bati: 'どう？ 似合ってる？',
  lookup: '',
  image: '',
  voice: 'コロリンになったよ。ブルーナにしまったよ',
  art: 'できたよ。ブルーナにしまったよ。「もっと明るく」みたいに言えば、描き直すね',
  song: 'できたよ。聴いてみて。ブルーナにしまったよ',
  video: 'できたよ。ブルーナにしまったよ',
  radio: 'ラジオブースができたよ。〔ラジオブースをひらく〕から、きみの曲を紹介して流そう',
  // (books and games say CRAFT_LINES after they are made)
  novel: '',
  game: '',
  // (goods say GOODS_LINES)
  goods: '',
};

/**
 * iPad feedback: {bati}'s opening in the atelier is a short greeting — no 「なにをする？」 and no row of kinds (you ask
 * in words; 「なにをする？」 and the kinds still come when the words were not understood). `returning`: the first talk of a
 * visit when there were talks before → 「おかえり！」; otherwise the two やっほー in turn (`turn`: 0 / 1). No name → the
 * plain one. Returns the line as written ({neo} filled by the caller, after {bati}'s manner). A story step never shows it (the day's script lines are said as written).
 * PLACEHOLDER (P-ATELIER-5): UI words, not from the script.
 */
export const GREETINGS = { hello: 'やっほー！', helloName: 'やっほー、{neo}！', back: 'おかえり！' } as const;
export function greetingOf({ neo, returning, turn }: { neo?: string | null; returning: boolean; turn: number }): string {
  if (returning) return GREETINGS.back;
  if (turn % 2 === 1 && neo) return GREETINGS.helloName;
  return GREETINGS.hello;
}

/**
 * client 2026-11-24 → 2026-11-30: does a message want a picture beside its answer? Only when the member asks for one or
 * wants to see something (「見せて」「写真ある？」「どんな見た目？」…) — a question about facts gets words only, as does a
 * worry, a feeling or a health question. The same rule as the server's (@obolo/shared asksForPicture).
 */
export function wantsPicture(text: string): boolean {
  return asksForPicture(text);
}

/**
 * R13 fix (client 2026-11-25: 「曲を作るのをやめて画像を作りたい」 while a song's spell waited for its yes — {bati} took it as
 * a change of the song's spell). While a spell waits: words that call the making off (やめて / やめる / キャンセル / なしで
 * / いらない / もういい …, about the making itself, not a talisman: 「ピアノはやめて」 is a change) drop it; words that ask
 * for another kind (画像 / 絵 / イラスト / アート, 動画 / MV, 本 / 小説, ゲーム, コロリン, ラジオ … with a making word, 「〜にして」
 * 「〜にしたい」「〜がいい」, or 「やっぱり〜」) drop it and start that kind (its words carried over). Null: a change of the spell.
 */
/** how {bati} names a kind in a short line (「曲はやめて、絵にしよう」) */
export const KIND_NOUN: Record<AtelierKind, string> = { look: 'ペルソナ', bati: '着せかえ', lookup: '調べもの', image: '絵', voice: 'コロリン', art: '絵', song: '曲', video: '動画', radio: 'ラジオ', novel: '本', game: 'ゲーム', goods: 'グッズ' };
export type SpellTurn = { cancel: true } | { switchTo: AtelierKind; content: string };
const CANCEL = /やめ(?:て|る|た|とく|ておく|とこ|ましょう|よう|よっか|ます)?(?:[。！!、\s　]|$|て|よ|ね|な|わ|に|で|ちゃ)|止めて|キャンセル|きゃんせる|なしで|無しで|なしに|いらない|要らない|いらん|もういい|中止|とりやめ|取りやめ/;
const OTHER_KIND: [AtelierKind, RegExp][] = [
  ['art', /画像|がぞう|絵(?!本)|イラスト|アート|写真|しゃしん|ピクチャ/],
  ['video', /動画|どうが|映像|えいぞう|MV|ＭＶ|ムービー|ビデオ/i],
  ['song', /曲|きょく(?!せん|げい)|歌(?!詞|声)|うた(?!う|って|い)|音楽|おんがく|ソング|BGM|ＢＧＭ/i],
  ['novel', /小説|しょうせつ|物語|ものがたり|お話|おはなし|(?<!日|見|絵)本(?!当|気)|ブック/],
  ['game', /ゲーム/],
  ['voice', /コロリン|ころりん|つぶやき/],
  ['radio', /ラジオ|らじお|番組/],
  ['goods', GOODS_WORD],
];
/** what is said about the making itself (「曲を作るのを」「やっぱり」「これ」): nothing about a talisman */
const ABOUT_IT = /曲|歌|うた|音楽|画像|がぞう|絵|イラスト|アート|写真|動画|映像|MV|ＭＶ|ムービー|ビデオ|小説|物語|お話|本|ゲーム|コロリン|ラジオ|番組|作る|つくる|作り|つくり|作成|生成|の|を|は|が|も|やっぱり|やっぱ|やはり|これ|それ|この|その|今回|今日|スペル|全部|ぜんぶ|もう|うーん|ううん|いや|じゃあ|えっと|ごめん|ごめんね|ちょっと|今の|いまの|やつ|[、。！!？?\s　ー〜]/gi;
const WANT_KIND = (re: RegExp) => new RegExp(`(?:${re.source})(?:系|の方|のほう)?(?:に(?:して|したい|しよう|する|変え|かえ|チェンジ)|が(?:いい|ほしい|欲しい|作りたい|つくりたい)|を?(?:作|つく|描|かい|生成)|で(?:お願い|おねがい|いい))`, re.flags.replace('g', ''));
const firstOf = (t: string, current: AtelierKind) =>
  OTHER_KIND.filter(([k]) => k !== current)
    .map(([k, re]) => ({ k, at: t.search(re) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)[0]?.k;
export function spellPendingTurn(text: string, current: AtelierKind): SpellTurn | null {
  const t = spellSaid(text.trim());
  const c = t.match(CANCEL);
  const before = c ? t.slice(0, c.index) : '';
  const about = c ? !before.replace(ABOUT_IT, '').length : false;
  const after = c ? t.slice(c.index! + c[0].length) : t;
  const other = (s: string) => {
    const it = detect(s, false);
    if (it.kind === 'make' && it.what !== current && it.what !== 'lookup') return it.what === 'image' && current !== 'art' && MAKE.test(s) ? 'art' : it.what;
    return firstOf(s, current);
  };
  const contentFor = (s: string, k: AtelierKind) => {
    const it = detect(s, false);
    const raw = it.kind === 'make' && it.what === k ? it.content : contentOf(s);
    return raw
      .replace(/^(やっぱり|やっぱ|やはり|それより|じゃあ)[、\s　]*/, '')
      .replace(/(系|の方|のほう)?(に(して|したい|しよう|する)?|がいい|が(ほしい|欲しい))[！!。]*$/, '')
      .trim();
  };
  // 「曲を作るのをやめて画像を作りたい」「やめて、動画にして」
  if (c && about) {
    const k = after.trim() ? other(after) : undefined;
    return k ? { switchTo: k, content: contentFor(after, k) } : { cancel: true };
  }
  // 「やっぱり画像」「画像にして」「動画がいい」「ゲームを作りたい」
  const k = other(t);
  if (!k) return null;
  const re = OTHER_KIND.find(([x]) => x === k)?.[1];
  if ((re && WANT_KIND(re).test(t)) || (/やっぱり|やっぱ|やはり|それより/.test(t) && !!re && re.test(t))) return { switchTo: k, content: contentFor(t, k) };
  return null;
}

/** client 2026-11-24: answered by {bati} in the talk (no menu, no card): plain talk and lookups */
export const conversational = (it: Intent) => it.kind === 'talk' || (it.kind === 'make' && it.what === 'lookup');
