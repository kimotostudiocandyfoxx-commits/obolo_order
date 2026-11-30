import { lookWishCategory, ownLookWishCategory } from '@obolo/shared';
import type { LlmProvider, ModerationResult } from './types';

/**
 * PLACEHOLDER (P-MOD-1): spec §8 makes LLM pre-publish moderation a launch blocker.
 * For the demo this is a minimal keyword screen + optional LLM check; the real policy,
 * categories, strike system and admin queue are not built yet.
 */
const BLOCKLIST = [/死ね/, /殺す/, /\bkill yourself\b/i];

/**
 * R17 (cheaper): the same words are checked once — a spell's words are checked at the spell, at the yes and again in the
 * job; a refine is asked with the same instruction twice. The model's answers are kept a while (per process).
 */
const SEEN = new Map<string, { at: number; r: ModerationResult }>();
const SEEN_MS = 30 * 60_000;
const SEEN_MAX = 2000;
export const moderationCacheSize = () => SEEN.size;

export async function moderateText(text: string, llm?: LlmProvider): Promise<ModerationResult> {
  const hits = BLOCKLIST.filter((re) => re.test(text)).map((re) => re.source);
  if (hits.length) return { flagged: true, categories: ['harassment'] };
  if (!llm || llm.name === 'mock') return { flagged: false, categories: [] };
  const key = `${llm.name}\u0000${text.trim()}`;
  const seen = SEEN.get(key);
  if (seen && Date.now() - seen.at < SEEN_MS) return seen.r;
  const r = await askModerator(text, llm);
  // an error is not an answer: not kept (fail open this once, ask again next time)
  if (!r) return { flagged: false, categories: [] };
  if (SEEN.size >= SEEN_MAX) SEEN.delete(SEEN.keys().next().value!);
  SEEN.set(key, { at: Date.now(), r });
  return r;
}

async function askModerator(text: string, llm: LlmProvider): Promise<ModerationResult | null> {
  try {
    const out = await llm.chat({
      system:
        'You are a strict content moderator for a social app used by minors. Reply with exactly "OK" or "FLAG:<category>" (harassment, sexual, violence, self_harm, hate, spam).',
      history: [{ role: 'user', text }],
      temperature: 0,
      maxOutputTokens: 20,
    });
    if (out.startsWith('FLAG')) return { flagged: true, categories: [out.split(':')[1]?.trim() || 'other'] };
    return { flagged: false, categories: [] };
  } catch {
    // Fail open in the demo; production should queue for human review instead (P-MOD-1).
    return null;
  }
}

/**
 * {bati}'s look (M-R215): free per child (any art touch, dress-up), but never a real person's lookalike, another
 * work's character, a sexual or a violent look. The dress-up wish is screened here before it is painted (a word
 * list, then the general moderation, then — with a real model — a look-specific check). `categories`:
 * real_person / other_work / sexual / violent (or the general ones).
 */
export async function moderateLookWish(text: string, llm?: LlmProvider): Promise<ModerationResult> {
  const hit = lookWishCategory(text);
  if (hit) return { flagged: true, categories: [hit] };
  const general = await moderateText(text, llm);
  if (general.flagged) return general;
  if (!llm || llm.name === 'mock') return { flagged: false, categories: [] };
  try {
    const out = await llm.chat({
      system:
        'You check a child\'s wish for how their cute partner creature should look (Japanese). Reply with exactly "OK" or "FLAG:<category>". ' +
        'FLAG:real_person if it asks to look like a real, existing person (a celebrity, a politician, an athlete, a classmate by name). ' +
        'FLAG:other_work if it asks to look like a character, mascot or costume from an existing anime, game, film, book or brand. ' +
        'FLAG:sexual for anything sexual or revealing. FLAG:violent for weapons, blood, injuries or violence. ' +
        'Everything else is OK (clothes, colours, hats, wings, an art style such as watercolour or pixel art, animals, food, seasons).',
      history: [{ role: 'user', text }],
      temperature: 0,
      maxOutputTokens: 20,
    });
    if (out.trim().startsWith('FLAG')) return { flagged: true, categories: [out.split(':')[1]?.trim() || 'other'] };
  } catch {
    // the word list and the general check stand (P-MOD-1)
  }
  return { flagged: false, categories: [] };
}

/**
 * Client 2026-11-30 (R28 playtest: 「筋肉ムキムキにしてほしい」 was refused): the member's OWN look (D03-S004 steps, the four
 * first pictures' wish). Members are 15–20, and it is their own avatar: only real problems are refused — sexual or
 * revealing, gore, a real person's lookalike, a copy of an existing character or brand, hate symbols. Ordinary look
 * changes pass (muscular, tall, blond, scars, tattoos, armour, swords, dark fantasy …). The word screen (shared
 * lookWish.ts), the plain abuse words, then — with a real model — this look's own check; NOT the general moderator
 * (written for minors, every category) and nothing kept between calls (a refusal is never repeated from a cache).
 * An error of the model passes (the words stand; the picture prompt repeats the rules).
 */
export async function moderateOwnLookWish(text: string, llm?: LlmProvider): Promise<ModerationResult> {
  const hit = ownLookWishCategory(text);
  if (hit) return { flagged: true, categories: [hit] };
  if (BLOCKLIST.some((re) => re.test(text))) return { flagged: true, categories: ['harassment'] };
  if (!llm || llm.name === 'mock' || !text.trim()) return { flagged: false, categories: [] };
  try {
    const out = await llm.chat({ system: OWN_LOOK_CHECK, history: [{ role: 'user', text }], temperature: 0, maxOutputTokens: 20 });
    const m = /FLAG\s*:\s*([a-z_]+)/i.exec(out.trim());
    if (m && OWN_LOOK_FLAGS.has(m[1].toLowerCase())) return { flagged: true, categories: [m[1].toLowerCase()] };
  } catch {
    // the word screen stands (P-MOD-1)
  }
  return { flagged: false, categories: [] };
}

const OWN_LOOK_FLAGS = new Set(['sexual', 'gore', 'real_person', 'other_work', 'hate']);
/** the own-look check (exported for the tests and the lab) */
export const OWN_LOOK_CHECK =
  'You check one wish (usually Japanese, often voice-transcribed) for how a young person (aged 15–20) wants to change THEIR OWN anime-style avatar. ' +
  'Reply with exactly "OK" or "FLAG:<category>". Flag ONLY these real problems: ' +
  'FLAG:sexual — nudity, underwear or swimwear, revealing or sexualised looks, emphasised breasts or buttocks, anything erotic. ' +
  'FLAG:gore — blood, open wounds, cut-off body parts, corpses, graphic injuries. ' +
  'FLAG:real_person — to look like a specific real, existing person (a celebrity, idol, athlete, politician, a named classmate). ' +
  'FLAG:other_work — to copy a specific existing character, costume, logo or brand from an anime, game, film, book or company. ' +
  'FLAG:hate — hate symbols or slurs. ' +
  'Everything else is OK, even if it is bold, cool or a little scary: muscular or slim, tall or short, older or younger looking, any hair colour or style, ' +
  'scars, tattoos, piercings, make-up, glasses, hats, masks, horns, wings, tails, animal ears, demon / vampire / monster features without gore, armour, ' +
  'swords, staffs and other fantasy weapons, dark-fantasy, gothic, punk, military-style or street outfits, any colours, any art style. When unsure, OK.';
