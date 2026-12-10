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
  // client 2026-12-02: the Moon plaza after the first chat
  no('あれは、、、{name}を招待した、{inviter}だ。'), // 「招待した」 without whom does not stand
  yes('{name}、、、手紙をもらったお返しに、一言、送ってみよう。', '手紙をもらったお返しに、一言、送ってみよう。'),
  // day 3 (D04-S002, D04-S002b)
  // M-R360 addendum: the mana explanation and Obolo Neo (the only place the name is said)
  yes('{name}たちは、まだ、体からマナを生成できない。', 'まだ、体からマナを生成できない。'), // M-R385: the rest of the line cut
  no('そんな{name}たちのことを、、、Obolo Neo、と呼ぶ。'), // 「そんな、、、ことを」 loses whom
  // M-R400 (D04-S007, the great hall): becoming Obolo Order lets the member invite too
  // days 4–6 (M-R401, client 2026-12-03: one block — the planet first, made in {bati}'s chat, the great hall at night)
  yes('、、、{name}が作った物も、もう、入っている。', '、、、作った物も、もう、入っている。'),
  // M-R442 (D05-S007): OBOLON hands over the spellbook
  yes('、、、そうだ。{name}に、渡したい物がある。', '、、、そうだ。渡したい物がある。'),
  // day 11 (D08-S002 … D08-S007) (Obolo Order early, from the settings)
  yes('、、、{name}は、どうする。', '、、、どうする。'), // M-R472–M-R491: the Earth temple, by the celestial globe
  // Obolo Order early, from the settings (SYS-S002; M-R360: OBOLON says what MONBAN said on Bluena's screen)
  // the invitation (SYS-S004)
  no('、、、{name}のマナジェムも、、、誰かが、贈ったものだ。'), // 「マナジェムも、、、」: whose gem is lost
  // after the journey (M-END-S001)
];

/**
 * Lines the app still plays that the script of M-R472–M-R491 (a1c383a6) no longer has: kept for their nameless voice
 * until the day that plays them is brought up to the new script (story plan WP2 / WP5) — then delete them here.
 */
export const OBOLON_NAME_LINES_RETIRING: readonly ObolonNameLine[] = [
  yes('、、、Obolo Order になれば、、、{name}も、誰かを招待できるようになる。', '、、、Obolo Order になれば、、、誰かを招待できるようになる。'),
  no('、、、飛ばしたアートを見たくなったら、いつでも木星に行け。{name}の木も、もう、生えている。'), // 「木も」 alone loses whose
  no('、、、飛ばした曲を聴きたくなったら、いつでも水星に行け。{name}の島も、もう、浮かんでいる。'), // 「島も」 alone loses whose
  no('、、、決めるのは、{name}だ。'),
  yes('、、、{name}。1日目、宇宙に行きたいか、\n聞いたな。', '、、、1日目、宇宙に行きたいか、\n聞いたな。'), // M-R403
  yes('、、、{name}は、もう、八つの星を、渡ってきた。', 'もう、八つの星を、渡ってきた。'),
  yes('、、、そうだ。Obolo Orderになると、毎月、{name}の体から、マナが湧く。{bati}と、ずっと、作れる。', '、、、そうだ。Obolo Orderになると、毎月、体から、マナが湧く。'), // M-R416: the short SYS-S002
  yes('、、、{name}。星が、灯ってきたな。', '、、、星が、灯ってきたな。'), // M-R403
];

const byText = new Map([...OBOLON_NAME_LINES, ...OBOLON_NAME_LINES_RETIRING].map((l) => [l.text, l]));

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
