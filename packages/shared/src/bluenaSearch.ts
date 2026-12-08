import { z } from 'zod';

/**
 * client 2026-12-08 — ask {bati} inside the Bluena picker (「この前の夜っぽい曲」「青い絵」「アポロに送ったやつ」): the words
 * become a small filter over Bluena's own items (their title, kind, planet, when they were made, mood / genre / colour
 * tags, a lyrics snippet, who they went to or came from, and a short caption for a picture made once). Haiku turns the
 * words into the filter (one short JSON call); the rules below do it when the model cannot (and to answer at once while
 * it thinks). The matching is on the device: nothing of the member's items is sent to the model, only their words.
 */
export const BLUENA_KINDS = ['song', 'art', 'video', 'book', 'game', 'photo'] as const;
export type BluenaKind = (typeof BLUENA_KINDS)[number];

export const BluenaQuery = z.object({
  kinds: z.array(z.enum(BLUENA_KINDS)).max(6).optional(),
  /** words to find in the title / tags / caption / lyrics */
  words: z.array(z.string().trim().min(1).max(20)).max(6).optional(),
  /** moods / genres (night, calm, happy, sad, cool, cute, rock, ballad …) */
  moods: z.array(z.string().trim().min(1).max(16)).max(4).optional(),
  colours: z.array(z.string().trim().min(1).max(12)).max(3).optional(),
  planets: z.array(z.string().trim().min(1).max(12)).max(3).optional(),
  /** sent to / received from this person (a name as the member says it) */
  person: z.string().trim().min(1).max(20).optional(),
  /** made (or kept) within this many days */
  withinDays: z.number().int().min(1).max(3650).optional(),
  star: z.boolean().optional(),
});
export type BluenaQuery = z.infer<typeof BluenaQuery>;
export const BluenaQueryBody = z.object({ text: z.string().trim().min(1).max(80) });

/** one item as the search sees it */
export interface BluenaIndexed {
  title: string;
  kind: BluenaKind;
  planet?: string | null;
  createdAt: string;
  tags?: string[];
  caption?: string | null;
  lyrics?: string | null;
  people?: string[];
  star?: boolean;
}

const MOOD_WORDS: [RegExp, string][] = [
  [/夜|よる|ナイト|深夜|月夜/, 'night'],
  [/しっとり|おだやか|静か|しずか|落ち着|チル|ゆったり/, 'calm'],
  [/明る|あかる|楽し|たのし|元気|ハッピー|ノリノリ/, 'happy'],
  [/かなし|悲し|切な|せつな|泣/, 'sad'],
  [/かっこい|クール|かっけ/, 'cool'],
  [/かわい|キュート/, 'cute'],
  [/ロック/, 'rock'],
  [/バラード/, 'ballad'],
];
const COLOUR_WORDS: [RegExp, string][] = [
  [/青|あお|ブルー/, 'blue'],
  [/赤|あか|レッド/, 'red'],
  [/緑|みどり|グリーン/, 'green'],
  [/黄|きいろ|イエロー/, 'yellow'],
  [/紫|むらさき|パープル/, 'purple'],
  [/ピンク|桃色/, 'pink'],
  [/白|しろ|ホワイト/, 'white'],
  [/黒|くろ|ブラック/, 'black'],
  [/金|ゴールド/, 'gold'],
];
const KIND_WORDS: [RegExp, BluenaKind][] = [
  [/曲|うた|歌|ソング|音楽/, 'song'],
  [/絵|イラスト|画像/, 'art'],
  [/動画|ムービー|映像|MV/i, 'video'],
  [/本|小説|物語/, 'book'],
  [/ゲーム/, 'game'],
  [/写真|フォト/, 'photo'],
];
const PLANETS: [RegExp, string][] = [
  [/土星/, 'saturn'],
  [/木星/, 'jupiter'],
  [/水星/, 'mercury'],
  [/金星/, 'venus'],
  [/火星/, 'mars'],
  [/天王星/, 'uranus'],
  [/海王星/, 'neptune'],
  [/冥王星/, 'pluto'],
];

/** the words → a filter by rules (the fallback, and the instant first answer) */
export function ruleBluenaQuery(text: string): BluenaQuery {
  const t = text.normalize('NFKC');
  const q: BluenaQuery = {};
  const kinds = KIND_WORDS.filter(([re]) => re.test(t)).map(([, k]) => k);
  if (kinds.length) q.kinds = [...new Set(kinds)];
  const moods = MOOD_WORDS.filter(([re]) => re.test(t)).map(([, m]) => m);
  if (moods.length) q.moods = moods.slice(0, 4);
  const colours = COLOUR_WORDS.filter(([re]) => re.test(t)).map(([, c]) => c);
  if (colours.length) q.colours = colours.slice(0, 3);
  const planets = PLANETS.filter(([re]) => re.test(t)).map(([, p]) => p);
  if (planets.length) q.planets = planets;
  const person = t.match(/([\p{L}\p{N}ー・]{1,12}?)(?:に送った|へ送った|にあげた|からもらった|から来た|からの)/u);
  if (person) q.person = person[1].replace(/^(この前|前に|昨日|きのう)/, '');
  if (/今日|きょう/.test(t)) q.withinDays = 1;
  else if (/昨日|きのう/.test(t)) q.withinDays = 2;
  else if (/この前|最近|さいきん|こないだ/.test(t)) q.withinDays = 14;
  else if (/先週/.test(t)) q.withinDays = 14;
  else if (/先月/.test(t)) q.withinDays = 62;
  if (/お気に入り|★|スター/.test(t)) q.star = true;
  // what is left as plain words: 「」 quoted, else katakana / kanji words not used above
  const quoted = [...t.matchAll(/「([^」]{1,20})」/g)].map((m) => m[1]);
  if (quoted.length) q.words = quoted.slice(0, 6);
  return q;
}

/** how well an item matches (0 = not at all; higher first) */
export function bluenaScore(x: BluenaIndexed, q: BluenaQuery, now = Date.now()): number {
  if (q.kinds?.length && !q.kinds.includes(x.kind)) return 0;
  if (q.star && !x.star) return 0;
  if (q.withinDays && now - Date.parse(x.createdAt) > q.withinDays * 86_400_000) return 0;
  if (q.planets?.length && (!x.planet || !q.planets.includes(x.planet))) return 0;
  const hay = [x.title, x.caption ?? '', x.lyrics ?? '', ...(x.tags ?? [])].join(' ').toLowerCase();
  let s = 1;
  if (q.person) {
    if (!(x.people ?? []).some((p) => p.includes(q.person!) || q.person!.includes(p))) return 0;
    s += 3;
  }
  for (const w of q.words ?? []) if (hay.includes(w.toLowerCase())) s += 3;
  const soft = [...(q.moods ?? []), ...(q.colours ?? [])];
  let softHit = 0;
  for (const m of soft) if (hay.includes(m.toLowerCase())) softHit++;
  // moods / colours are soft (an item with no tags yet still shows, lower), unless nothing else narrows it
  if (soft.length && !softHit && !q.kinds?.length && !q.person && !q.words?.length) return 0;
  s += softHit * 2;
  return s;
}

/** the items for a filter, best first */
export function bluenaSearch<T extends BluenaIndexed>(items: readonly T[], q: BluenaQuery, now = Date.now()): T[] {
  return items
    .map((x) => ({ x, s: bluenaScore(x, q, now) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || b.x.createdAt.localeCompare(a.x.createdAt))
    .map((r) => r.x);
}

/** the model's prompt (one short JSON answer) */
export function bluenaQueryPrompt(text: string): string {
  return [
    'You turn a Japanese teenager\'s request to find something in their own collection into a JSON filter.',
    'Keys (all optional): kinds (song|art|video|book|game|photo)[], words string[] (exact words to find), moods string[] (English: night, calm, happy, sad, cool, cute, rock, ballad, dreamy, energetic), colours string[] (English colour names), planets string[] (saturn, jupiter, mercury, venus, mars, uranus, neptune, pluto), person string (a name they sent it to / got it from, as written), withinDays integer, star boolean.',
    'Answer with the JSON object only.',
    `Request: ${JSON.stringify(text)}`,
  ].join('\n');
}
