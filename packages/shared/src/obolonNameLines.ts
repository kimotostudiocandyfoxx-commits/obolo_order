/**
 * M-R357 (client 2026-11-29): OBOLON calls the member by name ({name}) instead of 「お前」. Such a line is said in the
 * member's own voice, made for them in the background (apps/api line-voice.service: right after the day-1 name is
 * given, and again when the name or its reading changes, every one of their {name} lines is queued).
 *
 * While that voice is not there yet the words are shown, and a voice plays only where the line still reads naturally
 * without the name: then its words without the name (`without`, pre-made like any line — design/story-voices-round9*.json)
 * play instead; otherwise the line has no voice. Decided line by line here (not by a rule), as written in the app
 * (the script's ／ as a line break). Every OBOLON line with {name} in the story is listed (obolonNameLines.test.ts).
 */
export interface ObolonNameLine {
  /** the line as written ({name} and the other names left in) */
  text: string;
  /** the line still reads naturally with the name (and its particle) left out */
  allowNameless: boolean;
  /** with allowNameless: the words said meanwhile, without the name — no names in them */
  without?: string;
}

const no = (text: string): ObolonNameLine => ({ text, allowNameless: false });
const yes = (text: string, without: string): ObolonNameLine => ({ text, allowNameless: true, without });

/** in story order (days 1–11, then the scenes from the settings) */
export const OBOLON_NAME_LINES: readonly ObolonNameLine[] = [
  // day 1 (D01-S006)
  no('{name}、、、か。'), // said only in the member's voice (needsVoice, POST /voice/lines/now)
  yes('{name}は、宇宙に、行ってみたいと思うか？', '宇宙に、行ってみたいと思うか？'),
  yes('実はな、{name}は、、、', '実はな、、、'),
  no('地球も、俺も、{name}も。\n想像しうる全てが\n宇宙、そこで生まれる。'), // 「地球も、俺も。」 leaves the member out
  // day 2 (D03-S003 … D03-S008)
  yes('ジョークじゃない。{name}たちも、魔法を使えるようになる。', 'ジョークじゃない。魔法を使えるようになる。'),
  yes('、、、{name}も、ペルソナ魔法を、唱えよう。', '、、、ペルソナ魔法を、唱えよう。'), // M-R375
  // client 2026-12-01: the own look is the planet gacha (D03-S004); the nameless words still need their voices made
  yes('、、、水に、顔が映らないようだ。言葉で、{name}の姿を教えてくれ。', '、、、水に、顔が映らないようだ。言葉で、姿を教えてくれ。'),
  yes('、、、{name}の好きな色は？', '、、、好きな色は？'),
  yes('、、、{name}の好きな星は？', '、、、好きな星は？'),
  yes('、、、器の水よ。{name}の姿を、呼び出せ。', '、、、器の水よ。姿を、呼び出せ。'),
  no('、、、どれが、{name}だ？'), // 「、、、どれが、だ？」 does not stand
  yes('この卵にマナと、愛が、加われば、、、{name}だけの旅の相方、バティが、生まれる。', 'この卵にマナと、愛が、加われば、、、旅の相方、バティが、生まれる。'),
  no('次は、、、{name}だ。好きな食べ物は？'), // the turn moves from KIMORIN to the member: the name is the point
  yes('{name}も、、、名前を、つけてやれ。', '名前を、つけてやれ。'),
  yes('{name}、{bati}。、、、こっちへ来い。', 'こっちへ来い。'),
  // client 2026-12-02: the Moon plaza after the first chat
  no('あれは、、、{name}を招待した、{inviter}だ。'), // 「招待した」 without whom does not stand
  yes('{name}、、、手紙をもらったお返しに、一言、送ってみよう。', '手紙をもらったお返しに、一言、送ってみよう。'),
  // the eggs grew (SYS-S003)
  yes('、、、{name}。たまごが、育った。', 'たまごが、育った。'),
  no('、、、最後のたまごは、、、{name}の言葉で、かえる。'), // 「、、、言葉で、かえる。」: whose words is lost
  // day 3 (D04-S002, D04-S002b)
  // M-R360 addendum: the mana explanation and Obolo Neo (the only place the name is said)
  yes('{name}たちは、まだ、体からマナを生成できない。', 'まだ、体からマナを生成できない。'), // M-R385: the rest of the line cut
  no('そんな{name}たちのことを、、、Obolo Neo、と呼ぶ。'), // 「そんな、、、ことを」 loses whom
  // M-R366 (D04-S007): the light day 3 — the オボロカード on the Moon plaza
  yes('もし、、、{name}の周りに、Obolo Orderがいるなら、、、ダチになって、チャットできる。', 'もし、、、周りに、Obolo Orderがいるなら、、、ダチになって、チャットできる。'),
  // days 4–7
  yes('、、、{name}は、ついに、アートを、作れるようになる。', 'ついに、アートを、作れるようになる。'),
  yes('、、、{name}。土星の言葉のなかで、形にしたくなったものは、あるか。', '土星の言葉のなかで、形にしたくなったものは、あるか。'),
  yes('、、、作ったアートは、飛ばせる。誰に見せるかは、{name}が、選べ。', '作ったアートは、飛ばせる。誰に見せるかは、選べ。'),
  yes('、、、{name}は、ついに、曲を、作れるようになる。', 'ついに、曲を、作れるようになる。'),
  no('、、、習うより、慣れろ、だ。次は、{name}だ。'), // 「次は、だ。」 does not stand
  yes('、、、作った曲は、飛ばせる。誰に聴かせるかは、{name}が、選べ。', '作った曲は、飛ばせる。誰に聴かせるかは、選べ。'),
  yes('、、、{name}は、ついに、映像を、作れるようになる。', 'ついに、映像を、作れるようになる。'),
  yes('、、、作った映像は、飛ばせる。誰に見せるかは、{name}が、選べ。', '作った映像は、飛ばせる。誰に見せるかは、選べ。'),
  yes('、、、{name}は、ついに、ラジオを、作れるようになる。', 'ついに、ラジオを、作れるようになる。'),
  yes('、、、作った番組は、飛ばせる。誰に聴かせるかは、{name}が、選べ。', '作った番組は、飛ばせる。誰に聴かせるかは、選べ。'),
  // days 8–10 (Pluto, Neptune, Uranus)
  yes('、、、{name}は、ついに、物語を、作れるようになる。', 'ついに、物語を、作れるようになる。'),
  yes('、、、{name}は、ついに、ゲームを、作れるようになる。', 'ついに、ゲームを、作れるようになる。'),
  yes('、、、{name}は、ついに、グッズを、作れるようになる。', 'ついに、グッズを、作れるようになる。'),
  // day 11 (D08-S002 … D08-S007) — 「、、、消えない。…」 also in SYS-S002 (Obolo Order early, from the settings)
  yes('、、、消えない。{name}たちは、もう、住人だ。作ったものも、届けたものも、そのままだ。', '消えない。もう、住人だ。作ったものも、届けたものも、そのままだ。'),
  no('、、、決めるのは、{name}だ。'),
  yes('{name}。1日目、宇宙に行きたいか、\n聞いたな。', '1日目、宇宙に行きたいか、\n聞いたな。'),
  yes('、、、{name}は、もう、八つの星を、渡ってきた。', 'もう、八つの星を、渡ってきた。'),
  // Obolo Order early, from the settings (SYS-S002; M-R360: OBOLON says what MONBAN said on Bluena's screen)
  yes('、、、{name}。旅の途中で、Obolo Orderに、なりたいのか。', '旅の途中で、Obolo Orderに、なりたいのか。'),
  no('Obolo Orderになると、、、{name}の体から、マナが湧くようになる。{bati}のマナも、切れなくなる。'), // {bati}'s name is in it too
  yes('、、、決めるのは、{name}だ。11日目まで、待っても、いい。', '11日目まで、待っても、いい。'),
  // the invitation (SYS-S004)
  no('{name}のマナジェムも、、、誰かが、贈ったものだ。'), // 「マナジェムも、、、」: whose gem is lost
  // after the journey (M-END-S001)
  yes('{name}。、、、星が、灯ってきたな。', '星が、灯ってきたな。'),
];

const byText = new Map(OBOLON_NAME_LINES.map((l) => [l.text, l]));

/** the listed line (undefined: not an OBOLON {name} line of the table) */
export const obolonNameLine = (text: string): ObolonNameLine | undefined => byText.get(text);

/**
 * What OBOLON says for a {name} line while the member's own voice of it is not made: its words without the name, or
 * null for no voice (a line that does not read naturally without the name, or one missing from the table).
 */
export function obolonNamelessWords(text: string): string | null {
  const l = byText.get(text);
  return l?.allowNameless && l.without ? l.without : null;
}
