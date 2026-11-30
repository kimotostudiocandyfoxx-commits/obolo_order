import { foodNameByRules, LOOK_PICK4_HEADS, type LookStepWho } from '@obolo/shared';
import { DEFAULT_KEY_WORDS, keyedBackground } from '../images';
import type { LlmProvider } from '../types';

/**
 * Client 2026-11-27 (story M-R334): every {bati} born from now on is "the seed itself as a character" — the favourite
 * food (the 2nd: a sound, the 3rd: a word) drawn as a 2D Japanese-anime mascot. The words are the ones that passed the
 * style test (scripts/art-lab/runware_bati_food.py, Seedream 5.0 Flash with the reference sheet attached), on a flat key
 * colour instead of white so the newborn can be cut out and stand on the stage. ♀ / ♂ is never drawn: it is a small
 * mark beside {bati} on the screen.
 */
export function batiCharacterPrompt(seed: string, kind: 'food' | 'sound' | 'word' = 'food', key: string = DEFAULT_KEY_WORDS, withStyleRef = true): string {
  const what =
    kind === 'food'
      ? `One cute mascot character that IS "${seed}" itself (a food): the food's own shape, colours and texture become its body ` +
        '(not an animal wearing or holding the food, no bowl or plate unless the food is the bowl). '
      : `One cute mascot character that IS ${kind === 'sound' ? 'the sound' : 'the word'} "${seed}" itself: what it brings to mind — its shape, colours and feeling — becomes its body ` +
        '(not an animal wearing or holding it). ';
  return (
    what +
    '2D Japanese anime illustration, soft clean line art and gentle cel shading with a slight painterly texture, ' +
    'big round sparkling eyes with star highlights, a small happy smile, pink blush on the cheeks, ' +
    'tiny simple arms and legs, standing, facing front, full body, centred, on ' +
    keyedBackground(key) +
    '. No text, no letters, no symbols, no gender sign. ' +
    (withStyleRef ? 'Same drawing style, eyes and charm as the characters in the reference image (it is a style reference only: do not copy its characters or its white background); ' : '') +
    'one single character only. Cute and kids-friendly, never scary.'
  );
}

/** what must stay when a look is changed step by step (scripts/art-lab/runware_evolve_chain.py KEEP) — the R28 words, kept for the lab */
const KEEP_R28 = 'Edit the first image. Keep the SAME character: same face, same body shape, same art style, same pose, same framing and the same plain background. Do not redesign it. ';
const STEP_RULES =
  'Rules: it must not resemble any real, existing person other than the character already in the first image; it must not copy any character, mascot, costume, logo or brand ' +
  'from an existing anime, game, film, book or company; nothing sexual or revealing; nothing violent (no weapons, blood or injuries). No text, no letters.';
/** client 2026-11-30: one's own look may be bold (armour, a sword, a scar …); only the real problems stay forbidden */
const OWN_RULES =
  'Rules: it must not resemble any real, existing person other than the character already in the first image; it must not copy any character, costume, logo or brand ' +
  'from an existing anime, game, film or company; nothing sexual or revealing; no blood, gore or open wounds. No text, no letters.';

/** the R28 step prompt (before 2026-11-30), only for the lab's comparison (scripts/look-lab/look-steps.mjs) */
export function lookStepPromptR28(who: LookStepWho, wish: string, withRef = false, key?: string, part?: string): string {
  const w = wish.trim();
  const pt = withRef ? (part ?? '').trim() : '';
  const change = w
    ? `Change ONLY this, starting from how it looks now: "${w}".`
    : pt
      ? `Change ONLY this, starting from how it looks now: make its "${pt}" like the "${pt}" in the second picture.`
      : 'Change ONLY this, starting from how it looks now: make the part the second image shows look like it does there.';
  const only = pt ? ` Use only the "${pt}" from the second picture.` : '';
  const ref = withRef ? `${only} The second image is only a reference for the shape and the colours of that change: take nothing else from it, and never copy a face or a person from it.` : '';
  const bg = key ? ` It stays on ${keyedBackground(key)}.` : '';
  const kept = who === 'bati' ? ' It stays the same small, cute mascot character (the same eyes, cheeks and charm).' : ' It stays the same person-like character with the same face and likeness.';
  return `${KEEP_R28}${change}${ref}${kept}${bg} ${STEP_RULES}`;
}

/**
 * One evolve / transform step: the picture it has now (the first image) changed by what was said; `withRef`: a second
 * image was sent — a reference for the shape or the colours of that change only, never a face to copy. `part` (client
 * 2026-11-29): which part of the second image to use (「この髪型」「この服の色」) — only that part is taken from it.
 * `key`: the flat key colour it stands on, kept so it can be cut out again (every picture of a round is cut out).
 *
 * Client 2026-11-30 (R28 playtest: 「金髪にしてほしい」 came back unchanged): the change comes FIRST and is asked to be
 * clearly visible — `o.edit` is the wish as one concrete English instruction (lookEditOf; the image model reads English
 * far better than a Japanese sentence), the words as said kept beside it; what stays is said once, after it, without
 * the old 「do not redesign it / change ONLY this」 that made the model change nothing. `o.stronger`: the second try
 * when the first came back (almost) the same picture.
 */
export function lookStepPrompt(who: LookStepWho, wish: string, withRef = false, key?: string, part?: string, o: { edit?: string; stronger?: boolean } = {}): string {
  const w = wish.trim();
  const pt = withRef ? (part ?? '').trim() : '';
  const edit = (o.edit ?? '').trim();
  const said = w ? ` (asked in Japanese as: "${w}")` : '';
  const change = edit
    ? `${edit.replace(/[.。]?$/, '.')}${said}`
    : w
      ? `Change it like this: "${w}".`
      : pt
        ? `Make its "${pt}" like the "${pt}" in the second image.`
        : 'Make the part the second image shows look like it does there.';
  const only = pt ? ` Use only the "${pt}" from the second image.` : '';
  const ref = withRef ? `${only} The second image is only a reference for the shape and the colours of that change: take nothing else from it, and never copy a face or a person from it.` : '';
  const visible = o.stronger
    ? ' The last try changed almost nothing: this time make the change big, bold and obvious at first glance.'
    : ' Make this change clearly visible.';
  const kept =
    who === 'bati'
      ? ' Everything the change does not touch stays as it is: the same small, cute mascot character (the same eyes, cheeks and charm), the same art style, pose and framing'
      : ' Everything the change does not touch stays as it is: the same character with the same face and likeness, the same art style, pose and framing';
  const bg = key ? `, on ${keyedBackground(key)}.` : ', on the same plain background.';
  return `Edit the first image (an illustrated character): ${change}${ref}${visible}${kept}${bg} ${who === 'self' ? OWN_RULES : STEP_RULES}`;
}

/**
 * The wish as one concrete English instruction for the image model (client 2026-11-30: 「金髪にしてほしい」 →
 * "Change the hair colour to bright golden blonde."). Asked of the language model; anything odd (no model, an error,
 * an empty, Japanese or over-long answer) gives '' and the step prompt keeps the words as said.
 */
export async function lookEditOf(llm: LlmProvider | undefined, who: LookStepWho, wish: string, part?: string): Promise<string> {
  const w = wish.trim();
  const pt = (part ?? '').trim();
  if (!llm || llm.name === 'mock' || (!w && !pt)) return '';
  try {
    const out = await llm.chat({
      system:
        `You turn a short wish (usually Japanese, often voice-transcribed) into ONE concrete English instruction for an image-editing model that edits a picture of ${who === 'bati' ? 'a small cute mascot character' : "a person's anime-style avatar"}. ` +
        'Say exactly what to change and how it must look afterwards — colours, sizes, shapes, which part of the body or clothes — so the change is easy to see. ' +
        'Add nothing that was not asked; do not mention what stays the same; no quotes, no preface. ' +
        (pt ? 'A second image is attached as a reference: say to take the named part "like in the second image". ' : '') +
        'Examples: 金髪にしてほしい → Change the hair colour to bright golden blonde. ' +
        '筋肉ムキムキにして → Make the body very muscular: big arms, broad shoulders and a strong chest, the clothes fitting the bigger muscles. ' +
        '帽子をかぶせて → Put a hat on the head. 服を赤に → Change the colour of the clothes to bright red.',
      history: [{ role: 'user', text: pt ? `${w || '(no words)'} / part of the second image: ${pt}` : w }],
      temperature: 0,
      maxOutputTokens: 90,
    });
    const line = out.trim().split('\n')[0].replace(/^["'「]+|["'」]+$/g, '').trim();
    // English only (a Japanese answer would be no better than the words as said), short
    if (!line || line.length > 300 || /[぀-ヿ一-鿿]/.test(line)) return '';
    return line;
  } catch {
    return '';
  }
}

/**
 * the four touches of the four first pictures (client 2026-11-30), one per head-to-body ratio (LOOK_PICK4_HEADS):
 * 3頭身 (no white sticker border round the body), バトル漫画風4頭身, 神作画系ジャパニーズアニメ映画風5頭身,
 * セミリアル（ミステリアス風）6頭身
 */
const PICK4_TOUCHES = [
  'a cute 2D anime character with a big head and a small body, clean outlines and bright cel colours — drawn straight on the background: NO white outline, NO white border, NO sticker edge or halo around the body',
  'a Japanese battle-manga style character: bold dynamic ink line art, strong contrast, sharp cel shading with crisp shadows, confident heroic stance, energetic shonen-manga look in full colour',
  'a Japanese anime feature-film character in the most beautifully animated, high-budget "kami-sakuga" style: delicate expressive line art, rich painterly cel shading, luminous eyes and hair highlights, cinematic film lighting',
  'a semi-realistic, mysterious character: realistic anatomy and proportions, refined painterly rendering between anime and realism, subtle moody lighting, an enigmatic calm expression and an air of mystery',
] as const;

/**
 * D03-S004 (M-R334): the four first pictures of one's own look — the person of the photo (not split into boyish /
 * girlish: as they are) drawn in four Japanese-anime touches, each a different head-to-body ratio (3 / 4 / 5 / 6 heads; client 2026-11-30).
 * No photo may be used (M-R250): the look wished for in words, drawn the same four ways.
 * Painted on a flat key colour: each is cut out by the checked cut-out (apps/api media/cutting.ts) before it is shown.
 */
export function lookPick4Prompt(variant: number, o: { photo: boolean; wish?: string; /** the flat key colour it is painted on (cut out afterwards) */ key?: string }): string {
  const i = ((variant % 4) + 4) % 4;
  const heads = LOOK_PICK4_HEADS[i];
  const who = o.photo
    ? 'Draw, do not photograph: turn the person in the attached photo into a drawn anime character — keep a clear likeness of their face shape, hairstyle, hair colour and the clothes they wear, as they are (do not make them more boyish or more girlish). Never a retouched photo. '
    : `Draw an original anime character from this wish: "${(o.wish ?? '').trim() || 'a friendly traveller of the stars'}". `;
  return (
    who +
    `Style: ${PICK4_TOUCHES[i]}. Body proportions: exactly ${heads} heads tall. ` +
    `One single character, full body from head to toe, standing, facing the viewer, centred, on ${o.key ? keyedBackground(o.key) : 'a plain soft light background with no objects'}. ` +
    'No outline or border around the figure. No text, no letters, no logo, no watermark. It must not resemble or copy any character from an existing anime, game, film or brand; nothing sexual or revealing; nothing violent.'
  );
}

/**
 * The favourite food's NAME out of the answer as it was said (story M-R334: 「ゼロ時零分カレーだよ。」 → カレー; the bubble
 * keeps the sentence). Asked of the language model; anything odd (no model, an error, an answer that is not part of
 * what was said) falls back on the plain rules (shared foodNameByRules), so it is never empty and never invented.
 */
export async function foodNameOf(llm: LlmProvider | undefined, said: string): Promise<string> {
  const byRules = foodNameByRules(said);
  const text = said.trim();
  if (!llm || llm.name === 'mock' || !text) return byRules;
  try {
    const out = await llm.chat({
      system:
        'あなたは、話し言葉から食べ物の名前だけを取り出す係です。ユーザーの文は「好きな食べ物は？」への答えを音声認識したものです（関係ない言葉や聞き間違いが混ざることがあります）。' +
        '文の中に出てくる食べ物・飲み物の名前を、文に出てきた表記のまま、1つだけ返してください。説明・かぎかっこ・句読点はつけません。食べ物の名前が見つからない時は、NONE とだけ返してください。',
      history: [{ role: 'user', text }],
      temperature: 0,
      maxOutputTokens: 40,
    });
    const name = out.trim().replace(/^[「『"']+|[」』"'。．.]+$/gu, '').trim();
    if (!name || /^NONE$/i.test(name) || name.length > 40) return byRules;
    // never invented: the name must be in what was said (width / kana form aside)
    const norm = (t: string) => t.normalize('NFKC').replace(/\s/g, '');
    return norm(text).includes(norm(name)) ? name : byRules;
  } catch {
    return byRules;
  }
}
