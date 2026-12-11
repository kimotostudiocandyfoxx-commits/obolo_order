/**
 * {bati2} (半月編): its two tones and its voice. No imports here: apps/web/scripts/story-voices.ts reads this file by
 * path, without an install (like batiFixedVoice.ts). Re-exported by ./halfMoon.
 */

/** the season of a {bati2} (its egg) */
export type Bati2Season = 'winter' | 'summer';


export type Bati2Tone = 'winter' | 'summer';
export type Bati2VariantSet = Record<Bati2Tone, string>;

/**
 * Keyed by the script line as written (the middle tone). Winter: calm, a little cool, short praise 「……いいね」.
 * Summer: bright and hot, praise 「最高！」. One person, 僕, short and reliable either way; the sentence count never
 * changes. H1〜H6 add the lines of their scenes here (append only).
 */
export const BATI2_VARIANTS: Record<string, Bati2VariantSet> = {
  '……やあ。待たせたね、{name}。': { winter: '……やあ。待たせたね、{name}。', summer: 'やあ！　待たせたね、{name}！' },
  '僕の名前は、{bati2}。これから、よろしく。': { winter: '僕の名前は、{bati2}。……これから、よろしく。', summer: '僕の名前は、{bati2}！　これから、よろしく！' },
  'よろしく、先輩。': { winter: '……よろしく、先輩。', summer: 'よろしく、先輩！' },
  '8つ覚えたら、ハーフムーン。一緒に行こう。': { winter: '8つ覚えたら、ハーフムーン。……一緒に行こう。', summer: '8つ覚えたら、ハーフムーン！　一緒に行こう！' },
  // H2 (HALF-S003 / S005 / S007): the praise and the promises in each tone (the rest: bati2RuleTone)
  'いいね。じゃあ、そこに、僕と{name}を描こう。': { winter: '……いいね。じゃあ、そこに、僕と{name}を描こう。', summer: '最高！　じゃあ、そこに、僕と{name}を描こう！' },
  '……ここ、いつか、本当に行こう。': { winter: '……ここ、いつか、本当に行こう。', summer: 'ここ、いつか、本当に行こう！' },
  '……動いた。ここが、いちばん、いい。': { winter: '……動いた。ここが、いちばん、いい。', summer: '動いた！　ここが、いちばん、最高！' },
  '中級ムービー魔法は、絵を、本当に動かせるんだ。': { winter: '……中級ムービー魔法は、絵を、本当に動かせるんだ。', summer: '中級ムービー魔法は、絵を、本当に動かせるんだ！' },
  'でも、マナをたくさん使う。だから、いちばんの場面を、1つだけ選ぼう。': { winter: 'でも、マナをたくさん使う。……だから、いちばんの場面を、1つだけ選ぼう。', summer: 'でも、マナをたくさん使う！　だから、いちばんの場面を、1つだけ選ぼう！' },
  'よし。中級ムービー魔法で、動かそう。': { winter: '……よし。中級ムービー魔法で、動かそう。', summer: 'よし！　中級ムービー魔法で、動かそう！' },
  '……続きが、読みたくなる本だ。': { winter: '……続きが、読みたくなる本だ。', summer: '続きが、めちゃくちゃ読みたくなる本だ！' },
  '〈スペル〉——ここに、けしきを。': { winter: '〈スペル〉——ここに、けしきを。', summer: '〈スペル〉——ここに、けしきを。' },
  '〈スペル〉——ここに、しゅんかんを。': { winter: '〈スペル〉——ここに、しゅんかんを。', summer: '〈スペル〉——ここに、しゅんかんを。' },
  '〈スペル〉——ここに、時間を。': { winter: '〈スペル〉——ここに、時間を。', summer: '〈スペル〉——ここに、時間を。' },
  '〈スペル〉——ここに、つづきを。': { winter: '〈スペル〉——ここに、つづきを。', summer: '〈スペル〉——ここに、つづきを。' },
  // H3 / H4 (HALF-S002 / S004 / S006): the praise in each tone (the rest: bati2RuleTone)
  '……3つとも、いいたねだ。': { winter: '……3つとも、いいたねだ。', summer: '3つとも、最高のたねだ！' },
  '……いいね。ちゃんと、気持ちが、のってる。': { winter: '……いいね。ちゃんと、気持ちが、のってる。', summer: '最高！　ちゃんと、気持ちが、のってる！' },
  '……最高だ。': { winter: '……いいね。', summer: '最高だ！' },
  '……つなぎ目、わからないくらいだ。': { winter: '……つなぎ目、わからないくらいだ。', summer: 'つなぎ目、わからないくらいだ！' },
  '〈スペル〉——ここに、こころを。': { winter: '〈スペル〉——ここに、こころを。', summer: '〈スペル〉——ここに、こころを。' },
  '〈スペル〉——ここに、しらべを。': { winter: '〈スペル〉——ここに、しらべを。', summer: '〈スペル〉——ここに、しらべを。' },
  // H6: HALF-S010 (ハーフムーンになった, M-R500) and HALF-CLOCK
  '……あのページ、半分だけ、読めそうだ。': { winter: '……あのページ、半分だけ、読めそうだ。', summer: 'あのページ、半分だけ、読めそうだ！' },
  '……ここまで、早かったね。': { winter: '……ここまで、早かったね。', summer: 'ここまで、早かったね！' },
  'その前に……3つ目のたまごが、待ってるみたいだ。': { winter: 'その前に……3つ目のたまごが、待ってるみたいだ。', summer: 'その前に……3つ目のたまごが、待ってるみたいだ！' },
  '水盤の時計が0になったら、教えるよ。それまで、好きな星で遊ぼう。': { winter: '水盤の時計が0になったら、教える。……それまで、好きな星で遊ぼう。', summer: '水盤の時計が0になったら、教えるよ！　それまで、好きな星で遊ぼう！' },
  '次の魔法、覚えられるよ。': { winter: '……次の魔法、覚えられるよ。', summer: '次の魔法、覚えられるよ！' },
  // H5: HALF-S008 (ゲーム) and HALF-S009 (クラフト)
  '{name}の曲で、リズムゲームを作ろう。': { winter: '{name}の曲で、リズムゲームを作ろう。', summer: '{name}の曲で、リズムゲームを作ろう！' },
  '1面は、最初の旅の曲。2面は、この前の曲。': { winter: '1面は、最初の旅の曲。……2面は、この前の曲。', summer: '1面は、最初の旅の曲！　2面は、この前の曲！' },
  'どんな世界で、遊ぶ？': { winter: '……どんな世界で、遊ぶ？', summer: 'どんな世界で、遊ぶ？' },
  '遊び方は？': { winter: '遊び方は？', summer: '遊び方は、どうする？' },
  'いいね。主役は、{name}。僕も、出るよ。': { winter: '……いいね。主役は、{name}。僕も、出るよ。', summer: '最高！　主役は、{name}。僕も、出るよ！' },
  '〈スペル〉——ここに、リズムを。': { winter: '〈スペル〉——ここに、リズムを。', summer: '〈スペル〉——ここに、リズムを！' },
  '……クリア。さすがだ。': { winter: '……クリア。さすがだ。', summer: 'クリア！　さすがだ！' },
  '上級になったら、もっと自由に、どんなゲームでも作れるよ。': { winter: '上級になったら、もっと自由に、どんなゲームでも作れる。', summer: '上級になったら、もっと自由に、どんなゲームでも作れるよ！' },
  '海王星に、飛ばそう。': { winter: '……海王星に、飛ばそう。', summer: '海王星に、飛ばそう！' },
  '{name}のお店に並べる物を、一つ作ろう。': { winter: '{name}のお店に並べる物を、一つ作ろう。', summer: '{name}のお店に並べる物を、一つ作ろう！' },
  '何を作る？　ペン、扇子、帽子、服……なんでもいい。': { winter: '何を作る？　ペン、扇子、帽子、服……なんでもいい。', summer: '何を作る？　ペン、扇子、帽子、服……なんでもいいよ！' },
  '{animal}っぽくする？': { winter: '……{animal}っぽくする？', summer: '{animal}っぽくする？' },
  '〈スペル〉——ここに、かたちを。': { winter: '〈スペル〉——ここに、かたちを。', summer: '〈スペル〉——ここに、かたちを！' },
  '……いい店になってきた。': { winter: '……いい店になってきた。', summer: 'いい店になってきた！' },
  '天王星に、飛ばそう。': { winter: '……天王星に、飛ばそう。', summer: '天王星に、飛ばそう！' },
};

/** HALF-CLOCK: {bati2}'s words when the next magic opens (the notice and the glowing card, H6) */
export const HALF_READY_LINE = '次の魔法、覚えられるよ。';

/** a {bati2} line in its egg's tone (a line without its pair: by the small rule below, never changed in meaning) */
export function bati2Line(text: string, tone: Bati2Tone | null | undefined): string {
  if (!tone) return text;
  const v = BATI2_VARIANTS[text];
  if (v) return v[tone];
  return bati2RuleTone(text, tone);
}

/** the fallback: winter quiets a closing 「！」 to 「。」, summer lifts a closing 「。」 to 「！」 (only the last one) */
export function bati2RuleTone(text: string, tone: Bati2Tone): string {
  if (tone === 'winter') return text.replace(/！(?=[」』]?$)/u, '。');
  return text.replace(/。(?=[」』]?$)/u, '！');
}

/** the praise word each tone uses (the script: winter 「……いいね」, summer 「最高！」) */
export const BATI2_PRAISE: Record<Bati2Tone, string> = { winter: '……いいね', summer: '最高！' };

/**
 * {bati2}'s voice (client 2026-12-11, round 2): eight non-human mascot voices made with ElevenLabs Voice Design
 * (scripts/half-probe/bati2-voices.mjs, kept on the account as `obolo-bati2-cand-<key>`), four per egg season:
 * cute / cool / mystic / genki. The client liked all eight and asked that the voice FIT THE LOOK: when a {bati2} is
 * born, its picture is looked at once (BATI2_VOICE_LOOK_PROMPT) and one of the four of its season is kept with it.
 * The season is the egg's; never a voice of the other season.
 */
export const BATI2_VOICE_STYLES = ['cute', 'cool', 'mystic', 'genki'] as const;
export type Bati2VoiceStyle = (typeof BATI2_VOICE_STYLES)[number];
/** the voice's key: the candidate id of round 2 (`winter-1-cute` … `summer-4-genki`) */
export type Bati2VoiceKey = `${Bati2Season}-${1 | 2 | 3 | 4}-${Bati2VoiceStyle}`;
export const bati2VoiceKey = (season: Bati2Season, style: Bati2VoiceStyle): Bati2VoiceKey =>
  `${season}-${(BATI2_VOICE_STYLES.indexOf(style) + 1) as 1 | 2 | 3 | 4}-${style}`;
export const BATI2_VOICE_KEYS: readonly Bati2VoiceKey[] = (['winter', 'summer'] as const).flatMap((s) => BATI2_VOICE_STYLES.map((st) => bati2VoiceKey(s, st)));
export const isBati2VoiceKey = (k: unknown): k is Bati2VoiceKey => typeof k === 'string' && (BATI2_VOICE_KEYS as readonly string[]).includes(k);
/** the season of a voice key */
export const bati2VoiceSeason = (k: Bati2VoiceKey): Bati2Season => (k.startsWith('summer') ? 'summer' : 'winter');
/** the voice's name on the ElevenLabs account (the id is looked up by this name; not a secret either way) */
export const BATI2_VOICE_NAME_PREFIX = 'obolo-bati2-cand-';
export const bati2VoiceName = (k: Bati2VoiceKey) => `${BATI2_VOICE_NAME_PREFIX}${k}`;
/** the light non-human finish the candidates were heard with (ffmpeg -af; the same as bati2-voices.mjs FINISH) */
export const BATI2_VOICE_FINISH: Record<Bati2Season, string> = {
  winter: 'rubberband=pitch=1.12:formant=shifted,aecho=0.8:0.6:38|71:0.18|0.10,chorus=0.7:0.85:40:0.25:0.3:2,highshelf=f=7000:g=2,atempo=1.08',
  summer: 'rubberband=pitch=1.10:formant=shifted,chorus=0.75:0.85:30:0.3:0.35:1.6,aecho=0.85:0.5:24:0.08,lowshelf=f=220:g=1.5,atempo=1.08',
};
/** the speaker the story's pre-made {bati2} lines are kept under: voiceKey(bati2StoryVoice(key), act, text-as-written) */
export const bati2StoryVoice = (k: Bati2VoiceKey) => `バティ2:${k}`;

/** what the cheap vision model is asked about the picked form (one word back) */
export const BATI2_VOICE_LOOK_PROMPT = [
  'This is a small fantasy mascot creature (a partner born from an egg). Choose the speaking voice that fits how it LOOKS:',
  'cute = sweet, soft, round, gentle, girlish or baby-like;',
  'cool = composed, sharp, sleek, proud, boyish or knightly;',
  'mystic = dreamy, ethereal, mysterious, elegant, magical;',
  'genki = lively, sporty, mischievous, bold, full of energy.',
  'Answer with exactly one word: cute, cool, mystic or genki.',
].join(' ');

/** the style out of the model's answer (null: no clear answer) */
export function bati2StyleOf(answer: string | null | undefined): Bati2VoiceStyle | null {
  const t = (answer ?? '').toLowerCase();
  const hits = BATI2_VOICE_STYLES.filter((st) => new RegExp(`\\b${st}\\b`).test(t));
  return hits.length === 1 ? hits[0] : null;
}

/** a style that never changes for the same seed (a {bati2} born before the look was read, or the model away) */
export function bati2StyleFallback(seed: string): Bati2VoiceStyle {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  return BATI2_VOICE_STYLES[h % BATI2_VOICE_STYLES.length];
}

/** the voice of a {bati2}: the kept one, else the season's fallback by its id */
export function bati2VoiceOf(r: { id: string; season: Bati2Season; voice?: string | null }): Bati2VoiceKey {
  if (isBati2VoiceKey(r.voice) && bati2VoiceSeason(r.voice) === r.season) return r.voice;
  return bati2VoiceKey(r.season, bati2StyleFallback(r.id));
}


/**
 * client 2026-12-11 (the voice coverage audit, design/style-ac/bati2-audit): the one-word question above gave every
 * winter form "cute" and every summer form "genki" (32 of 32) — six of the eight voices were never used. Round 2 asks
 * for a score of each voice, tells the model to judge the face, pose and details rather than the season's colours, and
 * the form's own design leans the pick a little (BATI2_FORM_VOICE_LEAN, +0.5 — it decides near ties).
 */
export const BATI2_VOICE_LOOK_PROMPT_V2 = [
  'This is a small fantasy companion creature (a partner born from an egg). Rate how well each of four speaking voices fits how it LOOKS, from 1 to 5.',
  'Be decisive: use the whole range, and give 5 to at most one voice.',
  'cute = sweet, soft, round, gentle, girlish or baby-like, shy smile;',
  'cool = composed, sharp, sleek, proud, boyish or knightly, calm eyes, cape or crown;',
  'mystic = dreamy, ethereal, mysterious, elegant, glowing crystal / aurora / lantern / starlight details;',
  'genki = lively, sporty, mischievous, bold, big open grin, raised fist or jumping pose.',
  'Ignore the season colours (icy blue / white or warm orange / gold): judge the face, expression, pose, accessories and silhouette.',
  'Answer ONLY a JSON object like {"cute":3,"cool":2,"mystic":4,"genki":1}.',
].join(' ');

/**
 * each of the egg's four forms (look/bati2.ts bati2Plans, by its id) has its own vibe — in the AC births it is painted
 * that way (bati2PromptAc: the face, pose and air of the vibe), so the four forms look different and each one's voice
 * is designed with it. The audit round 2 showed the season's single mood made the vision model answer cute (winter) /
 * genki (summer) for all 32; the designed vibe is the answer, the model only overrides it when the look clearly does
 * not fit (its score for the vibe under 3).
 */
export const BATI2_FORM_VOICE_LEAN: Record<string, Bati2VoiceStyle> = {
  'winter-1': 'cute', // こなゆき: a knitted scarf, snowflake marks
  'winter-2': 'mystic', // ひょうか: frost-crystal tips, a glowing lantern
  'winter-3': 'cool', // オーロラ: a winter cape with a snowflake clasp
  'winter-4': 'genki', // ふゆのよる: a crown of frost, romping in the snow
  'summer-1': 'cute', // ひだまり: a fluttering cream cape, a sun mark
  'summer-2': 'mystic', // なつぞら: sunset accents, little sparkles of light
  'summer-3': 'cool', // ほむら: a flame-like crest
  'summer-4': 'genki', // まつり: a festival sash
};

/**
 * the style out of round 2's scores and the form's vibe: the vibe when the look fits it (score ≥ 3), else the best
 * score (the vibe +0.5 on near ties); null: no readable scores
 */
export function bati2StyleOfScores(answer: string | null | undefined, formId?: string): Bati2VoiceStyle | null {
  const m = (answer ?? '').match(/\{[\s\S]*?\}/);
  if (!m) return null;
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(m[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
  const lean = formId ? BATI2_FORM_VOICE_LEAN[formId] : undefined;
  if (lean && Number(j[lean]) >= 3 && BATI2_VOICE_STYLES.every((st) => Number.isFinite(Number(j[st])))) return lean;
  let best: Bati2VoiceStyle | null = null;
  let top = -Infinity;
  for (const st of BATI2_VOICE_STYLES) {
    const n = Number(j[st]);
    if (!Number.isFinite(n)) return null;
    const v = Math.max(1, Math.min(5, n)) + (st === lean ? 0.5 : 0);
    if (v > top) {
      top = v;
      best = st;
    }
  }
  return best;
}
