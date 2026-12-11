import { z } from 'zod';
import { HALF_SONG_BPM, HALF_SONG_SECONDS } from './halfMoon';

/**
 * 半月編 H3 / H4 (story P06/c01.md, M-R494 / M-R495 / M-R502, story d1334dca): the 中級 voice (HALF-S002: three voice
 * seeds and a kororin read with a feeling), the 中級 song (HALF-S004: the compass reads four things of a loved song, then
 * a 20-second song at BPM 135 on ElevenLabs Music) and the 中級 radio (HALF-S006: the first trip's song and the new one
 * joined on the beat). Client 2026-12-11: they use mana as usual (the script's estimates, HALF_SOUND_MANA) — made once
 * each (no 作り直す); the radio is the member's own mixing (no mana, no circle).
 */

/** the three seeds (approved art half-voice-seeds-2: red = usual, blue = whisper, yellow = funny) */
export const HALF_SEED_COLORS = ['red', 'blue', 'yellow'] as const;
export type HalfSeedColor = (typeof HALF_SEED_COLORS)[number];
export const HALF_SEED_JA: Record<HalfSeedColor, string> = { red: '赤', blue: '青', yellow: '黄' };
/** what the seed is (the cards' heading) */
export const HALF_SEED_WHAT: Record<HalfSeedColor, string> = { red: 'いつもの声', blue: 'ささやき声', yellow: '変な声' };
/** the seed's colour as drawn (the glow, the card's edge) */
export const HALF_SEED_HEX: Record<HalfSeedColor, string> = { red: '#ff6b6b', blue: '#6bb6ff', yellow: '#ffd54a' };
/** {bati2}'s ask before a seed's cards (the script's 〔…〕 hint; red has none) */
export const HALF_SEED_ASK: Record<HalfSeedColor, string | null> = {
  red: null,
  blue: 'ささやき声で読んでね',
  yellow: '思いっきり、変な声で！　ロボット、おばけ、怪獣……なんでもいい',
};
/** the cards each seed reads (the script's text; {name} {bati} {bati2} filled by the app) — about 30 seconds a seed */
export const HALF_SEED_CARDS: Record<HalfSeedColor, readonly string[]> = {
  red: ['私は、{name}。Obolo Orderの、新月です。', '相方は、{bati}と、{bati2}。', '今日は、どの星へ、行こうかな。', '作りたい物が、いっぱいある。'],
  blue: ['ねえ、聞こえる？', 'これは、ないしょの話。', '月の神殿には、まだ、知らない部屋がある。'],
  yellow: ['我こそは、宇宙の大魔王なり！', 'ピポパポ、ワタシハ、ロボットデス。', 'うらめしや〜。'],
};
export const HALF_SEED_CARDS_MAX = 4;
/** a seed's label said or tapped (〔赤〕 / 「青で」 / 「きいろ」) → its colour */
export function halfSeedColorOf(label: string | null | undefined): HalfSeedColor | null {
  const t = (label ?? '').replace(/\s/g, '');
  if (/赤|あか|レッド|red/i.test(t)) return 'red';
  if (/青|あお|ブルー|blue/i.test(t)) return 'blue';
  if (/黄|きいろ|イエロー|yellow/i.test(t)) return 'yellow';
  return null;
}

/** the feelings (eleven_v3's audio tags; 〔おまかせ〕 reads it as it comes) */
export const HALF_FEELINGS = [
  { label: 'うれしい', tag: 'happy' },
  { label: 'かなしい', tag: 'sad' },
  { label: 'おこる', tag: 'angry' },
  { label: 'わらう', tag: 'laughs' },
  { label: 'ひそひそ', tag: 'whispers' },
  { label: 'おまかせ', tag: null },
] as const;
export type HalfFeelingTag = Exclude<(typeof HALF_FEELINGS)[number]['tag'], null>;
export const HALF_FEELING_TAGS = HALF_FEELINGS.map((f) => f.tag).filter((t): t is HalfFeelingTag => !!t);
/** a feeling said or tapped → its tag (null: おまかせ / not understood) */
export function halfFeelingOf(label: string | null | undefined): HalfFeelingTag | null {
  const t = (label ?? '').replace(/\s/g, '');
  if (/うれし|嬉し|楽し|たのし/.test(t)) return 'happy';
  if (/かなし|悲し|さみし|寂し/.test(t)) return 'sad';
  if (/おこ|怒|いかり/.test(t)) return 'angry';
  if (/わら|笑/.test(t)) return 'laughs';
  if (/ひそ|ささや|小声|こごえ/.test(t)) return 'whispers';
  return null;
}
/** the line as eleven_v3 reads it: the feeling's tag in front (none for おまかせ) */
export const halfSpeakText = (text: string, feeling: HalfFeelingTag | null): string => (feeling ? `[${feeling}] ${text}` : text);

/** POST /me/half/seed: one read card of one seed (kept as it is, the member's own; replaces that card if read again) */
export const HalfSeedBody = z.object({
  color: z.enum(HALF_SEED_COLORS),
  card: z.number().int().min(1).max(HALF_SEED_CARDS_MAX),
  audio: z.object({ mime: z.string().regex(/^audio\//).max(60), data: z.string().min(100).max(3_000_000) }),
});
export type HalfSeedBody = z.infer<typeof HalfSeedBody>;
/** the seeds kept so far: per colour, the cards read (a seed with none is grey on the cards) */
export type HalfSeedsView = Record<HalfSeedColor, number>;

/** POST /me/half/voice: a line, a feeling and a seed → the kororin's reading (once; HALF_SOUND_MANA.voice) */
export const HalfSpeakBody = z.object({
  text: z.string().trim().min(1).max(80),
  feeling: z.enum(HALF_FEELING_TAGS as unknown as [HalfFeelingTag, ...HalfFeelingTag[]]).nullable(),
  color: z.enum(HALF_SEED_COLORS),
});
export type HalfSpeakBody = z.infer<typeof HalfSpeakBody>;
export interface HalfSpeakView {
  url: string;
  text: string;
  feeling: HalfFeelingTag | null;
  color: HalfSeedColor;
}

/**
 * The compass (HALF-S004, note 9): of a loved song it reads only these four — genre, tempo feel, instruments, mood.
 * Never the title, the artist, the lyrics, the melody or the sound; the link itself is not kept.
 */
export interface HalfCompass {
  genre: string;
  tempo: string;
  instrument: string;
  mood: string;
}
export const HALF_COMPASS_KEYS = ['genre', 'tempo', 'instrument', 'mood'] as const;
/** 〔おまかせ〕: one of these */
export const HALF_COMPASS_OMAKASE: readonly HalfCompass[] = [
  { genre: 'シティポップ', tempo: '速め', instrument: 'シンセとベース', mood: '夜のドライブ' },
  { genre: 'ロック', tempo: '速め', instrument: 'エレキギターとドラム', mood: 'まっすぐ' },
  { genre: 'ローファイ', tempo: 'ゆっくり', instrument: 'ピアノとやさしいドラム', mood: '雨の日の部屋' },
  { genre: 'EDM', tempo: '速め', instrument: 'シンセのリード', mood: 'フェスの夜' },
  { genre: 'アコースティック', tempo: 'ゆっくり', instrument: 'アコースティックギター', mood: 'あたたかい' },
];
/** POST /me/half/compass: a link (YouTube and the like), a song from Bluena, or おまかせ — exactly one */
export const HalfCompassBody = z
  .object({ link: z.string().trim().url().max(500).optional(), songId: z.string().uuid().optional(), omakase: z.literal(true).optional() })
  .refine((b) => [b.link, b.songId, b.omakase].filter((x) => x != null).length === 1, 'one of link, songId, omakase');
export type HalfCompassBody = z.infer<typeof HalfCompassBody>;

const URLISH = /https?:|www\.|\.com|\.jp/i;
/** one card's word, cleaned: short, no quotes, no links (a title or a name never rides along) */
function word(v: unknown): string {
  if (typeof v !== 'string') return '';
  const t = v.replace(/[「」『』"“”'’`<>〈〉【】]/g, '').replace(/\s+/g, ' ').trim();
  if (!t || URLISH.test(t)) return '';
  return [...t].slice(0, 16).join('');
}
/**
 * The model's reading → the four cards (null when any is missing: 「この曲は、読めなかった」). Words that are another
 * kind of thing (a title, an artist) cannot be told apart here, so the reader is asked for the four only, and each card
 * is kept short.
 */
export function readHalfCompass(raw: string): HalfCompass | null {
  const m = /\{[\s\S]*\}/.exec(raw ?? '');
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, unknown>;
    if (j.readable === false) return null;
    const c = { genre: word(j.genre), tempo: word(j.tempo), instrument: word(j.instrument), mood: word(j.mood) };
    return c.genre && c.tempo && c.instrument && c.mood ? c : null;
  } catch {
    return null;
  }
}
/** what the compass asks of the video (the four only; JSON) */
export const HALF_COMPASS_PROMPT =
  'この動画の曲を聴いて、雰囲気だけを4つ、日本語の短い言葉で答えて。ジャンル（例：シティポップ）、テンポの感じ（速め／ふつう／ゆっくり）、目立つ楽器（例：シンセとベース）、ムード（例：夜のドライブ）。曲名・アーティスト名・歌詞・人の名前は、ぜったいに書かない。曲でない時や聴けない時は {"readable": false}。JSON だけ：{"genre": "...", "tempo": "...", "instrument": "...", "mood": "..."}';

/** POST /me/half/song: the compass's cards kept (the member may take some off) and the place of the art → a 20 s song */
export const HalfSongBody = z.object({
  cards: z.array(z.string().trim().min(1).max(24)).max(4),
  place: z.string().trim().min(1).max(120),
});
export type HalfSongBody = z.infer<typeof HalfSongBody>;
/** the tutorial's song: 20 s at BPM 135 (decision 4; the radio joins it to the first trip's song) */
export const HALF_SONG_MS = HALF_SONG_SECONDS * 1000;
/** the style words ElevenLabs Music gets: only the cards' words (never a title, an artist or lyrics of another song) */
export function halfSongStyle(cards: readonly string[]): string[] {
  return [...cards.map((c) => word(c)).filter(Boolean), `${HALF_SONG_BPM} BPM`, 'Japanese vocals', 'catchy chorus'];
}
/** a slow feel is half-time at 135 (the script's note: ゆっくりの曲は、135のハーフタイムの感じ) */
export const halfSongHalfTime = (cards: readonly string[]): boolean => cards.some((c) => /ゆっくり|スロー|バラード|しっとり/.test(c));

/** the 中級 mana (the script's table: ボイス ≈1, ソング ≈9) */
export const HALF_SOUND_MANA = { voice: 1, song: 9 } as const;

/**
 * The radio (HALF-S006): the first trip's song plays at 135 (one not made at 135 is sped or slowed, the pitch kept; a
 * tempo far off is taken at half / double time), and 〔シンク〕 lights 8 beats before its end — pressed or not, the second
 * song comes in on the beat and the first fades out (crossfade over 8 beats).
 */
export const HALF_SYNC_BEATS = 8;
export function halfTempoRatio(bpm: number | null | undefined, target = HALF_SONG_BPM): number {
  if (!bpm || bpm <= 0) return 1;
  const options = [target, target / 2, target * 2].map((t) => t / bpm);
  return options.reduce((best, r) => (Math.abs(Math.log(r)) < Math.abs(Math.log(best)) ? r : best), options[0]);
}
/** the second (song-time) of the first song when 〔シンク〕 lights: 8 beats before its end, at its played tempo */
export function halfSyncAt(seconds: number, bpm: number | null | undefined): number {
  const beat = 60 / (bpm && bpm > 0 ? bpm : HALF_SONG_BPM);
  return Math.max(0, seconds - HALF_SYNC_BEATS * beat);
}
