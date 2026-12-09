/**
 * Client 2026-12-09: while {bati} looks something up he dances his search magic (TalkScene `dancing`) with one line,
 * instead of a status text. The talk's reply comes in one piece, so the screen guesses: a message that reads like a
 * lookup starts the dance at once; any other wait longer than SEARCH_DANCE_AFTER_MS turns into it too (a long wait is
 * almost always a web search). Pure: searchDance.test.ts.
 */

export const SEARCH_DANCE_LINE = 'サーチ魔法ダンス♪';
/** an ordinary answer comes well before this */
export const SEARCH_DANCE_AFTER_MS = 2800;

const LOOKUP = /(調べ|しらべ|検索|けんさく|ググ|ぐぐ|ネットで|ネットから|最新|ニュース|天気|てんき|何時から|何時まで|営業|値段|いくら|有名な|おすすめ|オススメ|ランキング|どこにある|どこで|いつから|いつまで|最近の|今年の|今日の|見つけて|探して|さがして)/;
/** greetings and feelings never search (the same rule as {bati}'s prompt) */
const CHAT = /^(おはよ|こんにち|こんばん|おやすみ|ありがと|やっほ|ただいま|ひま|つかれ|疲れ|うれし|嬉し|かなし|悲し)/;

/** whether the member's words read like a web lookup */
export function looksLikeLookup(text: string): boolean {
  const t = text.replace(/^(ねえ|ねぇ|ねー)?\s*(バティ|ばてぃ)[、,\s]*/u, '').trim();
  if (!t || CHAT.test(t)) return false;
  return LOOKUP.test(t);
}
