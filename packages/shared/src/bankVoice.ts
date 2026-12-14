import { z } from 'zod';
import { isCosmosAfter } from './chapters';

/**
 * 声のバンク (client 2026-12-14). A typed ダチ message can be read aloud in one of OUR stock voices — cute, slightly high
 * voices designed once for the app (no real person) and shipped as small static banks (apps/web/public/voice/banks).
 * Nothing travels but the words, the member's voice settings and the reading the server adds at the send: every phone
 * sounds the line itself from the bank (apps/web lib/voicebank) — ¥0 a message, no audio stored, no expiry.
 *
 * Each member makes the voice theirs at ¥0: one of the stock voices, its pitch (semitones above the designed voice, up to
 * +10), its speed and a 「キャラ」 slider (brighter/rounder). Kept on the profile as these few numbers.
 *
 * Round 2 (client 2026-12-14, 「不気味の谷」): the voices must read at once as cute stylised voices — faster and much
 * higher, BANK_STYLE, baked into the bank files (design/style-ac/voice/tools/stockbank.py); a member's pitch / speed
 * away from it is made on the phone.
 *
 * The member's-own-voice route (a bank from the member's voice seed) is parked behind its own switch
 * (OWN_BANK_SWITCH_KEY, voicebank.md) — not built further.
 */
export const BANK_VOICES = [
  { id: 'hoshi', ja: 'ほし', note: 'あかるい・キラキラ' },
  { id: 'mochi', ja: 'もち', note: 'やわらかい・ふんわり' },
  { id: 'sorane', ja: 'そら', note: 'げんき・少年っぽい' },
  { id: 'yuki', ja: 'ゆき', note: 'おちついた・すずしい' },
  { id: 'riku', ja: 'りく', note: 'やさしい・おにいさん' },
  { id: 'nemu', ja: 'ねむ', note: 'ゆめごこち・あまい' },
  { id: 'pino', ja: 'ぴの', note: 'はずむ・キャラっぽい' },
  { id: 'kai', ja: 'かい', note: 'クール・すっきり' },
  // round 2 (client 2026-12-14): four brighter, mascot-like voices
  { id: 'momo', ja: 'もも', note: 'ふんわり・にこにこ' },
  { id: 'chiko', ja: 'ちこ', note: 'げんき・すばしっこい' },
  { id: 'kira', ja: 'きら', note: 'キラキラ・はずむ' },
  { id: 'popo', ja: 'ぽぽ', note: 'まんまる・おもちゃ' },
] as const;
export type BankVoiceId = (typeof BANK_VOICES)[number]['id'];
export const BANK_VOICE_IDS = BANK_VOICES.map((v) => v.id) as unknown as readonly [BankVoiceId, ...BankVoiceId[]];

/**
 * the style baked into every bank (round 2, design/spec/voice-chat.md): `key` semitones above the designed voice, `tempo`
 * times faster, `formant` 'shifted' (the toon timbre: smaller as it gets higher) or 'preserved' (the same voice, higher)
 */
export const BANK_STYLE = { key: 6, tempo: 1.3, formant: 'shifted' } as const;
export const BANK_KEY_SEMITONES = BANK_STYLE.key;
/** a member's pitch: semitones above the designed voice */
export const BANK_PITCH_MIN = 0;
export const BANK_PITCH_MAX = 10;
/** a member's speed (times the designed voice's own pace) */
export const BANK_SPEED_RANGE = [1, 1.6] as const;

/** what a member chose (on the profile) and what travels with a spoken message */
export const BankVoiceSpec = z.object({
  voice: z.enum(BANK_VOICE_IDS),
  /** semitones above the designed voice, 0 … +10 (the bank is made at BANK_STYLE.key) */
  pitch: z.number().min(BANK_PITCH_MIN).max(BANK_PITCH_MAX),
  /** times the designed voice's pace, 1 … 1.6 (the bank is made at BANK_STYLE.tempo) */
  speed: z.number().min(BANK_SPEED_RANGE[0]).max(BANK_SPEED_RANGE[1]),
  /** 「キャラ」 −1 (rounder, softer) … +1 (brighter, crisper) */
  character: z.number().min(-1).max(1),
});
export type BankVoiceSpec = z.infer<typeof BankVoiceSpec>;
export const isBankVoiceSpec = (v: unknown): v is BankVoiceSpec => BankVoiceSpec.safeParse(v).success;
export const DEFAULT_BANK_VOICE: BankVoiceSpec = { voice: 'momo', pitch: BANK_STYLE.key, speed: BANK_STYLE.tempo, character: 0 };

/**
 * The reading the server adds at the send (kanji → kana; numbers and latin letters read out; emoji and symbols dropped),
 * with OpenJTalk's per-mora pitch accent when known (1 high / 0 low, one per mora incl. っ / ー / ん). Words it cannot
 * read stay out of the voice (the text shows them anyway).
 */
export const BankReading = z.object({
  kana: z.string().max(1200),
  accent: z.array(z.union([z.literal(0), z.literal(1)])).max(1200).optional(),
});
export type BankReading = z.infer<typeof BankReading>;

/** a message's voice: the sender's settings and the reading (in work_json; GET → DachiMessageView.bank) */
export type BankVoiceView = { spec: BankVoiceSpec; reading: BankReading };

/**
 * the profile key of the member's settings (Me.story; written through POST /me/story/sys { bank_style }), kept short
 * (round 2: a new key — round 1's relative pitch is not read as round 2's absolute one):
 * 'voice:pitch:speed:character', e.g. 'hoshi:6:1.3:-0.3' (the story's values are at most 40 characters)
 */
export const BANK_VOICE_PREF_KEY = 'sys.bank_style';
export const BANK_VOICE_PREF_ANSWER = 'bank_style';
const r2 = (n: number) => Math.round(n * 100) / 100;
export function encodeBankVoice(s: BankVoiceSpec): string {
  return `${s.voice}:${r2(s.pitch)}:${r2(s.speed)}:${r2(s.character)}`;
}
export function decodeBankVoice(raw: string | null | undefined): BankVoiceSpec | null {
  if (!raw) return null;
  const [voice, pitch, speed, character] = raw.split(':');
  const p = BankVoiceSpec.safeParse({ voice, pitch: Number(pitch), speed: Number(speed), character: Number(character) });
  return p.success ? p.data : null;
}
/** the tester switch 〔声のバンク〕 (until the client opens it for everyone: BANK_VOICE=on) */
export const BANK_VOICE_SWITCH_KEY = 'sys.bankvoice';
/** parked: a bank made from the member's own voice seed (not offered) */
export const OWN_BANK_SWITCH_KEY = 'sys.ownbank';

export function bankVoiceOn(u: { tester?: boolean | null; story?: Record<string, string> | null } | null | undefined, switchOn: string | undefined): boolean {
  if ((switchOn ?? '').trim().toLowerCase() === 'on') return true;
  if (!u) return false;
  if (isCosmosAfter(u.story ?? null)) return true;
  return !!u.tester && u.story?.[BANK_VOICE_SWITCH_KEY] === '1';
}

/** the member's settings from the profile (bad or missing → the default) */
export function bankVoiceOf(story: Record<string, string> | null | undefined): BankVoiceSpec {
  return decodeBankVoice(story?.[BANK_VOICE_PREF_KEY]) ?? DEFAULT_BANK_VOICE;
}

/** a message's words are read at most this long (morae) — the rest shows as text only */
export const BANK_MAX_MORAE = 240;
/** spoken messages a day (like typed words: a ceiling against floods) */
export const BANK_VOICE_PER_DAY = 300;
