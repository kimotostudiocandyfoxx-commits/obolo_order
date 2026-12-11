import { z } from 'zod';
import { SendScopeField } from './workScope';
import { BirthYear } from './birthYear';
import { JOURNEY_DONE, JOURNEY_PAYMENT } from './journey';
import { NAME_READING_MAX, toKatakana } from './nameReading';
import { LOCALES, PLAZA_ICONS, PLAZA_NAME_MAX, SATURN_MAX_CHARS } from './config';
import { NEO_FORM_IDS } from './neo';
import { VOICE_STYLE_IDS } from './neoVoice';
import { PuniLook } from './puni';
import { BATI_PERSONALITY_IDS } from './batiPersona';
import { BATI_ROLES } from './batiMemory';
import { MakeConfirm } from './makeConfirm';
import { SpellTags } from './spell';
import { ART_TITLE_MAX } from './artTitle';
import { SongLyrics } from './lyrics';

export const RequestCodeBody = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});
export type RequestCodeBody = z.infer<typeof RequestCodeBody>;

export const VerifyCodeBody = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
});
export type VerifyCodeBody = z.infer<typeof VerifyCodeBody>;

/**
 * The payment providers' review login (/review): a fixed username and the password set on the server
 * (REVIEW_LOGIN_PASSWORD). It signs in the one reviewer account, kept apart from the members.
 */
export const REVIEW_USERNAME = 'obolo-review';
export const ReviewLoginBody = z.object({
  username: z.string().trim().max(64),
  password: z.string().max(256),
});
export type ReviewLoginBody = z.infer<typeof ReviewLoginBody>;

export const HANDLE_RE = /^[a-z0-9_]{3,20}$/;

/** M-R350: the reading of a 呼び名 with kanji (hiragana typed is kept as katakana); empty → null (none) */
const NameReading = z
  .string()
  .transform((s) => toKatakana(s).trim())
  .pipe(z.string().max(NAME_READING_MAX).regex(/^[\p{Script=Katakana}ーｰ・ 　]*$/u))
  .transform((s) => s || null)
  .nullable();

export const UpdateProfileBody = z.object({
  displayName: z.string().trim().min(1).max(40).optional(),
  /**
   * M-R350 (client 2026-11-29): the name's reading in katakana — asked (and needed) only when the name has kanji. Shown
   * nowhere; every voice made from the name reads it. A new displayName without it clears the old reading.
   */
  nameReading: NameReading.optional(),
  handle: z.string().trim().toLowerCase().regex(HANDLE_RE).optional(),
  bio: z.string().trim().max(160).optional(),
  country: z.string().trim().length(2).toUpperCase().optional(),
  locale: z.enum(LOCALES).optional(),
  /** OBOLO NEO form chosen on Day 3. */
  neoForm: z.enum(NEO_FORM_IDS).optional(),
  /** the round ぷにぷに character (null = back to the plain ball) */
  look: PuniLook.nullable().optional(),
  /** asked once before the invitation is opened (M-R150); under CHILD_AGE the child settings apply. Set once. */
  birthYear: BirthYear.optional(),
});
/** M-R150: under 15 (before high school) a member connects only with their dachi */
export const CHILD_AGE = 15;
/**
 * M-R213: under CHILD_AGE — or with no birth year yet (asked on day 1) — a member sees only their dachi's works on the
 * planets (the server enforces it in every feed; this is the same rule for the demo and the app).
 */
export function seesOnlyDachi(birthYear: number | null | undefined, now = new Date()): boolean {
  return !birthYear || now.getFullYear() - birthYear < CHILD_AGE;
}

export function isChild(birthYear: number | null | undefined, now = new Date()): boolean {
  return !!birthYear && now.getFullYear() - birthYear < CHILD_AGE;
}
/** M-R172: the look is drawn for an age band, never the age itself (the painter only gets the band) */
export type AgeBand = 'under15' | '15-24' | '25plus';
export function ageBand(birthYear: number | null | undefined, now = new Date()): AgeBand | null {
  if (!birthYear) return null;
  const age = now.getFullYear() - birthYear;
  return age < CHILD_AGE ? 'under15' : age < 25 ? '15-24' : '25plus';
}
export type UpdateProfileBody = z.infer<typeof UpdateProfileBody>;

export const BuddyPersona = z.object({
  /** 0 = calm, 100 = very cheerful */
  cheer: z.number().int().min(0).max(100),
  /** 0 = casual (タメ口), 100 = polite (敬語) */
  polite: z.number().int().min(0).max(100),
  /** 0 = serious, 100 = playful */
  humor: z.number().int().min(0).max(100),
});
export type BuddyPersona = z.infer<typeof BuddyPersona>;

export const UpdateBuddyProfileBody = z.object({
  buddyName: z.string().trim().min(1).max(20).optional(),
  persona: BuddyPersona.optional(),
});
export type UpdateBuddyProfileBody = z.infer<typeof UpdateBuddyProfileBody>;

export const BuddyChatBody = z.object({
  text: z.string().trim().min(1).max(2000),
  locale: z.enum(LOCALES).optional(),
  /**
   * R12: the talk's own recent turns, oldest first, without this message (the Moon atelier's chat: what was made, asked
   * and answered there — also the lines the app said itself). Used instead of the stored history when sent.
   */
  history: z
    .array(z.object({ role: z.enum(['user', 'buddy']), text: z.string().max(1200) }))
    .max(60)
    .optional(),
  /** R12: the chat can make works (the Moon atelier): the reply may say it is a making request (`make`) */
  canMake: z.boolean().optional(),
  /**
   * client 2026-11-30: false — no picture in this talk at all (day 2's first talk with the newborn {bati}). Otherwise
   * {bati} draws only when the member's own message asks to see one (batiPicture.ts asksForPicture).
   */
  pictures: z.boolean().optional(),
});
export type BuddyChatBody = z.infer<typeof BuddyChatBody>;
/** 〔🖼 絵で見る〕 under one of Bati's answers */
export const BuddyPictureBody = z.object({ question: z.string().trim().min(1).max(300), answer: z.string().trim().max(600).optional(), /** client 2026-12-09: a row of pictures (up to 4) for 「〜の画像を見たい」; left out, one */ max: z.number().int().min(1).max(4).optional() });
export type BuddyPictureBody = z.infer<typeof BuddyPictureBody>;

/** 〔🧭 スペルコンパス〕 (M-R167/M-R168): a picture, a sound clip or a public YouTube link → spell cards (nothing kept) */
export const CompassBody = z
  .object({
    kind: z.enum(['art', 'song']),
    /** one group to read finely; omitted = a rough read of all */
    focus: z.string().trim().max(12).optional(),
    media: z.object({ mime: z.string().regex(/^(image|audio)\/[\w.+-]+$/), data: z.string().max(7_000_000) }).optional(),
    url: z.string().url().max(300).regex(/^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/)|youtu\.be\/)[\w-]{6,}/).optional(),
  })
  .refine((b) => !!b.media !== !!b.url, { message: 'one of media or url' });
export type CompassBody = z.infer<typeof CompassBody>;

/** 天王星 〔✒️ 書く〕 (L2-URANUS-S002): what was said → spell cards (free), or the cards → a short story (mana) */
export const StoryBody = z.union([
  z.object({ step: z.literal('cards'), said: z.string().trim().min(1).max(300) }),
  z.object({ step: z.literal('write'), cards: z.array(z.string().trim().min(1).max(24)).min(1).max(12) }),
]);
export type StoryBody = z.infer<typeof StoryBody>;

export const CreateSaturnPostBody = z
  .object({
    text: z.string().trim().min(1).max(SATURN_MAX_CHARS),
    /** id returned by POST /media/voice (recorded voice) */
    voiceMediaId: z.string().uuid().optional(),
    /** NEO voice: read the text aloud in this style instead of a recording */
    voiceStyle: z.enum(VOICE_STYLE_IDS).optional(),
    /** with voiceStyle: read it in the member's own registered voice (Fish Audio) instead of the NEO voice */
    ownVoice: z.boolean().optional(),
    /** with voiceStyle: read by Bati (the member's registered Bati voice) — the "バティに読んでもらう" button */
    readBy: z.enum(['self', 'bati', 'kororin']).optional(),
    voiceDurationSec: z.number().min(0).max(600).optional(),
    /** a voice reply to this post */
    replyToId: z.string().uuid().optional(),
    /** a quote repost of this post */
    repostOfId: z.string().uuid().optional(),
    /** dropped in this ひろば (Saturn's みんな map) */
    plazaId: z.string().uuid().optional(),
    /** a photo posted with it (id from POST /media/photo): the character holds it */
    photoMediaId: z.string().uuid().optional(),
    /**
     * Flown to your own room only (自分の部屋, story 2026-10-14): never shown on the planet, in a ひろば or
     * to anyone else — kept for you (a memo, a diary). The first journey's kororins are all like this.
     */
    room: z.boolean().optional(),
  })
  .refine((b) => !!b.voiceMediaId !== !!b.voiceStyle, { message: 'either voiceMediaId or voiceStyle is required' });
export type CreateSaturnPostBody = z.infer<typeof CreateSaturnPostBody>;

export const INVITE_CODE_RE = /^[A-Za-z0-9_-]{6,64}$/;

/** Name told to OBOLON during the Day-1 story; becomes the display name. */
export const AcceptInviteBody = z.object({
  displayName: z.string().trim().min(1).max(20),
  /** M-R350: the reading of a 呼び名 with kanji (katakana) */
  nameReading: NameReading.optional(),
  /**
   * client 2026-11-27: the year they were born, asked before day 1 — no account is made without it (the service answers
   * BIRTH_YEAR_REQUIRED; optional here only so that the answer is that code and not a schema error)
   */
  birthYear: BirthYear.optional(),
});
export type AcceptInviteBody = z.infer<typeof AcceptInviteBody>;

export const CreateInviteBody = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  /** a few words of your own, printed on the invitation (optional) */
  message: z.string().trim().max(60).optional(),
  /** a short voice note of your own (M-R212): from POST /media/voice; it arrives in their {inviter} thread on Saturn */
  voiceMediaId: z.string().uuid().optional(),
  voiceSeconds: z.number().positive().max(61).optional(),
  /**
   * client 2026-11-29 (M-R355): how the inviter gives the ¥88 that becomes the friend's first mana gem — a one-time
   * Stripe payment or 88 of their own mana. Members must choose (PAY_REQUIRED); the operator's invitations have none.
   */
  pay: z.enum(['stripe', 'mana']).optional(),
});
export type CreateInviteBody = z.infer<typeof CreateInviteBody>;

/** POST /invites/gift/confirm: Embedded Checkout reported completion for an invitation's gift */
export const ConfirmInviteGiftBody = z.object({ sessionId: z.string().min(1).max(200) });
export type ConfirmInviteGiftBody = z.infer<typeof ConfirmInviteGiftBody>;

export const AdminCreateInviteBody = CreateInviteBody.extend({
  inviterName: z.string().trim().min(1).max(40),
});
export type AdminCreateInviteBody = z.infer<typeof AdminCreateInviteBody>;

/**
 * the longest answer kept with a day (M-R407: 600 — the Mars movie's story plan and the Mercury lyrics the book and the
 * movie are made from; before, 100)
 */
export const JOURNEY_ANSWER_MAX = 600;
export const CompleteJourneyDayBody = z.object({
  day: z.number().int().min(1).max(JOURNEY_DONE),
  /** Answers given in the story (e.g. "want to go to space?"). */
  answers: z.record(z.string().max(40), z.string().max(JOURNEY_ANSWER_MAX)).optional(),
});
export type CompleteJourneyDayBody = z.infer<typeof CompleteJourneyDayBody>;

export const AdvanceJourneyBody = z.object({
  /** true = "明日まで待てへん" (skip the 24 h wait). */
  skip: z.boolean().default(false),
});
export type AdvanceJourneyBody = z.infer<typeof AdvanceJourneyBody>;

/** Day 2 on the Moon: how the OBOLO NEO look is asked for (story 2026-10-14: questions / own words or a picture / おまかせ). */
export const NeoLookBody = z.union([
  /** OBOLON's questions (story 2026-10-14): animal, up to two colours, mood, and what they are into (may be passed) */
  z.object({
    animal: z.string().trim().min(1).max(30),
    color: z.string().trim().min(1).max(30),
    mood: z.string().trim().min(1).max(40),
    hobby: z.string().trim().max(40).optional(),
    /** a favourite photo of themselves (M-R148), downscaled by the client; only handed to the painter, never stored */
    photo: z
      .object({ mime: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().min(100).max(2_000_000) })
      .optional(),
  }),
  /** From a reference image (client decision 2026-10-05). The image is only read, never stored. */
  z.object({
    reference: z.object({
      mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
      /** base64, already downscaled by the client (≤ ~1.5 MB) */
      data: z.string().min(100).max(2_000_000),
    }),
    /** the part of the image they love (optional since the 2026-10-14 story) */
    liked: z.string().trim().max(60).optional(),
    /** their own twist (optional since the 2026-10-14 story) */
    twist: z.string().trim().max(60).optional(),
  }),
  /** In their own words ("自分の言葉で伝える") */
  z.object({ words: z.string().trim().min(1).max(120) }),
  /** おまかせ: the water basin draws freely */
  z.object({ omakase: z.literal(true) }),
  /** "この感じで、もっと見る": four new looks based on one of their candidates */
  z.object({ like: z.string().min(1).max(64) }),
]);
export type NeoLookBody = z.infer<typeof NeoLookBody>;

/**
 * Saturn picture character (client decision 2026-10-07): describe your character (and optionally
 * attach a picture to take inspiration from) → the AI paints round ぷにぷに candidates.
 */
export const PuniPicBody = z.object({
  description: z.string().trim().min(2).max(200),
  /** a picture to take colours / motifs from (only handed to the model, never stored) */
  reference: z
    .object({
      mime: z
        .string()
        .regex(/^image\//)
        .max(60),
      data: z.string().min(100).max(6_000_000),
    })
    .optional(),
  /** use the member's OBOLO NEO look as the reference */
  useNeoLook: z.boolean().optional(),
  /** Jupiter butterfly: use the member's Saturn character as the reference */
  useSaturnPic: z.boolean().optional(),
});
export type PuniPicBody = z.infer<typeof PuniPicBody>;

export const ChoosePuniPicBody = z.object({ mediaId: z.string().uuid().nullable() });
export type ChoosePuniPicBody = z.infer<typeof ChoosePuniPicBody>;

export const ChooseLookBody = z.object({ mediaId: z.string().uuid() });
export type ChooseLookBody = z.infer<typeof ChooseLookBody>;

/** Day 3: the favourite food the Bati egg is made from. */
/** `egg`: the egg chosen on the altar — its eight prepared body types (client decision 2026-10-25) */
// M-R215: the moon (girl-leaning) or the sun (boy-leaning) egg; 'earth' is the old 地球と月 egg (read as moon)
export const BatiEggBody = z.object({ food: z.string().trim().min(1).max(40), egg: z.enum(['moon', 'sun', 'earth']).optional() });
export type BatiEggBody = z.infer<typeof BatiEggBody>;
/** client 2026-12-01: the form tapped at the food gacha (one of Me.bati.forms) */
export const BatiPickBody = z.object({ form: z.string().trim().min(1).max(40) });
export type BatiPickBody = z.infer<typeof BatiPickBody>;

/** M-R215: one of the member's {bati} (swap into the chat / sleep on the Moon / wake) */
export const BatiIdBody = z.object({ id: z.string().trim().min(1).max(64) });
export type BatiIdBody = z.infer<typeof BatiIdBody>;
/** M-R215: how {bati} calls the member and its 一人称 (the only things that change; null / '' = back to the default) */
export const BatiSpeechBody = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  call: z.string().trim().max(12).nullable().optional(),
  self: z.string().trim().max(6).nullable().optional(),
});
export type BatiSpeechBody = z.infer<typeof BatiSpeechBody>;
/** M-R218: the grown egg hatched in the Moon temple — which egg it becomes, and its seed (the 2nd: a favourite sound, the 3rd: a word) */
export const BatiNewHatchBody = z.object({
  egg: z.enum(['moon', 'sun']),
  seed: z.string().trim().min(1).max(40),
});
export type BatiNewHatchBody = z.infer<typeof BatiNewHatchBody>;

/** Day 4: the newborn Bati's name. */
export const BatiNameBody = z.object({ name: z.string().trim().min(1).max(20) });
export type BatiNameBody = z.infer<typeof BatiNameBody>;

/** Bati's room (the Moon, P-BATI-ROOM): dress up / transform the Bati a little — the same creature, changed by the wish. */
// M-R223: no wish = four art touches of the {bati} now; `from` = a candidate tapped just before (the new four start from it)
export const BatiRestyleBody = z.object({
  wish: z.string().trim().max(60).optional(),
  from: z.string().uuid().optional(),
  /** R11: asked in the Moon atelier — a paid round needs the member's yes (MakeConfirm) */
  via: z.literal('atelier').optional(),
  confirm: MakeConfirm.optional(),
  /** R11: the spell said yes to (its English is what is made; MakeConfirm.spell is its key) */
  spell: SpellTags.optional(),
});
export type BatiRestyleBody = z.infer<typeof BatiRestyleBody>;
/** one of the restyle candidates becomes the Bati picture */
export const BatiRestyleChooseBody = z.object({ id: z.string().uuid() });
export type BatiRestyleChooseBody = z.infer<typeof BatiRestyleChooseBody>;
/** M-R223: a look kept before (own: Me.lookHistory, {bati}: BatiView.looks) is worn again */
export const LookRestoreBody = z.object({ url: z.string().trim().min(1).max(2000) });
export type LookRestoreBody = z.infer<typeof LookRestoreBody>;

/** Operator testing (/lab, admin token): move the logged-in account to a journey day. */
export const JumpJourneyBody = z.object({ day: z.number().int().min(1).max(JOURNEY_DONE) });
export type JumpJourneyBody = z.infer<typeof JumpJourneyBody>;

/** the members' days (shared LAP2: 天王星・冥王星・海王星) as a jump target: 'm1' = the first of them to play */
export const MEMBERS_DAYS = ['m1', 'm2', 'm3'] as const;
export type MembersDay = (typeof MEMBERS_DAYS)[number];

/**
 * The tester entrance (POST /me/tester/jump): a journey day 1–11 (from its start, no wait; 8–10 the outer planets, 11
 * the Sun — M-R341) or a members' day m1–m3 (the days after joining of the eight-day journey of before, kept for its
 * accounts: an Obolo Order whose earlier members' days are done and the wait over).
 */
export const TesterJumpBody = z.object({ day: z.union([z.number().int().min(1).max(JOURNEY_PAYMENT), z.enum(MEMBERS_DAYS)]) });
export type TesterJumpBody = z.infer<typeof TesterJumpBody>;

/**
 * The tester's 「N章」 (client 2026-12-11, shared/chapters.ts): seed this account as if played up to just before chapter
 * N (1–16: the chapters built so far), or 'cosmos' (every feature open). 17–24 are not written yet.
 */
export const TesterChapterBody = z.object({ chapter: z.union([z.number().int().min(1).max(16), z.literal('cosmos')]) });
export type TesterChapterBody = z.infer<typeof TesterChapterBody>;

/** Operator testing (/lab, admin token) to a members' day — POST /me/journey/jump with day 'm1' | 'm2' | 'm3' */
export const AdminJumpBody = z.object({ day: z.union([z.number().int().min(1).max(JOURNEY_DONE), z.enum(MEMBERS_DAYS)]) });
export type AdminJumpBody = z.infer<typeof AdminJumpBody>;

/** Day 9: the embedded Stripe Checkout finished — the server checks the session and records the order. */
export const ConfirmOrderBody = z.object({ sessionId: z.string().min(8).max(255) });
export type ConfirmOrderBody = z.infer<typeof ConfirmOrderBody>;

/** Day 3: refine the chosen look with one instruction (3 times). */
/** `mediaId` left out: the look worn now (the second journey's basin, L2-MOON-S002, changes the current look) */
/** `magic`: Bati's magic in Bati's room (the Moon, P-BATI-ROOM) — counted per day, so the visitor can keep changing it until they like it */
export const RefineLookBody = z.object({
  mediaId: z.string().uuid().optional(),
  instruction: z.string().trim().min(1).max(60),
  magic: z.boolean().optional(),
  /** R11: asked in the Moon atelier — a paid round needs the member's yes (MakeConfirm) */
  via: z.literal('atelier').optional(),
  confirm: MakeConfirm.optional(),
  /** R11: the spell said yes to (its English is what is made; MakeConfirm.spell is its key) */
  spell: SpellTags.optional(),
});
export type RefineLookBody = z.infer<typeof RefineLookBody>;

/** Mercury 作曲: the conversation so far (the partner's and the visitor's lines). */
const ComposeTurn = z.object({ role: z.enum(['user', 'partner']), text: z.string().trim().min(1).max(400) });
export const ComposeChatBody = z.object({
  /** Bati's name once it exists; KIMORIN otherwise */
  partner: z.string().trim().min(1).max(20),
  isBati: z.boolean(),
  history: z.array(ComposeTurn).min(1).max(30),
});
export type ComposeChatBody = z.infer<typeof ComposeChatBody>;

export const ComposeDesignBody = ComposeChatBody.extend({
  genre: z.enum(['pop', 'rock', 'hiphop', 'ballad', 'edm', 'auto']),
});
export type ComposeDesignBody = z.infer<typeof ComposeDesignBody>;

/** Mercury 伴奏: the parts of the song design the instrumental generator needs. */
export const InstrumentalBody = z.object({
  title: z.string().trim().min(1).max(40),
  prompt: z.string().trim().min(1).max(500),
  seconds: z.number().min(4).max(120),
  bpm: z.number().int().min(40).max(220),
  keyRoot: z.number().int().min(0).max(11),
  scale: z.enum(['major', 'minor']),
  progression: z.array(z.number().int().min(0).max(6)).min(1).max(16),
  melody: z.array(z.object({ midi: z.number().int().min(0).max(127).nullable(), beats: z.number().positive().max(16) })).max(600),
});
export type InstrumentalBody = z.infer<typeof InstrumentalBody>;

/** Voice registration: one recording of the fixed script (base64, ≤ ~4 MB before encoding). */
export const RegisterVoiceBody = z.object({
  slot: z.enum(['self', 'bati', 'kororin']),
  /** the words said in the recording, when it is not the slot's fixed script (Saturn: your own murmur) */
  text: z.string().trim().min(1).max(300).optional(),
  /** shift the recording before it becomes the voice, in semitones (Saturn: your voice +2 for Bati, M-R41) */
  pitch: z.number().int().min(-6).max(6).optional(),
  audio: z.object({
    mime: z
      .string()
      .regex(/^audio\//)
      .max(60),
    data: z.string().min(100).max(6_000_000),
  }),
});
export type RegisterVoiceBody = z.infer<typeof RegisterVoiceBody>;

/**
 * M-R456 / M-R469 / M-R470 (D04-S004 声のたね): one read card of the voice seed (12 cards, about 60–90 s in all) — kept as
 * it is; in the first trip it is only recorded (the member sings in their own voice once Obolo Order). The clone is made
 * on ElevenLabs from the kept cards (VoiceSeedCloneBody), inside the existing voice service.
 */
export const VOICE_SEED_CARDS = 12;
export const VoiceSeedBody = z.object({
  card: z.number().int().min(1).max(VOICE_SEED_CARDS),
  audio: z.object({ mime: z.string().regex(/^audio\//).max(60), data: z.string().min(100).max(3_000_000) }),
});
export type VoiceSeedBody = z.infer<typeof VoiceSeedBody>;
export const VoiceSeedCloneBody = z.object({ media: z.array(z.string().min(1).max(80)).min(1).max(VOICE_SEED_CARDS) });
export type VoiceSeedCloneBody = z.infer<typeof VoiceSeedCloneBody>;

/** Speak a text in one of the member's registered voices (Saturn read-aloud, Bati's lines). */
export const SpeakBody = z.object({
  slot: z.enum(['self', 'bati', 'kororin']),
  text: z.string().trim().min(1).max(300),
  /** one of VOICE_STYLES (元気に, ささやき風 …) — read with that style's Fish tag */
  style: z.enum(VOICE_STYLE_IDS).optional(),
});
export type SpeakBody = z.infer<typeof SpeakBody>;
/** one sentence of {bati}'s answer in the Moon chat, read aloud in {bati}'s story voice (M-R179) */
export const BatiSaysBody = z.object({ text: z.string().trim().min(1).max(200) });
export type BatiSaysBody = z.infer<typeof BatiSaysBody>;

/**
 * The story lines with the member's names in them (name-lines.json keys) for the day being played: the
 * ones already voiced come back as files, the others are made in the background (poll again).
 */
const storyName = z.string().trim().max(24).optional();
export const LineVoicesBody = z.object({
  names: z.object({ name: storyName, neo: storyName, bati: storyName, food: storyName, inviter: storyName }),
  keys: z.array(z.string().regex(/^[a-z0-9]{4,32}$/)).max(120),
});
export type LineVoicesBody = z.infer<typeof LineVoicesBody>;
/**
 * M-R350 (client 2026-11-29): one line with the member's name voiced now, right after the name is given (POST
 * /voice/lines/now): the first {name} line after the story's name step. Kept like the background ones.
 */
export const LineVoiceNowBody = z.object({
  names: LineVoicesBody.shape.names,
  key: z.string().regex(/^[a-z0-9]{4,32}$/),
});
export type LineVoiceNowBody = z.infer<typeof LineVoiceNowBody>;
export interface LineVoiceNowView {
  /** the voice file; null = it could not be made now (the player goes on without it) */
  url: string | null;
  /** how long the server took (ms) */
  ms: number;
}
export interface LineVoicesView {
  /** key → the voice file */
  voices: Record<string, string>;
  /** lines still being voiced */
  pending: number;
}

/** Turn one of the member's own voice recordings (POST /media/voice) into text. */
export const TranscribeBody = z.object({ mediaId: z.string().uuid() });
export type TranscribeBody = z.infer<typeof TranscribeBody>;

/**
 * Mercury 歌入れ: sing the song in a registered voice (Fish Audio, [singing] mode) and mix it with
 * the instrumental already made for it. `instrumentalUrl` must be one of the member's own files.
 */
export const SingBody = z.object({
  title: z.string().trim().min(1).max(40),
  genre: z.string().trim().max(20),
  mood: z.string().trim().max(30),
  bpm: z.number().int().min(40).max(220),
  keyRoot: z.number().int().min(0).max(11),
  scale: z.enum(['major', 'minor']),
  sections: z
    .array(
      z.object({
        name: z.enum(['verse', 'chorus', 'bridge']),
        lines: z
          .array(z.object({ text: z.string().trim().min(1).max(40), beats: z.number().positive().max(64) }))
          .min(1)
          .max(8),
      }),
    )
    .min(1)
    .max(6),
  melody: z.array(z.object({ midi: z.number().int().min(0).max(127).nullable(), beats: z.number().positive().max(16) })).max(600),
  /** kept with the song so the instrumental can be made again on a genre edit */
  instrumentalPrompt: z.string().trim().min(1).max(500),
  progression: z.array(z.number().int().min(0).max(6)).min(1).max(16),
  seconds: z.number().min(4).max(120),
  instrumentalUrl: z.string().url().max(500),
  slot: z.enum(['self', 'bati']).default('self'),
});
export type SingBody = z.infer<typeof SingBody>;

/**
 * The whole song sung by the music studio (client decision 2026-10-09): ACE-Step makes the song with
 * the lyrics, HTDemucs splits vocals / instrumental. Replaces instrumental + Fish line-by-line singing.
 */
export const FullSongBody = SingBody.omit({ melody: true, instrumentalUrl: true, slot: true }).extend({
  seconds: z.number().min(10).max(180),
  /** M-R253 §4: asked in the Moon atelier (the push opens its card there) */
  from: z.literal('atelier').optional(),
  /** R11: the member's yes to the plan and its price (required from the Moon atelier) */
  confirm: MakeConfirm.optional(),
  /** R11: the spell said yes to (its English is what is made; MakeConfirm.spell is its key) */
  spell: SpellTags.optional(),
  /**
   * R13: the lyrics with their metatags said yes to (スペル入りの歌詞): sung exactly as shown — the server derives
   * `sections` from them and the yes covers them too (songSpellKey)
   */
  lyrics: SongLyrics.optional(),
  /** a song with lyrics (R13) has more blocks than the older 6 sections (2番, 大サビ) */
  sections: SingBody.shape.sections.element.array().min(1).max(16),
  /** R17: the grant the passphrase gave (POST /moon/incant): sung by the 上級魔法 engine, at its own price */
  premium: z.string().uuid().optional(),
  /**
   * M-R497 (D06-S006): `bpm` is exact — sung at it and delivered as sung (no SONG_DEFAULT_TEMPO speed-up), so the song
   * mixes with others at that BPM (the story's Mercury song: 135)
   */
  exactBpm: z.literal(true).optional(),
});
export type FullSongBody = z.infer<typeof FullSongBody>;

/** A decided song edit (what the LLM chose from the chat message; see SongEditResult). */
export const SongEditCommand = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('VOLUME_TEMPO_EDIT'),
    tempo: z.number().min(0.8).max(1.25).optional(),
    vocalDb: z.number().min(-12).max(12).optional(),
    bgmDb: z.number().min(-12).max(12).optional(),
  }),
  z.object({
    action: z.literal('LYRICS_EDIT'),
    edits: z
      .array(z.object({ index: z.number().int().min(0).max(47), text: z.string().trim().min(1).max(40) }))
      .min(1)
      .max(8),
  }),
  z.object({
    action: z.literal('VOICE_REPLACE'),
    indexes: z.array(z.number().int().min(0).max(47)).min(1).max(48),
    slot: z.enum(['self', 'bati']),
  }),
  z.object({
    action: z.literal('TIMING_EDIT'),
    delayBeats: z.number().min(-16).max(16).optional(),
    gapAfter: z.number().int().min(0).max(47).optional(),
    gapSeconds: z.number().min(0).max(8).optional(),
  }),
  z.object({ action: z.literal('GENRE_EDIT'), prompt: z.string().trim().min(3).max(400) }),
  // the song made longer (client decision 2026-10-09): 2番 / 大サビ / a ~2-minute version, new lines after the old ones
  z.object({
    action: z.literal('SONG_EXTEND'),
    kind: z.enum(['second', 'bigchorus', 'long']),
    sections: z
      .array(z.object({ name: z.enum(['verse', 'chorus', 'bridge']), lines: z.array(z.string().trim().min(1).max(40)).min(1).max(8) }))
      .min(1)
      .max(4),
  }),
]);
export type SongEditCommand = z.infer<typeof SongEditCommand>;

/** A chat message about a finished song ("サビを大きく", "ロックにして" …), or a command to retry. */
export const SongEditBody = z
  .object({
    message: z.string().trim().min(1).max(300).optional(),
    /** the last few chat lines, so "もっと" / "さっきの" make sense */
    history: z
      .array(z.object({ role: z.enum(['user', 'partner']), text: z.string().trim().min(1).max(400) }))
      .max(10)
      .default([]),
    partner: z.string().trim().min(1).max(20),
    isBati: z.boolean(),
    command: SongEditCommand.optional(),
  })
  .refine((b) => !!b.message || !!b.command, { message: 'message or command is required' });
export type SongEditBody = z.infer<typeof SongEditBody>;

/** ひろば (Saturn's みんな map, client decision 2026-10-07): a named place people gather in. */
export const PLAZA_ACCESS = ['open', 'me'] as const;
export const CreatePlazaBody = z.object({
  name: z.string().trim().min(1).max(PLAZA_NAME_MAX),
  icon: z.enum(PLAZA_ICONS),
  /**
   * who may come in (L2-SATURN-S004): `open` = anyone (the みんな map), `me` = only me — not on the map,
   * and its kororins never reach 〔推し〕 or the planet
   */
  access: z.enum(PLAZA_ACCESS).default('open'),
});
export type CreatePlazaBody = z.input<typeof CreatePlazaBody>;

// --- Jupiter ----------------------------------------------------------------------------------------

/** Put an uploaded photo / video (POST /media/photo, /media/video?max=8) into your 根っこ. */
// Jupiter keeps photos only; videos all live in Mars's 裏スタジオ (client decision 2026-10-07)
export const JupiterRootBody = z.object({
  mediaId: z.string().uuid(),
  /** planets 2-1: the spell a picture painted in the Moon atelier was made with (its style / colour / mood tags go with the post) */
  spell: SpellTags.optional(),
  /** story 2026-11-25: the art's title ({bati}'s proposal from the spell, or the member's own) */
  title: z.string().trim().max(ART_TITLE_MAX).optional(),
});
export type JupiterRootBody = z.infer<typeof JupiterRootBody>;

/** story 2026-11-25: PATCH /jupiter/roots/:id — the art's title changed by words in the Moon atelier (its flown posts too) */
export const JupiterRootTitleBody = z.object({ title: z.string().trim().min(1).max(ART_TITLE_MAX) });
export type JupiterRootTitleBody = z.infer<typeof JupiterRootTitleBody>;

/** story 2026-11-27: PATCH /compose/songs/:id/title — the song's title changed by words in the Moon atelier (its Mercury post too) */
export const SongTitleBody = z.object({ title: z.string().trim().min(1).max(40) });
export type SongTitleBody = z.infer<typeof SongTitleBody>;

export const JUPITER_FILTERS = ['none', 'warm', 'sepia', 'mono', 'soft'] as const;

/** A round post made from one of your roots. */
export const CreateJupiterPostBody = z.object({
  rootId: z.string().uuid(),
  text: z.string().trim().max(30).default(''),
  filter: z.enum(JUPITER_FILTERS).default('none'),
  branch: z.number().int().min(0).max(3),
  /** story 2026-11-27: the Moon's own call (〔星へ飛ばす〕); the screens of before send none (refused once the planet has its new home) */
  via: z.literal('moon').optional(),
  /** M-R352: who may see it (planet | dachi | mine; missing: planet) */
  ...SendScopeField,
});
export type CreateJupiterPostBody = z.infer<typeof CreateJupiterPostBody>;

/**
 * Jupiter (first journey, story 2026-10-14): Bati draws the picture of a sticker from its words
 * (a kororin's words). The picture is kept only for the member; it is posted nowhere.
 */
/** Jupiter's art (M-R151): the words, and the touch said to {bati} (the spell's style cards, M-R142) */
export const StickerArtBody = z.object({
  text: z.string().trim().min(1).max(60),
  style: z.string().trim().max(80).optional(),
  /** R11: asked in the Moon atelier — needs the member's yes (MakeConfirm) */
  from: z.literal('atelier').optional(),
  confirm: MakeConfirm.optional(),
  /** R11: the spell said yes to (its English is what is made; MakeConfirm.spell is its key) */
  spell: SpellTags.optional(),
});
export type StickerArtBody = z.infer<typeof StickerArtBody>;

/** A reply to a Jupiter post. */
export const JupiterReplyBody = z.object({ text: z.string().trim().min(1).max(120) });
export type JupiterReplyBody = z.infer<typeof JupiterReplyBody>;

/** Rename one of the four branches on your tree. */
export const JupiterBranchBody = z.object({ index: z.number().int().min(0).max(3), name: z.string().trim().min(1).max(8) });
export type JupiterBranchBody = z.infer<typeof JupiterBranchBody>;

// --- Mars -------------------------------------------------------------------------------------------

/** Put an uploaded video (POST /media/video) into your 裏スタジオ (every video you keep lives here). */
export const MarsBackstageBody = z.object({
  mediaId: z.string().uuid(),
  posterUrl: z.string().url().max(500).optional(),
  seconds: z.number().min(0).max(600).optional(),
  title: z.string().trim().max(40).optional(),
});
export type MarsBackstageBody = z.infer<typeof MarsBackstageBody>;

// --- Mercury & Mars posts --------------------------------------------------------------------------

/** Mercury: post one of your songs (`sourceId` = song id). Mars: one of your 裏スタジオ videos. */
export const CreatePlanetPostBody = z.object({
  sourceId: z.string().uuid(),
  title: z.string().trim().max(40).optional(),
  text: z.string().trim().max(60).default(''),
  /** story 2026-11-27: the Moon's own call (〔星へ飛ばす〕); the screens of before send none (refused once the planet has its new home) */
  via: z.literal('moon').optional(),
  /** M-R352: who may see it (planet | dachi | mine; missing: planet) */
  ...SendScopeField,
});
export type CreatePlanetPostBody = z.infer<typeof CreatePlanetPostBody>;

// --- ダチに届ける (story draft 21, M-R124: the first journey delivers to the dachi: {inviter} and KIMORIN⭐︎) ---
export const DELIVERY_KINDS = ['kororin', 'jacket', 'song', 'mv', 'stage', 'book'] as const;
export type DeliveryKind = (typeof DELIVERY_KINDS)[number];
/** a delivery stays in the dachi's 〔推し〕 for 88 hours, then goes home to the maker's place */
export const DELIVERY_HOURS = 88;
export const DeliverBody = z.object({
  kind: z.enum(DELIVERY_KINDS),
  title: z.string().trim().max(60).default(''),
  text: z.string().trim().max(200).default(''),
  /** the sound / picture / film of the work */
  url: z.string().url().max(2000).optional(),
  posterUrl: z.string().url().max(2000).optional(),
  /** the work's own id where it has one (a Saturn post, a song, an MV) */
  refId: z.string().uuid().optional(),
});
export type DeliverBody = z.infer<typeof DeliverBody>;
export interface DachiView {
  id: string;
  displayName: string;
  pic: string | null;
}
export interface DeliveryView {
  id: string;
  kind: DeliveryKind;
  title: string;
  text: string;
  url: string | null;
  posterUrl: string | null;
  from: DachiView;
  createdAt: string;
  /** when it goes home (88 hours after it was sent) */
  returnsAt: string;
}

/**
 * M-R217: what the birth's model answers for a seed — the personality, its 一人称 / 呼び方 / 口ぐせ and the card's
 * introduction; or `ok: false` when the seed is not fit to be born from (OBOLON asks again).
 */
export const BatiPersonaPick = z.union([
  z.object({ ok: z.literal(false) }),
  z.object({
    ok: z.literal(true).optional(),
    personality: z.enum(BATI_PERSONALITY_IDS),
    self: z.string().trim().min(1).max(8),
    call: z.string().trim().min(1).max(16),
    catchphrase: z.string().trim().min(1).max(24),
    /** M-R225: the card's 性格 — one word, never in the speech */
    trait: z.string().trim().min(1).max(12).optional(),
    intro: z.string().trim().min(4).max(70),
  }),
]);
export type BatiPersonaPick = z.infer<typeof BatiPersonaPick>;

/** M-R222: something the member asks {bati} to remember (the card; the chat's 「覚えといて」 is found on the server) */
export const BatiMemoryBody = z.object({ text: z.string().trim().min(1).max(60), id: z.string().trim().min(1).max(64).optional() });
export type BatiMemoryBody = z.infer<typeof BatiMemoryBody>;
/** forget one (`memory`) or all (none) of a {bati}'s memories */
export const BatiForgetBody = z.object({ memory: z.string().trim().min(1).max(64).optional(), id: z.string().trim().min(1).max(64).optional() });
export type BatiForgetBody = z.infer<typeof BatiForgetBody>;
export const BatiRoleBody = z.object({ role: z.enum(BATI_ROLES), id: z.string().trim().min(1).max(64).optional() });
export type BatiRoleBody = z.infer<typeof BatiRoleBody>;

/**
 * M-R230 §9: what the birth's model answers for a wish (the third {bati}, 「ねがいの子」): the role, the nearest of the
 * seventeen styles or a made one (checked by customStyleProblem), the card's trait and introduction; or `ok: false`
 * (a lover / sexual role, a real person, another work's character, hurting people) — the first {bati} asks again.
 */
export const BatiWishPick = z.union([
  z.object({ ok: z.literal(false), reason: z.string().max(40).optional() }),
  z.object({
    ok: z.literal(true).optional(),
    role: z.enum(BATI_ROLES),
    personality: z.enum(BATI_PERSONALITY_IDS).nullable(),
    custom: z
      .object({
        label: z.string().trim().min(1).max(14),
        self: z.string().trim().min(1).max(6),
        call: z.string().trim().min(1).max(14),
        manner: z.string().trim().min(1).max(90),
        catchphrase: z.string().trim().min(1).max(14),
        example: z.string().trim().min(1).max(40),
      })
      .nullable()
      .optional(),
    self: z.string().trim().min(1).max(8).optional(),
    call: z.string().trim().min(1).max(16).optional(),
    catchphrase: z.string().trim().min(1).max(24).optional(),
    trait: z.string().trim().min(1).max(12).optional(),
    intro: z.string().trim().min(4).max(70),
  }),
]);
export type BatiWishPick = z.infer<typeof BatiWishPick>;
