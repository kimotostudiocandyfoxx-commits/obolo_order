/**
 * Client 2026-12-01: the food gacha of a {bati}'s birth (shared batiForms.ts). Four forms of one seed, each the food
 * itself × a creature shape, painted in the "kami" touch of the prototype (design/look-lab/bati-forms.json,
 * scripts/look-lab/bati-queue.mjs): a Japanese anime feature-film mascot, ~2–2.5 heads, cute and a bit funny, the food IS
 * the body, nothing scary, no writing. The rules come FIRST and the prompt stays short (a too-long prompt once had its
 * safety rules cut off at the end).
 */
import {
  BATI_BIRTH_FORMS,
  BATI_FORM_KEYS,
  BATI_SHAPES,
  batiPatternName,
  batiPresetOf,
  batiShape,
  batiShapesByHash,
  cleanBatiFormLine,
  cleanBatiFormName,
  type BatiFormKey,
} from '@obolo/shared';
import { keyedBackground } from '../images';
import type { LlmProvider } from '../types';

/** what the seed is (the first {bati}: a food; the grown eggs: a sound, a word, a wish read as a word) */
export type BatiFormSeedKind = 'food' | 'sound' | 'word';

/** one form decided before painting: its shape, name, the English body words and the key colour it is painted on */
export interface BatiFormPlan {
  id: string;
  shape: string;
  name: string;
  line?: string;
  /** the body words (a preset's as they are, else the shape's words with the model's short detail) */
  en: string;
  key: BatiFormKey;
}

/** the rules, first (short; the key colour's words are passed in: apps/api keying KEY_WORDS) */
const RULES = (key: string) =>
  'Rules: ONE single cute original mascot creature, full body head to toe, standing, facing the viewer, centred with space around it, on ' +
  keyedBackground(key) +
  '. About 2 to 2.5 heads tall: a big round head, a small soft body, short stubby limbs; big friendly eyes, happy and a little silly. ' +
  'Cute and kind, absolutely nothing scary: no sharp teeth, no angry face, no weapons, no blood. ' +
  'NO writing anywhere: no text, letters, numbers, logo or watermark. Not any existing character, mascot or brand. ' +
  'No frame, no white outline or sticker border. ';
/** the kami touch (shortened from the prototype's) */
const KAMI =
  'Style: a Japanese 2D anime feature film with "kami-sakuga" quality — fine expressive hand-drawn line art, lush soft painterly colour, ' +
  'luminous highlights and a gentle warm rim light. NOT 3D, NOT a toy or clay figure, NOT a western cartoon.';

/** the painting of one form: the rules, then the creature (the seed IS its body), then the touch */
export function batiFormPrompt(seed: string, plan: Pick<BatiFormPlan, 'en'>, key: string, kind: BatiFormSeedKind = 'food'): string {
  const s = seed.trim().slice(0, 40);
  const is =
    kind === 'food'
      ? `The creature is the food "${s}" itself turned into a living partner character (the food's own shapes, colours and texture are its body): `
      : `The creature is ${kind === 'sound' ? 'the sound' : 'the word'} "${s}" itself turned into a living partner character (its feeling, colours and shapes are its body): `;
  return RULES(key) + is + plan.en.trim().replace(/[.\s]+$/, '') + '. ' + KAMI;
}

/** the shape's words with the model's short detail (when it passed the check) */
function bodyOf(shape: string, detail?: string): string {
  const s = batiShape(shape);
  const base = s?.en ?? 'a small round creature';
  return detail ? `${base}; ${detail}` : base;
}

/** the model's English detail, made safe: plain ASCII words, at most 220 characters, nothing about writing or people */
export function cleanFormDetail(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const s = raw.replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');
  if (!s || s.length > 220 || !/^[A-Za-z0-9 ,;:'()\-]+$/.test(s)) return undefined;
  if (/\b(text|letters?|words?|writing|logo|sign|label|kanji|brand|person|girl|boy|woman|man|sexy|blood|knife|sword|gun|weapon)\b/i.test(s)) return undefined;
  return s;
}

const SYSTEM =
  'あなたは、食べ物から生まれる小さな相方キャラクターの「形」を選ぶ係です。食べ物そのものが体になります（2〜2.5頭身、かわいくて、少しおかしい、こわくない）。\n' +
  '形のリスト（id：形）：\n' +
  BATI_SHAPES.map((s) => `${s.id}：${s.ja}`).join('\n') +
  '\n\nその食べ物に合う、ちがう形を4つ、リストのidから選んでください。それぞれに、短くておもしろい日本語の名前（2〜12文字。例：カレードラゴン、なるとほっぺのねこ）と、' +
  'ひとことの冗談（20文字まで。例：火をふくつもりが、湯気だけ。）と、食べ物のどの部分が体のどこになるかを英語で短く（25語まで。文字や人は書かない）つけます。' +
  'また、その食べ物の体にない背景の色を blue / green / magenta / cyan / red から1つ選びます。\n' +
  '食べ物でない・食べられない・人を傷つける言葉の時は {"ok":false} とだけ返します。\n' +
  'JSONだけを返してください：{"key":"blue","forms":[{"shape":"dragon","name":"カレードラゴン","line":"…","en":"its body is glossy curry roux, its belly white rice"}, …4つ]}';

/** the forms of a preset food (its four as made by hand) */
function presetPlans(seed: string): BatiFormPlan[] | null {
  const p = batiPresetOf(seed);
  if (!p) return null;
  return p.forms.map((f) => ({ id: f.id, shape: f.shape, name: f.name, line: f.line, en: f.en, key: f.key ?? p.key }));
}

/** four forms by the food's hash, named by their patterns (no model, or a bad answer) */
export function batiFormsByHash(seed: string, key: BatiFormKey = 'blue', keep: BatiFormPlan[] = []): BatiFormPlan[] {
  const out = [...keep];
  for (const shape of batiShapesByHash(seed, BATI_BIRTH_FORMS - out.length, out.map((f) => f.shape)))
    out.push({ id: `${shape}-${out.length + 1}`, shape, name: batiPatternName(shape, seed), en: bodyOf(shape), key });
  return out;
}

/**
 * The four forms of a seed: the preset when the food has one; else the model picks four different shapes and names them
 * (one call, checked: shapes from the list and all different, names / lines / details sanitised); whatever is missing is
 * filled by the food's hash. Never throws, never fewer than four.
 */
export async function decideBatiForms(llm: LlmProvider | undefined, seed: string, kind: BatiFormSeedKind = 'food'): Promise<{ forms: BatiFormPlan[]; by: 'preset' | 'model' | 'hash' }> {
  if (kind === 'food') {
    const p = presetPlans(seed);
    if (p) return { forms: p, by: 'preset' };
  }
  if (!llm || llm.name === 'mock') return { forms: batiFormsByHash(seed), by: 'hash' };
  try {
    const what = kind === 'food' ? '食べ物' : kind === 'sound' ? '音（この音が体になります）' : '言葉（この言葉が体になります）';
    const raw = await llm.chat({ system: SYSTEM, history: [{ role: 'user', text: `${what}：${seed.trim().slice(0, 40)}` }], temperature: 0.9, maxOutputTokens: 700, json: true });
    const m = raw.match(/\{[\s\S]*\}/);
    const j = m ? (JSON.parse(m[0]) as { ok?: boolean; key?: string; forms?: { shape?: string; name?: string; line?: string; en?: string }[] }) : null;
    if (!j || !Array.isArray(j.forms)) return { forms: batiFormsByHash(seed), by: 'hash' };
    const key: BatiFormKey = (BATI_FORM_KEYS as readonly string[]).includes(j.key ?? '') ? (j.key as BatiFormKey) : 'blue';
    const picked: BatiFormPlan[] = [];
    for (const f of j.forms) {
      if (picked.length >= BATI_BIRTH_FORMS) break;
      const shape = typeof f?.shape === 'string' ? f.shape.trim().toLowerCase() : '';
      if (!batiShape(shape) || picked.some((x) => x.shape === shape)) continue;
      const line = cleanBatiFormLine(f.line);
      picked.push({ id: `${shape}-${picked.length + 1}`, shape, name: cleanBatiFormName(f.name) ?? batiPatternName(shape, seed), ...(line ? { line } : {}), en: bodyOf(shape, cleanFormDetail(f.en)), key });
    }
    if (!picked.length) return { forms: batiFormsByHash(seed, key), by: 'hash' };
    return { forms: picked.length < BATI_BIRTH_FORMS ? batiFormsByHash(seed, key, picked) : picked, by: 'model' };
  } catch {
    return { forms: batiFormsByHash(seed), by: 'hash' };
  }
}
